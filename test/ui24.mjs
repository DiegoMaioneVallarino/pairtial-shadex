// Seventh batch: the hyperbolic disc and both tunnels open with only their controls, and their constants change the picture
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 600)); });
const heads = async () => (await pg.locator('.sx-subhead').allTextContents()).map(s => s.trim());
const shot = async () => (await pg.locator('canvas').first().screenshot()).toString('base64');
let ok = true;
const expect = (what, cond) => { console.log(`${cond ? 'ok  ' : 'FALLA'} ${what}`); ok &&= cond; };

for (const [preset, want, not] of [
  ['disco', ['Disco hiperbólico', 'Pantalla'], ['Bloques', 'Túnel poligonal']],
  ['tunelpoligono', ['Túnel poligonal'], ['Túnel de lava', 'Cámara', 'Luz', 'Trazado']],
  ['tunellava', ['Túnel de lava'], ['Túnel poligonal', 'Cámara', 'Atmósfera']],
]) {
  await pg.goto(`file:///home/claude/shadex/dist/shadex-editor.html?preset=${preset}`); await pg.waitForTimeout(5000);
  await pg.locator('.sx-layer').first().click(); await pg.waitForTimeout(800);
  const h = await heads();
  expect(`${preset}: grupos ${want.join(', ')}`, want.every(w => h.includes(w)));
  expect(`${preset}: sin ${not.join(', ')}`, not.every(w => !h.includes(w)));
}

// a tunnel constant changes the picture
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=tunelpoligono'); await pg.waitForTimeout(6000);
await pg.locator('.sx-layer').first().click(); await pg.waitForTimeout(800);
const before = await shot();
const f = pg.locator('.sx-field:has(.sx-field__label:text-is("Lados del polígono"))').first();
await f.locator('.sx-num').fill('6'); await f.locator('.sx-num').dispatchEvent('change'); await pg.waitForTimeout(3500);
expect('túnel: «Lados del polígono» cambia la imagen', before !== await shot());
// the exports (embed with the second pass, Shadertoy Image tab in a comment) are checked in test/export_post.ts
await pg.screenshot({ path: 'out/ui24.png' });
console.log(errs.length ? 'ERRORES\n' + errs.join('\n') : ok ? 'ui24 ok' : 'ui24 FALLA');
await b.close();
