// Tejido 2D shape + new journeys
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=perspex'); await pg.waitForTimeout(2500);
await pg.click('.sx-layer >> text=Telaraña de perspex'); await pg.waitForTimeout(1500);
const obj = pg.locator('.sx-field:has(.sx-field__label:text-is("Motivo")) select');
console.log('modo:', await obj.inputValue());
for (const v of ['0','2','3','1']) { await obj.selectOption(v); await pg.waitForTimeout(1500); }
console.log('mirror field:', await pg.locator('.sx-field__label:text-is("Contornos de tinta")').count());
await pg.screenshot({ path: 'out/ab_ui3.png' });
// switch material to glass → dispersion slider present
const mat = pg.locator('.sx-field:has(.sx-field__label:text-is("Material")) select');
if (await mat.count()) { await mat.selectOption('glass'); await pg.waitForTimeout(800);
  console.log('dispersion field:', await pg.locator('.sx-field__label:text-is("Dispersión (arcoíris en el borde)")').count()); }
for (const p of ['anillos', 'flujo', 'subdivision', 'telarana', 'vuelo', 'pasillo', 'bloques', 'cubos']) { await pg.selectOption('.sx-header__mid select', p); await pg.waitForTimeout(2500); }
await pg.click('.sx-btn--add'); await pg.click('.sx-add-item >> text=Tejido 2D'); await pg.waitForTimeout(1500);
console.log('weave added:', await pg.locator('.sx-layer >> text=Tejido 2D').count());
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
