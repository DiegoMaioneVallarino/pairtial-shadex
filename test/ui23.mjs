// Sixth batch: relief, enamel, Cairo and blocks open with only their controls; the post-process pass
// (depth of field + bloom) changes the picture, (the exports are checked in test/export_post.ts)
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 600)); });
const heads = async () => (await pg.locator('.sx-subhead').allTextContents()).map(s => s.trim());
const shot = async () => (await pg.locator('canvas').first().screenshot()).toString('base64');
let ok = true;
const expect = (what, cond) => { console.log(`${cond ? 'ok  ' : 'FALLA'} ${what}`); ok &&= cond; };

for (const [preset, want, not] of [
  ['filigrana', ['Relieve extruido'], ['Pentágonos de El Cairo', 'Cámara', 'Luz', 'Trazado']],
  ['esmalte', ['Esmalte'], ['Relieve extruido', 'Cámara']],
  ['pentagonos', ['Pentágonos de El Cairo', 'Pantalla'], ['Bloques']],
  ['bloques', ['Bloques', 'Pantalla'], ['Pentágonos de El Cairo']],
]) {
  await pg.goto(`file:///home/claude/shadex/dist/shadex-editor.html?preset=${preset}`); await pg.waitForTimeout(5000);
  await pg.locator('.sx-layer').first().click(); await pg.waitForTimeout(800);
  const h = await heads();
  expect(`${preset}: grupos ${want.join(', ')}`, want.every(w => h.includes(w)));
  expect(`${preset}: sin ${not.join(', ')}`, not.every(w => !h.includes(w)));
}

// the post pass: the scene's finish has depth of field and bloom; turning them off changes the picture
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=filigrana'); await pg.waitForTimeout(6000);
const withPost = await shot();
const finishBtn = pg.locator('.sx-layer:has-text("Acabado"), button:has-text("Acabado"), .sx-item:has-text("Acabado")').first();
if (await finishBtn.count()) { await finishBtn.click(); await pg.waitForTimeout(600); }
const sec = pg.locator('.sx-section:has-text("Post-proceso")').first();
expect('sección de post-proceso en el acabado', (await sec.count()) > 0);
if (await sec.count()) {
  const hd = sec.locator('.sx-section__head, summary, button').first(); if (await hd.count()) { await hd.click().catch(() => {}); await pg.waitForTimeout(300); }
  for (const lbl of ['Profundidad de campo', 'Resplandor']) {
    const f = pg.locator(`.sx-field:has(.sx-field__label:text-is("${lbl}"))`).first();
    await f.locator('.sx-num').fill('0'); await f.locator('.sx-num').dispatchEvent('change'); await pg.waitForTimeout(800);
  }
  await pg.waitForTimeout(2500);
  expect('sin post-proceso la imagen cambia', withPost !== await shot());
}

// the exports (embed with the second pass, Shadertoy Image tab in a comment) are checked in test/export_post.ts
await pg.screenshot({ path: 'out/ui23.png' });
console.log(errs.length ? 'ERRORES\n' + errs.join('\n') : ok ? 'ui23 ok' : 'ui23 FALLA');
await b.close();
