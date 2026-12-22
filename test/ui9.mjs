// C+D: 3D volume shape, holofoil, glass dispersion
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=dado'); await pg.waitForTimeout(2500);
await pg.click('.sx-layer >> text=Dado holográfico'); await pg.waitForTimeout(400);
const obj = pg.locator('.sx-field:has(.sx-field__label:text-is("Objeto")) select');
console.log('objeto:', await obj.inputValue());
for (const v of ['0','2','3','4','5','6','1']) { await obj.selectOption(v); await pg.waitForTimeout(700); }
console.log('holo film field:', await pg.locator('.sx-field__label:text-is("Película (holo)")').count());
await pg.screenshot({ path: 'out/ab_ui3.png' });
// switch material to glass → dispersion slider present
const mat = pg.locator('.sx-field:has(.sx-field__label:text-is("Material")) select');
if (await mat.count()) { await mat.selectOption('glass'); await pg.waitForTimeout(800);
  console.log('dispersion field:', await pg.locator('.sx-field__label:text-is("Dispersión (arcoíris en el borde)")').count()); }
for (const p of ['celosia', 'tunel', 'giroide']) { await pg.selectOption('.sx-header__mid select', p); await pg.waitForTimeout(1800); }
await pg.click('.sx-btn--add'); await pg.click('.sx-add-item >> text=Volumen 3D'); await pg.waitForTimeout(1500);
console.log('volume added:', await pg.locator('.sx-layer >> text=Volumen 3D').count());
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
