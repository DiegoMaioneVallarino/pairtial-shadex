import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage(); await pg.goto('file:///home/claude/shadex/out/gen.html');
const res = await pg.evaluate(() => window.genSheet(Array.from({length: 8}, (_, i) => 'f' + (i * 7727).toString(36)), ['fibras','fibras','volumen','volumen']));
console.log('errors', res.filter(x => x.err).length, res.filter(x => x.err).map(x => x.err).join('\n'));
fs.writeFileSync('/home/claude/shadex/out/gen_new.json', JSON.stringify(res.map(x => ({ n: x.name, u: x.url }))));
await b.close();
