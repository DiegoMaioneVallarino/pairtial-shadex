import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto('file:///home/claude/shadex/out/engine_gpu.html');
const res = await pg.evaluate(() => window.runParity());
let bad = 0;
for (const r of res) {
  if (r.err) { bad++; console.log('ERROR', r.name, r.err); continue; }
  const pass = r.p99 < 2e-3 && r.over < 0.02;
  if (!pass) bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${r.name.padEnd(48)} mediana ${r.median.toExponential(1)} · p99 ${r.p99.toExponential(1)} · máx ${r.max.toExponential(1)} · >1e-3: ${(r.over * 100).toFixed(2)}%`);
}
console.log(errs.join('\n') || '', bad ? `${bad} FALLOS de paridad` : 'paridad CPU/GPU ok');
await b.close(); process.exit(bad ? 1 : 0);
