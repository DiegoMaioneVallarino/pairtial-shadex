import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const errs = [];
const open = async (url) => { const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type()==='error') errs.push(m.text().slice(0,300)); }); await pg.goto(url); await pg.waitForTimeout(1200); return pg; };
const toast = pg => pg.locator('.sx-toast').innerText();
for (const url of ['http://localhost:8765/index.html?preset=blank', 'http://localhost:8765/mock.html?preset=blank']) {
  console.log('==', url.split('/').pop());
  let pg = await open(url);
  // generate
  await pg.click('.sx-btn:has-text("Generar")'); await pg.waitForTimeout(500);
  console.log('generated:', await pg.inputValue('.sx-name'));
  // explore
  await pg.click('.sx-btn:has-text("Explorar")');
  await pg.waitForFunction(() => document.querySelectorAll('.sx-xcard img').length >= 6, null, { timeout: 60000 });
  console.log('explore thumbs:', await pg.locator('.sx-xcard img').count());
  await pg.screenshot({ path: `out/x_${url.includes('mock')?'mock':'idb'}_1.png` });
  await pg.click('.sx-xcard >> nth=0 >> .sx-chip:has-text("Variar esta")');
  await pg.waitForFunction(() => document.querySelectorAll('.sx-xcard img').length >= 6 && !document.querySelector('.sx-xcard.is-loading'), null, { timeout: 60000 });
  console.log('variations:', (await pg.locator('.sx-xname').allInnerTexts()).slice(0,2).join(' | '));
  await pg.click('.sx-xcard >> nth=1 >> .sx-chip[title="Guardar en la biblioteca"]'); await pg.waitForTimeout(400);
  console.log('heart toast:', await toast(pg));
  await pg.click('.sx-xcard >> nth=2 >> .sx-chip:has-text("Usar")'); await pg.waitForTimeout(500);
  console.log('using:', await pg.inputValue('.sx-name'));
  // save current with ctrl+s
  await pg.keyboard.press('Control+s'); await pg.waitForTimeout(600);
  console.log('save toast:', await toast(pg));
  // library
  await pg.click('.sx-btn:has-text("Biblioteca")'); await pg.waitForTimeout(800);
  console.log('library status:', await pg.locator('.sx-modal .sx-hintline').first().innerText(), '| cards:', await pg.locator('.sx-modal .sx-xcard').count());
  await pg.click('.sx-modal .sx-xcard >> nth=0 >> .sx-chip[title="Marcar como favorita"]'); await pg.waitForTimeout(300);
  await pg.fill('.sx-search', 'zzzz'); await pg.waitForTimeout(200); console.log('search none:', await pg.locator('.sx-modal .sx-empty').count());
  await pg.fill('.sx-search', ''); await pg.waitForTimeout(200);
  // rename
  await pg.dblclick('.sx-modal .sx-xcard >> nth=0 >> .sx-xname'); await pg.keyboard.press('Control+a'); await pg.keyboard.type('Mi favorita'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(400);
  await pg.screenshot({ path: `out/x_${url.includes('mock')?'mock':'idb'}_2.png` });
  // export library
  await pg.click('.sx-btn:has-text("Exportar biblioteca")'); await pg.waitForTimeout(500);
  if (url.includes('mock')) console.log('downloads.save called:', await pg.evaluate(() => window.__saved));
  // delete second card (two clicks)
  const n0 = await pg.locator('.sx-modal .sx-xcard').count();
  await pg.click('.sx-modal .sx-xcard >> nth=1 >> .sx-chip[title="Eliminar"]'); await pg.click('.sx-modal .sx-xcard >> nth=1 >> .sx-chip:has-text("¿Eliminar?")'); for (let w = 0; w < 30 && await pg.locator('.sx-modal .sx-xcard').count() === n0; w++) await pg.waitForTimeout(100);
  console.log('cards before/after delete:', n0, await pg.locator('.sx-modal .sx-xcard').count());
  if (!url.includes('mock')) {
    // reload: persists in IndexedDB
    await pg.close(); pg = await open(url);
    await pg.click('.sx-btn:has-text("Biblioteca")'); await pg.waitForTimeout(800);
    console.log('after reload:', await pg.locator('.sx-modal .sx-xcard').count(), 'cards; first:', await pg.locator('.sx-modal .sx-xname').first().innerText());
    await pg.click('.sx-modal .sx-xcard >> nth=0 >> .sx-chip:has-text("Abrir")'); await pg.waitForTimeout(500);
    console.log('opened:', await pg.inputValue('.sx-name'));
  } else {
    console.log('cloud docs keys:', await pg.evaluate(() => [...window.__docs.keys()].join(', ')));
  }
  await pg.close();
}
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
