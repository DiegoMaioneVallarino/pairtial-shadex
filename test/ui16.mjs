// Phase II in the lab: inspect nodes (vector field, distance field, curves, grid), animated slice, back to the mesh
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=nebulosa'); await pg.waitForTimeout(2500);
await pg.click('button:has-text("Geometría")');
let prev = '';
const done = async () => { for (let i = 0; i < 400; i++) { const t = await pg.locator('.sx-geo__stats').textContent(); if (t && t !== prev && !/Cocinando/.test(t) && t.length > 8) { prev = t; return t.replace(/\s+/g, ' '); } await pg.waitForTimeout(250); } return 'TIMEOUT'; };
const sel = pg.locator('.sx-geo__srcrow select');
console.log('opciones:', (await sel.locator('option').allTextContents()).length);
await sel.selectOption('tpl:flujo'); console.log('flujo:', await done());
await pg.waitForTimeout(500); await pg.screenshot({ path: 'out/ab_f2_flujo.png' });
const see = async id => { await pg.locator(`.sx-geo__node[data-node="${id}"] .sx-geo__see`).click(); const r = await done(); console.log(`ver ${id}:`, r.slice(0, 140)); };
await see('curl'); await pg.waitForTimeout(600); await pg.screenshot({ path: 'out/ab_f2_curl.png' });
console.log('  barra de corte visible:', await pg.locator('.sx-geo__slice').isVisible(), '· viendo:', (await pg.locator('.sx-geo__seeing').textContent()).slice(0, 60));
await see('escultura'); await pg.locator('.sx-geo__slice [data-axis="xy"]').click(); await pg.waitForTimeout(600); await pg.screenshot({ path: 'out/ab_f2_sdf.png' });
await see('rodear'); await pg.waitForTimeout(600); await pg.screenshot({ path: 'out/ab_f2_rodear.png' });
await see('lineas'); await pg.waitForTimeout(400); await pg.screenshot({ path: 'out/ab_f2_lineas.png' });
await pg.locator('.sx-geo__seeing button').click(); console.log('volver:', (await done()).slice(0, 80));
await sel.selectOption('tpl:nube'); console.log('nube:', (await done()).slice(0, 100));
await see('rejilla'); await pg.waitForTimeout(500); await pg.screenshot({ path: 'out/ab_f2_rejilla.png' });
// animated noise: turn on evolution in the perlin node
await see('perlin');
const ev = pg.locator('.sx-geo__node[data-node="perlin"] .sx-geo__row:has-text("Evolución") input[type=range]');
await ev.evaluate(el => { el.value = '1.5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
console.log('perlin animado:', (await done()).slice(0, 140));
console.log('  botón animar visible:', await pg.locator('.sx-geo__slice button:has-text("Pausa")').isVisible());
const a = await pg.locator('.sx-geo__canvas--field').screenshot(); await pg.waitForTimeout(700); const c = await pg.locator('.sx-geo__canvas--field').screenshot();
console.log('  el corte cambia con el tiempo:', !a.equals(c));
await pg.screenshot({ path: 'out/ab_f2_perlin.png' });
for (const t of ['celulas', 'isla', 'remolino', 'bloques', 'pasillo', 'cubos', 'mar']) { await sel.selectOption('tpl:' + t); const r = await done(); console.log(`   ${t}: ${r.slice(0, 100)}`); await pg.waitForTimeout(300); await pg.screenshot({ path: `out/ab_f2_${t}.png` }); }
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
