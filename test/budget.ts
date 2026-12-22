// Cost budget: every template must fit the budget at least at the low tier; heavy ones at high tier are listed.
import { PRESETS, PRESET_LABELS } from '../src/shadex/core/presets';
import '../src/shadex/core/generate';
import { compile } from '../src/shadex/core/compiler';
import { applyQuality, sceneCost, COST_BUDGET } from '../src/shadex/core/quality';
let fail = 0, heavy = 0;
const rows: string[] = [];
for (const k of Object.keys(PRESETS)) {
  if (k === 'blank') continue;
  const s = PRESETS[k]();
  const [a, m, b] = (['alta', 'media', 'baja'] as const).map(t => sceneCost(applyQuality(s, t)));
  const kb = compile(s, 'export').source.length / 1024;
  const bad = b > COST_BUDGET * 1.25 || kb > 96;
  if (bad) fail++;
  if (a > COST_BUDGET) heavy++;
  rows.push(`${bad ? 'FAIL' : a > COST_BUDGET ? 'heavy' : 'ok   '} ${k.padEnd(15)} alta ${a.toFixed(2).padStart(5)} · media ${m.toFixed(2).padStart(5)} · baja ${b.toFixed(2).padStart(5)} · ${kb.toFixed(1)} KB  ${PRESET_LABELS[k] ?? ''}`);
}
console.log(rows.join('\n'));
console.log(`\nbudget ${COST_BUDGET}: ${heavy} heavy at high quality (they drop a tier on mid-range phones), ${fail} failing`);
process.exit(fail ? 1 : 0);
