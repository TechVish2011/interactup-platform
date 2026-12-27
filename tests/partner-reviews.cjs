const assert=require('node:assert/strict');
process.env.DB_PATH=':memory:';
const app=require('../server');

(async()=>{
  const server=app.listen(0,'127.0.0.1');
  try {
    await new Promise(resolve=>server.once('listening',resolve));
    const base=`http://127.0.0.1:${server.address().port}`;
    function client(){
      const jar=new Map();
      return async(path,fields)=>{
        const response=await fetch(base+path,{method:fields?'POST':'GET',redirect:'manual',headers:{cookie:[...jar].map(([k,v])=>`${k}=${v}`).join('; '),...(fields?{'content-type':'application/x-www-form-urlencoded'}:{})},body:fields?new URLSearchParams({...fields,_csrf:jar.get('iu_csrf')||''}):undefined});
        for(const cookie of response.headers.getSetCookie()){
          const pair=cookie.split(';')[0], split=pair.indexOf('=');
          jar.set(pair.slice(0,split),pair.slice(split+1));
        }
        return {status:response.status,location:response.headers.get('location'),cache:response.headers.get('cache-control'),contentType:response.headers.get('content-type'),html:await response.text()};
      };
    }
    async function signup(name,number){
      const request=client();
      assert.equal((await request('/register')).status,200);
      assert.equal((await request('/register',{name,email:`review${number}@example.test`,password:'local-test-password',password2:'local-test-password'})).location,'/dashboard');
      return request;
    }
    const owner=await signup('Review Owner',1), reviewer=await signup('Selected Reviewer',2), stranger=await signup('Third Member',3);
    const root='/practice-partners';
    assert.equal((await client()(root)).location,'/login');
    const profile={goal:'Debate',availability:'Weekend mornings'};
    await owner(root+'/profile',profile);
    await reviewer(root+'/profile',profile);
    await stranger(root+'/profile',{...profile,goal:'Leadership'});
    assert.equal((await owner('/api/booth/session',{topic:'Private topic marker',duration:30,transcript:'Private transcript marker'})).status,302);
    const matching=await owner(root);
    assert.match(matching.html,/Selected Reviewer/);
    assert.doesNotMatch(matching.html,/Third Member|review2@example/);
    const reviewerId=matching.html.match(/<option value="(\d+)">Selected Reviewer/)[1];
    const sessionId=matching.html.match(/<option value="(\d+)">Private topic marker/)[1];
    assert.equal((await owner(root+'/share',{reviewer:reviewerId,session:sessionId})).status,302);
    const invite=await reviewer(root);
    const url=invite.html.match(/href="(\/practice-partners\/review\/\d+)"/)[1];
    assert.doesNotMatch((await reviewer(url)).html,/Private transcript marker/);
    assert.equal((await stranger(url)).status,404);
    assert.equal((await stranger(url+'/decision',{decision:'accepted'})).status,404);
    await reviewer(url+'/decision',{decision:'accepted'});
    const accepted=await reviewer(url);
    assert.match(accepted.html,/Private transcript marker/);
    assert.equal(accepted.cache,'private, no-store');
    const feedback={clarity:4,structure:5,delivery:3,strength:'Clear opening',improvement:'Pause between claims'};
    assert.equal((await stranger(url+'/feedback',feedback)).status,404);
    await reviewer(url+'/feedback',feedback);
    assert.match((await owner(url)).html,/Pause between claims/);
    assert.equal((await owner(url+'/report',{reason:'Please review this feedback with the moderation team.'})).status,302);
    await owner(url+'/revoke',{});
    assert.equal((await reviewer(url)).status,404);
    assert.equal((await reviewer(url+'/feedback',feedback)).status,404);
    assert.match((await owner(url)).html,/Pause between claims/);
    await reviewer(root+'/opt-out',{});
    assert.doesNotMatch((await owner(root)).html,/<option value="\d+">Selected Reviewer/);
    console.log('PASS — matching, opt-out, consent, participant authorization, feedback, and revocation');

    const admin=client();
    await admin('/login');
    assert.equal((await admin('/login',{email:'admin@interactup.in',password:'Admin@123456'})).location,'/admin');
    assert.equal((await owner('/chapters/organizer')).status,404);
    await owner('/chapters/apply',{campus:'Green Campus',city:'Pune',proposal:'Run weekly public speaking practice with students.'});
    assert.match((await owner('/chapters')).html,/Green Campus · <span class="badge">Submitted/);
    await admin('/chapters/organizer/application/1',{status:'Approved'});
    assert.match((await owner('/chapters')).html,/Green Campus · <span class="badge">Approved/);
    assert.match((await admin('/chapters/organizer')).html,/Please review this feedback/);
    await admin('/chapters/organizer/report/1',{action:'dismiss'});
    assert.match((await admin('/chapters/organizer')).html,/Dismissed/);
    const organizerPage=await owner('/chapters/organizer');
    assert.equal(organizerPage.status,200);
    const chapter=organizerPage.html.match(/<option value="(\d+)">Green Campus/)[1];
    const date=new Date(Date.now()+86400000+19800000).toISOString().slice(0,16);
    const event={chapter,title:'Speaking Circle',location:'Hall A, Pune',start:date,duration:60,capacity:1};
    assert.equal((await stranger('/chapters/organizer/event',event)).status,404);
    await owner('/chapters/organizer/event',event);
    const eventId=(await owner('/chapters')).html.match(/\/chapters\/events\/(\d+)\/calendar/)[1];
    const reserve=`/chapters/events/${eventId}/rsvp`;
    const calendar=await stranger(`/chapters/events/${eventId}/calendar`);
    assert.match(calendar.contentType,/text\/calendar/);
    assert.match(calendar.html,/LOCATION:Hall A\\, Pune/);
    await Promise.all([reviewer(reserve,{}),stranger(reserve,{})]);
    const memberPages=await Promise.all([reviewer('/chapters'),stranger('/chapters')]);
    assert.equal(memberPages.filter(page=>page.html.includes('Cancel RSVP')).length,1);
    const winner=memberPages[0].html.includes('Cancel RSVP')?reviewer:stranger;
    await winner('/account-tools/reminders',{event_reminders:'on'});
    assert.match((await winner('/account-tools')).html,/Speaking Circle/);

    assert.match((await owner('/projects?skill=Auditing&format=On-site')).html,/Mystery Audit/);
    assert.doesNotMatch((await owner('/projects?skill=Auditing&format=On-site')).html,/Campus Activation &amp; Youth Awareness/);
    await owner('/projects/mystery-audit/shortlist',{action:'save'});
    await owner('/projects/mystery-audit/apply',{note:'I have prior customer experience research practice.'});
    assert.match((await owner('/account-tools')).html,/Submitted/);
    assert.match((await admin('/opportunity-management')).html,/prior customer experience/);
    await admin('/opportunity-management/application/1',{status:'Accepted'});
    await admin('/opportunity-management/application/1',{status:'Completed'});
    const exportPath='/account-tools/export';
    const data=JSON.parse((await owner(exportPath)).html);
    assert.equal(data.projectApplications[0].status,'Completed');
    assert.equal(data.profile.password_hash,undefined);
    assert.equal(data.sessions,undefined);
    const portfolio=`/portfolio/${data.profile.id}`;
    assert.equal((await client()(portfolio)).status,404);
    await owner('/account-tools/portfolio',{item:1,action:'publish'});
    assert.match((await client()(portfolio)).html,/Verified completion/);
    await owner('/account-tools/portfolio',{item:1,action:'hide'});
    assert.equal((await client()(portfolio)).status,404);
    const certificate=await client()('/certificates?code=IU-CERT-2026-0001');
    assert.match(certificate.html,/data:image\/png;base64,/);
    assert.match(certificate.html,/Permanent verification link/);
    await owner('/account-tools/delete',{confirm:'DELETE',password:'wrong'});
    assert.equal((await owner(exportPath)).status,200);
    await owner('/account-tools/delete',{confirm:'DELETE',password:'local-test-password'});
    assert.equal((await owner(exportPath)).location,'/login');
    const {db}=require('../src/db');
    assert.equal((await db.prepare('SELECT COUNT(*) n FROM booth_sessions WHERE transcript=?').get('Private transcript marker')).n,0);
    console.log('PASS — chapters, capacity, calendar, moderation, projects, portfolio, QR, reminders, export, and deletion');
  } finally { server.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
