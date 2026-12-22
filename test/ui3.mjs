import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=materiallab'); await pg.waitForTimeout(1200); await pg.selectOption('.sx-header__mid select', 'materiallab'); await pg.waitForTimeout(600);
await pg.screenshot({ path: 'out/l1.png' });
// select first light row and drag its handle
await pg.click('.sx-layer >> text=Luz principal'); await pg.waitForTimeout(200);
const hnd = pg.locator('.sx-light-handle.is-active'); const bb = await hnd.boundingBox();
await pg.mouse.move(bb.x+bb.width/2, bb.y+bb.height/2); await pg.mouse.down();
await pg.mouse.move(bb.x-160, bb.y+200, { steps: 8 }); await pg.mouse.up(); await pg.waitForTimeout(400);
await pg.screenshot({ path: 'out/l2.png' });
// bevel preset
await pg.selectOption('.sx-header__mid select', 'bisel'); await pg.waitForTimeout(800);
await pg.click('.sx-layer >> text=Hexágono'); await pg.waitForTimeout(300);
await pg.screenshot({ path: 'out/l3.png' });
// add polygon shape on blank scene
await pg.selectOption('.sx-header__mid select', 'blank'); await pg.waitForTimeout(500);
await pg.click('.sx-btn--add'); await pg.click('.sx-add-item >> text=Rectángulo'); await pg.waitForTimeout(700);
await pg.screenshot({ path: 'out/l4.png' });
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
