import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage(); await pg.goto('file:///home/claude/shadex/out/gen.html');
const res = await pg.evaluate(() => window.genSheet(Array.from({length: 8}, (_, i) => 'o' + (i * 104729).toString(36)), ['orbe']));
console.log('errors', res.filter(x => x.err).length);
fs.writeFileSync('/home/claude/shadex/out/gen_orbe.json', JSON.stringify(res.map(x => ({ n: x.name, u: x.url }))));
await b.close();
