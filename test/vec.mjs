import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage(); await pg.goto('file:///home/claude/shadex/out/harness.html');
const out = await pg.evaluate(() => {
  const r = {}; for (const n of ['liquido','flor','materiallab','bisel','silvana','pairtial','glass']) { window.renderPreset(n, 1); }
  return 'ok';
});
await b.close(); console.log(out);
