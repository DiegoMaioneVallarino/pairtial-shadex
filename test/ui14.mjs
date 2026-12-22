// Explore: parents → breed, taste learning + persistence, novelty search, gradation params in the inspector
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs=[]; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type()==='error') errs.push(m.text().slice(0,1500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?preset=celosiagrad'); await pg.waitForTimeout(3500);
const grad = await pg.locator('.sx-field__label:text-is("Gradación")').count();
console.log('gradation field in inspector:', grad);
await pg.click('button:has-text("Explorar")');
const ready = async () => { for (let i = 0; i < 120; i++) { if (await pg.locator('.sx-xcard.is-loading').count() === 0 && await pg.locator('.sx-xcard').count() >= 6) return; await pg.waitForTimeout(500); } };
await ready();
console.log('taste line:', await pg.locator('.sx-xtaste').textContent());
console.log('breed disabled before:', await pg.locator('button:has-text("Criar 6 hijos")').isDisabled());
await pg.locator('.sx-parentbtn').nth(0).click(); await pg.locator('.sx-parentbtn').nth(2).click();
console.log('parents marked:', await pg.locator('.sx-xcard.is-parent').count(), '·', await pg.locator('.sx-xparents').textContent());
await pg.click('button:has-text("Criar 6 hijos")'); await ready();
const names = await pg.locator('.sx-xname').allTextContents();
console.log('children:', names.join(' | '));
console.log('generation line:', await pg.locator('.sx-xparents').textContent());
// second generation from two children
await pg.locator('.sx-parentbtn').nth(1).click(); await pg.locator('.sx-parentbtn').nth(4).click();
await pg.click('button:has-text("Criar 6 hijos")'); await ready();
console.log('gen 2:', (await pg.locator('.sx-xname').first().textContent()));
// novelty search on
await pg.locator('label:has-text("Buscar lo nuevo") input').check();
await pg.click('button:has-text("Generar 6")'); await ready();
console.log('novelty batch:', await pg.locator('.sx-xcard').count());
console.log('taste line after:', await pg.locator('.sx-xtaste').textContent());
await pg.screenshot({ path: 'out/ab_explore_evo.png' });
const stored = await pg.evaluate(() => ({ taste: JSON.parse(localStorage.getItem('shadex:taste:v1') || 'null'), seen: JSON.parse(localStorage.getItem('shadex:seen:v1') || '[]').length }));
console.log('stored taste events:', stored.taste?.events, 'seen fingerprints:', stored.seen);
await pg.click('button:has-text("Olvidar")'); await pg.waitForTimeout(300);
console.log('after forget:', await pg.locator('.sx-xtaste').textContent());
// use one: loads into the editor
await pg.locator('.sx-xcard .sx-chip:text-is("Usar")').first().click(); await pg.waitForTimeout(2500);
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
