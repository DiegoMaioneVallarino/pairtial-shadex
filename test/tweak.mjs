// node test/tweak.mjs <preset> <time> '<json {shape:{},shade:{}}>' <out>
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const [name, t, patch, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 900, height: 460 } });
await pg.goto('file:///home/claude/shadex/out/harness.html');
const err = await pg.evaluate(([n, t, patch]) => { const s = window.PRESETS[n](); const P = JSON.parse(patch);
  const l = s.layers[s.layers.length - 1]; Object.assign(l.shape.params, P.shape || {}); Object.assign(l.shade.params, P.shade || {});
  return window.renderJSON(JSON.stringify(s), +t); }, [name, t, patch]);
if (err) console.log(err.slice(0, 1500));
await pg.locator('#c').screenshot({ path: `/home/claude/shadex/out/${out}.png` });
await b.close();
