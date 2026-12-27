const fs = require('node:fs');
const path = require('node:path');
const { AsyncLocalStorage } = require('node:async_hooks');
const schema = fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8');
const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const context = new AsyncLocalStorage();
const DB_PATH = process.env.DB_PATH || (process.env.NETLIFY ? '/tmp/interactup.db' : path.join(__dirname,'../data/interactup.db'));
let pool, sqlite;

async function initialize(seed){
  if(url){
    const { Pool, types } = require('pg');
    types.setTypeParser(20, Number);
    pool ||= new Pool({connectionString:url,max:3,connectionTimeoutMillis:8000});
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(571024)');
      await client.query(schema.replaceAll('INTEGER PRIMARY KEY AUTOINCREMENT','SERIAL PRIMARY KEY').replaceAll("datetime('now')",'CURRENT_TIMESTAMP::text'));
      await client.query(`CREATE OR REPLACE FUNCTION interactup_delete_member_data() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN DELETE FROM booth_sessions WHERE user_id=OLD.id;
        DELETE FROM audit_log WHERE actor_id=OLD.id;
        UPDATE points_ledger SET created_by=NULL WHERE created_by=OLD.id;
        RETURN OLD; END; $$;
        CREATE OR REPLACE TRIGGER interactup_delete_member_data BEFORE DELETE ON users FOR EACH ROW EXECUTE FUNCTION interactup_delete_member_data();`);
      await context.run(client,seed);
      await client.query('COMMIT');
    } catch(err){ await client.query('ROLLBACK'); throw err; }
    finally { client.release(); }
  } else {
    if(process.env.VERCEL) throw new Error('Hosted database configuration is missing');
    if(!sqlite){
      const { DatabaseSync } = require('node:sqlite');
      fs.mkdirSync(path.dirname(DB_PATH),{recursive:true});
      sqlite = new DatabaseSync(DB_PATH);
      sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
      sqlite.exec(schema);
      sqlite.exec(`CREATE TRIGGER IF NOT EXISTS interactup_delete_member_data BEFORE DELETE ON users BEGIN
        DELETE FROM booth_sessions WHERE user_id=OLD.id;
        DELETE FROM audit_log WHERE actor_id=OLD.id;
        UPDATE points_ledger SET created_by=NULL WHERE created_by=OLD.id;
      END;`);
    }
    await seed();
  }
}

function prepare(sql){
  async function call(method,args){
    if(!pool) return sqlite.prepare(sql)[method](...args);
    let index=0;
    const ignore = /^INSERT OR IGNORE /i.test(sql);
    let text = sql.replace(/^INSERT OR IGNORE /i,'INSERT ')
      .replace("datetime('now','+7 days')","(CURRENT_TIMESTAMP + INTERVAL '7 days')::text")
      .replace('s.expires_at > datetime(\'now\')','s.expires_at::timestamptz > CURRENT_TIMESTAMP')
      .replace(/\?/g,()=>`$${++index}`);
    if(ignore) text+=' ON CONFLICT DO NOTHING';
    if(/^INSERT INTO users\b/i.test(text)) text+=' RETURNING id';
    const {rows,rowCount}=await (context.getStore()||pool).query(text,args);
    if(method==='get') return rows[0];
    if(method==='all') return rows;
    return {changes:rowCount,lastInsertRowid:rows[0]?.id};
  }
  return {get:(...args)=>call('get',args),all:(...args)=>call('all',args),run:(...args)=>call('run',args)};
}

async function audit(actorId,action,details=''){
  await prepare('INSERT INTO audit_log(actor_id,action,details) VALUES(?,?,?)').run(actorId||null,action,String(details).slice(0,500));
}
module.exports={db:{prepare,initialize},audit,DB_PATH};
