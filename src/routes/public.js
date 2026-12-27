const router = require('express').Router();
const { db } = require('../db');
const { clean, flash } = require('../middleware');

function stats(){
  const u = db.prepare('SELECT COUNT(*) c FROM users').get().c;
  const i = db.prepare('SELECT COUNT(*) c FROM initiatives WHERE published=1').get().c;
  const p = db.prepare('SELECT COUNT(*) c FROM projects WHERE published=1').get().c;
  const s = db.prepare('SELECT COUNT(DISTINCT user_id) c FROM streaks').get().c;
  return { members: Math.max(u,5987), campuses:45, initiatives:i, projects:p, streakMembers:s };
}
router.get('/', (req,res)=>{
  res.render('home', {
    title:'InteractUp — Global Public Speaking, Debate & Leadership Community',
    initiatives: db.prepare('SELECT * FROM initiatives WHERE published=1 ORDER BY id LIMIT 3').all(),
    projects: db.prepare('SELECT * FROM projects WHERE published=1 ORDER BY id LIMIT 3').all(),
    experiences: db.prepare('SELECT * FROM experiences WHERE published=1 ORDER BY id DESC LIMIT 3').all(),
    announcements: db.prepare('SELECT * FROM announcements ORDER BY id DESC LIMIT 3').all(),
    committee: db.prepare('SELECT * FROM committee LIMIT 4').all(),
    stats: stats(),
    leaderboard: db.prepare(`SELECT u.name,u.college,COALESCE(SUM(pl.points),0) pts FROM users u LEFT JOIN points_ledger pl ON pl.user_id=u.id GROUP BY u.id ORDER BY pts DESC LIMIT 5`).all(),
  });
});
router.get('/about',(req,res)=>res.render('about',{title:'About InteractUp',stats:stats(),
  committee:db.prepare('SELECT * FROM committee ORDER BY id').all()}));
router.get('/initiatives',(req,res)=>{
  const q=(req.query.q||'').trim(), cat=(req.query.category||'').trim();
  let rows=db.prepare('SELECT * FROM initiatives WHERE published=1 ORDER BY title').all();
  if(q) rows=rows.filter(r=>(r.title+r.summary+r.category).toLowerCase().includes(q.toLowerCase()));
  if(cat) rows=rows.filter(r=>r.category===cat);
  res.render('initiatives',{title:'Initiatives',initiatives:rows,q,cat,
    categories:[...new Set(db.prepare('SELECT category FROM initiatives WHERE published=1').all().map(r=>r.category))]});
});
router.get('/initiatives/:slug',(req,res)=>{
  const row=db.prepare('SELECT * FROM initiatives WHERE slug=? AND published=1').get(req.params.slug);
  if(!row) return res.status(404).render('error',{title:'Not found',message:'Initiative not found.',status:404});
  let joined=false;
  if(req.user) joined=!!db.prepare('SELECT id FROM participations WHERE user_id=? AND initiative_id=?').get(req.user.id,row.id);
  const count=db.prepare('SELECT COUNT(*) c FROM participations WHERE initiative_id=?').get(row.id).c;
  res.render('initiative-detail',{title:row.title,item:row,joined,count});
});
function requireAuthPub(req,res,next){ if(!req.user){ flash(res,'Please sign in to join an initiative.'); return res.redirect('/login'); } next(); }
router.post('/initiatives/:slug/join', requireAuthPub, (req,res)=>{
  const row=db.prepare('SELECT * FROM initiatives WHERE slug=?').get(req.params.slug);
  if(!row) return res.status(404).render('error',{title:'Not found',message:'Initiative not found.',status:404});
  try{
    db.prepare('INSERT INTO participations(user_id,initiative_id) VALUES(?,?)').run(req.user.id,row.id);
    db.prepare('INSERT INTO points_ledger(user_id,points,kind,reason) VALUES(?, ?, ?, ?)').run(req.user.id,5,'participation','Joined '+row.title);
    flash(res,'You joined '+row.title+'. +5 recognition points recorded.');
  }catch(e){ flash(res,'You have already joined this initiative. Duplicate joins are prevented.'); }
  res.redirect('/initiatives/'+row.slug);
});
router.get('/projects',(req,res)=>{
  const q=(req.query.q||'').trim();
  let rows=db.prepare('SELECT * FROM projects WHERE published=1 ORDER BY title').all();
  if(q) rows=rows.filter(r=>(r.title+r.summary+r.city+r.category).toLowerCase().includes(q.toLowerCase()));
  res.render('projects',{title:'Live Projects',projects:rows,q});
});
router.get('/projects/:slug',(req,res)=>{
  const row=db.prepare('SELECT * FROM projects WHERE slug=? AND published=1').get(req.params.slug);
  if(!row) return res.status(404).render('error',{title:'Not found',message:'Project not found.',status:404});
  res.render('project-detail',{title:row.title,item:row});
});
router.get('/experiences',(req,res)=>res.render('experiences',{title:'Experiences',
  experiences:db.prepare('SELECT * FROM experiences WHERE published=1 ORDER BY id DESC').all()}));
router.get('/experiences/:slug',(req,res)=>{
  const row=db.prepare('SELECT * FROM experiences WHERE slug=? AND published=1').get(req.params.slug);
  if(!row) return res.status(404).render('error',{title:'Not found',message:'Experience not found.',status:404});
  res.render('experience-detail',{title:row.title,item:row});
});
router.get('/community',(req,res)=>{
  const rows=db.prepare(`SELECT u.id,u.name,u.college,u.bio,u.role,u.created_at,
    COALESCE((SELECT SUM(points) FROM points_ledger WHERE user_id=u.id),0) pts,
    (SELECT COUNT(*) FROM streaks WHERE user_id=u.id) streak_days
    FROM users u ORDER BY pts DESC`).all();
  res.render('community',{title:'Community',members:rows});
});
router.get('/community/:id',(req,res)=>{
  const m=db.prepare('SELECT id,name,college,bio,role,created_at FROM users WHERE id=?').get(req.params.id);
  if(!m) return res.status(404).render('error',{title:'Not found',message:'Member not found.',status:404});
  m.pts=db.prepare('SELECT COALESCE(SUM(points),0) p FROM points_ledger WHERE user_id=?').get(m.id).p;
  m.streak=db.prepare('SELECT COUNT(*) c FROM streaks WHERE user_id=?').get(m.id).c;
  m.initiatives=db.prepare('SELECT i.title FROM participations pa JOIN initiatives i ON i.id=pa.initiative_id WHERE pa.user_id=?').all(m.id);
  res.render('member-profile',{title:m.name,member:m});
});
router.get('/speaker-booth',(req,res)=>res.render('booth',{title:'Speaker Booth'}));
router.get('/streak-arena',(req,res)=>{
  const leaders=db.prepare(`SELECT u.id,u.name,u.college,
     COALESCE((SELECT SUM(points) FROM points_ledger WHERE user_id=u.id),0) pts,
     (SELECT COUNT(*) FROM streaks WHERE user_id=u.id) streak_days,
     (SELECT COUNT(*) FROM achievements WHERE user_id=u.id) certs
     FROM users u ORDER BY pts DESC, streak_days DESC LIMIT 50`).all();
  let myStreak=null;
  if(req.user) myStreak={ days: db.prepare('SELECT COUNT(*) c FROM streaks WHERE user_id=?').get(req.user.id).c,
    pts: db.prepare('SELECT COALESCE(SUM(points),0) p FROM points_ledger WHERE user_id=?').get(req.user.id).p };
  res.render('streak',{title:'Streak Arena',leaders,myStreak,
    history: req.user? db.prepare('SELECT * FROM points_ledger WHERE user_id=? ORDER BY id DESC LIMIT 20').all(req.user.id):[]});
});
router.get('/certificates',(req,res)=>res.render('certificates',{title:'Verify Certificate',result:null,code:''}));
router.post('/certificates/verify',(req,res)=>{
  const code=clean(req.body.code,60).toUpperCase();
  const row=db.prepare('SELECT * FROM certificates WHERE UPPER(code)=?').get(code);
  res.render('certificates',{title:'Verify Certificate',result:row||null,code,notFound:!row});
});
router.get('/contact',(req,res)=>res.render('contact',{title:'Contact'}));
router.post('/contact',(req,res)=>{
  const name=clean(req.body.name,120), email=clean(req.body.email,160), subject=clean(req.body.subject,160), message=clean(req.body.message,3000);
  const errors=[];
  if(name.length<2) errors.push('Please enter your full name.');
  if(!/^\S+@\S+\.\S+$/.test(email)) errors.push('Please enter a valid email address.');
  if(subject.length<3) errors.push('Please enter a subject.');
  if(message.length<10) errors.push('Please write a message of at least 10 characters.');
  if(errors.length) return res.status(400).render('contact',{title:'Contact',errors,form:{name,email,subject,message}});
  db.prepare('INSERT INTO enquiries(name,email,subject,message) VALUES(?,?,?,?)').run(name,email,subject,message);
  flash(res,'Thank you. Your enquiry has been sent to the InteractUp team.');
  res.redirect('/contact');
});
module.exports = router;
