const crypto = require('crypto');
const { userForToken, validCsrf } = require('./auth');

function parseCookies(req,res,next){
  req.cookies = {};
  (req.headers.cookie||'').split(';').forEach(p=>{
    const [k,...v]=p.trim().split('=');
    if(k) req.cookies[k]=decodeURIComponent(v.join('=')||'');
  });
  next();
}
function securityHeaders(req,res,next){
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','SAMEORIGIN');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; img-src 'self' data:; media-src 'self' blob:");
  if(process.env.NODE_ENV==='production' && req.secure) res.setHeader('Strict-Transport-Security','max-age=31536000');
  next();
}
async function attachUser(req,res,next){
  req.user = (await userForToken(req.cookies.iu_session));
  if(!req.cookies.iu_csrf){
    const t = crypto.randomBytes(24).toString('hex');
    const secure = process.env.NODE_ENV==='production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', [`iu_csrf=${t}; Path=/; HttpOnly; SameSite=Lax${secure}`]);
    req.cookies.iu_csrf = t;
  }
  req.csrfToken = req.cookies.iu_csrf;
  res.locals.user = req.user;
  res.locals.path = req.path || '/';
  res.locals.csrfToken = req.csrfToken;
  res.locals.fmtDate = fmtDate;
  res.locals.flash = req.cookies.iu_flash ? decodeURIComponent(req.cookies.iu_flash) : '';
  if(res.locals.flash) res.setHeader('Set-Cookie', (res.getHeader('Set-Cookie')||[]).concat('iu_flash=; Path=/; Max-Age=0'));
  next();
}
function flash(res,msg){
  const prev = res.getHeader('Set-Cookie');
  const arr = prev ? [].concat(prev) : [];
  arr.push(`iu_flash=${encodeURIComponent(msg)}; Path=/; HttpOnly; SameSite=Lax`);
  res.setHeader('Set-Cookie', arr);
}
function csrfProtect(req,res,next){
  if(['GET','HEAD','OPTIONS'].includes(req.method)) return next();
  if(!validCsrf(req)) return res.status(403).render('error',{title:'Security check failed',message:'Your form session expired. Please reload the page and try again.',status:403});
  next();
}
function requireAuth(req,res,next){
  if(!req.user){ flash(res,'Please sign in to continue.'); return res.redirect('/login'); }
  next();
}
function requireAdmin(req,res,next){
  if(!req.user){ flash(res,'Please sign in as administrator.'); return res.redirect('/login'); }
  if(req.user.role!=='admin') return res.status(403).render('error',{title:'Administrator access required',message:'This area is restricted. Your account does not have administrator permissions.',status:403});
  next();
}
// Simple in-memory rate limit for sensitive endpoints
const buckets = new Map();
function rateLimit(max=10, windowMs=60000){
  return (req,res,next)=>{
    const key = req.ip + ':' + req.path;
    const now = Date.now();
    const arr = (buckets.get(key)||[]).filter(t=>now-t<windowMs);
    arr.push(now); buckets.set(key,arr);
    if(arr.length>max) return res.status(429).render('error',{title:'Too many attempts',message:'Please wait a minute and try again.',status:429});
    next();
  };
}
function clean(str, max=2000){ return String(str||'').trim().slice(0,max); }
function slugify(s){ return String(s||'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || ('item-'+Date.now()); }
function fmtDate(val){
  if(!val) return '';
  const raw = String(val).trim();
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw) ? raw.replace(' ','T')+'Z' : raw;
  const d = new Date(iso);
  if(Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
}
module.exports = { parseCookies, securityHeaders, attachUser, flash, csrfProtect, requireAuth, requireAdmin, rateLimit, clean, slugify, fmtDate };
