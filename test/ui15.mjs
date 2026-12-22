// Geometry lab: templates, incremental recook, journey layer → mesh, .glb export
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=celosiaespejo'); await pg.waitForTimeout(3000);
await pg.click('button:has-text("Geometría")');
let prev = '';
const done = async () => { for (let i = 0; i < 240; i++) { const t = await pg.locator('.sx-geo__stats').textContent(); if (t && t !== prev && /triángulos|problemas|Falta|salida/.test(t) && !/Cocinando/.test(t)) { prev = t; return t; } await pg.waitForTimeout(250); } return 'TIMEOUT'; };
console.log('origen inicial:', await pg.locator('.sx-geo__srcrow select').inputValue());
console.log('1)', await done());
await pg.screenshot({ path: 'out/ab_geo_viaje.png' });
await pg.locator('.sx-geo__srcrow select').selectOption('tpl:escultura'); console.log('2) escultura:', await done());
// palette change → only colour + material recook
await pg.locator('.sx-geo__node[data-node="color"] .sx-geo__pal input').first().evaluate(el => { el.value = '#000000'; el.dispatchEvent(new Event('input', { bubbles: true })); });
await pg.waitForTimeout(400); console.log('3) paleta:', await done());
// a shape slider → recut
const slider = pg.locator('.sx-geo__node[data-node="ruido"] input[type=range]').first();
await slider.evaluate(el => { el.value = '0.3'; el.dispatchEvent(new Event('input', { bubbles: true })); });
await pg.waitForTimeout(400); console.log('4) amplitud:', await done());
await pg.screenshot({ path: 'out/ab_geo_escultura.png' });
for (const t of ['giroide', 'menger', 'columna', 'kaliset', 'flythrough', 'celosia']) { await pg.locator('.sx-geo__srcrow select').selectOption('tpl:' + t); const r = await done(); console.log(`   ${t}: ${r.replace(/\s+/g, ' ').slice(0, 110)}`); await pg.screenshot({ path: `out/ab_geo_${t}.png` }); }
const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 15000 }), pg.click('button:has-text("Exportar .glb")')]);
const path = 'out/lab_export.glb'; await dl.saveAs(path);
const buf = fs.readFileSync(path);
console.log('5) descarga:', dl.suggestedFilename(), buf.length, 'bytes · magic', buf.subarray(0, 4).toString());
// closing disposes the viewer; reopening keeps the document
await pg.click('.sx-modal__head .sx-iconbtn'); await pg.waitForTimeout(300);
prev = ''; await pg.click('button:has-text("Geometría")'); console.log('6) reabrir:', (await done()).slice(0, 60), '· origen', await pg.locator('.sx-geo__srcrow select').inputValue());
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
