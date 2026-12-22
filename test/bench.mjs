// Device bench (quick run) end to end
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 500)); });
await pg.goto('file:///home/claude/shadex/dist/shadex-editor.html?bench'); await pg.waitForTimeout(2500);
console.log('bench open:', await pg.locator('.sxb').count());
await pg.click('.sxb [data-a="quick"]');
await pg.waitForFunction(() => /Listo|Cancelado/.test(document.querySelector('.sxb .st')?.textContent || ''), null, { timeout: 900000 });
console.log(await pg.locator('.sxb .st').textContent());
console.log('rows:', await pg.locator('.sxb tbody tr').count(), '· errors in table:', await pg.locator('.sxb tbody td.e:text("error")').count());
await pg.screenshot({ path: 'out/ab_bench.png' });
console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
