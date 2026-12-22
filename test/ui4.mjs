import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=flor'); await pg.waitForTimeout(1200); await pg.selectOption('.sx-header__mid select', 'flor'); await pg.waitForTimeout(700);
// ribbon layer: deform section with animated twist
await pg.click('.sx-layer >> text=Cinta enmascarada'); await pg.waitForTimeout(300);
await pg.evaluate(() => document.querySelectorAll('.sx-section').forEach(d => { if (/Deformación|Máscara/.test(d.textContent)) d.open = true; }));
const v1 = await pg.locator('.sx-field.is-animated .sx-num').first().inputValue(); await pg.waitForTimeout(700);
const v2 = await pg.locator('.sx-field.is-animated .sx-num').first().inputValue();
console.log('animated slider moves:', v1, '->', v2);
await pg.locator('summary:has-text("Deformación")').scrollIntoViewIfNeeded();
await pg.screenshot({ path: 'out/s1.png' });
// toggle animation on "Ondular"
const wave = pg.locator('.sx-field:has(.sx-field__label:text-is("Ondular")) .sx-animbtn'); await wave.click(); await pg.waitForTimeout(300);
console.log('anim boxes after toggle:', await pg.locator('.sx-field:has(.sx-field__label:text-is("Ondular")) .sx-anim__box').count());
// group inspector
await pg.click('.sx-layer:has(.sx-ico--symbol) >> nth=0'); await pg.waitForTimeout(300);
await pg.screenshot({ path: 'out/s2.png' });
// change copies via number input
const cnt = pg.locator('.sx-field:has(.sx-field__label:text-is("Copias")) .sx-num'); await cnt.fill('5'); await cnt.press('Enter'); await pg.waitForTimeout(500);
// make a symbol out of Centro via ctrl+g, then set linear 3 copies
await pg.click('.sx-layer >> text=Centro'); await pg.keyboard.press('Control+g'); await pg.waitForTimeout(300);
await pg.selectOption('.sx-field:has(.sx-field__label:text-is("Disposición")) select', 'linear'); await pg.waitForTimeout(200);
const c2 = pg.locator('.sx-field:has(.sx-field__label:text-is("Copias")) .sx-num'); await c2.fill('3'); await c2.press('Enter'); await pg.waitForTimeout(600);
await pg.screenshot({ path: 'out/s3.png' });
// export glsl compiles? read shadertoy text length
await pg.click('.sx-btn--primary'); await pg.click('.sx-tab >> text=Shadertoy'); const gl = await pg.inputValue('.sx-code'); console.log('glsl chars', gl.length, 'has sx_pp anim:', gl.includes('sx_pp('));
await pg.click('.sx-tab >> text=Insertar en web'); const emb = await pg.inputValue('.sx-code');
const fs = await import('fs'); fs.writeFileSync('out/embed2.html', `<!doctype html><body style="margin:0;padding:20px;background:#ddd;width:600px">${emb}</body>`);
const p3 = await b.newPage({ viewport: { width: 640, height: 680 } }); p3.on('console', m => { if(m.type()==='error') errs.push('EMBED '+m.text().slice(0,500)); });
await p3.goto('file:///home/claude/shadex/out/embed2.html'); await p3.waitForTimeout(1200); await p3.screenshot({ path: 'out/s4.png' });
// undo all the way
for (let i=0;i<8;i++) await pg.keyboard.press('Escape');
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
