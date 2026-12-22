import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const [name, ...times] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 900, height: 460 } });
pg.on('console', m => { if (m.type()==='error') console.log('CONSOLE', m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/out/harness.html');
for (const t of times) {
  const err = await pg.evaluate(([n,t]) => window.renderPreset(n, +t), [name,t]);
  if (err) console.log('ERR', err.slice(0,1500));
  await pg.locator('#c').screenshot({ path: `/home/claude/shadex/out/q_${name}_${t}.png` });
}
await b.close();
