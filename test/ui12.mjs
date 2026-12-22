// Influences + Crisol + Cruzar
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=anillos'); await pg.waitForTimeout(3000);
// add a second layer and wire an influence on it
await pg.click('.sx-btn--add'); await pg.click('.sx-add-item >> text=Cinta'); await pg.waitForTimeout(2000);
await pg.evaluate(() => document.querySelectorAll('.sx-section').forEach(d => { if (/Influencias/.test(d.querySelector('summary').textContent)) d.open = true; }));
await pg.click('button:has-text("Añadir influencia")'); await pg.waitForTimeout(1500);
const tgt = pg.locator('.sx-field:has(.sx-field__label:text-is("Y la usa para")) select');
for (const v of ['remap', 'time', 'tint', 'mask', 'scale', 'param', 'warp']) { await tgt.selectOption(v); await pg.waitForTimeout(1200); }
await tgt.selectOption('param'); await pg.waitForTimeout(1200);
console.log('param select:', await pg.locator('.sx-field:has(.sx-field__label:text-is("Parámetro")) select').count());
await pg.locator('.sx-field:has(.sx-field__label:text-is("Lee")) select').selectOption('scene'); await pg.waitForTimeout(1200);
await pg.locator('.sx-field:has(.sx-field__label:text-is("Su")) select').selectOption('relieve'); await pg.waitForTimeout(1200);
await pg.click('button:has-text("Añadir influencia")'); await pg.waitForTimeout(1500);
console.log('influences:', await pg.locator('.sx-infl').count());
await pg.screenshot({ path: 'out/ab_ui4.png' });
// crisol templates
for (const p of ['crisol1', 'crisol2']) { await pg.selectOption('.sx-header__mid select', p); await pg.waitForTimeout(3000); }
// Explore: crisol style + cross
await pg.click('button:has-text("Explorar")'); await pg.waitForTimeout(1500);
await pg.selectOption('.sx-xbar select >> nth=0', 'crisol');
await pg.click('button:has-text("Generar 6")');
await pg.waitForFunction(() => document.querySelectorAll('.sx-xcard:not(.is-loading)').length >= 6, null, { timeout: 400000 });
console.log('crisol cards:', await pg.locator('.sx-xcard img').count());
await pg.click('.sx-xcard >> nth=0 >> button:has-text("Cruzar")');
await pg.waitForFunction(() => document.querySelectorAll('.sx-xcard:not(.is-loading)').length >= 6, null, { timeout: 400000 });
console.log('crossed cards:', await pg.locator('.sx-xcard img').count());
await pg.screenshot({ path: 'out/ab_ui5.png' });
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
