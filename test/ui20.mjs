// Escena programable in the editor: add, templates, new, vary, edit as text, round trip through the lab
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 600)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=blank'); await pg.waitForTimeout(2000);
await pg.click('.sx-btn--add'); await pg.waitForTimeout(300);
await pg.click('.sx-add-item:has-text("Escena programable")'); await pg.waitForTimeout(2500);
const desc = async () => (await pg.locator('.sx-program').first().textContent())?.trim().slice(0, 110);
console.log('añadida:', await desc());
await pg.selectOption('select[aria-label="Cargar una plantilla de escena"]', 'musgofractal'); await pg.waitForTimeout(2500);
const d1 = await desc(); console.log('plantilla musgo:', d1);
await pg.click('button:has-text("Escena nueva")'); await pg.waitForTimeout(2500);
const d2 = await desc(); console.log('escena nueva:', d2);
await pg.click('button:has-text("Variar")'); await pg.waitForTimeout(2000);
await pg.click('button:has-text("Editar programa")'); await pg.waitForTimeout(300);
await pg.fill('.sx-program-text', JSON.stringify({ forma: { op: 'sdf2.anillo', p: { radio: 0.3, grosor: 0.1 } } }));
await pg.click('button:has-text("Aplicar programa")'); await pg.waitForTimeout(2000);
const d3 = await desc(); console.log('programa escrito a mano:', d3);
await pg.screenshot({ path: 'out/ab_escena_inspector.png' });
await pg.click('button:has-text("Abrir en el laboratorio")');
for (let i = 0; i < 200; i++) { const st = (await pg.locator('.sx-geo__stats').textContent()) ?? ''; if (st.length > 8 && !/Cocinando/.test(st)) break; await pg.waitForTimeout(250); }
console.log('laboratorio: nodos', await pg.locator('.sx-geo__node').count());
// change the ring's radius in the lab and bring it back
const use = pg.locator('button:has-text("Usar en")').first();
console.log('botón «Usar en…»:', await use.count());
await use.click(); await pg.waitForTimeout(800);
const toast = (await pg.locator('.sx-toast').textContent())?.trim();
console.log('aviso:', toast);
await pg.screenshot({ path: 'out/ab_escena_lab.png' });
await pg.keyboard.press('Escape'); await pg.waitForTimeout(1500);
console.log('tras volver:', await desc());
const ok = d1 !== d2 && /anillo/i.test(d3 ?? '') && /usa ahora/.test(toast ?? '');
console.log(errs.length ? 'ERRORES\n' + errs.join('\n') : ok ? 'ui20 ok' : 'ui20 FALLA');
await b.close();
