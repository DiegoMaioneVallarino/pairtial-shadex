import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const errs=[];
for (const [n,vp,mob] of [['desk',{width:1440,height:1000},false],['phone',{width:390,height:844},true],['tablet',{width:820,height:1180},true]]) {
  const pg = await b.newPage({ viewport: vp, deviceScaleFactor: mob?2:1, hasTouch: mob, isMobile: mob });
  pg.on('pageerror', e => errs.push(n+' '+e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(n+' '+m.text().slice(0,800)); });
  await pg.goto('file:///home/claude/shadex/dist/pairtial-shadex-demo.html'); await pg.waitForTimeout(3500);
  const st = await pg.evaluate(() => [...document.querySelectorAll('.shadex-piece')].map(e => e.dataset.shadex + ':' + (e.classList.contains('shadex-live')?'live':'wait') + ':' + e.querySelector('canvas').width + 'x' + e.querySelector('canvas').height));
  const contexts = await pg.evaluate(() => document.querySelectorAll('canvas').length);
  console.log(n, 'canvases(2D)=', contexts, st.join(' '));
  await pg.screenshot({ path: `out/demo_${n}.png`, fullPage: n!=='desk' ? false : true });
  if (n==='phone') { await pg.evaluate(() => window.scrollTo(0, 900)); await pg.waitForTimeout(1500); await pg.screenshot({ path: 'out/demo_phone2.png' }); }
  if (n==='desk') { await pg.click('#cmp'); await pg.waitForTimeout(700); await pg.screenshot({ path: 'out/demo_cmp.png' }); await pg.click('#cmp');
    await pg.click('[data-q="0.35"]'); await pg.waitForTimeout(2500); console.log('q0.35:', await pg.evaluate(() => document.querySelector('.shadex-hud')?.innerText.split('\n')[0])); }
}
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
