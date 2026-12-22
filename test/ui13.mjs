// Influence graph + any-layer sources + curves
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=crisol2'); await pg.waitForTimeout(3500);
await pg.click('button:has-text("Grafo de influencias")'); await pg.waitForTimeout(800);
const nodes = await pg.locator('.sx-graph__node[data-node]').count();
console.log('nodes:', nodes, 'edges before:', await pg.locator('.sx-graph__edge').count());
// remove an influence on the top layer first if it is full, then drag from bottom to top
const out = pg.locator('.sx-graph__out').first(), top = pg.locator('.sx-graph__node[data-node]').last();
const ob = await out.boundingBox(), tb = await top.boundingBox();
await pg.mouse.move(ob.x + ob.width / 2, ob.y + ob.height / 2); await pg.mouse.down();
await pg.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2, { steps: 12 }); await pg.mouse.up();
await pg.waitForTimeout(2500);
console.log('edges after drag:', await pg.locator('.sx-graph__edge').count(), 'toast:', (await pg.locator('.sx-toast').textContent().catch(() => '')) || '');
await pg.locator('.sx-graph__edge').last().click({ force: true }); await pg.waitForTimeout(500);
const side = pg.locator('.sx-graph__side');
for (const c of ['suave', 'umbral', 'pulso', 'invertida', 'ondas', 'escalones']) { await side.locator('.sx-field:has(.sx-field__label:text-is("Respuesta")) select').selectOption(c); await pg.waitForTimeout(900); }
for (const t of ['remap', 'time', 'mask', 'param', 'warp']) { await side.locator('.sx-field:has(.sx-field__label:text-is("Y la usa para")) select').selectOption(t); await pg.waitForTimeout(900); }
await side.locator('.sx-field:has(.sx-field__label:text-is("Su")) select').selectOption('relieve'); await pg.waitForTimeout(900);
await pg.click('button:has-text("Conexión al azar")').catch(() => {}); await pg.waitForTimeout(1500);
await pg.click('button:has-text("Recablear todo")'); await pg.waitForTimeout(2500);
await pg.screenshot({ path: 'out/ab_graph.png' });
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
