const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const axe=require('axe-core');
process.env.DB_PATH=':memory:';
const app=require('../server');

(async()=>{
  const server=app.listen(0,'127.0.0.1');
  let browser;
  try {
    await new Promise(resolve=>server.once('listening',resolve));
    const base=`http://127.0.0.1:${server.address().port}`;
    browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
    for(const theme of ['light','dark']){
      const context=await browser.newContext({colorScheme:theme,viewport:{width:320,height:640}});
      const page=await context.newPage();
      await page.goto(base+'/about');
      const dialog=page.locator('#welcomeGuide[open]'), button=dialog.getByRole('button',{name:'Continue to InteractUp'});
      await dialog.waitFor();
      assert.equal(await button.isDisabled(),true);
      assert.equal(await page.locator('#welcomeGuideVideo').evaluate(el=>el.paused),true);
      await page.evaluate(axe.source);
      const {violations}=await page.evaluate(()=>window.axe.run('#welcomeGuide',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
      assert.deepEqual(violations.map(v=>v.id),[],theme);
      await page.keyboard.press('Escape');
      assert.equal(await dialog.isVisible(),true);
      assert.equal(await page.locator('#welcomeGuideTranscript').getAttribute('open'),'');
      await dialog.getByRole('button',{name:'I’ve read the introduction'}).click();
      await page.keyboard.press('Enter');
      assert.equal(await dialog.count(),0);
      assert.equal(await page.locator('main').evaluate(el=>el===document.activeElement),true);
      await page.goto(base+'/');
      assert.equal(await dialog.count(),0);
      assert.equal(await page.locator('#homeExplainerVideo').isVisible(),true);
      await page.reload();
      assert.equal(await dialog.count(),0);
      await context.close();
    }

    const viewer=await browser.newPage();
    await viewer.goto(base+'/speaker-booth');
    const player=viewer.locator('#welcomeGuideVideo'), proceed=viewer.locator('#welcomeGuideContinue');
    await player.evaluate(video=>{video.preload='metadata';video.load();});
    await viewer.waitForFunction(()=>document.getElementById('welcomeGuideVideo').readyState>=1);
    await player.evaluate(async video=>{video.muted=true;video.currentTime=video.duration-0.2;await video.play();});
    await viewer.waitForFunction(()=>document.getElementById('welcomeGuideStatus').textContent.includes('skipped'));
    assert.equal(await proceed.isDisabled(),true);
    await player.evaluate(async video=>{video.currentTime=0;video.playbackRate=8;await video.play();});
    await viewer.waitForFunction(()=>!document.getElementById('welcomeGuideContinue').disabled);
    await proceed.click();
    assert.equal(await viewer.locator('#welcomeGuide[open]').count(),0);
    await viewer.evaluate(()=>localStorage.removeItem('iu_welcome_motion_v1'));
    await viewer.reload();
    assert.equal(await viewer.locator('#welcomeGuide[open]').count(),0,'cookie fallback remembers completion');
    const signedIn=await browser.newContext();
    const jar=await signedIn.request.get(base+'/login');
    const csrf=(await signedIn.cookies()).find(cookie=>cookie.name==='iu_csrf').value;
    assert.equal(jar.status(),200);
    assert.equal((await signedIn.request.post(base+'/login',{form:{email:'member@interactup.in',password:'Member@123456',_csrf:csrf}})).status(),200);
    const memberPage=await signedIn.newPage();
    await memberPage.goto(base+'/');
    assert.equal(await memberPage.locator('#welcomeGuide').count(),0);
    assert.equal(await memberPage.locator('#homeExplainerVideo').isVisible(),true);
    console.log('PASS — first-visit modal in both themes, transcript and keyboard path, seek detection, actual playback, remembered visits, and signed-in exemption');
  } finally { await browser?.close();server.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
