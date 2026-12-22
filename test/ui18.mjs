// Phase IV in the lab: templates, slice of a field made from a mesh, subdivide after a node, LOD export
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=nebulosa'); await pg.waitForTimeout(2500);
await pg.click('button:has-text("Geometría")');
let prev = '';
const done = async () => { for (let i = 0; i < 480; i++) { const t = await pg.locator('.sx-geo__stats').textContent(); if (t && t !== prev && !/Cocinando/.test(t) && t.length > 8) { prev = t; return t.replace(/\s+/g, ' '); } await pg.waitForTimeout(250); } return 'TIMEOUT'; };
const sel = pg.locator('.sx-geo__srcrow select');
for (const t of ['pieza', 'criatura', 'rotura', 'fusion', 'lamina', 'reconstruida']) { await sel.selectOption('tpl:' + t); console.log(`${t}: ${(await done()).slice(0, 120)}`); await pg.waitForTimeout(300); await pg.screenshot({ path: `out/ab_f4_${t}.png` }); }
// the field made from the torus mesh, as a GPU slice
await sel.selectOption('tpl:fusion'); await done();
await pg.locator('.sx-geo__node[data-node="campo"] .sx-geo__see').click();
console.log('ver campo desde malla:', (await done()).slice(0, 120));
await pg.locator('.sx-geo__slice [data-axis="xy"]').click(); await pg.waitForTimeout(800);
await pg.screenshot({ path: 'out/ab_f4_slice.png' });
// subdivide the extruded box of «criatura» one more level, after «extruir»
await sel.selectOption('tpl:lamina'); await done();
await pg.locator('.sx-geo__node[data-node="grosor"] .sx-geo__add').selectOption('geo.biselar');
console.log('bisel tras grosor:', (await done()).slice(0, 120));
// LOD export
await sel.selectOption('tpl:criatura'); await done();
await pg.locator('label:has-text("Niveles de detalle") input').check();
const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 30000 }), pg.click('button:has-text("Exportar .glb")')]);
await dl.saveAs('out/criatura_lod.glb'); const buf = fs.readFileSync('out/criatura_lod.glb');
const jl = buf.readUInt32LE(12), json = JSON.parse(buf.subarray(20, 20 + jl).toString());
console.log('glb LOD:', (buf.length / 1024).toFixed(0), 'KB · extensiones', json.extensionsUsed, '· mallas', json.meshes.length, '· triángulos', json.meshes.map(m => json.accessors[m.primitives[0].indices].count / 3).join(' → '));
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
