// node test/perf.mjs out.json [tiers=alta,media,baja] — relative cost of every template (SwiftShader, 256×160)
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const [out, tiersArg] = process.argv.slice(2);
const tiers = (tiersArg || 'alta,media,baja').split(',');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage();
await pg.setContent('<canvas id=c></canvas>');
await pg.addScriptTag({ path: '/home/claude/shadex/out/perf.js' });
const keys = await pg.evaluate(() => window.presetKeys());
const res = [];
for (const k of keys) for (const t of tiers) {
  const r = await pg.evaluate(([k, t]) => window.perf(k, t, 256, 160), [k, t]);
  res.push(r); console.log(JSON.stringify(r));
}
fs.writeFileSync(out, JSON.stringify(res, null, 1));
await b.close();
