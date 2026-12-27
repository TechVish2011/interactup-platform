const crypto = require('crypto');
const { db } = require('./db');
const { hashPassword } = require('./auth');

async function seed(){
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@interactup.in';
  const adminPw = process.env.ADMIN_PASSWORD || (process.env.VERCEL ? null : 'Admin@123456');
  let admin = (await db.prepare('SELECT id FROM users WHERE email=?').get(adminEmail));
  if(!admin && adminPw){
    const r = (await db.prepare('INSERT INTO users(email,password_hash,role,name,college) VALUES(?,?,?,?,?)')
      .run(adminEmail, hashPassword(adminPw), 'admin', 'InteractUp Administrator', 'InteractUp HQ'));
    admin = { id: Number(r.lastInsertRowid) };
    console.log('Admin created:', adminEmail);
  }
  const demo = (await db.prepare('SELECT id FROM users WHERE email=?').get('member@interactup.in'));
  let demoId = demo ? demo.id : null;
  if(!demo && !process.env.VERCEL){
    const r = (await db.prepare('INSERT INTO users(email,password_hash,role,name,college,bio) VALUES(?,?,?,?,?,?)')
      .run('member@interactup.in', hashPassword('Member@123456'), 'member', 'Aarav Sharma', 'Delhi University',
        'Engineering undergraduate sharpening impromptu speaking, policy debate and on-ground consulting execution.'));
    demoId = Number(r.lastInsertRowid);
  }

  const showcaseMembers = [
    ['meera.nair@community.interactup.in','Meera Nair','IIT Madras','Final-year student leading weekend debate cohorts and structured case rehearsals.',165,12,'IU-CERT-2026-0002','National Debate League — Best Speaker'],
    ['rohan.kulkarni@community.interactup.in','Rohan Kulkarni','NMIMS Mumbai','Finance and strategy enthusiast mentoring peer mock interviews and Mind Nutrients circles.',135,9,'IU-CERT-2026-0003','Mind Nutrients — Valuation Sprint Fellow'],
    ['ananya.iyer@community.interactup.in','Ananya Iyer','St. Stephen’s College, Delhi','Campus chapter host running small-group fluency rooms and theatre projection workshops.',110,7,'IU-CERT-2026-0004','Fluency Chapters — Lead Facilitator'],
    ['kabir.mehta@community.interactup.in','Kabir Mehta','Christ University, Bengaluru','Founder-in-training testing product pitches in Blueprint Syndicate and pan-India field audits.',85,5,'IU-CERT-2026-0005','Live Projects — Mystery Audit Top Cohort'],
  ];
  const dayOffset = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0,10);
  for(const [email,name,college,bio,pts,streakCount,certCode,certTitle] of showcaseMembers){
    let row = await db.prepare('SELECT id FROM users WHERE email=?').get(email);
    if(!row){
      const lockedSecret = crypto.randomBytes(32).toString('hex');
      const r = await db.prepare('INSERT INTO users(email,password_hash,role,name,college,bio) VALUES(?,?,?,?,?,?)')
        .run(email, hashPassword(lockedSecret), 'member', name, college, bio);
      row = { id: Number(r.lastInsertRowid) };
    }
    const existingPts = (await db.prepare('SELECT COUNT(*) c FROM points_ledger WHERE user_id=?').get(row.id)).c;
    if(existingPts === 0){
      await db.prepare('INSERT INTO points_ledger(user_id,points,kind,reason) VALUES(?,?,?,?)').run(row.id, 10, 'welcome', 'Welcome points for joining InteractUp');
      await db.prepare('INSERT INTO points_ledger(user_id,points,kind,reason) VALUES(?,?,?,?)').run(row.id, pts - 10, 'award', 'Verified speaking sessions, chapter participation & streak milestones');
    }
    const existingStreaks = (await db.prepare('SELECT COUNT(*) c FROM streaks WHERE user_id=?').get(row.id)).c;
    if(existingStreaks === 0){
      for(let d = 1; d <= streakCount; d++){
        await db.prepare('INSERT OR IGNORE INTO streaks(user_id,day,points) VALUES(?,?,?)').run(row.id, dayOffset(d), 10);
      }
    }
    await db.prepare('INSERT OR IGNORE INTO achievements(user_id,title,code) VALUES(?,?,?)').run(row.id, certTitle, certCode);
    await db.prepare('INSERT OR IGNORE INTO certificates(code,holder,org,event_name,issued) VALUES(?,?,?,?,?)').run(certCode, name, college, certTitle, '2026-06-15');
  }
  if(demoId){
    const demoPts = (await db.prepare('SELECT COUNT(*) c FROM points_ledger WHERE user_id=?').get(demoId)).c;
    if(demoPts === 0){
      await db.prepare('INSERT INTO points_ledger(user_id,points,kind,reason) VALUES(?,?,?,?)').run(demoId, 10, 'welcome', 'Welcome points for joining InteractUp');
      await db.prepare('INSERT INTO points_ledger(user_id,points,kind,reason) VALUES(?,?,?,?)').run(demoId, 60, 'award', 'Fluency Debate 1st Place & weekend rehearsal milestones');
    }
    const demoStreaks = (await db.prepare('SELECT COUNT(*) c FROM streaks WHERE user_id=?').get(demoId)).c;
    if(demoStreaks === 0){
      for(let d = 1; d <= 4; d++){
        await db.prepare('INSERT OR IGNORE INTO streaks(user_id,day,points) VALUES(?,?,?)').run(demoId, dayOffset(d), 10);
      }
    }
    await db.prepare('INSERT OR IGNORE INTO achievements(user_id,title,code) VALUES(?,?,?)').run(demoId, 'Central Event — Fluency Debate, 1st Place', 'IU-CERT-2026-0001');
  }

  const initiatives = [
    ['fluency-weekend-sessions','Fluency & Weekend Sessions','Soft Skills & Stage',
      'Weekly certified fluency batches, impromptu debates and JAM circles designed to eliminate stage fear — 100% free.',
      'Small-group fluency cohorts run every weekend with live moderator diagnostics, 60-second impromptu rounds and structured peer feedback. Ideal for first-time speakers who want measurable progress in clarity, pacing and vocal confidence without judgement.'],
    ['mock-interviews-contests','Mock Interviews & Contests','Soft Skills & Stage',
      'Mock interviews, national speaking competitions and peer learning across every academic stream.',
      'Practise placement interviews, case Q&As and high-stakes speaking rounds with seniors and working professionals. Every session focuses on crisp STAR storytelling, objection handling and composure under follow-up questioning.'],
    ['mind-nutrients','Mind Nutrients','Hard Skills & Careers',
      'Invite-only peer sessions on financial valuations, AI workflows and practical business strategy.',
      'A high-signal study circle where members tear down real company filings, test practical AI research workflows and present concise investment or strategy memos to peers from finance, engineering and management backgrounds.'],
    ['live-projects','Live Projects','Execution & Startups',
      'Multi-city industry assignments — mystery audits, stock audits, fixed-asset audits and market research.',
      'Work in vetted campus cohorts on real corporate deliverables across Indian cities. Participants receive structured briefing templates, field checklists and verified completion records that can be published to their public portfolio.'],
    ['inspiretalk','InspireTalk (Leadership)','Soft Skills & Stage',
      'Candid speaker sessions where leaders, VPs and founders share real execution playbooks.',
      'Skip generic motivational speeches. InspireTalk brings operators, founders and domain specialists into an interactive Q&A room to break down career pivots, hiring expectations and lessons learned from tough launches.'],
    ['linkedin-personal-branding','LinkedIn Personal Branding','Hard Skills & Careers',
      'Profile optimisation, authentic writing sprints, CV clinics and collaborative professional visibility.',
      'Turn quiet college work into clear proof of skill. Members workshop headlines, portfolio summaries and sharp project breakdowns together while getting line-by-line CV and profile critiques.'],
    ['theatre-group','Theatre Group','Soft Skills & Stage',
      'Stage acting, voice projection, storytelling and scriptwriting collectives that build commanding presence.',
      'Public speaking starts in the body and voice. Through improv games, breath control drills and short script readings, Theatre Group helps speakers project naturally, hold pauses and keep an entire room engaged.'],
    ['blueprint-syndicate','Blueprint Syndicate','Execution & Startups',
      'Builders design business models, prototype concepts and pressure-test new ideas live.',
      'Bring a rough problem statement and leave with a tested one-page blueprint. Cohorts run rapid customer-discovery sprints, critique unit economics and pitch weekly prototypes to fellow student builders.'],
    ['start-up-group','Start-Up Group','Execution & Startups',
      'Pitch arenas, founder clinics and venture exposure for early-stage campus teams.',
      'Connect with co-founders, test investor decks in mock pitch rooms and get candid feedback on positioning, traction metrics and go-to-market plans from experienced operators.'],
    ['connect-circle','Connect Circle','Wellness & Global',
      'Warm, supportive peer circles where ambitious strangers become dependable friends.',
      'Building a career can feel isolating. Connect Circle hosts low-pressure mixers, honest career check-ins and city meetups built around zero-ego support, referrals and lasting friendships.'],
    ['interactup-social','InteractUp Social','Wellness & Global',
      'Grassroots social impact drives, communication workshops for schools and local community initiatives.',
      'Take communication skills beyond college gates. Volunteers design student-led awareness drives, run confidence workshops for local schools and document community outcomes together.'],
    ['interactup-international','InteractUp International','Wellness & Global',
      'Monthly cross-border youth roundtables, global debates and international delegate exchanges.',
      'Collaborate with student speakers and young professionals outside India through curated policy roundtables, cross-cultural debates and shared leadership conferences.'],
    ['interactup-professionals','InteractUp Professionals','Hard Skills & Careers',
      'Cross-industry meetups, executive communication rooms and career transition circles for working members.',
      'Built for early-career analysts, engineers, consultants and managers who want to sharpen boardroom communication, expand across industries and mentor rising campus talent.'],
  ];
  const ins = db.prepare('INSERT OR IGNORE INTO initiatives(slug,title,category,summary,description) VALUES(?,?,?,?,?)');
  const upInit = db.prepare('UPDATE initiatives SET description=? WHERE slug=? AND (description LIKE ? OR description=summary)');
  for(const i of initiatives){
    await ins.run(i[0],i[1],i[2],i[3],i[4]);
    await upInit.run(i[4], i[0], '%Registration is free; participation is recorded in your member dashboard.');
  }

  const projects = [
    ['mystery-audit','Mystery Audit','Live Project','Pan-India',
      'On-ground customer experience evaluations, branch service-quality checks and compliance reporting across Indian cities.',
      'Field cohorts visit retail outlets and service branches using a structured rubric to score wait times, advisory clarity and brand compliance. Deliverables include timestamped observations and an executive summary reviewed by project leads.',
      'Auditing','Up to 3 hours/week','On-site'],
    ['fixed-asset-audit','Fixed Asset Audit','Live Project','Pan-India',
      'Physical asset verification, barcode tagging and location reconciliation for distributed offices and campuses.',
      'Partnering with finance and operations teams, trained student auditors verify physical equipment against asset registers, flag discrepancies and produce clean reconciliation sheets for multi-city organisations.',
      'Auditing','4–6 hours/week','On-site'],
    ['stock-audit','Stock Audit','Live Project','Pan-India',
      'Warehouse and retail physical inventory verification executed by trained campus observers.',
      'Short, high-focus weekend inventory counts for retail and distribution partners. Members learn sampling discipline, variance reporting and structured sign-off documentation under senior supervisors.',
      'Auditing','Up to 3 hours/week','On-site'],
    ['pan-india-market-research','Pan-India Market & Youth Research','Research','Pan-India',
      'Primary field surveys, retail price checks and youth consumer insight sprints across tier-1 and tier-2 cities.',
      'Collect verified primary insights directly from campuses and local markets. Cohorts conduct structured interviews, synthesise findings into visual decks and present sharp recommendations to partner brands.',
      'Research','4–6 hours/week','Hybrid'],
    ['campus-activation','Campus Activation & Youth Awareness','Activation','Pan-India',
      'Student-led campus outreach, interactive product demos and brand-awareness events.',
      'Design and run memorable on-campus activations — from pop-up speaking challenges to product feedback booths — while tracking attendance, engagement quality and post-event takeaways.',
      'Outreach','4–6 hours/week','On-site'],
    ['corporate-collaborations','Corporate Collaborations & Competitions','Partnership','Pan-India',
      'Custom corporate case leagues, campus pitch challenges and managed national competitions.',
      'Collaborate directly with brand and hiring teams to co-design problem statements, coordinate national participant cohorts and host live finale presentations with industry juries.',
      'Strategy','7+ hours/week','Hybrid'],
  ];
  const pin = db.prepare('INSERT OR IGNORE INTO projects(slug,title,category,city,summary,description) VALUES(?,?,?,?,?,?)');
  const upProj = db.prepare('UPDATE projects SET description=? WHERE slug=? AND description=summary');
  for(const p of projects){
    await pin.run(p[0],p[1],p[2],p[3],p[4],p[5]);
    await upProj.run(p[5], p[0]);
    await db.prepare(`INSERT INTO project_details(project_id,skill,commitment,format) SELECT id,?,?,? FROM projects WHERE slug=? ON CONFLICT DO NOTHING`)
      .run(p[6],p[7],p[8],p[0]);
    await db.prepare(`UPDATE project_details SET commitment=?, format=? WHERE project_id=(SELECT id FROM projects WHERE slug=?) AND commitment='To be confirmed'`)
      .run(p[7],p[8],p[0]);
  }

  const exps = [
    ['new-delhi-immersion','University Immersion — New Delhi Edition','Immersion',
      'Institutional experiential learning with market sprints, live case rooms and cultural immersion for partner campuses.',
      'Delegates from partner campuses gathered in New Delhi for three days of rapid market sprints, live panel critiques and cross-discipline teamwork. Each team moved from field interviews in the morning to a timed five-minute boardroom defence by evening — proving how fast speaking confidence grows under real stakes.',
      'InteractUp Editorial Desk'],
    ['bangalore-connect-meetup','Connect Circle: Bengaluru City Chapter Meetup','Meetup',
      'Offline mixer for students and early-career professionals — honest referrals, CV clinics and real human support.',
      'Over forty students, designers, analysts and founders met in Bengaluru for an afternoon with no formal stage and zero networking pretension. Small rotating tables paired first-year undergraduates with working professionals for rapid CV teardowns, mock elevator pitches and candid career stories.',
      'Ananya Iyer'],
    ['fluency-batches','Fluency Chapters: Small-Group Speaking Batches','Speaking',
      'Intensive impromptu speaking and delivery coaching batches capped at four participants to maximise individual airtime.',
      'Traditional speaking clubs leave quiet members watching from the back row. Our four-person Fluency Chapters flip that ratio: every participant speaks three times per hour, receives time-stamped notes on pacing and filler words, and leaves with one concrete drill for the week ahead.',
      'Shweta Shukla'],
  ];
  const ein = db.prepare('INSERT OR IGNORE INTO experiences(slug,title,type,summary,body,author) VALUES(?,?,?,?,?,?)');
  const upExp = db.prepare('UPDATE experiences SET body=?, author=? WHERE slug=? AND (body=summary OR author=\'\' OR author IS NULL)');
  for(const e of exps){
    await ein.run(e[0],e[1],e[2],e[3],e[4],e[5]);
    await upExp.run(e[4],e[5],e[0]);
  }

  if((await db.prepare('SELECT COUNT(*) c FROM announcements').get()).c===0){
    await db.prepare('INSERT INTO announcements(title,body,tag) VALUES(?,?,?)').run('Fluency Chapters: New 4-person batches open','Mentor-led impromptu speaking batches are open for registration, capped at four speakers per room for direct feedback.','Open Slots');
    await db.prepare('INSERT INTO announcements(title,body,tag) VALUES(?,?,?)').run('Campus Chapter hosting applications live','Student leads across India can propose a campus chapter and publish open speaking circles directly from the Chapters page.','Chapters');
    await db.prepare('INSERT INTO announcements(title,body,tag) VALUES(?,?,?)').run('Speaker Booth v2 with local rehearsal review','Practise timed prompts, review repeated fillers, compare takes side-by-side and save your best sessions to your dashboard.','Product');
  } else {
    await db.prepare(`UPDATE announcements SET title=?, body=?, tag=? WHERE title='InteractUp crosses 5,000 confident builders'`)
      .run('Speaker Booth v2 with local rehearsal review','Practise timed prompts, review repeated fillers, compare takes side-by-side and save your best sessions to your dashboard.','Product');
    await db.prepare(`UPDATE announcements SET body=? WHERE title='Connect Circle: Bangalore meetup announced' AND body LIKE '%next weekend%'`)
      .run('Offline Bengaluru Chapter mixer featuring zero-ego referrals, live CV diagnostics and small-group speaking circles.');
  }

  const committeeSeed = [
    ['Aditya Govil','Founder','2026','Founder of InteractUp. Leads national strategy, institutional partnerships and community governance.','AG'],
    ['Shweta Shukla','Head of Fluency & Coaching','2026','Designs small-group speaking rubrics, impromptu debate formats and mentor training across batches.','SS'],
    ['Raghav Verma','Director, Live Projects','2026','Coordinates pan-India corporate assignments, field audit standards and student cohort execution.','RV'],
    ['Nandini Rao','Campus Chapters Lead','2026','Supports student organisers launching local speaking circles, debates and inter-college showcases.','NR'],
  ];
  for(const [name,role,tenure,bio,initials] of committeeSeed){
    const exists = await db.prepare('SELECT id FROM committee WHERE name=?').get(name);
    if(!exists){
      await db.prepare('INSERT INTO committee(name,role,tenure,bio,initials) VALUES(?,?,?,?,?)').run(name,role,tenure,bio,initials);
    }
  }

  const chaptersSeed = [
    ['Delhi University — North Campus','New Delhi','Weekly impromptu debate circles, placement mock rooms and inter-college speaking showcases.'],
    ['IIT Bombay — Powai','Mumbai','Founder pitch clinics, technical storytelling workshops and Blueprint Syndicate sprints.'],
    ['Christ University — Central Campus','Bengaluru','Small-group Fluency Chapters, theatre voice labs and Connect Circle mixers.'],
    ['Symbiosis Campus Chapter','Pune','Case-study defence nights, market research cohorts and weekend JAM sessions.'],
    ['St. Xavier’s College Chapter','Mumbai','Editorial debate leagues, panel moderation training and live corporate project briefings.'],
    ['Anna University — Guindy','Chennai','Technical-to-executive presentation workshops, interview drills and peer feedback rooms.'],
  ];
  for(const [campus,city,description] of chaptersSeed){
    await db.prepare('INSERT OR IGNORE INTO chapters(campus,city,description) VALUES(?,?,?)').run(campus,city,description);
  }

  const futureIso = (days, hourUtc) => {
    const d = new Date(Date.now() + days * 86400000);
    d.setUTCHours(hourUtc, 0, 0, 0);
    return d.toISOString();
  };
  const eventsSeed = [
    ['Delhi University — North Campus','Impromptu Open Mic & JAM Night',10,12,75,'Arts Faculty Seminar Hall, North Campus',40],
    ['Christ University — Central Campus','Pitch & Panel Defence Workshop',16,11,90,'Block II Auditorium, Hosur Road',50],
    ['IIT Bombay — Powai','Founder Story & Q&A Clinic',22,12,60,'Lecture Hall Complex Room 102, Powai',35],
  ];
  for(const [campus,title,days,hourUtc,duration,location,capacity] of eventsSeed){
    const ch = await db.prepare('SELECT id FROM chapters WHERE campus=?').get(campus);
    if(!ch) continue;
    const exists = await db.prepare('SELECT id FROM chapter_events WHERE chapter_id=? AND title=?').get(ch.id, title);
    if(!exists){
      await db.prepare('INSERT INTO chapter_events(chapter_id,title,starts_at,duration,location,capacity) VALUES(?,?,?,?,?,?)')
        .run(ch.id, title, futureIso(days, hourUtc), duration, location, capacity);
    }
  }

  if((await db.prepare('SELECT COUNT(*) c FROM certificates').get()).c===0){
    await db.prepare('INSERT INTO certificates(code,holder,org,event_name,issued) VALUES(?,?,?,?,?)')
      .run('IU-CERT-2026-0001','Aarav Sharma','Delhi University','Central Event — Fluency Debate, 1st Place','2026-05-01');
  } else {
    await db.prepare('INSERT OR IGNORE INTO certificates(code,holder,org,event_name,issued) VALUES(?,?,?,?,?)')
      .run('IU-CERT-2026-0001','Aarav Sharma','Delhi University','Central Event — Fluency Debate, 1st Place','2026-05-01');
  }

  if((await db.prepare('SELECT COUNT(*) c FROM tasks').get()).c===0){
    await db.prepare('INSERT INTO tasks(title,description,points) VALUES(?,?,?)')
      .run('Complete a 30-second Speaker Booth session','Pick an impromptu topic, record or type your response and save the session to earn points once reviewed.','15');
    await db.prepare('INSERT INTO tasks(title,description,points) VALUES(?,?,?)')
      .run('Attend a weekend Fluency session','Join a weekly four-person speaking batch and log your participation in your dashboard.','25');
  }
  console.log('Seed complete.');
}

module.exports = { seed };
