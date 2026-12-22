// Every number of a scene is editable: geometry parameters as sliders, module constants as parameters
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 600)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=musgofractal'); await pg.waitForTimeout(3000);
await pg.locator('.sx-layer').first().click(); await pg.waitForTimeout(800);
const geo = pg.locator('.sx-section:has-text("Geometría (parámetros del programa)")');
console.log('sección de geometría:', await geo.count());
const nodes = await pg.locator('.sx-geo-node').allTextContents();
console.log('nodos:', nodes.join(' | '));
const field = pg.locator('.sx-field:has(.sx-field__label:text-is("Numerador"))').first();
const num = field.locator('.sx-num');
const before = await num.inputValue();
await num.fill('5.8'); await num.dispatchEvent('change'); await pg.waitForTimeout(1500);
await pg.locator('.sx-layer').first().click(); await pg.waitForTimeout(600);
const prog = (await pg.locator('.sx-program-text').first().inputValue()).replace(/\s+/g, '');
console.log('prog', prog.slice(0, 260)); console.log('numerador', before, '→ programa contiene 5.8:', /"numerador":5\.8/.test(prog));
// a module constant that used to be fixed is now a slider too
for (const lbl of ['Giro del entorno', 'Entorno teñido con la paleta', 'Nitidez de los pulsos (translúcido)'])
  console.log(`«${lbl}»:`, await pg.locator(`.sx-field__label:text-is("${lbl}")`).count());
await pg.screenshot({ path: 'out/ab_geometria.png' });
const ok = /"numerador":5\.8/.test(prog) && (await geo.count()) > 0;
console.log(errs.length ? 'ERRORES\n' + errs.join('\n') : ok ? 'ui21 ok' : 'ui21 FALLA');
await b.close();
