// Phase 2 engine checks (node): taste bends the generator, breeding stays valid and within budget, wiring is sound.
import { generate, breed, setTaste, crucible } from '../src/shadex/core/generate';
import { emptyTaste, learn, topTraits, traits, novelty } from '../src/shadex/core/taste';
import { validateScene } from '../src/shadex/core/export';
import { sceneCost, COST_BUDGET } from '../src/shadex/core/quality';
let fail = 0;
const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log('FAIL', m); } };
const N = 300;
const count = (pred: (s: ReturnType<typeof generate>) => boolean) => { let n = 0; for (let i = 0; i < N; i++) if (pred(generate('t' + i))) n++; return n; };
setTaste(null);
const base = count(s => s.meta?.archetype === 'viaje');
const t = emptyTaste();
for (let i = 0; i < 12; i++) learn(t, generate('v' + i, 'viaje'), 3);
setTaste(t);
const biased = count(s => s.meta?.archetype === 'viaje');
console.log(`viaje without taste ${base}/${N}, with taste ${biased}/${N}; top: ${topTraits(t, 4).join(', ')}`);
ok(biased > base * 1.4, 'taste should raise liked archetype');
ok(biased < N * 0.9, 'taste should not take over everything');
setTaste(null);
// breeding
let over = 0, invalid = 0, badFrom = 0, curves = 0, infl = 0;
for (let i = 0; i < 120; i++) {
  const a = generate('pa' + i), b = i % 2 ? crucible('pb' + i) : generate('pb' + i);
  const c = breed(a, b, 'c' + i, 1 + (i % 5));
  if (!validateScene(JSON.parse(JSON.stringify(c)))) invalid++;
  if (sceneCost(c) > COST_BUDGET * 1.35) over++;
  c.layers.forEach((l, k) => (l.influences ?? []).forEach(f => {
    infl++; if (f.curve && f.curve !== 'lineal') curves++;
    if (f.source === 'layer' && !c.layers.slice(0, k).some(x => x.id === f.from)) badFrom++;
  }));
  ok(c.layers.length >= 1 && c.layers.length <= 5, 'child layer count ' + c.layers.length);
  ok(traits(c).length > 3, 'traits');
}
console.log(`breed: invalid ${invalid}, over budget ${over}, dangling from ${badFrom}, shaped curves ${curves}/${infl}`);
ok(!invalid, 'children validate'); ok(over <= 6, 'children mostly within budget'); ok(!badFrom, 'no dangling sources');
// novelty
ok(novelty([0, 0, 0], []) > novelty([0, 0, 0], [[0, 0, 0.01]]), 'novelty decreases near archive');
console.log(fail ? `${fail} FAILED` : 'evo ok');
process.exit(fail ? 1 : 0);
