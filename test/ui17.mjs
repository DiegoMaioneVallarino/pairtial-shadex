// Phase III in the lab: templates, edges, add/remove nodes, wire inputs, text params, import a model, instanced export
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=nebulosa'); await pg.waitForTimeout(2500);
await pg.click('button:has-text("Geometría")');
let prev = '';
const done = async () => { for (let i = 0; i < 400; i++) { const t = await pg.locator('.sx-geo__stats').textContent(); if (t && t !== prev && !/Cocinando/.test(t) && t.length > 8) { prev = t; return t.replace(/\s+/g, ' '); } await pg.waitForTimeout(250); } return 'TIMEOUT'; };
const sel = pg.locator('.sx-geo__srcrow select');
for (const t of ['jarron', 'panel', 'erizo', 'salomonica', 'lampara']) { await sel.selectOption('tpl:' + t); console.log(`${t}: ${(await done()).slice(0, 130)}`); await pg.waitForTimeout(300); await pg.screenshot({ path: `out/ab_f3_${t}.png` }); }
// edges
await pg.click('.sx-geo__wirebtn'); await pg.waitForTimeout(400); await pg.screenshot({ path: 'out/ab_f3_panel_wire.png' });
console.log('aristas activas:', await pg.locator('.sx-geo__wirebtn.is-on').count());
await pg.click('.sx-geo__wirebtn');
// add a node after «superficie»-less template: lampara → add «Reducir polígonos» after loft
await pg.locator('.sx-geo__node[data-node="loft"] .sx-geo__add').selectOption('geo.reducir');
console.log('añadir reducir:', (await done()).slice(0, 130));
console.log('  nodo nuevo:', await pg.locator('.sx-geo__node[data-node="reducir"]').count(), '· color lee:', (await pg.locator('.sx-geo__node[data-node="color"] .sx-geo__wire').first().inputValue()));
await pg.locator('.sx-geo__node[data-node="reducir"] .sx-geo__x').click();
console.log('quitar reducir:', (await done()).slice(0, 80), '· color lee:', await pg.locator('.sx-geo__node[data-node="color"] .sx-geo__wire').first().inputValue());
// edit a text parameter (the jar profile)
await sel.selectOption('tpl:jarron'); await done();
const ta = pg.locator('.sx-geo__node[data-node="perfil"] textarea');
await ta.evaluate(el => { el.value = '0, -1; 0.7, -0.9; 0.4, 0.2; 0.6, 1'; el.dispatchEvent(new Event('input', { bubbles: true })); });
console.log('perfil editado:', (await done()).slice(0, 120));
await pg.screenshot({ path: 'out/ab_f3_jarron_edit.png' });
// a new free node, then wire it as the piece of «copiar»
await pg.locator('.sx-geo__addfree select').selectOption('geo.toro');
await pg.waitForTimeout(600);
await pg.locator('.sx-geo__node[data-node="copiar"] .sx-geo__wire').first().selectOption('toro');
console.log('pieza = toro:', (await done()).slice(0, 120));
// import a model
await pg.locator('input[type=file][accept=".obj,.glb,.gltf"]').setInputFiles('/tmp/panel.obj');
console.log('modelo importado:', (await done()).slice(0, 140));
await pg.locator('.sx-geo__node[data-node="modelo"] .sx-geo__add').selectOption('geo.extruir');
console.log('  + extruir:', (await done()).slice(0, 120));
await pg.screenshot({ path: 'out/ab_f3_import.png' });
// instanced export
await sel.selectOption('tpl:erizo'); await done();
console.log('casilla instancias visible:', await pg.locator('.sx-geo__inst').isVisible(), '· marcada:', await pg.locator('.sx-geo__inst input').isChecked());
const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 20000 }), pg.click('button:has-text("Exportar .glb")')]);
await dl.saveAs('out/erizo_inst.glb'); const buf = fs.readFileSync('out/erizo_inst.glb');
const jl = buf.readUInt32LE(12), json = JSON.parse(buf.subarray(20, 20 + jl).toString());
console.log('glb:', (buf.length / 1024).toFixed(0), 'KB · extensiones', json.extensionsRequired, '· nodos', json.nodes.length);
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
