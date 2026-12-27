const { db, audit } = require('./db');
const { hashPassword } = require('./auth');

async function seed(){
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@interactup.in';
  const adminPw = process.env.ADMIN_PASSWORD || (process.env.VERCEL ? null : 'Admin@123456');
  let admin = (await db.prepare('SELECT id FROM users WHERE email=?').get(adminEmail));
  if(!admin && adminPw){
    const r = (await db.prepare('INSERT INTO users(email,password_hash,role,name,college) VALUES(?,?,?, ?,?)')
      .run(adminEmail, hashPassword(adminPw), 'admin', 'InteractUp Administrator', 'InteractUp HQ'));
    admin = { id: Number(r.lastInsertRowid) };
    console.log('Admin created:', adminEmail);
  }
  const demo = (await db.prepare('SELECT id FROM users WHERE email=?').get('member@interactup.in'));
  if(!demo && !process.env.VERCEL){
    (await db.prepare('INSERT INTO users(email,password_hash,role,name,college,bio) VALUES(?,?,?,?,?,?)')
      .run('member@interactup.in', hashPassword('Member@123456'), 'member', 'Aarav Sharma', 'Delhi University',
        'Engineering student building fluency, debating and live-project experience.'));
  }
  const initiatives = [
    ['fluency-weekend-sessions','Fluency & Weekend Sessions','Soft Skills & Stage','Weekly certified fluency batches, impromptu debates and JAM circles designed to eliminate stage fear — 100% free.'],
    ['mock-interviews-contests','Mock Interviews & Contests','Soft Skills & Stage','Mock interviews, national speaking competitions and peer learning across every academic stream.'],
    ['mind-nutrients','Mind Nutrients','Hard Skills & Careers','Invite-only peer sessions on financial valuations, AI updates, AI tools and practical business strategy.'],
    ['live-projects','Live Projects','Execution & Startups','Multi-city industry assignments — mystery audits, stock audits, fixed-asset audits and market research.'],
    ['inspiretalk','InspireTalk (Leadership)','Soft Skills & Stage','Exclusive speaker sessions where leaders, VPs and founders share candid execution playbooks.'],
    ['linkedin-personal-branding','LinkedIn Personal Branding','Hard Skills & Careers','Profile optimisation, organic reach growth, CV reviews and collaborative professional visibility.'],
    ['theatre-group','Theatre Group','Soft Skills & Stage','Stage acting, storytelling and scriptwriting collectives that build projection and presence.'],
    ['blueprint-syndicate','Blueprint Syndicate','Execution & Startups','Builders design business models, prototype concepts and test new ideas live.'],
    ['start-up-group','Start-Up Group','Execution & Startups','Funding expos, venture pathways, pitch arenas and business exposure for early-stage founders.'],
    ['connect-circle','Connect Circle','Wellness & Global','Warm, supportive peer circles where strangers become real friends.'],
    ['interactup-social','InteractUp Social','Wellness & Global','Grassroots social welfare drives across schools and local communities.'],
    ['interactup-international','InteractUp International','Wellness & Global','Monthly international youth conferences and cross-border exchanges.'],
    ['interactup-professionals','InteractUp Professionals','Hard Skills & Careers','Cross-industry networking meetups, referrals and career transitions for working professionals.'],
  ];
  const ins = db.prepare('INSERT OR IGNORE INTO initiatives(slug,title,category,summary,description) VALUES(?,?,?,?,?)');
  for(const i of initiatives) await ins.run(i[0],i[1],i[2],i[3],i[3]+' Open to students, professionals and founders across all disciplines. Registration is free; participation is recorded in your member dashboard.');

  const projects = [
    ['mystery-audit','Mystery Audit','Live Project','Pan-India','On-ground customer experience evaluations, branch service-quality checks and compliance reporting across Indian cities.'],
    ['fixed-asset-audit','Fixed Asset Audit','Live Project','Pan-India','Physical asset verification, tagging and location reconciliation for distributed branches.'],
    ['stock-audit','Stock Audit','Live Project','Pan-India','Warehouse and retail physical inventory verification by trained campus observers.'],
    ['pan-india-market-research','Pan-India Market & Youth Research','Research','Pan-India','Primary field surveys, retail checks and youth consumer insights.'],
    ['campus-activation','Campus Activation & Youth Awareness','Activation','45+ campuses','Campus outreach, product launches and brand-awareness drives.'],
    ['corporate-collaborations','Corporate Collaborations & Competitions','Partnership','Pan-India','Custom corporate collaborations, case leagues and managed national competitions.'],
  ];
  const pin = db.prepare('INSERT OR IGNORE INTO projects(slug,title,category,city,summary,description) VALUES(?,?,?,?,?,?)');
  for(const p of projects) await pin.run(p[0],p[1],p[2],p[3],p[4],p[4]);
  for(const [slug,skill,format] of [['mystery-audit','Auditing','On-site'],['fixed-asset-audit','Auditing','On-site'],['stock-audit','Auditing','On-site'],['pan-india-market-research','Research','On-site'],['campus-activation','Outreach','On-site'],['corporate-collaborations','Strategy','To be confirmed']]){
    await db.prepare(`INSERT INTO project_details(project_id,skill,commitment,format) SELECT id,?,'To be confirmed',? FROM projects WHERE slug=? ON CONFLICT DO NOTHING`).run(skill,format,slug);
  }

  const exps = [
    ['new-delhi-immersion','University Immersion — New Delhi Edition','Immersion','Institutional experiential learning with pedagogy, market sprints, mind games and cultural immersion hosted for partner campuses and student delegates.'],
    ['bangalore-connect-meetup','Connect Circle: Bangalore City Chapter Meetup','Meetup','Offline mixer for students and professionals — zero-ego referrals, CV diagnostics and real human support chapters.'],
    ['fluency-batches','Fluency Chapters: Mon/Wed Batches','Speaking','Intensive impromptu speaking and operations coaching batches strictly capped at 4 people to maximise diagnostics.'],
  ];
  const ein = db.prepare('INSERT OR IGNORE INTO experiences(slug,title,type,summary,body) VALUES(?,?,?,?,?)');
  for(const e of exps) await ein.run(e[0],e[1],e[2],e[3],e[3]);

  if((await db.prepare('SELECT COUNT(*) c FROM announcements').get()).c===0){
    (await db.prepare('INSERT INTO announcements(title,body,tag) VALUES(?,?,?)').run('Fluency Chapters: Mon/Wed slots open','Mrs. Shweta Shukla has opened remaining slots for intensive impromptu speaking batches, capped at 4 people.','Active Slots'));
    (await db.prepare('INSERT INTO announcements(title,body,tag) VALUES(?,?,?)').run('Connect Circle: Bangalore meetup announced','Offline Bangalore Chapter mixer next weekend — referrals, CV diagnostics and community building.','Community'));
    (await db.prepare('INSERT INTO announcements(title,body,tag) VALUES(?,?,?)').run('InteractUp crosses 5,000 confident builders','Together we have solved 400+ business casing outlines and helped 300+ students conquer stage anxiety.','Milestone'));
  }
  if((await db.prepare('SELECT COUNT(*) c FROM committee').get()).c===0){
    (await db.prepare('INSERT INTO committee(name,role,tenure,bio,initials) VALUES(?,?,?,?,?)').run('Aditya Govil','Founder','2026','Founder of InteractUp. Leads national strategy, partnerships and community governance.','AG'));
  }
  if((await db.prepare('SELECT COUNT(*) c FROM certificates').get()).c===0){
    (await db.prepare('INSERT INTO certificates(code,holder,org,event_name,issued) VALUES(?,?,?,?,?)').run('IU-CERT-2026-0001','Aarav Sharma','Delhi University','Central Event — Fluency Debate, 1st Place','2026-05-01'));
  }
  if((await db.prepare('SELECT COUNT(*) c FROM tasks').get()).c===0){
    (await db.prepare('INSERT INTO tasks(title,description,points) VALUES(?,?,?)').run('Complete a 30-second Speaker Booth session','Speak on your impromptu topic and submit a session. Points are awarded after admin review of your booth records.','15'));
    (await db.prepare('INSERT INTO tasks(title,description,points) VALUES(?,?,?)').run('Attend a weekend Fluency session','Join a weekly fluency batch and log participation.','25'));
  }
  console.log('Seed complete.');
}

module.exports = { seed };
