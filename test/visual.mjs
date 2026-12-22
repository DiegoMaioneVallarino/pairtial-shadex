// Visual regression. node test/visual.mjs [update]
//  update: (re)writes test/refs/<preset>.png · otherwise renders to out/visual/ and compares with the refs
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
import { execFileSync } from 'child_process';
const update = process.argv[2] === 'update';
const dir = update ? '/home/claude/shadex/test/refs' : '/home/claude/shadex/out/visual';
fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 700, height: 460 } });
await pg.goto('file:///home/claude/shadex/out/harness.html');
const keys = await pg.evaluate(() => Object.keys(window.PRESETS).filter(k => k !== 'blank' && !k.startsWith('__')));
const errs = [];
for (const k of keys) {
  const err = await pg.evaluate(k => window.renderPreset(k, 2.5), k);
  if (err) { errs.push(`${k}: ${String(err).slice(0, 200)}`); continue; }
  await pg.locator('#c').screenshot({ path: `${dir}/${k}.png` });
}
await b.close();
if (errs.length) console.log('RENDER ERRORS\n' + errs.join('\n'));
if (update) { console.log(`refs written: ${keys.length - errs.length}`); process.exit(errs.length ? 1 : 0); }
const out = execFileSync('python3', ['-I', '/home/claude/shadex/test/visual_cmp.py', '/home/claude/shadex/test/refs', dir], { encoding: 'utf8' });
console.log(out);
process.exit(errs.length || /FAIL/.test(out) ? 1 : 0);
