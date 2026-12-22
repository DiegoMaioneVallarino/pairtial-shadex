import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=laminas'); await pg.waitForTimeout(2500);
await pg.click('.sx-layer >> text=Flor en láminas'); await pg.waitForTimeout(300);
console.log('op:', await pg.locator('.sx-field:has(.sx-field__label:text-is("Operación")) select').inputValue());
console.log('sheets:', await pg.locator('.sx-field:has(.sx-field__label:text-is("Láminas")) .sx-num').inputValue());
await pg.locator('summary:has-text("Láminas de glow")').scrollIntoViewIfNeeded(); await pg.screenshot({ path: 'out/n1.png' });
// switch op to intersect, then repeat polar
await pg.selectOption('.sx-field:has(.sx-field__label:text-is("Operación")) select', 'intersect'); await pg.waitForTimeout(500);
await pg.selectOption('.sx-field:has(.sx-field__label:text-is("Operación")) select', 'subtract'); await pg.waitForTimeout(300);
await pg.evaluate(() => document.querySelectorAll('.sx-section').forEach(d => { if (/Repetición en la capa/.test(d.querySelector('summary').textContent)) d.open = true; }));
await pg.selectOption('.sx-field:has(.sx-field__label:text-is("Modo")) select', 'polar'); await pg.waitForTimeout(700);
console.log('polar copies field:', await pg.locator('.sx-field:has(.sx-field__label:text-is("Copias")) .sx-num').count());
await pg.screenshot({ path: 'out/n2.png' });
// knot family select
await pg.selectOption('.sx-header__mid select', 'nudo'); await pg.waitForTimeout(1500);
await pg.click('.sx-layer >> text=Nudo (3, 2)'); await pg.waitForTimeout(300);
console.log('family:', await pg.locator('.sx-field:has(.sx-field__label:text-is("Familia")) select').inputValue());
await pg.selectOption('.sx-field:has(.sx-field__label:text-is("Familia")) select', '1'); await pg.waitForTimeout(800);
await pg.screenshot({ path: 'out/n3.png' });
// add a Hopf layer from the menu
await pg.selectOption('.sx-header__mid select', 'blank'); await pg.waitForTimeout(800);
await pg.click('.sx-btn--add'); await pg.click('.sx-add-item >> text=Fibración de Hopf'); await pg.waitForTimeout(1500);
console.log('hopf added:', await pg.locator('.sx-layer >> text=Fibración').count());
await pg.screenshot({ path: 'out/n4.png' });
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
