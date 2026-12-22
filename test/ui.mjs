import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 860 } });
const errs = [];
pg.on('console', m => { if (m.type()==='error' || m.type()==='warning') errs.push(m.type()+': '+m.text().slice(0,400)); });
pg.on('pageerror', e => errs.push('PAGEERROR '+e.message));
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=silvana');
await pg.waitForTimeout(1500);
await pg.screenshot({ path: 'out/ui_1.png' });
// switch preset
await pg.selectOption('.sx-header__mid select', 'pairtial');
await pg.waitForTimeout(800);
await pg.screenshot({ path: 'out/ui_2.png' });
// add a shape
await pg.click('.sx-btn--add');
await pg.waitForTimeout(200);
await pg.screenshot({ path: 'out/ui_3.png' });
await pg.click('.sx-add-item >> nth=2');
await pg.waitForTimeout(600);
// drag on canvas
const c = await pg.locator('.sx-canvas').boundingBox();
await pg.mouse.move(c.x + c.width/2, c.y + c.height/2); await pg.mouse.down();
await pg.mouse.move(c.x + c.width/2 - 120, c.y + c.height/2 + 40, { steps: 6 }); await pg.mouse.up();
await pg.waitForTimeout(500);
await pg.screenshot({ path: 'out/ui_4.png' });
// undo twice
await pg.keyboard.press('Control+z'); await pg.keyboard.press('Control+z');
await pg.waitForTimeout(300);
// background & finish inspector
await pg.click('.sx-layer >> text=Fondo'); await pg.waitForTimeout(200);
await pg.screenshot({ path: 'out/ui_5.png' });
// export
await pg.click('.sx-btn--primary'); await pg.waitForTimeout(400);
await pg.screenshot({ path: 'out/ui_6.png' });
const embed = await pg.inputValue('.sx-code');
const fs = await import('fs');
fs.writeFileSync('out/embed.html', `<!doctype html><body style="margin:0;padding:40px;background:#eee;width:700px">${embed}</body>`);
await pg.click('.sx-tab >> text=Enlace'); const link = await pg.inputValue('.sx-code');
console.log('link length', link.length);
// open link in fresh page
const pg2 = await b.newPage({ viewport: { width: 1200, height: 760 } });
pg2.on('pageerror', e => errs.push('PG2 '+e.message));
await pg2.goto(link); await pg2.waitForTimeout(1200);
console.log('pg2 name', await pg2.inputValue('.sx-name'));
// embed page
const pg3 = await b.newPage({ viewport: { width: 800, height: 600 } });
pg3.on('console', m => errs.push('EMBED '+m.type()+': '+m.text().slice(0,300)));
pg3.on('pageerror', e => errs.push('EMBED ERR '+e.message));
await pg3.goto('file:///home/claude/shadex/out/embed.html'); await pg3.waitForTimeout(1200);
await pg3.screenshot({ path: 'out/embed.png' });
// mobile
const pg4 = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
pg4.on('pageerror', e => errs.push('MOBILE '+e.message));
await pg4.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=silvana'); await pg4.waitForTimeout(1200);
await pg4.screenshot({ path: 'out/mobile.png', fullPage: false });
// tablet
const pg5 = await b.newPage({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true });
pg5.on('pageerror', e => errs.push('TABLET '+e.message));
await pg5.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=silvana'); await pg5.waitForTimeout(1200);
await pg5.screenshot({ path: 'out/tablet.png' });
console.log(errs.join('\n') || 'NO ERRORS');
await b.close();
