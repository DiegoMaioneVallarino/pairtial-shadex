import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const src = fs.readFileSync('/home/claude/shadex/ref/user_sphere.glsl', 'utf8');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage(); await pg.goto('file:///home/claude/shadex/out/refrender.html');
for (const t of [0, 6]) {
  const url = await pg.evaluate(([s, t]) => window.renderRaw(s, 734, 411, t), [src, t]);
  fs.writeFileSync(`/home/claude/shadex/out/ref_sphere_${t}.png`, Buffer.from(url.split(',')[1], 'base64'));
}
await b.close(); console.log('ok');
