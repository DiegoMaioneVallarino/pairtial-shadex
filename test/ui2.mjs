import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const errs=[];
for (const [n,vp] of [['mobile',{ width: 390, height: 844 }],['tablet',{ width: 1024, height: 768 }],['desk',{width:1440,height:860}]]) {
  const pg = await b.newPage({ viewport: vp, hasTouch: n!=='desk' });
  pg.on('pageerror', e => errs.push(n+' '+e.message));
  await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=silvana'); await pg.waitForTimeout(1000);
  if (n==='desk') { await pg.selectOption('.sx-header__mid select', 'paix'); await pg.waitForTimeout(600); }
  await pg.screenshot({ path: `out/${n}2.png` });
}
console.log(errs.join('\n')||'NO ERRORS'); await b.close();
