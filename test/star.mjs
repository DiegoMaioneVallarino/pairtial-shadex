import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 900, height: 460 } });
await pg.goto('file:///home/claude/shadex/out/harness.html');
const err = await pg.evaluate(() => { const s = window.PRESETS.nebulosa(); s.layers = [s.layers[1]]; s.aspect=1;
  Object.assign(s.layers[0].shape.params, { density: 3, amount: 1, size: 6, twinkle: 0, speed: 0 }); return window.renderJSON(JSON.stringify(s), 1); });
if (err) console.log(err);
await pg.locator('#c').screenshot({ path: '/home/claude/shadex/out/star.png' });
await b.close();
