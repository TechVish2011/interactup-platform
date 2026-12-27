const router = require('../async-router')();
const { db } = require('../db');
const { clean, flash, requireAuth, rateLimit } = require('../middleware');

const base='/practice-partners';
const goals=['Public speaking','Debate','Interviews','Presentations','Leadership'];
const slots=['Weekday mornings','Weekday evenings','Weekend mornings','Weekend evenings'];
function id(value){ const text=String(value||''); return /^[1-9]\d{0,9}$/.test(text)&&Number(text)<=2147483647?Number(text):null; }
function reply(res,message,to=base){ flash(res,message); res.redirect(to); }
function missing(res){ return res.status(404).render('error',{title:'Review unavailable',message:'This review is not available to your account.',status:404}); }
router.use(base,requireAuth,(_req,res,next)=>{ res.set('Cache-Control','private, no-store'); next(); });

router.get(base,async(req,res)=>{
  const uid=req.user.id;
  const profile=await db.prepare('SELECT goal,availability FROM practice_partner_profiles WHERE user_id=?').get(uid);
  const matches=profile?await db.prepare(`SELECT u.id,u.name,p.goal,p.availability FROM practice_partner_profiles p
    JOIN users u ON u.id=p.user_id WHERE p.user_id<>? AND p.goal=? AND p.availability=? ORDER BY u.name LIMIT 30`).all(uid,profile.goal,profile.availability):[];
  const sessions=matches.length?await db.prepare(`SELECT id,topic,created_at FROM booth_sessions WHERE user_id=? AND duration_sec>0 AND LENGTH(TRIM(transcript))>0 ORDER BY id DESC LIMIT 30`).all(uid):[];
  const reviews=await db.prepare(`SELECT r.id,r.status,r.owner_id,r.reviewer_id,r.feedback_at,
    o.name owner_name,v.name reviewer_name FROM rehearsal_reviews r JOIN users o ON o.id=r.owner_id
    JOIN users v ON v.id=r.reviewer_id WHERE r.owner_id=? OR (r.reviewer_id=? AND r.status<>'revoked') ORDER BY r.id DESC LIMIT 50`).all(uid,uid);
  res.render('practice-partners',{title:'Practice Partners',goals,slots,profile,matches,sessions,reviews});
});
router.post(base+'/profile',async(req,res)=>{
  const goal=clean(req.body.goal,40), availability=clean(req.body.availability,40);
  if(!goals.includes(goal)||!slots.includes(availability)) return reply(res,'Choose a goal and availability window.');
  await db.prepare(`INSERT INTO practice_partner_profiles(user_id,goal,availability) VALUES(?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET goal=excluded.goal,availability=excluded.availability`).run(req.user.id,goal,availability);
  reply(res,'Matching is on. Your display name, goal and time window are visible to matching members.');
});
router.post(base+'/opt-out',async(req,res)=>{
  await db.prepare('DELETE FROM practice_partner_profiles WHERE user_id=?').run(req.user.id);
  reply(res,'Matching is off. Existing review invitations can be managed below.');
});
router.post(base+'/share',rateLimit(10,60000),async(req,res)=>{
  const uid=req.user.id, reviewer=id(req.body.reviewer), session=id(req.body.session);
  if(!reviewer||!session||reviewer===uid) return reply(res,'Choose a saved rehearsal and an eligible reviewer.');
  const result=await db.prepare(`INSERT INTO rehearsal_reviews(session_id,owner_id,reviewer_id)
    SELECT s.id,s.user_id,v.user_id FROM booth_sessions s
    JOIN practice_partner_profiles o ON o.user_id=s.user_id
    JOIN practice_partner_profiles v ON v.goal=o.goal AND v.availability=o.availability
    WHERE s.id=? AND s.user_id=? AND v.user_id=? AND LENGTH(TRIM(s.transcript))>0
    ON CONFLICT(session_id,reviewer_id) DO NOTHING`).run(session,uid,reviewer);
  reply(res,result.changes?'Private invitation sent. Your transcript becomes visible only if the reviewer accepts.':'That match or rehearsal is no longer eligible, or an invitation already exists.');
});
router.get(base+'/review/:id',async(req,res)=>{
  const rid=id(req.params.id), uid=req.user.id;
  if(!rid) return missing(res);
  const review=await db.prepare(`SELECT r.*,o.name owner_name,v.name reviewer_name,
    CASE WHEN r.owner_id=? OR r.status='accepted' THEN s.topic ELSE NULL END topic,
    CASE WHEN r.owner_id=? OR r.status='accepted' THEN s.transcript ELSE NULL END transcript,
    s.duration_sec FROM rehearsal_reviews r JOIN booth_sessions s ON s.id=r.session_id AND s.user_id=r.owner_id
    JOIN users o ON o.id=r.owner_id JOIN users v ON v.id=r.reviewer_id
    WHERE r.id=? AND (r.owner_id=? OR (r.reviewer_id=? AND r.status<>'revoked'))`).get(uid,uid,rid,uid,uid);
  if(!review) return missing(res);
  res.render('practice-review',{title:'Private rehearsal review',review,mine:review.owner_id===uid});
});
router.post(base+'/review/:id/decision',async(req,res)=>{
  const rid=id(req.params.id), value=clean(req.body.decision,20);
  if(!rid||!['accepted','declined'].includes(value)) return missing(res);
  const result=await db.prepare(`UPDATE rehearsal_reviews SET status=? WHERE id=? AND reviewer_id=? AND status='pending'`).run(value,rid,req.user.id);
  if(!result.changes) return missing(res);
  reply(res,`Review ${value}.`,`${base}/review/${rid}`);
});
router.post(base+'/review/:id/revoke',async(req,res)=>{
  const rid=id(req.params.id);
  if(!rid) return missing(res);
  const result=await db.prepare(`UPDATE rehearsal_reviews SET status='revoked' WHERE id=? AND owner_id=? AND status<>'revoked'`).run(rid,req.user.id);
  if(!result.changes) return missing(res);
  reply(res,'Reviewer access revoked.');
});
router.post(base+'/review/:id/feedback',async(req,res)=>{
  const rid=id(req.params.id);
  if(!rid) return missing(res);
  const ratings=['clarity','structure','delivery'].map(key=>Number(req.body[key]));
  const strength=clean(req.body.strength,1000), improvement=clean(req.body.improvement,1000);
  if(ratings.some(n=>!Number.isInteger(n)||n<1||n>5)||!strength||!improvement) return reply(res,'Enter all three ratings and both notes.',`${base}/review/${rid}`);
  const result=await db.prepare(`UPDATE rehearsal_reviews SET clarity=?,structure=?,delivery=?,strength=?,improvement=?,feedback_at=?
    WHERE id=? AND reviewer_id=? AND status='accepted'`).run(...ratings,strength,improvement,new Date().toISOString(),rid,req.user.id);
  if(!result.changes) return missing(res);
  reply(res,'Private feedback saved.',`${base}/review/${rid}`);
});
module.exports=router;
