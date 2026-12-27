const router=require('../async-router')();
const {db}=require('../db');
const {clean,flash,requireAuth,requireAdmin,rateLimit}=require('../middleware');
const {verifyPassword}=require('../auth');
const get=(sql,...args)=>db.prepare(sql).get(...args);
const all=(sql,...args)=>db.prepare(sql).all(...args);
const run=(sql,...args)=>db.prepare(sql).run(...args);
const preferences=['event_reminders','practice_reminders'];
const applicationStatuses=['Submitted','Reviewing','Accepted','Declined','Completed'];
const skills=['Auditing','Research','Outreach','Strategy','Operations','Public speaking','Other'];
const commitments=['Up to 3 hours/week','4–6 hours/week','7+ hours/week','To be confirmed'];
const formats=['Remote','On-site','Hybrid','To be confirmed'];
function id(v){return /^[1-9]\d{0,9}$/.test(String(v||''))&&Number(v)<=2147483647?Number(v):null;}
function reply(res,msg,to='/account-tools'){flash(res,msg);res.redirect(to);}
function absent(res){return res.status(404).render('error',{title:'Not found',message:'This item is unavailable.',status:404});}
function uncached(_req,res,next){res.set('Cache-Control','private, no-store');next();}
router.use('/account-tools',requireAuth,uncached);
router.use('/opportunity-management',requireAdmin,uncached);

router.post('/projects/:slug/shortlist',requireAuth,async(req,res)=>{
  const project=await get('SELECT id,slug FROM projects WHERE slug=? AND published=1',req.params.slug);
  if(!project)return absent(res);
  if(req.body.action==='remove')await run('DELETE FROM project_shortlist WHERE project_id=? AND user_id=?',project.id,req.user.id);
  else await run('INSERT INTO project_shortlist(project_id,user_id) VALUES(?,?) ON CONFLICT DO NOTHING',project.id,req.user.id);
  reply(res,req.body.action==='remove'?'Removed from shortlist.':'Added to shortlist.',`/projects/${encodeURIComponent(project.slug)}`);
});
router.post('/projects/:slug/apply',requireAuth,rateLimit(10,60000),async(req,res)=>{
  const project=await get('SELECT id,slug FROM projects WHERE slug=? AND published=1',req.params.slug);
  if(!project)return absent(res);
  const to=`/projects/${encodeURIComponent(project.slug)}`, note=clean(req.body.note,1600);
  if(note.length<15)return reply(res,'Write at least 15 characters about your interest.',to);
  const result=await run(`INSERT INTO project_applications(project_id,user_id,note)
    SELECT id,?,? FROM projects WHERE id=? AND published=1 AND status IN ('Active','Open') ON CONFLICT DO NOTHING`,req.user.id,note,project.id);
  reply(res,result.changes?'Application submitted. Track it from My Account.':'Applications are closed or you already applied.',to);
});
router.get('/opportunity-management',async(_req,res)=>{
  const projects=await all('SELECT p.*,d.skill,d.commitment,d.format FROM projects p LEFT JOIN project_details d ON d.project_id=p.id ORDER BY p.title LIMIT 100');
  const applications=await all('SELECT a.*,p.title,u.name FROM project_applications a JOIN projects p ON p.id=a.project_id JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 100');
  res.render('opportunity-management',{title:'Manage Opportunities',projects,applications,applicationStatuses,skills,commitments,formats});
});
router.post('/opportunity-management/project/:id',async(req,res)=>{
  const projectId=id(req.params.id),skill=clean(req.body.skill,80),commitment=clean(req.body.commitment,40),format=clean(req.body.format,40);
  if(!projectId||!skills.includes(skill)||!commitments.includes(commitment)||!formats.includes(format))return reply(res,'Choose valid project filters.','/opportunity-management');
  await run(`INSERT INTO project_details(project_id,skill,commitment,format) SELECT id,?,?,? FROM projects WHERE id=?
    ON CONFLICT(project_id) DO UPDATE SET skill=excluded.skill,commitment=excluded.commitment,format=excluded.format`,skill,commitment,format,projectId);
  reply(res,'Project filters updated.','/opportunity-management');
});
router.post('/opportunity-management/application/:id',async(req,res)=>{
  const application=id(req.params.id),status=clean(req.body.status,25);
  if(!application||!applicationStatuses.includes(status))return absent(res);
  const result=await run(`UPDATE project_applications SET status=? WHERE id=? AND (?<>'Completed' OR status IN ('Accepted','Completed'))`,status,application,status);
  reply(res,result.changes?'Application status updated.':'Accept an application before marking it completed.','/opportunity-management');
});
async function eligiblePortfolio(uid){
  return all(`SELECT 'project' kind,a.id,p.title,p.category,p.city,p.summary,CASE WHEN v.item_id IS NULL THEN 0 ELSE 1 END visible
    FROM project_applications a JOIN projects p ON p.id=a.project_id
    LEFT JOIN portfolio_items v ON v.user_id=a.user_id AND v.kind='project' AND v.item_id=a.id
    WHERE a.user_id=? AND a.status='Completed' AND p.published=1 ORDER BY a.id DESC`,uid);
}
router.get('/portfolio/:id',async(req,res)=>{
  const uid=id(req.params.id);if(!uid)return absent(res);
  const items=(await eligiblePortfolio(uid)).filter(item=>item.visible);
  const member=items.length&&await get('SELECT name FROM users WHERE id=?',uid);
  if(!member)return absent(res);
  res.set('Cache-Control','no-store');res.render('portfolio',{title:`${member.name} · Verified Portfolio`,member,items});
});
router.post('/account-tools/portfolio',async(req,res)=>{
  const uid=req.user.id,item=id(req.body.item);
  if(!item)return absent(res);
  if(req.body.action==='hide')await run(`DELETE FROM portfolio_items WHERE user_id=? AND kind='project' AND item_id=?`,uid,item);
  else await run(`INSERT INTO portfolio_items(user_id,kind,item_id)
    SELECT a.user_id,'project',a.id FROM project_applications a JOIN projects p ON p.id=a.project_id
    WHERE a.id=? AND a.user_id=? AND a.status='Completed' AND p.published=1 ON CONFLICT DO NOTHING`,item,uid);
  reply(res,'Portfolio visibility updated.');
});
router.get('/account-tools',async(req,res)=>{
  const uid=req.user.id, now=new Date(), inSeven=new Date(now.getTime()+604800000).toISOString(), ago=new Date(now.getTime()-604800000).toISOString();
  const settings=await get('SELECT event_reminders,practice_reminders FROM member_preferences WHERE user_id=?',uid)||{};
  const shortlist=await all(`SELECT p.title,p.slug FROM project_shortlist s JOIN projects p ON p.id=s.project_id WHERE s.user_id=? AND p.published=1 ORDER BY p.title`,uid);
  const applications=await all('SELECT p.title,a.status FROM project_applications a JOIN projects p ON p.id=a.project_id WHERE a.user_id=? ORDER BY a.id DESC',uid);
  const events=settings.event_reminders?await all(`SELECT e.title,e.starts_at FROM chapter_rsvps r JOIN chapter_events e ON e.id=r.event_id WHERE r.user_id=? AND e.starts_at>=? AND e.starts_at<=? ORDER BY e.starts_at`,uid,now.toISOString(),inSeven):[];
  const recent=settings.practice_reminders&&await get('SELECT id FROM booth_sessions WHERE user_id=? AND created_at>=? LIMIT 1',uid,ago.slice(0,19).replace('T',' '));
  res.render('account-tools',{title:'My Account',settings,shortlist,applications,portfolio:await eligiblePortfolio(uid),events,practiceReminder:!!settings.practice_reminders&&!recent});
});
router.post('/account-tools/reminders',async(req,res)=>{
  const values=preferences.map(key=>req.body[key]==='on'?1:0);
  await run(`INSERT INTO member_preferences(user_id,event_reminders,practice_reminders) VALUES(?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET event_reminders=excluded.event_reminders,practice_reminders=excluded.practice_reminders`,req.user.id,...values);
  reply(res,'In-app reminder preferences saved.');
});
router.get('/account-tools/export',async(req,res)=>{
  const uid=req.user.id;
  const queries={participations:'SELECT * FROM participations WHERE user_id=?',points:'SELECT id,points,kind,reason,created_at FROM points_ledger WHERE user_id=?',
    achievements:'SELECT * FROM achievements WHERE user_id=?',rehearsals:'SELECT * FROM booth_sessions WHERE user_id=?',streaks:'SELECT * FROM streaks WHERE user_id=?',tasks:'SELECT * FROM task_claims WHERE user_id=?',
    chapterApplications:'SELECT * FROM chapter_applications WHERE user_id=?',eventReservations:'SELECT event_id FROM chapter_rsvps WHERE user_id=?',
    shortlist:'SELECT project_id FROM project_shortlist WHERE user_id=?',projectApplications:'SELECT * FROM project_applications WHERE user_id=?',portfolio:'SELECT kind,item_id FROM portfolio_items WHERE user_id=?',
    reminders:'SELECT event_reminders,practice_reminders FROM member_preferences WHERE user_id=?',matching:'SELECT goal,availability FROM practice_partner_profiles WHERE user_id=?',
    submittedFeedback:'SELECT id,clarity,structure,delivery,strength,improvement,feedback_at FROM rehearsal_reviews WHERE reviewer_id=? AND feedback_at IS NOT NULL',reports:'SELECT id,reason,status FROM review_reports WHERE reporter_id=?'};
  const profile=await get('SELECT id,email,role,name,college,bio,linkedin,created_at FROM users WHERE id=?',uid);
  const data=Object.fromEntries(await Promise.all(Object.entries(queries).map(async([key,sql])=>[key,await all(sql,uid)])));
  res.attachment('interactup-account.json').json({version:1,exportedAt:new Date().toISOString(),profile,...data});
});
router.post('/account-tools/delete',rateLimit(5,60000),async(req,res)=>{
  if(req.user.role==='admin')return reply(res,'Administrator accounts must be transferred or demoted before self-deletion.');
  if(req.body.confirm!=='DELETE'||typeof req.body.password!=='string'||!verifyPassword(req.body.password,req.user.password_hash))return reply(res,'Enter your current password and type DELETE to confirm.');
  const uid=req.user.id;
  const result=await run(`DELETE FROM users WHERE id=? AND role='member' AND password_hash=?`,uid,req.user.password_hash);
  if(!result.changes)return reply(res,'Your account changed. Reopen settings and try again.');
  res.clearCookie('iu_session',{path:'/',httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production'});
  reply(res,'Your account was deleted. You can remove browser-local practice data from your browser settings.','/');
});
module.exports=router;
