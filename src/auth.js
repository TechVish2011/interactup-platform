const crypto = require('crypto');
const { db, audit } = require('./db');

function hashPassword(pw){
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return salt + ':' + hash;
}
function verifyPassword(pw, stored){
  try{
    const [salt, hash] = stored.split(':');
    const calc = crypto.scryptSync(pw, salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(hash,'hex'), Buffer.from(calc,'hex'));
  }catch(e){ return false; }
}
async function createSession(userId){
  const token = crypto.randomBytes(32).toString('hex');
  (await audit(userId,'session.create',''));
  (await db.prepare('INSERT INTO sessions(id,user_id,expires_at) VALUES(?,?,datetime(\'now\',\'+7 days\'))').run(token,userId));
  return token;
}
async function destroySession(token){ if(token) (await db.prepare('DELETE FROM sessions WHERE id=?').run(token)); }
async function userForToken(token){
  if(!token) return null;
  const row = (await db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.id=? AND s.expires_at > datetime('now')`).get(token));
  return row || null;
}
function csrfTokenFor(req){
  // Double-submit tied to a random csrf cookie issued by middleware
  if(!req.csrfToken){
    req.csrfToken = crypto.randomBytes(24).toString('hex');
  }
  return req.csrfToken;
}
function validCsrf(req){
  const sent = (req.body && req.body._csrf) || req.get('x-csrf-token');
  return sent && req.cookies && sent === req.cookies.iu_csrf;
}
module.exports = { hashPassword, verifyPassword, createSession, destroySession, userForToken, csrfTokenFor, validCsrf };
