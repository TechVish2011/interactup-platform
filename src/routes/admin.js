const router = require('../async-router')();
const { db, audit } = require('../db');
const { requireAdmin, clean, flash, slugify } = require('../middleware');
router.use(requireAdmin);

const TABLES = {
  initiatives: { label:'Initiatives', fields:['title','category','summary','description','status'] },
  projects: { label:'Projects', fields:['title','category','city','summary','description','status','owner'] },
  experiences: { label:'Experiences', fields:['title','type','summary','body','author'] },
  announcements: { label:'Announcements', fields:['title','body','tag'] },
};

router.get('/admin',async (req,res)=>{
  const stats={
    users:(await db.prepare('SELECT COUNT(*) c FROM users').get()).c,
    initiatives:(await db.prepare('SELECT COUNT(*) c FROM initiatives').get()).c,
    projects:(await db.prepare('SELECT COUNT(*) c FROM projects').get()).c,
    enquiries:(await db.prepare('SELECT COUNT(*) c FROM enquiries WHERE status=\'Open\'').get()).c,
    participations:(await db.prepare('SELECT COUNT(*) c FROM participations').get()).c,
    booth:(await db.prepare('SELECT COUNT(*) c FROM booth_sessions').get()).c,
    streaks:(await db.prepare('SELECT COUNT(*) c FROM streaks').get()).c,
  };
  res.render('admin/dashboard',{title:'Admin Dashboard',stats,
    enquiries:(await db.prepare('SELECT * FROM enquiries ORDER BY id DESC LIMIT 20').all()),
    users:(await db.prepare(`SELECT u.*,COALESCE((SELECT SUM(points) FROM points_ledger WHERE user_id=u.id),0) pts FROM users u ORDER BY u.id DESC LIMIT 50`).all()),
    ledger:(await db.prepare('SELECT pl.*,u.name FROM points_ledger pl JOIN users u ON u.id=pl.user_id ORDER BY pl.id DESC LIMIT 20').all()),
    audit:(await db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT 20').all()),
    counts:{
      initiatives:(await db.prepare('SELECT * FROM initiatives ORDER BY id DESC').all()),
      projects:(await db.prepare('SELECT * FROM projects ORDER BY id DESC').all()),
      experiences:(await db.prepare('SELECT * FROM experiences ORDER BY id DESC').all()),
      announcements:(await db.prepare('SELECT * FROM announcements ORDER BY id DESC').all()),
    }});
});
router.get('/admin/:table/new',(req,res)=>{
  const cfg=TABLES[req.params.table];
  if(!cfg) return res.status(404).render('error',{title:'Not found',message:'Unknown admin section.',status:404});
  res.render('admin/form',{title:'New '+cfg.label,table:req.params.table,cfg,item:{}});
});
router.post('/admin/:table',async (req,res)=>{
  const cfg=TABLES[req.params.table];
  if(!cfg) return res.status(404).render('error',{title:'Not found',message:'Unknown admin section.',status:404});
  const vals=cfg.fields.map(f=>clean(req.body[f],3000));
  const title=clean(req.body.title,200);
  if(title.length<2){ flash(res,'Title is required.'); return res.redirect('/admin/'+req.params.table+'/new'); }
  if(req.params.table==='announcements'){
    (await db.prepare('INSERT INTO announcements(title,body,tag) VALUES(?,?,?)').run(title,clean(req.body.body,3000),clean(req.body.tag,80)||'Update'));
  } else if(req.params.table==='initiatives'){
    (await db.prepare('INSERT INTO initiatives(slug,title,category,summary,description,status) VALUES(?,?,?,?,?,?)')
      .run(slugify(title),title,clean(req.body.category,120)||'Community',clean(req.body.summary,3000),clean(req.body.description,5000),clean(req.body.status,60)||'Open'));
  } else if(req.params.table==='projects'){
    (await db.prepare('INSERT INTO projects(slug,title,category,city,summary,description,status,owner) VALUES(?,?,?,?,?,?,?,?)')
      .run(slugify(title),title,clean(req.body.category,120)||'Live Project',clean(req.body.city,120),clean(req.body.summary,3000),clean(req.body.description,5000),clean(req.body.status,60)||'Active',clean(req.body.owner,120)||'InteractUp'));
  } else if(req.params.table==='experiences'){
    (await db.prepare('INSERT INTO experiences(slug,title,type,summary,body,author) VALUES(?,?,?,?,?,?)')
      .run(slugify(title),title,clean(req.body.type,120)||'Story',clean(req.body.summary,3000),clean(req.body.body,5000),clean(req.body.author,120)));
  }
  (await audit(req.user.id,'admin.create',req.params.table+':'+title));
  flash(res,cfg.label.slice(0,-1)+' created and published.');
  res.redirect('/admin');
});
router.post('/admin/:table/:id/delete',async (req,res)=>{
  const cfg=TABLES[req.params.table];
  if(!cfg) return res.status(404).render('error',{title:'Not found',message:'Unknown section.',status:404});
  (await db.prepare(`DELETE FROM ${req.params.table} WHERE id=?`).run(req.params.id));
  (await audit(req.user.id,'admin.delete',req.params.table+':'+req.params.id));
  flash(res,'Item deleted.');
  res.redirect('/admin');
});
router.post('/admin/enquiries/:id/status',async (req,res)=>{
  (await db.prepare('UPDATE enquiries SET status=? WHERE id=?').run(clean(req.body.status,40)||'Open',req.params.id));
  (await audit(req.user.id,'enquiry.status',req.params.id+'='+req.body.status));
  flash(res,'Enquiry updated.');
  res.redirect('/admin');
});
router.post('/admin/users/:id/role',async (req,res)=>{
  const role=req.body.role==='admin'?'admin':'member';
  if(Number(req.params.id)===req.user.id && role!=='admin'){ flash(res,'You cannot remove your own admin role.'); return res.redirect('/admin'); }
  (await db.prepare('UPDATE users SET role=? WHERE id=?').run(role,req.params.id));
  (await audit(req.user.id,'user.role',req.params.id+'='+role));
  flash(res,'User role updated.');
  res.redirect('/admin');
});
router.post('/admin/users/:id/points',async (req,res)=>{
  const pts=parseInt(req.body.points,10);
  const reason=clean(req.body.reason,500);
  if(!pts || pts===0 || reason.length<3){ flash(res,'Enter a non-zero point value and a reason of at least 3 characters.'); return res.redirect('/admin'); }
  if(Math.abs(pts)>1000){ flash(res,'Point adjustment exceeds the allowed limit (±1000).'); return res.redirect('/admin'); }
  (await db.prepare('INSERT INTO points_ledger(user_id,points,kind,reason,created_by) VALUES(?,?,?,?,?)').run(req.params.id,pts,pts>0?'award':'adjustment',reason,req.user.id));
  (await audit(req.user.id,'points.adjust',req.params.id+':'+pts+' '+reason));
  flash(res,'Recognition points recorded in the auditable ledger.');
  res.redirect('/admin');
});
router.post('/admin/tasks/:id/award',async (req,res)=>{
  const claim=(await db.prepare('SELECT tc.*,t.points FROM task_claims tc JOIN tasks t ON t.id=tc.task_id WHERE tc.id=? AND tc.status=\'Claimed\'').get(req.params.id));
  if(!claim){ flash(res,'Claim not found or already awarded.'); return res.redirect('/admin'); }
  (await db.prepare('UPDATE task_claims SET status=\'Awarded\' WHERE id=?').run(claim.id));
  (await db.prepare('INSERT INTO points_ledger(user_id,points,kind,reason,created_by) VALUES(?,?,?,?,?)').run(claim.user_id,claim.points,'task','Task awarded',req.user.id));
  (await audit(req.user.id,'task.award',String(claim.id)));
  flash(res,'Task points awarded.');
  res.redirect('/admin');
});
router.get('/admin/tasks',async (req,res)=>{
  res.render('admin/tasks',{title:'Admin Tasks',tasks:(await db.prepare('SELECT t.* FROM tasks t ORDER BY t.id DESC').all()),
    claims:(await db.prepare('SELECT tc.*,u.name,t.title,t.points FROM task_claims tc JOIN users u ON u.id=tc.user_id JOIN tasks t ON t.id=tc.task_id ORDER BY tc.id DESC').all())});
});
router.post('/admin/tasks',async (req,res)=>{
  const title=clean(req.body.title,200), desc=clean(req.body.description,2000), pts=Math.min(parseInt(req.body.points,10)||10,500);
  if(title.length<3){ flash(res,'Task title is required.'); return res.redirect('/admin/tasks'); }
  (await db.prepare('INSERT INTO tasks(title,description,points) VALUES(?,?,?)').run(title,desc,pts));
  (await audit(req.user.id,'task.create',title));
  flash(res,'Task published to member dashboards.');
  res.redirect('/admin/tasks');
});
module.exports = router;
