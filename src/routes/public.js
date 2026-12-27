const router = require('../async-router')();
const { db } = require('../db');
const { clean, flash } = require('../middleware');

async function stats(){
  const u = (await db.prepare("SELECT COUNT(*) c FROM users WHERE role<>'admin'").get()).c;
  const i = (await db.prepare('SELECT COUNT(*) c FROM initiatives WHERE published=1').get()).c;
  const p = (await db.prepare('SELECT COUNT(*) c FROM projects WHERE published=1').get()).c;
  const s = (await db.prepare('SELECT COUNT(DISTINCT user_id) c FROM streaks').get()).c;
  const campuses = (await db.prepare('SELECT COUNT(*) c FROM chapters').get()).c;
  return { members:u, campuses, initiatives:i, projects:p, streakMembers:s };
}
router.get('/', async (req,res)=>{
  res.render('home', {
    noOnboarding:true,
    title:'InteractUp — Global Public Speaking, Debate & Leadership Community',
    initiatives: (await db.prepare('SELECT * FROM initiatives WHERE published=1 ORDER BY id LIMIT 3').all()),
    projects: (await db.prepare('SELECT p.*,d.skill,d.commitment,d.format FROM projects p LEFT JOIN project_details d ON d.project_id=p.id WHERE p.published=1 ORDER BY p.id LIMIT 4').all()),
    experiences: (await db.prepare('SELECT * FROM experiences WHERE published=1 ORDER BY id DESC LIMIT 3').all()),
    announcements: (await db.prepare('SELECT * FROM announcements ORDER BY id DESC LIMIT 3').all()),
    committee: (await db.prepare('SELECT * FROM committee ORDER BY id LIMIT 4').all()),
    stats: (await stats()),
    leaderboard: (await db.prepare(`SELECT u.id,u.name,u.college,COALESCE(SUM(pl.points),0) pts FROM users u LEFT JOIN points_ledger pl ON pl.user_id=u.id WHERE u.role<>'admin' GROUP BY u.id ORDER BY pts DESC, u.id ASC LIMIT 4`).all()),
  });
});
router.get('/about',async (req,res)=>res.render('about',{title:'About InteractUp',stats:(await stats()),
  committee:(await db.prepare('SELECT * FROM committee ORDER BY id').all())}));
router.get('/initiatives',async (req,res)=>{
  const q=(req.query.q||'').trim(), cat=(req.query.category||'').trim();
  let rows=(await db.prepare('SELECT * FROM initiatives WHERE published=1 ORDER BY title').all());
  if(q) rows=rows.filter(r=>(r.title+r.summary+r.category).toLowerCase().includes(q.toLowerCase()));
  if(cat) rows=rows.filter(r=>r.category===cat);
  res.render('initiatives',{title:'Initiatives',initiatives:rows,q,cat,
    categories:[...new Set((await db.prepare('SELECT category FROM initiatives WHERE published=1').all()).map(r=>r.category))]});
});
router.get('/initiatives/:slug',async (req,res)=>{
  const row=(await db.prepare('SELECT * FROM initiatives WHERE slug=? AND published=1').get(req.params.slug));
  if(!row) return res.status(404).render('error',{noOnboarding:true,title:'Not found',message:'Initiative not found.',status:404});
  let joined=false;
  if(req.user) joined=!!(await db.prepare('SELECT id FROM participations WHERE user_id=? AND initiative_id=?').get(req.user.id,row.id));
  const count=(await db.prepare('SELECT COUNT(*) c FROM participations WHERE initiative_id=?').get(row.id)).c;
  res.render('initiative-detail',{title:row.title,item:row,joined,count});
});
function requireAuthPub(req,res,next){ if(!req.user){ flash(res,'Please sign in to join an initiative.'); return res.redirect('/login'); } next(); }
router.post('/initiatives/:slug/join', requireAuthPub, async (req,res)=>{
  const row=(await db.prepare('SELECT * FROM initiatives WHERE slug=?').get(req.params.slug));
  if(!row) return res.status(404).render('error',{noOnboarding:true,title:'Not found',message:'Initiative not found.',status:404});
  try{
    (await db.prepare('INSERT INTO participations(user_id,initiative_id) VALUES(?,?)').run(req.user.id,row.id));
    (await db.prepare('INSERT INTO points_ledger(user_id,points,kind,reason) VALUES(?, ?, ?, ?)').run(req.user.id,5,'participation','Joined '+row.title));
    flash(res,'You joined '+row.title+'. +5 recognition points added to your profile.');
  }catch(e){ flash(res,'You have already joined this initiative.'); }
  res.redirect('/initiatives/'+row.slug);
});
router.get('/projects',async (req,res)=>{
  const q=clean(req.query.q,120), skill=clean(req.query.skill,80), commitment=clean(req.query.commitment,40), format=clean(req.query.format,40);
  let rows=await db.prepare(`SELECT p.*,d.skill,d.commitment,d.format FROM projects p LEFT JOIN project_details d ON d.project_id=p.id WHERE p.published=1 ORDER BY p.title`).all();
  const facets=Object.fromEntries(['skill','commitment','format'].map(key=>[key,[...new Set(rows.map(row=>row[key]).filter(Boolean))].sort()]));
  if(q) rows=rows.filter(r=>(r.title+r.summary+r.city+r.category).toLowerCase().includes(q.toLowerCase()));
  rows=rows.filter(r=>(!skill||r.skill===skill)&&(!commitment||r.commitment===commitment)&&(!format||r.format===format));
  res.render('projects',{title:'Live Projects',projects:rows,q,filters:{skill,commitment,format},facets});
});
router.get('/projects/:slug',async (req,res)=>{
  res.set('Cache-Control','private, no-store');
  const row=await db.prepare(`SELECT p.*,d.skill,d.commitment,d.format FROM projects p LEFT JOIN project_details d ON d.project_id=p.id WHERE p.slug=? AND p.published=1`).get(req.params.slug);
  if(!row) return res.status(404).render('error',{noOnboarding:true,title:'Not found',message:'Project not found.',status:404});
  const uid=req.user?.id;
  const saved=uid&&await db.prepare('SELECT project_id FROM project_shortlist WHERE project_id=? AND user_id=?').get(row.id,uid);
  const application=uid&&await db.prepare('SELECT status FROM project_applications WHERE project_id=? AND user_id=?').get(row.id,uid);
  res.render('project-detail',{title:row.title,item:row,saved,application});
});
router.get('/experiences',async (req,res)=>res.render('experiences',{title:'Experiences',
  experiences:(await db.prepare('SELECT * FROM experiences WHERE published=1 ORDER BY id DESC').all())}));
router.get('/experiences/:slug',async (req,res)=>{
  const row=(await db.prepare('SELECT * FROM experiences WHERE slug=? AND published=1').get(req.params.slug));
  if(!row) return res.status(404).render('error',{noOnboarding:true,title:'Not found',message:'Experience not found.',status:404});
  res.render('experience-detail',{title:row.title,item:row});
});
router.get('/community',async (req,res)=>{
  const rows=(await db.prepare(`SELECT u.id,u.name,u.college,u.bio,u.role,u.created_at,
    COALESCE((SELECT SUM(points) FROM points_ledger WHERE user_id=u.id),0) pts,
    (SELECT COUNT(*) FROM streaks WHERE user_id=u.id) streak_days
    FROM users u WHERE u.role<>'admin' ORDER BY pts DESC, streak_days DESC, u.id ASC`).all());
  res.render('community',{title:'Community',members:rows,stats:(await stats())});
});
router.get('/community/:id',async (req,res)=>{
  const m=(await db.prepare('SELECT id,name,college,bio,linkedin,role,created_at FROM users WHERE id=?').get(req.params.id));
  if(!m) return res.status(404).render('error',{noOnboarding:true,title:'Not found',message:'Member not found.',status:404});
  m.pts=(await db.prepare('SELECT COALESCE(SUM(points),0) p FROM points_ledger WHERE user_id=?').get(m.id)).p;
  m.streak=(await db.prepare('SELECT COUNT(*) c FROM streaks WHERE user_id=?').get(m.id)).c;
  m.initiatives=(await db.prepare('SELECT i.title,i.slug FROM participations pa JOIN initiatives i ON i.id=pa.initiative_id WHERE pa.user_id=?').all(m.id));
  m.hasPortfolio = !!(await db.prepare("SELECT 1 FROM portfolio_items WHERE user_id=? AND kind='project' LIMIT 1").get(m.id));
  res.render('member-profile',{title:m.name,member:m});
});
router.get('/speaker-booth',(req,res)=>res.render('booth',{title:'Speaker Booth'}));
router.get('/practice-lab',(req,res)=>res.render('practice-lab',{title:'Practice Lab'}));
router.get('/learning-tracks',(req,res)=>res.render('learning-tracks',{title:'Learning Tracks'}));
router.get('/watch',(req,res)=>res.render('watch',{noOnboarding:true,title:'Watch: What is InteractUp?'}));
router.get('/circle-finder', async (req,res)=>{
  const choices = {
    speak: ['Speaker Booth', '/speaker-booth', 'Run a 30-second rehearsal, review pacing and fillers, and pick your next speaking focus.'],
    connect: ['Campus Chapters', '/chapters', 'Find active student chapters, reserve a seat at an upcoming room, or connect with members.'],
    build: ['Live Projects', '/projects', 'Browse active pan-India cohorts and apply to a project track that fits your weekly schedule.'],
  };
  const goal = clean(req.query.goal,20);
  const audience = clean(req.query.audience,20);
  const format = clean(req.query.format,20);
  const valid = Object.hasOwn(choices,goal) && ['student','professional','college','founder'].includes(audience) && ['solo','group'].includes(format);
  const pathways = valid ? { ...choices } : {};
  if(valid && goal==='speak' && format==='group') pathways.speak = ['Practice Partners','/practice-partners','Match with a peer on your schedule and exchange private, structured speaking feedback.'];
  if(valid && goal==='speak' && audience==='professional' && format==='solo') pathways.speak = ['Learning Tracks','/learning-tracks','Use the STAR interview and meeting facilitation builders to structure high-stakes talks.'];
  if(valid && goal==='connect' && audience==='college') pathways.connect = ['Campus Chapters','/chapters','Explore active campus chapters or submit a proposal to launch InteractUp at your college.'];
  if(valid && goal==='connect' && audience==='professional') pathways.connect = ['Community Directory','/community','Meet active speakers, mentors and working professionals across the InteractUp network.'];
  if(valid && goal==='build' && audience==='founder') pathways.build = ['Blueprint Syndicate & Initiatives','/initiatives?category=Execution+%26+Startups','Join founder clinics, pitch rooms and builder cohorts testing real ventures.'];
  res.render('circle-finder',{title:'Circle Finder',goal,audience,format,recommendation:valid?pathways[goal]:null,alternatives:Object.entries(pathways).filter(([key])=>key!==goal).map(([,value])=>value)});
});
router.get('/practice-progress',(req,res)=>res.render('practice-progress',{title:'Practice Progress'}));
router.get('/streak-arena',async (req,res)=>{
  const leaders=(await db.prepare(`SELECT u.id,u.name,u.college,
     COALESCE((SELECT SUM(points) FROM points_ledger WHERE user_id=u.id),0) pts,
     (SELECT COUNT(*) FROM streaks WHERE user_id=u.id) streak_days,
     (SELECT COUNT(*) FROM achievements WHERE user_id=u.id) certs
     FROM users u WHERE u.role<>'admin' ORDER BY pts DESC, streak_days DESC, u.id ASC LIMIT 50`).all());
  let myStreak=null;
  if(req.user) myStreak={ days: (await db.prepare('SELECT COUNT(*) c FROM streaks WHERE user_id=?').get(req.user.id)).c,
    pts: (await db.prepare('SELECT COALESCE(SUM(points),0) p FROM points_ledger WHERE user_id=?').get(req.user.id)).p };
  res.render('streak',{title:'Streak Arena',leaders,myStreak,
    history: req.user? (await db.prepare('SELECT * FROM points_ledger WHERE user_id=? ORDER BY id DESC LIMIT 20').all(req.user.id)):[]});
});
async function certificatePage(res,code){
  const row=code&&await db.prepare('SELECT * FROM certificates WHERE UPPER(code)=?').get(code);
  const url=row?`https://interactup-platform-mu.vercel.app/certificates?code=${encodeURIComponent(row.code)}`:null;
  const qr=url?await require('qrcode').toDataURL(url,{width:192,margin:2,errorCorrectionLevel:'M'}):null;
  res.set('Cache-Control','no-store');
  res.render('certificates',{noOnboarding:true,title:'Verify Certificate',result:row||null,code,notFound:!!code&&!row,qr,url});
}
router.get('/certificates',(req,res)=>certificatePage(res,clean(req.query.code,60).toUpperCase()));
router.post('/certificates/verify',(req,res)=>certificatePage(res,clean(req.body.code,60).toUpperCase()));
router.get('/contact',(req,res)=>res.render('contact',{noOnboarding:true,title:'Contact'}));
router.post('/contact',async (req,res)=>{
  const name=clean(req.body.name,120), email=clean(req.body.email,160), subject=clean(req.body.subject,160), message=clean(req.body.message,3000);
  const errors=[];
  if(name.length<2) errors.push('Please enter your full name.');
  if(!/^\S+@\S+\.\S+$/.test(email)) errors.push('Please enter a valid email address.');
  if(subject.length<3) errors.push('Please enter a subject.');
  if(message.length<10) errors.push('Please write a message of at least 10 characters.');
  if(errors.length) return res.status(400).render('contact',{noOnboarding:true,title:'Contact',errors,form:{name,email,subject,message}});
  (await db.prepare('INSERT INTO enquiries(name,email,subject,message) VALUES(?,?,?,?)').run(name,email,subject,message));
  flash(res,'Thank you. Your enquiry has been sent to the InteractUp team.');
  res.redirect('/contact');
});
module.exports = router;
