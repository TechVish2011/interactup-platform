const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
// On Netlify/Lambda the project filesystem is read-only except /tmp — use it there.
// NOTE: /tmp is ephemeral (resets on cold start). For permanent production data, migrate to hosted Postgres (see README).
const DB_PATH = process.env.DB_PATH
  || (process.env.NETLIFY ? '/tmp/interactup.db' : path.join(__dirname, '..', 'data', 'interactup.db'));
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
db.exec(`
CREATE TABLE IF NOT EXISTS users(
 id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
 role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('member','admin')),
 name TEXT NOT NULL, college TEXT DEFAULT '', bio TEXT DEFAULT '', linkedin TEXT DEFAULT '',
 created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sessions(
 id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 created_at TEXT DEFAULT (datetime('now')), expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS initiatives(
 id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL,
 category TEXT NOT NULL DEFAULT 'Community', summary TEXT DEFAULT '', description TEXT DEFAULT '',
 status TEXT DEFAULT 'Open', published INTEGER DEFAULT 1, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS participations(
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
 initiative_id INTEGER REFERENCES initiatives(id) ON DELETE CASCADE, created_at TEXT DEFAULT (datetime('now')),
 UNIQUE(user_id, initiative_id));
CREATE TABLE IF NOT EXISTS projects(
 id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL,
 category TEXT DEFAULT 'Live Project', city TEXT DEFAULT '', summary TEXT DEFAULT '', description TEXT DEFAULT '',
 status TEXT DEFAULT 'Active', owner TEXT DEFAULT 'InteractUp', published INTEGER DEFAULT 1,
 created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS experiences(
 id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL,
 type TEXT DEFAULT 'Story', summary TEXT DEFAULT '', body TEXT DEFAULT '', author TEXT DEFAULT '',
 published INTEGER DEFAULT 1, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS enquiries(
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL, subject TEXT NOT NULL,
 message TEXT NOT NULL, status TEXT DEFAULT 'Open', created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS points_ledger(
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
 points INTEGER NOT NULL, kind TEXT DEFAULT 'award', reason TEXT DEFAULT '', created_by INTEGER,
 created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS achievements(
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL, code TEXT UNIQUE NOT NULL, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS streaks(
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
 day TEXT NOT NULL, points INTEGER DEFAULT 10, created_at TEXT DEFAULT (datetime('now')),
 UNIQUE(user_id, day));
CREATE TABLE IF NOT EXISTS booth_sessions(
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
 topic TEXT DEFAULT '', duration_sec INTEGER DEFAULT 0, transcript TEXT DEFAULT '', score INTEGER DEFAULT 0,
 created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS tasks(
 id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT DEFAULT '', points INTEGER DEFAULT 10,
 active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS task_claims(
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
 task_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE, status TEXT DEFAULT 'Claimed',
 created_at TEXT DEFAULT (datetime('now')), UNIQUE(user_id, task_id));
CREATE TABLE IF NOT EXISTS certificates(
 id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, holder TEXT NOT NULL,
 org TEXT DEFAULT '', event_name TEXT DEFAULT '', issued TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS announcements(
 id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, body TEXT DEFAULT '', tag TEXT DEFAULT 'Update',
 created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS committee(
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, role TEXT DEFAULT '', tenure TEXT DEFAULT '2026',
 bio TEXT DEFAULT '', initials TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS audit_log(
 id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id INTEGER, action TEXT NOT NULL, details TEXT DEFAULT '',
 created_at TEXT DEFAULT (datetime('now')));
`);
function audit(actorId, action, details=''){ try{ db.prepare('INSERT INTO audit_log(actor_id,action,details) VALUES(?,?,?)').run(actorId||null,action,String(details).slice(0,500)); }catch(e){} }
module.exports = { db, audit, DB_PATH };
