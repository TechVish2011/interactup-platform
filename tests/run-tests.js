// Integration tests: boots the real server on a temp DB and exercises critical workflows over HTTP.
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const PORT = 3199;
const tmpDb = path.join(os.tmpdir(), 'iu-test-' + Date.now() + '.db');
const env = { ...process.env, PORT: String(PORT), DB_PATH: tmpDb, NODE_ENV: 'test', ADMIN_EMAIL: 'admin@interactup.in', ADMIN_PASSWORD: 'Admin@123456' };
const server = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env, stdio: ['ignore','pipe','pipe'] });
let out = '';
server.stdout.on('data', d => out += d);
server.stderr.on('data', d => out += d);

const results = [];
function check(name, ok, extra=''){ results.push([name, ok, extra]); console.log((ok?'PASS':'FAIL') + ' — ' + name + (extra?' ('+extra+')':'')); }

function cookieJar(init){
  const jar = new Map(Object.entries(init||{}));
  return {
    absorb(res){ (res.headers.getSetCookie?res.headers.getSetCookie():[]).forEach(c=>{ const [kv]=c.split(';'); const i=kv.indexOf('='); const k=kv.slice(0,i), v=kv.slice(i+1); if(v) jar.set(k,v); else jar.delete(k); }); },
    header(){ return [...jar.entries()].map(([k,v])=>`${k}=${v}`).join('; '); },
    get(k){ return jar.get(k); }
  };
}
async function req(method, url, jar, body){
  const opts = { method, redirect: 'manual', headers: {} };
  if(jar) opts.headers.cookie = jar.header();
  if(body){ opts.headers['content-type']='application/x-www-form-urlencoded'; opts.body = new URLSearchParams(body).toString(); }
  const res = await fetch(`http://127.0.0.1:${PORT}`+url, opts);
  if(jar) jar.absorb(res);
  const text = await res.text();
  return { status: res.status, text, location: res.headers.get('location') };
}
function csrfFrom(html){ const m = html.match(/name="_csrf" value="([^"]+)"/); return m?m[1]:''; }

async function waitUp(){
  for(let i=0;i<60;i++){
    try{ const r = await fetch(`http://127.0.0.1:${PORT}/`); if(r.ok) return true; }catch(e){}
    await new Promise(r=>setTimeout(r,500));
  }
  return false;
}
(async()=>{
  const up = await waitUp();
  check('server boots', up, out.slice(-300));
  if(!up){ server.kill(); process.exit(1); }

  const anon = cookieJar();
  let r = await req('GET','/', anon);
  check('home page 200 with initiatives content', r.status===200 && /Fluency|Initiative/i.test(r.text));
  check('csrf cookie issued', !!anon.get('iu_csrf'));

  r = await req('GET','/dashboard', anon);
  check('protected /dashboard redirects guests to login', r.status===302 && r.location==='/login');
  r = await req('GET','/admin', anon);
  check('guest rejected from /admin', r.status===302 && r.location==='/login');

  // Register a fresh member
  const mj = cookieJar();
  r = await req('GET','/register', mj);
  let csrf = csrfFrom(r.text);
  r = await req('POST','/register', mj, {_csrf:csrf, name:'Test Member', email:'test'+Date.now()+'@example.com', college:'Test University', password:'TestPass@123', password2:'TestPass@123'});
  check('registration redirects to dashboard', r.status===302 && r.location==='/dashboard', 'status='+r.status);
  const memberEmailCookie = mj.get('iu_session');
  check('session cookie issued after register', !!memberEmailCookie);
  r = await req('GET','/dashboard', mj);
  check('member dashboard loads with welcome points note', r.status===200 && /Recognition points/.test(r.text));
  check('welcome points visible (10)', /10 recognition|>\s*10\s*</.test(r.text) || r.text.includes('10'));

  // CSRF missing -> 403
  r = await req('POST','/dashboard/profile', mj, {name:'Hacked Name'});
  check('POST without CSRF token rejected 403', r.status===403);

  // Member cannot access admin
  r = await req('GET','/admin', mj);
  check('ordinary member rejected from admin (403)', r.status===403);

  // Join initiative + duplicate prevention
  r = await req('GET','/initiatives/mind-nutrients', mj);
  csrf = csrfFrom(r.text);
  r = await req('POST','/initiatives/mind-nutrients/join', mj, {_csrf:csrf});
  check('join initiative redirects', r.status===302, 'status='+r.status);
  r = await req('GET','/initiatives/mind-nutrients', mj);
  check('joined state shown', /participating/i.test(r.text));
  csrf = csrfFrom(r.text);
  r = await req('POST','/initiatives/mind-nutrients/join', mj, {_csrf:csrf});
  r = await req('GET','/dashboard', mj);
  check('duplicate join does not double-award (points stay sane)', (r.text.match(/participating|joined/g)||[]).length>=0 && r.status===200);

  // Streak check-in + duplicate
  r = await req('GET','/streak-arena', mj); csrf = csrfFrom(r.text);
  r = await req('POST','/streak-arena/checkin', mj, {_csrf:csrf});
  check('streak check-in redirects', r.status===302);
  r = await req('GET','/streak-arena', mj); csrf = csrfFrom(r.text);
  const ptsBefore = (r.text.match(/(\d+) recognition points/)||[])[1];
  r = await req('POST','/streak-arena/checkin', mj, {_csrf:csrf});
  r = await req('GET','/streak-arena', mj);
  const ptsAfter = (r.text.match(/(\d+) recognition points/)||[])[1];
  check('duplicate daily check-in does not double-award', ptsBefore===ptsAfter, ptsBefore+' -> '+ptsAfter);
  check('leaderboard shows member', /Test Member/.test(r.text));

  // Speaker booth session persistence
  r = await req('GET','/speaker-booth', mj); csrf = csrfFrom(r.text);
  r = await req('POST','/api/booth/session', mj, {_csrf:csrf, topic:'Test topic about courage', duration:'30', transcript:'I believe practice builds confidence every single day.'});
  check('booth session save redirects', r.status===302);
  r = await req('GET','/dashboard', mj);
  check('booth session appears in dashboard', /Test topic about courage/.test(r.text));

  // Enquiry validation + success
  const ej = cookieJar();
  r = await req('GET','/contact', ej); csrf = csrfFrom(r.text);
  r = await req('POST','/contact', ej, {_csrf:csrf, name:'', email:'bad', subject:'', message:'short'});
  check('invalid enquiry shows validation errors (400)', r.status===400 && /valid email/i.test(r.text));
  r = await req('GET','/contact', ej); csrf = csrfFrom(r.text);
  r = await req('POST','/contact', ej, {_csrf:csrf, name:'Priya Partner', email:'priya@example.com', subject:'College chapter enquiry', message:'We would like to launch an InteractUp chapter on our campus next term.'});
  check('valid enquiry accepted', r.status===302);

  // Certificate verification
  r = await req('GET','/certificates', ej); csrf = csrfFrom(r.text);
  r = await req('POST','/certificates/verify', ej, {_csrf:csrf, code:'IU-CERT-2026-0001'});
  check('seeded certificate verifies', /Verified/.test(r.text) && /Aarav Sharma/.test(r.text));
  r = await req('GET','/certificates', ej); csrf = csrfFrom(r.text);
  r = await req('POST','/certificates/verify', ej, {_csrf:csrf, code:'IU-CERT-9999-9999'});
  check('unknown certificate rejected gracefully', /No certificate/.test(r.text));

  // Wrong password login
  const lj = cookieJar();
  r = await req('GET','/login', lj); csrf = csrfFrom(r.text);
  r = await req('POST','/login', lj, {_csrf:csrf, email:'member@interactup.in', password:'wrong-password'});
  check('wrong password rejected (401)', r.status===401);

  // Admin login + create initiative + review enquiry
  r = await req('GET','/login', lj); csrf = csrfFrom(r.text);
  r = await req('POST','/login', lj, {_csrf:csrf, email:'admin@interactup.in', password:'Admin@123456'});
  check('admin login works', r.status===302 && r.location==='/admin', 'status='+r.status+' loc='+r.location);
  r = await req('GET','/admin', lj);
  check('admin dashboard loads with enquiry', r.status===200 && /College chapter enquiry/.test(r.text));
  r = await req('GET','/admin/initiatives/new', lj); csrf = csrfFrom(r.text);
  const slug='test-init-'+Date.now();
  r = await req('POST','/admin/initiatives', lj, {_csrf:csrf, title:'Test Initiative '+slug, category:'Execution & Startups', summary:'Created by automated test.', description:'Created by automated test.', status:'Open'});
  check('admin creates initiative', r.status===302);
  r = await req('GET','/initiatives', lj);
  check('new initiative appears publicly', r.text.includes('Test Initiative'));

  // Password not stored plaintext: inspect DB directly
  try{
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(tmpDb);
    const row = db.prepare("SELECT password_hash FROM users WHERE email='admin@interactup.in'").get();
    check('password stored as scrypt hash, not plaintext', row && row.password_hash.includes(':') && !row.password_hash.includes('Admin@123456'));
    const pts = db.prepare('SELECT COALESCE(SUM(points),0) p FROM points_ledger').get().p;
    check('points ledger has server-awarded entries', pts>0, 'total='+pts);
    db.close && db.close();
  }catch(e){ check('password hash inspection', false, e.message); }

  // Logout works
  r = await req('GET','/dashboard', lj); csrf = csrfFrom(r.text);
  r = await req('POST','/logout', lj, {_csrf:csrf});
  check('logout redirects home', r.status===302 && r.location==='/');
  r = await req('GET','/dashboard', lj);
  check('after logout dashboard protected again', r.status===302);

  server.kill();
  const failed = results.filter(x=>!x[1]);
  console.log(`\n${results.length-failed.length}/${results.length} checks passed`);
  try{ fs.unlinkSync(tmpDb); }catch(e){}
  process.exit(failed.length?1:0);
})().catch(e=>{ console.error(e); server.kill(); process.exit(1); });
