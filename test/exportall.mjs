// compile every preset in EXPORT mode (Shadertoy / embed / page) and report GLSL errors
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage(); await pg.goto('file:///home/claude/shadex/out/exp.html');
console.log(await pg.evaluate(() => window.checkAll()));
await b.close();
