// Procedural forms in the editor: the wand, the program controls, the lab
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 600)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=nebulosa'); await pg.waitForTimeout(2500);
const toasts = [];
for (let i = 0; i < 8; i++) {
  const t0 = Date.now();
  await pg.click('.sx-btn:has-text("Generar")'); await pg.waitForTimeout(900);
  toasts.push(`${(await pg.locator('.sx-toast').textContent())?.trim()} (${Date.now() - t0} ms)`);
}
console.log('varita:\n  ' + toasts.join('\n  '));
await pg.screenshot({ path: 'out/ab_forma_varita.png' });
// a procedural form layer, added from the menu
await pg.click('.sx-btn--add'); await pg.waitForTimeout(300);
await pg.click('.sx-add-item:has-text("Forma procedural")'); await pg.waitForTimeout(1200);
console.log('inspector con programa:', await pg.locator('.sx-program').count());
const prog0 = await pg.locator('.sx-program').textContent();
await pg.click('button:has-text("Forma nueva")'); await pg.waitForTimeout(900);
const prog1 = await pg.locator('.sx-program').textContent();
await pg.click('button:has-text("Variar")'); await pg.waitForTimeout(900);
console.log('programa:', prog0?.slice(0, 90), '\n  nuevo:', prog1?.slice(0, 90), '\n  cambia:', prog0 !== prog1);
await pg.screenshot({ path: 'out/ab_forma_inspector.png' });
await pg.click('button:has-text("Abrir en el laboratorio")');
let st = '';
for (let i = 0; i < 240; i++) { st = (await pg.locator('.sx-geo__stats').textContent()) ?? ''; if (st.length > 8 && !/Cocinando/.test(st)) break; await pg.waitForTimeout(250); }
console.log('laboratorio:', st.replace(/\s+/g, ' ').slice(0, 140), '· nodos', await pg.locator('.sx-geo__node').count());
await pg.screenshot({ path: 'out/ab_forma_lab.png' });
console.log(errs.length ? 'ERRORES\n' + errs.join('\n') : 'ui19 ok');
await b.close();
