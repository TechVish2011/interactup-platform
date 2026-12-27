const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const axe=require('axe-core');
process.env.DB_PATH=':memory:';
const app=require('../server');
const publicPages=['/','/about','/login','/register','/initiatives','/initiatives/fluency-weekend-sessions','/projects','/projects/mystery-audit','/experiences','/experiences/new-delhi-immersion','/community','/speaker-booth','/streak-arena','/certificates?code=IU-CERT-2026-0001','/contact','/practice-lab','/practice-progress','/learning-tracks','/chapters','/watch'];
const memberPages=['/dashboard','/practice-partners','/account-tools','/chapters','/speaker-booth','/projects/mystery-audit'];
const adminPages=['/admin','/admin/tasks','/chapters/organizer','/opportunity-management'];

(async()=>{
  const server=app.listen(0,'127.0.0.1');
  let browser;
  try {
    await new Promise(resolve=>server.once('listening',resolve));
    const base=`http://127.0.0.1:${server.address().port}`;
    browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
    let checks=0,failures=0;
    await Promise.all(['light','dark'].map(async theme=>{
      const context=await browser.newContext({colorScheme:theme,reducedMotion:'reduce',viewport:{width:1366,height:820}});
      // The core-route checks exercise the returning-visitor state.
      await context.addInitScript(()=>localStorage.setItem('iu_welcome_motion_v1','1'));
      const page=await context.newPage();
      async function audit(route){
        const response=await page.goto(base+route,{waitUntil:'domcontentloaded'});
        assert.equal(response.status(),200,route);
        assert.equal(new URL(page.url()).pathname,new URL(base+route).pathname,route);
        assert.equal(await page.locator('html').getAttribute('data-theme'),theme,route);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${theme} ${route} horizontal overflow`);
        await page.evaluate(axe.source);
        const result=await page.evaluate(()=>window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
        checks++;
        for(const violation of result.violations){
          failures++;
          console.log(`${theme} ${route} ${violation.id}: ${violation.nodes.map(n=>`${n.target.join(' ')} ${n.any[0]?.message||''}`).join(' | ')}`);
        }
        const contrast=result.incomplete.find(rule=>rule.id==='color-contrast');
        if(contrast&&process.env.A11Y_VERBOSE)console.log(`MANUAL ${theme} ${route}: ${contrast.nodes.map(n=>n.target.join(' ')).join(' | ')}`);
      }
      async function login(email,password,target){
        await page.goto(base+'/login');
        await page.locator('#email').fill(email); await page.locator('#password').fill(password);
        await page.locator('form[action="/login"] button[type="submit"]').click();
        await page.waitForURL(base+target);
      }
      await page.goto(base+'/');
      await page.keyboard.press('Tab');
      assert.equal(await page.locator('.skip-link').evaluate(el=>el===document.activeElement),true);
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('main').evaluate(el=>el===document.activeElement),true);
      for(const route of publicPages)await audit(route);
      await page.setViewportSize({width:320,height:720});
      for(const route of ['/','/login','/register','/projects','/speaker-booth','/practice-lab','/learning-tracks','/practice-progress','/chapters','/watch'])await audit(route);
      await page.locator('#explainerVideo').evaluate(player=>{player.preload='metadata';player.load();});
      await page.waitForFunction(()=>document.getElementById('explainerVideo')?.readyState>=1);
      const media=await page.locator('#explainerVideo').evaluate(player=>{
        return {duration:player.duration,width:player.videoWidth,height:player.videoHeight,tracks:player.textTracks.length};
      });
      assert.equal(media.width,1080);
      assert.equal(media.height,1920);
      assert.equal(media.tracks,0);
      assert.ok(Math.abs(media.duration-36.5)<.08,`Unexpected voiceover cut duration: ${media.duration}`);
      await page.setViewportSize({width:1366,height:820});
      await login('member@interactup.in','Member@123456','/dashboard');
      for(const route of memberPages)await audit(route);
      await page.goto(base+'/dashboard');
      const sidebarContrast=await page.locator('.sidebar-name').evaluate(el=>{
        const luminance=channels=>channels.map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
        const color=css=>css.match(/[\d.]+/g).slice(0,3).map(Number);
        const text=luminance(color(getComputedStyle(el).color));
        const fills=getComputedStyle(el.closest('.sidebar')).backgroundImage.match(/rgb\([^)]*\)/g);
        return Math.min(...fills.map(fill=>{const bg=luminance(color(fill));return (Math.max(text,bg)+.05)/(Math.min(text,bg)+.05);}));
      });
      assert.ok(sidebarContrast>=4.5,`${theme} sidebar name contrast ${sidebarContrast}`);
      await page.setViewportSize({width:320,height:720});
      for(const route of ['/dashboard','/practice-partners','/account-tools'])await audit(route);
      await page.setViewportSize({width:1366,height:820});
      await context.clearCookies();
      await login('admin@interactup.in','Admin@123456','/admin');
      for(const route of adminPages)await audit(route);
      await page.setViewportSize({width:320,height:720});
      await audit('/');
      await page.locator('#menuBtn').focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('#menuBtn').getAttribute('aria-expanded'),'true');
      await page.getByRole('button',{name:'Explore'}).focus();
      await page.keyboard.press('Enter');
      const section=page.getByRole('link',{name:/Campus Chapters/}).first();
      assert.equal(await section.isVisible(),true);
      await section.focus();
      await page.keyboard.press('Escape');
      assert.equal(await page.getByRole('button',{name:'Explore'}).getAttribute('aria-expanded'),'false');
      assert.equal(await page.getByRole('button',{name:'Explore'}).evaluate(el=>el===document.activeElement),true);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#menuBtn').getAttribute('aria-expanded'),'false');
      await page.locator('#themeToggle').focus();
      await page.keyboard.press('Space');
      const changed=theme==='light'?'dark':'light';
      assert.equal(await page.locator('html').getAttribute('data-theme'),changed);
      await page.reload();
      assert.equal(await page.locator('html').getAttribute('data-theme'),changed);
      await context.close();
    }));
    console.log(`${checks} axe route/theme checks, ${failures} violations. Keyboard and theme persistence passed.`);
    if(failures)process.exitCode=1;
  } finally { await browser?.close(); server.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
