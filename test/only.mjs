import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const [name, t, ...idx] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 900, height: 460 } });
await pg.goto('file:///home/claude/shadex/out/harness.html');
for (const i of idx) {
  const err = await pg.evaluate(([n,t,i]) => window.renderPresetOnly(n, +t, +i), [name,t,i]);
  if (err) console.log('ERR', err.slice(0,800));
  await pg.locator('#c').screenshot({ path: `/home/claude/shadex/out/o_${name}_${i}.png` });
}
await b.close();
