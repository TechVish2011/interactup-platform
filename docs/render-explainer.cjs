// Generates the 9:16 walkthrough from local, non-production InteractUp UI captures.
const {chromium}=require('playwright');
const path=require('node:path');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
process.env.DB_PATH=':memory:';
const app=require('../server');
const fps=24;
const project=path.join(__dirname,'..');
const media=path.join(project,'public','media');
const tempParent=path.join(process.env.LOCALAPPDATA,'Temp','opencode');
const voice=process.argv[2]?path.resolve(process.argv[2]):null;
// Phrase boundaries from the supplied reading; visual changes lead the related words slightly.
const voiceBeats=[0,1.92,3.45,9.75,10.76,12,14.14,15.84,18.30,21.32,22.92,24.2,27.20,30.53,32.52,34,36.5].map(time=>Math.round(time*fps));

const script=[
  {duration:4, label:'01 / START', title:['Got 30 seconds?','Take the mic.'], caption:['Big presentation coming up?','Start with one short practice run.'], shots:['start','tutorial']},
  {duration:6, label:'02 / CHOOSE', title:['Pick a goal.','Get a prompt.'], caption:['InteractUp helps you practice speaking','for interviews, debates, and more.'], shots:['goal','drill']},
  {duration:6, label:'03 / PREPARE', title:['Make a point.','Give an example.'], caption:['In the Practice Lab, write a hook,','one clear point, and a takeaway.'], shots:['outline','outlineFilled']},
  {duration:6, label:'04 / REHEARSE', title:['Open the','Speaker Booth.'], caption:['Choose how long to speak.','Then rehearse your selected drill.'], shots:['booth','timer'],dark:true},
  {duration:6, label:'05 / REVIEW', title:['Review it.','Try another take.'], caption:['Review your transcript and pace.','Save a take to compare next time.'], shots:['metrics','notes'],dark:true},
  {duration:6, label:'06 / CONNECT', title:['Practice','with a partner.'], caption:['Sign in to opt in to matching.','Choose who can review your transcript.'], shots:['partners','goalMatch'],dark:true},
  {duration:6, label:'07 / EXPLORE', title:['Find your','next opportunity.'], caption:['Explore campus chapters, sign up for','events, or apply for live projects.'], shots:['chapters','projects']},
  {duration:5, label:'INTERACTUP', title:['Your first take','starts here.'], caption:['Open the Practice Lab and','try your first guided rehearsal.'], shots:['end','credits']}
];

function ff(args,cwd){execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{cwd,stdio:['ignore','ignore','inherit']});}
function normalizeVoice(input){
  const args=['-hide_banner','-nostats','-i',input,'-af','loudnorm=I=-16:TP=-1.5:LRA=7:print_format=json','-f','null','-'];
  const measured=require('node:child_process').spawnSync('ffmpeg',args,{encoding:'utf8'});
  if(measured.status!==0)throw Error(measured.stderr);
  const json=measured.stderr.match(/\{[\s\S]*"input_i"[\s\S]*?\}/);
  if(!json)throw Error('FFmpeg did not return voice loudness measurements');
  const m=JSON.parse(json[0]);
  return `loudnorm=I=-16:TP=-1.5:LRA=7:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,apad`;
}
function data(buffer,type='png'){return `data:image/${type};base64,${buffer.toString('base64')}`;}
function stamp(seconds){return `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}.000`;}
function assStamp(seconds){return `0:${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}.00`;}
function shield(text){return text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}

(async()=>{
  if(!fs.existsSync(tempParent)||!fs.existsSync(path.dirname(media)))throw Error('Render or media parent directory is missing');
  if(voice&&!fs.existsSync(voice))throw Error('Voiceover file not found');
  const scratch=fs.mkdtempSync(path.join(tempParent,'interactup-explainer-'));
  if(!fs.existsSync(media))fs.mkdirSync(media);
  const server=app.listen(0,'127.0.0.1');
  let browser;
  try{
    await new Promise(resolve=>server.once('listening',resolve));
    const base=`http://127.0.0.1:${server.address().port}`;
    browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
    const ui=await browser.newPage({viewport:{width:440,height:980},deviceScaleFactor:2,colorScheme:'light',reducedMotion:'reduce'});
    await ui.addInitScript(()=>localStorage.setItem('iu_welcome_motion_v1','1'));
    const frame=await browser.newPage({viewport:{width:1080,height:1920}});
    const logo=data(fs.readFileSync(path.join(project,'public/images/logo.svg')),'svg+xml');
    const images={};
    async function capture(key,selector,ratio=2.15){
      const locator=ui.locator(selector).first();
      await locator.scrollIntoViewIfNeeded();
      const image=await locator.screenshot({animations:'disabled'});
      const input=path.join(scratch,key+'-source.png'),output=path.join(scratch,key+'-crop.png');
      fs.writeFileSync(input,image);
      // Crop below the first four UI rows and preserve the actual application typography.
      ff(['-i',input,'-vf',`crop=iw:'min(ih,trunc(iw/${ratio}/2)*2)':0:0`,'-frames:v','1',output],scratch);
      images[key]=data(fs.readFileSync(output));
    }
    async function captureRegion(key,first,last){
      const anchor=ui.locator(first).first();
      await anchor.evaluate(el=>el.scrollIntoView({block:'center'}));
      const a=await anchor.boundingBox(), b=await ui.locator(last).first().boundingBox();
      const x=Math.max(0,a.x-15), y=Math.max(0,a.y-12);
      const width=Math.min(a.width+30,440-x);
      const height=Math.min(Math.floor(width/2),Math.ceil(b.y+b.height-y+12));
      images[key]=data(await ui.screenshot({clip:{x,y,width,height},animations:'disabled'}));
    }
    await ui.goto(`${base}/practice-lab`);
    await capture('start','main details.card');
    await ui.locator('#tourNext').click();
    await capture('tutorial','main details.card');
    const picker='section.card:has(#practiceGoal)';
    await capture('goal',picker,1.75);
    await ui.locator('#practiceGoal').selectOption('Presentations');
    await captureRegion('drill','#practiceDrill','#practicePrompt');
    const outline='section.card:has(#opening)';
    await capture('outline',outline,1.8);
    await ui.locator('#opening').fill('What could we learn from one failed prototype?');
    await ui.locator('#point').fill('Our first test showed where people got stuck.');
    await ui.locator('#closing').fill('Test the simplest version first.');
    await captureRegion('outlineFilled','label[for="point"]','#closing');
    await ui.addInitScript(()=>{ window.SpeechRecognition=undefined; window.webkitSpeechRecognition=undefined; });
    await ui.goto(`${base}/speaker-booth?`+new URLSearchParams({drill:'Explain a chart using one comparison and one takeaway.'}));
    await ui.evaluate(()=>localStorage.setItem('theme','dark'));
    await ui.reload();
    // Compose a crop of the real timer and drill, without a mock image or a fabricated UI.
    async function captureTimer(key){
      const topic=ui.locator('#boothTopic');
      const timer=ui.locator('#boothTime');
      await topic.evaluate(el=>el.scrollIntoView({block:'center'}));
      const a=await topic.boundingBox(), b=await timer.boundingBox();
      images[key]=data(await ui.screenshot({clip:{x:Math.max(0,a.x-16),y:a.y-13,width:Math.min(a.width+32,440-Math.max(0,a.x-16)),height:b.y+b.height-a.y+44},animations:'disabled'}));
    }
    await captureTimer('booth');
    await ui.clock.install(); await ui.locator('#boothStart').click(); await ui.clock.runFor(5000);
    await captureTimer('timer');
    await ui.clock.runFor(25000);
    await ui.locator('#boothTranscript').fill('Um, our test showed that um, the first screen was hard to read.');
    await ui.locator('#takeReview summary').click();
    await capture('metrics','#takeReview',1.8);
    await ui.locator('#takeClarity').selectOption('Getting there');
    await ui.locator('#takeNote').fill('Pause before the key finding.');
    await ui.locator('#saveTake').click();
    await captureRegion('notes','label[for="takeNote"]','#takeStatus');
    await ui.goto(`${base}/login`);
    await ui.locator('#email').fill('member@interactup.in');
    await ui.locator('#password').fill('Member@123456');
    await ui.locator('form[action="/login"] button').filter({hasText:'Sign in'}).click();
    await ui.waitForURL(`${base}/dashboard`);
    await ui.goto(`${base}/practice-partners`);
    await capture('partners','section.card:has(#partnerGoal)',1.8);
    await ui.locator('#partnerGoal').selectOption('Presentations');
    await capture('goalMatch','section.card:has(#partnerGoal)',1.8);
    await ui.evaluate(()=>localStorage.setItem('theme','light'));
    if(voice&&process.env.EXPLAINER_MOTION==='1'){
      const {db}=require('../src/db');
      await db.prepare('INSERT INTO chapters(campus,city,description) VALUES(?,?,?)').run('Sample campus chapter','Pune','Example chapter for this walkthrough.');
      await db.prepare(`INSERT INTO chapter_events(chapter_id,title,starts_at,duration,location,capacity) SELECT id,?,?,?,?,? FROM chapters WHERE campus=?`).run('Sample speaking circle',new Date(Date.now()+86400000*7).toISOString(),45,'Practice room',12,'Sample campus chapter');
    }
    await ui.goto(`${base}/chapters`);
    if(voice&&process.env.EXPLAINER_MOTION==='1'){
      await capture('chapters','main .grid3 article.card',1.9);
      await capture('events','main article.action-row',1.9);
    }else await capture('chapters','main .container',1.9);
    await ui.goto(`${base}/projects?skill=Research`);
    await capture('projects','main article.card',1.85);
    await ui.goto(`${base}/practice-lab`);
    await capture('end','main details.card');
    if(voice&&process.env.EXPLAINER_MOTION==='1'){
      await require('./explainer-motion.cjs')({frame,images,logo,voice,scratch,media,normalizeVoice});
      return;
    }

    function artwork(scene,shot,index){
      const thumb=images[shot];
      const dark=scene.dark;
      const color=dark?'#f4efff':'#211538', accent=dark?'#cbb2ff':'#5831bd';
      const backdrop=dark?'#211735':'#faf6ee', spotlight=dark?'#392555':'#e3d6fb';
      const body=thumb?`<figure class="device ${shot==='notes'?'notes':''}"><img src="${thumb}" alt=""></figure>`:`<div class="end"><img src="${logo}" alt=""><strong>Explore. Prepare. Rehearse.</strong><small>InteractUp · Product walkthrough</small></div>`;
      return `<!doctype html><html lang="en"><meta charset="utf-8"><style>
      *{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 73% 46%,${spotlight},${backdrop} 72%);color:${color};font-family:Segoe UI,Arial,sans-serif}
      .stage{height:1920px;overflow:hidden;position:relative}.marker{position:absolute;inset:256px 94px auto;display:flex;align-items:center;gap:20px;letter-spacing:.14em;color:${accent};font-size:34px;font-weight:750}
      .marker img{width:52px;height:52px}.marker span{margin-left:auto;font-size:25px;letter-spacing:.1em}.line{position:absolute;top:342px;left:96px;width:864px;height:2px;background:${accent};opacity:.35}
      h1{position:absolute;top:403px;left:94px;margin:0;font-family:Georgia,serif;font-weight:700;font-size:101px;line-height:1.02;letter-spacing:-.052em}h1 b{color:${accent}}
      .device{margin:0;position:absolute;left:96px;top:738px;width:850px;max-height:427px;overflow:hidden;border:2px solid ${accent};border-radius:22px;box-shadow:10px 15px 0 ${dark?'#110b1b':'#c5b5e5'},0 25px 55px #35235728;background:${dark?'#25213b':'#fff'}}
      .device img{width:100%;height:auto;display:block}.timeline{position:absolute;top:1460px;left:96px;display:flex;gap:12px}.timeline i{width:95px;height:5px;border-radius:99px;background:${accent};opacity:.23}.timeline i.on{opacity:1}
      .end{position:absolute;top:733px;left:96px;right:96px;min-height:340px;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:28px;color:${color};background:${spotlight};border-radius:25px;font-size:47px}.end img{width:110px}.end small{font-size:29px}
      </style><div class="stage"><div class="marker"><img src="${logo}" alt="">${scene.label}<span>INTERACTUP</span></div><i class="line"></i><h1>${shield(scene.title[0])}<br><b>${shield(scene.title[1])}</b></h1>${body}<div class="timeline">${script.map((_,i)=>`<i class="${i<=index?'on':''}"></i>`).join('')}</div></div>`;
    }
    const list=[]; let no=0;
    for(const [index,scene] of script.entries()){
      for(const [shotIndex,shot] of scene.shots.entries()){
        const shotNumber=no++, still=`shot-${shotNumber}.png`,clip=`shot-${shotNumber}.mp4`;
        await frame.setContent(artwork(scene,shot,index));
        await frame.screenshot({path:path.join(scratch,still)});
        const frames=voice?voiceBeats[shotNumber+1]-voiceBeats[shotNumber]:Math.round(scene.duration/scene.shots.length*fps);
        // 12 motion steps per second on a 24 fps timeline; only a slight push on the first beat.
        const scale=shotIndex===0?`zoompan=z='1+0.00034*floor(on/2)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=${frames}:s=1080x1920:fps=${fps}`:null;
        if(index===0&&shotIndex===0)ff(['-i',still,'-vf','scale=540:960','-frames:v','1',path.join(media,'interactup-poster.jpg')],scratch);
        ff([...(scale?[]:['-loop','1','-framerate',String(fps)]),'-i',still,'-vf',scale||'format=yuv420p','-frames:v',String(frames),'-c:v','libx264','-preset','fast','-crf','22','-pix_fmt','yuv420p','-threads','4',clip],scratch);
        list.push(`file '${clip}'`);
      }
    }
    fs.writeFileSync(path.join(scratch,'shots.txt'),list.join('\n'));
    if(voice){
      const duration=voiceBeats.at(-1)/fps;
      ff(['-f','concat','-safe','0','-i','shots.txt','-i',voice,'-map','0:v:0','-map','1:a:0','-af',normalizeVoice(voice),'-ar','48000','-c:v','copy','-c:a','aac','-b:a','160k','-t',String(duration),'-movflags','+faststart',path.join(media,'interactup-explainer-voiceover.mp4')],scratch);
      ff(['-i',path.join(media,'interactup-explainer-voiceover.mp4'),'-vf','fps=2/3,scale=180:320,tile=6x4:padding=6:margin=6','-frames:v','1',path.join(__dirname,'explainer-voiceover-contact-sheet.jpg')],scratch);
      console.log(`Rendered ${duration}s with supplied narration and no on-screen captions.`);
      return;
    }
    ff(['-f','concat','-safe','0','-i','shots.txt','-c','copy','-movflags','+faststart',path.join(media,'interactup-explainer.mp4')],scratch);

    // Caption after the picture edit is locked. The website uses native WebVTT;
    // the separate downloadable cut shows the same copy without needing a player toggle.
    let start=0;
    const vtt=['WEBVTT',''];
    const ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1080','PlayResY: 1920','','[V4+ Styles]',
      'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
      'Style: Caption,Segoe UI,50,&H00FFFFFF,&H00FFFFFF,&H00381621,&H00381621,-1,0,0,0,100,100,0,0,3,13,0,2,100,100,531,1',
      '', '[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'];
    for(const scene of script){
      const end=start+scene.duration;
      vtt.push(`00:${stamp(start)} --> 00:${stamp(end)} line:70%`,...scene.caption,'');
      ass.push(`Dialogue: 0,${assStamp(start)},${assStamp(end)},Caption,,0,0,0,,${scene.caption.join('\\N')}`);
      start=end;
    }
    fs.writeFileSync(path.join(media,'interactup-en.vtt'),vtt.join('\n'));
    fs.writeFileSync(path.join(scratch,'captions.ass'),ass.join('\n'));
    ff(['-i',path.join(media,'interactup-explainer.mp4'),'-vf','ass=captions.ass','-c:v','libx264','-preset','fast','-crf','22','-pix_fmt','yuv420p','-threads','4','-movflags','+faststart',path.join(media,'interactup-captioned.mp4')],scratch);
    ff(['-i',path.join(media,'interactup-captioned.mp4'),'-vf','fps=2/3,scale=180:320,tile=6x5:padding=6:margin=6','-frames:v','1',path.join(__dirname,'explainer-contact-sheet.jpg')],scratch);
    console.log(`Rendered ${start}s at ${fps} fps. Captioned MP4, native captions and poster are in public/media; shot files are in ${scratch}`);
  } finally { await browser?.close(); server.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
