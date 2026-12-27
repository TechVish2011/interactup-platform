const {chromium}=require('playwright');
const path=require('node:path');
const fs=require('node:fs');
process.env.DB_PATH=':memory:';
const app=require('../server');

(async()=>{
  const server=app.listen(0,'127.0.0.1');
  let browser;
  try {
    await new Promise(resolve=>server.once('listening',resolve));
    browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
    const ui=await browser.newPage({viewport:{width:420,height:900},deviceScaleFactor:2,colorScheme:'light',reducedMotion:'reduce'});
    await ui.addInitScript(()=>localStorage.setItem('iu_welcome_motion_v1','1'));
    await ui.goto(`http://127.0.0.1:${server.address().port}/practice-lab`);
    const card=ui.locator('main details.card').first();
    const screenshot=await card.screenshot({animations:'disabled'});
    const logo=fs.readFileSync(path.join(__dirname,'../public/images/logo.svg')).toString('base64');
    const frame=await browser.newPage({viewport:{width:1080,height:1920}});
    await frame.setContent(`<!doctype html><html lang="en"><meta charset="utf-8"><title>InteractUp explainer opening frame</title><style>
    *{box-sizing:border-box} body{margin:0;background:radial-gradient(ellipse at 68% 46%,#cfc0ff 0%,#e7dfff 31%,#fbf8f1 70%);color:#191335;font-family:Segoe UI,Arial,sans-serif}
    .frame{position:relative;height:1920px;overflow:hidden}.brand{position:absolute;left:92px;top:280px;display:flex;align-items:center;gap:24px;color:#4b367f;font-size:42px;font-weight:700;letter-spacing:.12em}
    .brand img{width:76px;height:76px}h1{position:absolute;left:92px;top:418px;margin:0;font-family:Georgia,serif;font-size:112px;line-height:1.01;letter-spacing:-.055em;font-weight:700}
    h1 b{color:#5831bd}.demo{position:absolute;left:92px;top:760px;width:866px;overflow:hidden;border:2px solid #322454;background:#fff;box-shadow:12px 22px 0 #332651,0 35px 65px #59428c50;border-radius:29px}
    .label{padding:23px 34px;background:#211638;color:#fff;font-size:30px;font-weight:700;letter-spacing:.16em}.demo img{width:100%;display:block}
    .caption{position:absolute;left:92px;top:1220px;width:866px;padding:27px 32px;border-radius:18px;background:#211638;color:#fff;font-size:50px;font-weight:600;line-height:1.18;text-align:center}
    </style><div class="frame"><div class="brand"><img src="data:image/svg+xml;base64,${logo}" alt="">INTERACTUP</div><h1>Got 30 seconds?<br><b>Take the mic.</b></h1><div class="demo"><div class="label">PRACTICE LAB</div><img alt="InteractUp’s guided first practice" src="data:image/png;base64,${screenshot.toString('base64')}"></div><div class="caption">Big presentation coming up?<br>Start with one short practice run.</div></div></html>`);
    await frame.screenshot({path:path.join(__dirname,'explainer-opening.png')});
    console.log('Opening frame: docs/explainer-opening.png (1080 × 1920)');
  } finally { await browser?.close(); server.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
