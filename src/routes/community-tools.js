const router=require('../async-router')();
const {db}=require('../db');
const {clean,flash,requireAuth,requireAdmin,rateLimit}=require('../middleware');
const path='/chapters';
const statuses=['Submitted','Reviewing','Approved','Declined'];
const get=(sql,...args)=>db.prepare(sql).get(...args);
const all=(sql,...args)=>db.prepare(sql).all(...args);
const run=(sql,...args)=>db.prepare(sql).run(...args);
function id(v){return /^[1-9]\d{0,9}$/.test(String(v||''))&&Number(v)<=2147483647?Number(v):null;}
function reply(res,msg,to=path){flash(res,msg);res.redirect(to);}
function missing(res){return res.status(404).render('error',{title:'Not found',message:'This item is unavailable.',status:404});}
function uncached(_req,res,next){res.set('Cache-Control','private, no-store');next();}

router.get(path,uncached,async(req,res)=>{
  const query=clean(req.query.campus,120), uid=req.user?.id||0;
  const chapters=await all(`SELECT c.*,u.name organizer FROM chapters c LEFT JOIN users u ON u.id=c.organizer_id ORDER BY c.campus`);
  const events=await all(`SELECT e.*,c.campus,(SELECT COUNT(*) FROM chapter_rsvps WHERE event_id=e.id) taken,
    (SELECT COUNT(*) FROM chapter_rsvps WHERE event_id=e.id AND user_id=?) joined FROM chapter_events e
    JOIN chapters c ON c.id=e.chapter_id WHERE e.starts_at>? ORDER BY e.starts_at LIMIT 100`,uid,new Date().toISOString());
  const applications=uid?await all('SELECT * FROM chapter_applications WHERE user_id=? ORDER BY id DESC',uid):[];
  res.render('chapters',{title:'Campus Chapters',chapters:chapters.filter(c=>`${c.campus} ${c.city}`.toLowerCase().includes(query.toLowerCase())),events,applications,query,organizer:chapters.some(c=>c.organizer_id===uid)});
});
router.post(path+'/apply',requireAuth,rateLimit(8,60000),async(req,res)=>{
  const campus=clean(req.body.campus,120),city=clean(req.body.city,80),proposal=clean(req.body.proposal,1800);
  if(campus.length<3||city.length<2||proposal.length<20)return reply(res,'Enter your campus, city, and a proposal of at least 20 characters.');
  const result=await run(`INSERT INTO chapter_applications(user_id,campus,city,proposal) VALUES(?,?,?,?) ON CONFLICT(user_id,campus) DO NOTHING`,req.user.id,campus,city,proposal);
  reply(res,result.changes?'Chapter application submitted. Track it below.':'You already submitted an application for this campus.');
});
router.get(path+'/organizer',requireAuth,uncached,async(req,res)=>{
  const admin=req.user.role==='admin',uid=req.user.id;
  const chapters=admin?await all('SELECT * FROM chapters ORDER BY campus'):await all('SELECT * FROM chapters WHERE organizer_id=? ORDER BY campus',uid);
  if(!admin&&!chapters.length)return missing(res);
  const events=admin?await all(`SELECT e.*,c.campus,(SELECT COUNT(*) FROM chapter_rsvps WHERE event_id=e.id) taken FROM chapter_events e JOIN chapters c ON c.id=e.chapter_id ORDER BY e.starts_at DESC LIMIT 100`):await all(`SELECT e.*,c.campus,(SELECT COUNT(*) FROM chapter_rsvps WHERE event_id=e.id) taken FROM chapter_events e JOIN chapters c ON c.id=e.chapter_id WHERE c.organizer_id=? ORDER BY e.starts_at DESC LIMIT 100`,uid);
  const applications=admin?await all(`SELECT a.*,u.name FROM chapter_applications a JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 100`):[];
  const reports=admin?await all(`SELECT p.*,u.name,r.strength,r.improvement FROM review_reports p JOIN users u ON u.id=p.reporter_id JOIN rehearsal_reviews r ON r.id=p.review_id ORDER BY p.id DESC LIMIT 100`):[];
  res.render('chapter-organizer',{title:'Chapter Organizer',admin,chapters,events,applications,reports,statuses});
});
router.post(path+'/organizer/application/:id',requireAdmin,async(req,res)=>{
  const status=clean(req.body.status,30), appId=id(req.params.id);
  if(!appId||!statuses.includes(status))return missing(res);
  const application=await get('SELECT * FROM chapter_applications WHERE id=?',appId);
  if(!application)return missing(res);
  if(status==='Approved'){
    const chapter=await get('SELECT organizer_id FROM chapters WHERE campus=?',application.campus);
    if(chapter && chapter.organizer_id!==application.user_id)return reply(res,'That campus already has a chapter. Review the duplicate application first.',path+'/organizer');
    await run(`INSERT INTO chapters(campus,city,description,organizer_id) VALUES(?,?,?,?) ON CONFLICT(campus) DO NOTHING`,application.campus,application.city,'Connect with this campus chapter through its upcoming events.',application.user_id);
    const assigned=await get('SELECT organizer_id FROM chapters WHERE campus=?',application.campus);
    if(assigned?.organizer_id!==application.user_id)return reply(res,'That campus already has an organizer.',path+'/organizer');
  }
  await run(`UPDATE chapter_applications SET status=? WHERE id=? AND status<>'Approved'`,status,appId);
  reply(res,'Application reviewed.',path+'/organizer');
});
router.post(path+'/organizer/event',requireAuth,async(req,res)=>{
  const chapter=id(req.body.chapter), capacity=Number(req.body.capacity), duration=Number(req.body.duration);
  const title=clean(req.body.title,120), location=clean(req.body.location,160), local=clean(req.body.start,32);
  const timestamp=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)?Date.parse(local+'+05:30'):NaN;
  if(!chapter||title.length<3||!location||!(timestamp>Date.now())||!Number.isInteger(capacity)||capacity<1||capacity>500||!Number.isInteger(duration)||duration<5||duration>480)return reply(res,'Enter a future start time (IST), location, duration and capacity.',path+'/organizer');
  const result=await run(`INSERT INTO chapter_events(chapter_id,title,starts_at,duration,location,capacity)
    SELECT id,?,?,?,?,? FROM chapters WHERE id=? AND (organizer_id=? OR ?='admin')`,title,new Date(timestamp).toISOString(),duration,location,capacity,chapter,req.user.id,req.user.role);
  if(!result.changes)return missing(res);
  reply(res,'Event published.',path+'/organizer');
});
router.post(path+'/events/:id/rsvp',requireAuth,async(req,res)=>{
  const event=id(req.params.id),uid=req.user.id;
  if(!event)return missing(res);
  const now=new Date().toISOString();
  for(let attempt=0;attempt<8;attempt++){
    const held=await get('SELECT seat FROM chapter_rsvps WHERE event_id=? AND user_id=?',event,uid);
    if(held)return reply(res,'You already have a seat.');
    const next=await get(`WITH RECURSIVE seats(n) AS (
      SELECT 1 UNION ALL SELECT n+1 FROM seats WHERE n<(SELECT capacity FROM chapter_events WHERE id=?)
    ) SELECT MIN(n) seat FROM seats WHERE EXISTS (SELECT 1 FROM chapter_events WHERE id=? AND starts_at>?)
      AND NOT EXISTS (SELECT 1 FROM chapter_rsvps WHERE event_id=? AND seat=n)`,event,event,now,event);
    if(!next?.seat)return reply(res,'This event is full or has already started.');
    const result=await run(`INSERT INTO chapter_rsvps(event_id,user_id,seat) SELECT id,?,? FROM chapter_events WHERE id=? AND starts_at>? AND capacity>=? ON CONFLICT DO NOTHING`,uid,next.seat,event,now,next.seat);
    if(result.changes)return reply(res,'Your seat is reserved.');
  }
  reply(res,'Seats are being reserved quickly. Please try again.');
});
router.post(path+'/events/:id/cancel',requireAuth,async(req,res)=>{
  const event=id(req.params.id);if(!event)return missing(res);
  await run('DELETE FROM chapter_rsvps WHERE event_id=? AND user_id=?',event,req.user.id);
  reply(res,'Reservation cancelled.');
});
function calendarLine(s){return String(s).replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/([;,])/g,'\\$1');}
function calendarDate(date){return date.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');}
router.get(path+'/events/:id/calendar',async(req,res)=>{
  const eventId=id(req.params.id);if(!eventId)return missing(res);
  const event=await get(`SELECT e.*,c.campus FROM chapter_events e JOIN chapters c ON c.id=e.chapter_id WHERE e.id=?`,eventId);
  if(!event)return missing(res);
  const start=new Date(event.starts_at),end=new Date(start.getTime()+event.duration*60000);
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//InteractUp//Campus Chapters//EN','BEGIN:VEVENT',`UID:chapter-event-${event.id}@interactup.in`,`DTSTAMP:${calendarDate(new Date())}`,`DTSTART:${calendarDate(start)}`,`DTEND:${calendarDate(end)}`,`SUMMARY:${calendarLine(event.title)}`,`LOCATION:${calendarLine(event.location)}`,`DESCRIPTION:${calendarLine(event.campus)}`,'END:VEVENT','END:VCALENDAR',''];
  res.attachment(`interactup-event-${event.id}.ics`).type('text/calendar').send(lines.join('\r\n'));
});
router.post('/practice-partners/review/:id/report',requireAuth,rateLimit(8,60000),async(req,res)=>{
  const rid=id(req.params.id),reason=clean(req.body.reason,600);
  if(!rid||reason.length<10)return reply(res,'Describe the concern in at least 10 characters.','/practice-partners');
  const result=await run(`INSERT INTO review_reports(review_id,reporter_id,reason)
    SELECT id,?,? FROM rehearsal_reviews WHERE id=? AND status='accepted' AND (owner_id=? OR reviewer_id=?)
    ON CONFLICT(review_id,reporter_id) DO NOTHING`,req.user.id,reason,rid,req.user.id,req.user.id);
  reply(res,result.changes?'Report sent to moderators.':'This review is unavailable or already reported.','/practice-partners');
});
router.post(path+'/organizer/report/:id',requireAdmin,async(req,res)=>{
  const report=id(req.params.id),action=clean(req.body.action,20);
  if(!report||!['dismiss','revoke'].includes(action))return missing(res);
  if(action==='revoke')await run(`UPDATE rehearsal_reviews SET status='revoked' WHERE id=(SELECT review_id FROM review_reports WHERE id=? AND status='Open')`,report);
  await run(`UPDATE review_reports SET status=? WHERE id=? AND status='Open'`,action==='revoke'?'Access revoked':'Dismissed',report);
  reply(res,'Report reviewed.',path+'/organizer');
});
module.exports=router;
