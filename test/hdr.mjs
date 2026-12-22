import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
for (const w of [1440, 1600, 1180]) { const pg = await b.newPage({ viewport: { width: w, height: 300 } }); await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=blank'); await pg.waitForTimeout(700); await pg.screenshot({ path: `out/hdr_${w}.png`, clip: { x: 0, y: 0, width: w, height: 62 } }); }
await b.close();
