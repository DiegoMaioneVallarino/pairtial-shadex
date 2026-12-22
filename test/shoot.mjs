import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const names = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 900, height: 420 } });
pg.on('console', m => { if (m.type()==='error') console.log('CONSOLE', m.text().slice(0,800)); });
await pg.goto('file:///home/claude/shadex/out/harness.html');
for (const n of names) {
  const err = await pg.evaluate(([n]) => window.renderPreset(n, 6.0), [n]);
  if (err) console.log(n, 'ERR', err.slice(0,800));
  await pg.locator('#c').screenshot({ path: `/home/claude/shadex/out/p_${n}.png` });
}
await b.close();
