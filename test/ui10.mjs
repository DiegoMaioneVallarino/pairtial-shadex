// Viaje fractal shape + Emisión material
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=espejo'); await pg.waitForTimeout(2500);
await pg.click('.sx-layer >> text=Espejo fractal'); await pg.waitForTimeout(1500);
const obj = pg.locator('.sx-field:has(.sx-field__label:text-is("Lectura del rayo")) select');
console.log('modo:', await obj.inputValue());
for (const v of ['1','2','3','0']) { await obj.selectOption(v); await pg.waitForTimeout(1500); }
console.log('mirror field:', await pg.locator('.sx-field__label:text-is("Reflejo de espejo")').count());
await pg.screenshot({ path: 'out/ab_ui3.png' });
// switch material to glass → dispersion slider present
const mat = pg.locator('.sx-field:has(.sx-field__label:text-is("Material")) select');
if (await mat.count()) { await mat.selectOption('glass'); await pg.waitForTimeout(800);
  console.log('dispersion field:', await pg.locator('.sx-field__label:text-is("Dispersión (arcoíris en el borde)")').count()); }
for (const p of ['membranas', 'celosiaespejo', 'dadoespejo', 'transmuta', 'membranasmar', 'nidogiroide', 'marabajo']) { await pg.selectOption('.sx-header__mid select', p); await pg.waitForTimeout(2500); }
await pg.click('.sx-btn--add'); await pg.click('.sx-add-item >> text=Viaje fractal'); await pg.waitForTimeout(1500);
console.log('accum added:', await pg.locator('.sx-layer >> text=Viaje fractal').count());
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
