// Fifth batch: the new templates open in the editor, show only the controls of their modules, and their
// constants (crater rings, the star nest, the glow) are sliders that change the picture
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 600)); });
const heads = async () => (await pg.locator('.sx-subhead').allTextContents()).map(s => s.trim());
const shot = async () => (await pg.locator('canvas').first().screenshot()).toString('base64');
let ok = true;
const expect = (what, cond) => { console.log(`${cond ? 'ok  ' : 'FALLA'} ${what}`); ok &&= cond; };

for (const [preset, want, not] of [
  ['crateres', ['Cráteres', 'Pantalla'], ['Nido de estrellas', 'Cubos isométricos', 'Luz', 'Trazado']],
  ['nidodeformado', ['Nido de estrellas', 'Kaliset 4D', 'Campo de Kali'], ['Cráteres', 'Brillo fractal']],
  ['brillofractal', ['Brillo fractal', 'Onda de pantalla', 'Estrella'], ['Nido de estrellas', 'Pantalla']],
]) {
  await pg.goto(`file:///home/claude/shadex/dist/shadex-editor.html?preset=${preset}`); await pg.waitForTimeout(3500);
  await pg.locator('.sx-layer').first().click(); await pg.waitForTimeout(800);
  const h = await heads();
  expect(`${preset}: grupos ${want.join(', ')}`, want.every(w => h.includes(w)));
  expect(`${preset}: sin ${not.join(', ')}`, not.every(w => !h.includes(w)));
}

// a crater constant changes the picture
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=crateres'); await pg.waitForTimeout(3500);
await pg.locator('.sx-layer').first().click(); await pg.waitForTimeout(800);
const a = await shot();
const field = pg.locator('.sx-field:has(.sx-field__label:text-is("Curvas de nivel"))').first();
await field.locator('.sx-num').fill('24'); await field.locator('.sx-num').dispatchEvent('change'); await pg.waitForTimeout(1200);
const f2 = pg.locator('.sx-field:has(.sx-field__label:text-is("Finura del borde"))').first();
await f2.locator('.sx-num').fill('60'); await f2.locator('.sx-num').dispatchEvent('change'); await pg.waitForTimeout(1500);
expect('cráteres: «Curvas de nivel» y «Finura del borde» cambian la imagen', a !== await shot());

// the four-layer template loads within the uniform budget
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=nidoorbes'); await pg.waitForTimeout(4500);
expect('nidoorbes: cuatro capas', (await pg.locator('.sx-layer:has-text("Escena programable")').count()) === 4);
const diag = await pg.locator('.sx-diag').first().textContent().catch(() => '');
console.log('diagnóstico:', diag);
await pg.screenshot({ path: 'out/ui22.png' });
console.log(errs.length ? 'ERRORES\n' + errs.join('\n') : ok ? 'ui22 ok' : 'ui22 FALLA');
await b.close();
