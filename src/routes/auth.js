const router = require('../async-router')();
const { db, audit } = require('../db');
const { hashPassword, verifyPassword, createSession, destroySession } = require('../auth');
const { clean, flash, rateLimit, requireAuth } = require('../middleware');

router.get('/register',(req,res)=>{ if(req.user) return res.redirect('/dashboard'); res.render('register',{noOnboarding:true,title:'Create account',errors:[],form:{}}); });
router.post('/register', rateLimit(10,60000), async (req,res)=>{
  const name=clean(req.body.name,120), email=clean(req.body.email,160).toLowerCase(), college=clean(req.body.college,160);
  const pw=String(req.body.password||''), pw2=String(req.body.password2||'');
  const errors=[];
  if(name.length<2) errors.push('Please enter your full name.');
  if(!/^\S+@\S+\.\S+$/.test(email)) errors.push('Please enter a valid email address.');
  if(pw.length<8) errors.push('Password must be at least 8 characters.');
  if(pw!==pw2) errors.push('Passwords do not match.');
  if((await db.prepare('SELECT id FROM users WHERE email=?').get(email))) errors.push('An account with this email already exists. Please sign in.');
  if(errors.length) return res.status(400).render('register',{noOnboarding:true,title:'Create account',errors,form:{name,email,college}});
  const r=(await db.prepare('INSERT INTO users(email,password_hash,name,college) VALUES(?,?,?,?)').run(email,hashPassword(pw),name,college));
  const uid=Number(r.lastInsertRowid);
  (await db.prepare('INSERT INTO points_ledger(user_id,points,kind,reason) VALUES(?,?,?,?)').run(uid,10,'welcome','Welcome points for joining InteractUp'));
  (await audit(uid,'user.register',email));
  const token=(await createSession(uid));
  res.setHeader('Set-Cookie',`iu_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7*86400}${process.env.NODE_ENV==='production'?'; Secure':''}`);
  flash(res,'Welcome to InteractUp. Your account is ready.');
  res.redirect('/dashboard');
});
router.get('/login',(req,res)=>{ if(req.user) return res.redirect(req.user.role==='admin'?'/admin':'/dashboard'); res.render('login',{noOnboarding:true,title:'Sign in',errors:[],form:{}}); });
router.post('/login', rateLimit(12,60000), async (req,res)=>{
  const email=clean(req.body.email,160).toLowerCase(), pw=String(req.body.password||'');
  const user=(await db.prepare('SELECT * FROM users WHERE email=?').get(email));
  if(!user || !verifyPassword(pw,user.password_hash)){
    return res.status(401).render('login',{noOnboarding:true,title:'Sign in',errors:['Invalid email or password. Please check your details and try again.'],form:{email}});
  }
  const token=(await createSession(user.id));
  res.setHeader('Set-Cookie',`iu_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7*86400}${process.env.NODE_ENV==='production'?'; Secure':''}`);
  (await audit(user.id,'user.login',email));
  flash(res,'Signed in successfully.');
  res.redirect(user.role==='admin'?'/admin':'/dashboard');
});
router.post('/logout',async (req,res)=>{
  (await destroySession(req.cookies.iu_session));
  res.setHeader('Set-Cookie','iu_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
  flash(res,'You have been signed out.');
  res.redirect('/');
});
router.get('/dashboard', requireAuth, async (req,res)=>{
  const u=req.user;
  const data={
    points: (await db.prepare('SELECT COALESCE(SUM(points),0) p FROM points_ledger WHERE user_id=?').get(u.id)).p,
    streakDays: (await db.prepare('SELECT COUNT(*) c FROM streaks WHERE user_id=?').get(u.id)).c,
    participations: (await db.prepare('SELECT i.title,i.slug,pa.created_at FROM participations pa JOIN initiatives i ON i.id=pa.initiative_id WHERE pa.user_id=? ORDER BY pa.id DESC').all(u.id)),
    ledger: (await db.prepare('SELECT * FROM points_ledger WHERE user_id=? ORDER BY id DESC LIMIT 30').all(u.id)),
    booth: (await db.prepare('SELECT * FROM booth_sessions WHERE user_id=? ORDER BY id DESC LIMIT 10').all(u.id)),
    achievements: (await db.prepare('SELECT * FROM achievements WHERE user_id=? ORDER BY id DESC').all(u.id)),
    tasks: (await db.prepare('SELECT t.*, tc.id claim_id, tc.status FROM tasks t LEFT JOIN task_claims tc ON tc.task_id=t.id AND tc.user_id=? WHERE t.active=1').all(u.id)),
    opportunities: (await db.prepare('SELECT * FROM initiatives WHERE published=1 ORDER BY id LIMIT 4').all()),
  };
  res.render('dashboard',{title:'My Dashboard',data});
});
router.post('/dashboard/profile', requireAuth, async (req,res)=>{
  const name=clean(req.body.name,120), college=clean(req.body.college,160), bio=clean(req.body.bio,600), linkedin=clean(req.body.linkedin,300);
  if(name.length<2){ flash(res,'Name must be at least 2 characters.'); return res.redirect('/dashboard'); }
  (await db.prepare('UPDATE users SET name=?,college=?,bio=?,linkedin=? WHERE id=?').run(name,college,bio,linkedin,req.user.id));
  (await audit(req.user.id,'profile.update',name));
  flash(res,'Profile updated.');
  res.redirect('/dashboard');
});
router.post('/dashboard/password', requireAuth, async (req,res)=>{
  const cur=String(req.body.current||''), nxt=String(req.body.next||''), nxt2=String(req.body.next2||'');
  const user=(await db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id));
  if(!verifyPassword(cur,user.password_hash)){ flash(res,'Current password is incorrect.'); return res.redirect('/dashboard'); }
  if(nxt.length<8 || nxt!==nxt2){ flash(res,'New password must be 8+ characters and match confirmation.'); return res.redirect('/dashboard'); }
  (await db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(nxt),req.user.id));
  (await audit(req.user.id,'password.change',''));
  flash(res,'Password changed successfully.');
  res.redirect('/dashboard');
});
router.post('/dashboard/tasks/:id/claim', requireAuth, async (req,res)=>{
  try{
    (await db.prepare('INSERT INTO task_claims(user_id,task_id) VALUES(?,?)').run(req.user.id,req.params.id));
    flash(res,'Task claimed. An administrator will review and award points server-side.');
  }catch(e){ flash(res,'You have already claimed this task.'); }
  res.redirect('/dashboard');
});
// Feature APIs: Speaker Booth session + daily streak check-in (server-side rules)
router.post('/api/booth/session', requireAuth, async (req,res)=>{
  const topic=clean(req.body.topic,200), transcript=clean(req.body.transcript,4000);
  const duration=Math.min(Math.max(parseInt(req.body.duration||0,10)||0,0),600);
  if(duration<5){ flash(res,'Complete at least 5 seconds of speaking to save a booth session.'); return res.redirect('/speaker-booth'); }
  const words=transcript?transcript.split(/\s+/).filter(Boolean).length:0;
  const fillers=(transcript.match(/\b(um+|uh+|like|you know|basically|actually)\b/gi)||[]).length;
  const score=Math.max(5,Math.min(98, 60 + Math.min(words,60) - fillers*4));
  (await db.prepare('INSERT INTO booth_sessions(user_id,topic,duration_sec,transcript,score) VALUES(?,?,?,?,?)').run(req.user.id,topic,duration,transcript,score));
  flash(res,`Speaker Booth session saved. Fluency score: ${score}.`);
  res.redirect('/speaker-booth');
});
router.post('/streak-arena/checkin', requireAuth, async (req,res)=>{
  const today=new Date().toISOString().slice(0,10);
  try{
    (await db.prepare('INSERT INTO streaks(user_id,day,points) VALUES(?,?,?)').run(req.user.id,today,10));
    (await db.prepare('INSERT INTO points_ledger(user_id,points,kind,reason) VALUES(?,?,?,?)').run(req.user.id,10,'streak','Daily streak check-in '+today));
    flash(res,'Streak recorded for today. +10 points added server-side.');
  }catch(e){ flash(res,'You have already checked in today. Come back tomorrow to extend your streak.'); }
  res.redirect('/streak-arena');
});
module.exports = router;
