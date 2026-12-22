// A+B: new presets load, new inspector sections and controls work
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=pulso'); await pg.waitForTimeout(2500);
await pg.click('.sx-layer >> text=Anillo fractal'); await pg.waitForTimeout(400);
console.log('palette mode:', await pg.locator('.sx-field:has(.sx-field__label:text-is("Lectura de la paleta")) select').inputValue());
console.log('falloff:', await pg.locator('.sx-field:has(.sx-field__label:text-is("Caída del halo")) select').inputValue());
console.log('loop modes:', await pg.locator('select[title^="Ida y vuelta"]').evaluateAll(s => s.map(x => x.value).join(',')));
await pg.evaluate(() => document.querySelectorAll('.sx-section').forEach(d => { if (/Color y espectro|Deformación/.test(d.querySelector('summary').textContent)) d.open = true; }));
await pg.locator('summary:has-text("Color y espectro")').scrollIntoViewIfNeeded(); await pg.waitForTimeout(300);
await pg.screenshot({ path: 'out/ab_ui1.png' });
// toggle chroma off then on (structure change → recompile without errors)
const ca = pg.locator('.sx-field:has(.sx-field__label:text-is("Aberración cromática")) .sx-num');
await ca.fill('0'); await ca.press('Enter'); await pg.waitForTimeout(600);
await ca.fill('0.6'); await ca.press('Enter'); await pg.waitForTimeout(600);
// loop → ping-pong
await pg.selectOption('details[open] select[title^="Ida y vuelta"] >> nth=0', 'pp'); await pg.waitForTimeout(400);
// tonemap select in finish
await pg.click('.sx-layer >> text=Acabado').catch(() => {}); await pg.waitForTimeout(300);
const tm = pg.locator('.sx-field:has(.sx-field__label:text-is("Curva de tono")) select');
console.log('tonemap:', await tm.count() ? await tm.inputValue() : 'n/a');
if (await tm.count()) { await tm.selectOption('1'); await pg.waitForTimeout(500); }
// new presets
for (const p of ['nebulosa', 'arcoiris', 'nudo35']) { await pg.selectOption('.sx-header__mid select', p); await pg.waitForTimeout(1800); }
await pg.click('.sx-layer >> text=Nudo (3, 5)'); await pg.waitForTimeout(400);
console.log('colorBy:', await pg.locator('.sx-field:has(.sx-field__label:text-is("Color según")) select').inputValue());
await pg.screenshot({ path: 'out/ab_ui2.png' });
// add a procedural field layer from the menu
await pg.click('.sx-btn--add'); await pg.click('.sx-add-item >> text=Campo procedural'); await pg.waitForTimeout(1500);
console.log('field added:', await pg.locator('.sx-layer >> text=Campo procedural').count());
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
