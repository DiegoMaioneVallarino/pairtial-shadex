// Diversity of the wand: distinct shader programs and near-repeats among consecutive draws, before (old mix) and now.
import { generate, crucible, ARCHETYPES, noveltyOf, sceneFingerprint, sigBits, rng, type Archetype } from '../src/shadex/core/generate';
import { compile } from '../src/shadex/core/compiler';
import { sceneCost } from '../src/shadex/core/quality';
const N = +(process.argv[2] ?? 200);
const OLD = ARCHETYPES.map(a => a.id).filter(a => a !== 'crisol' && a !== 'forma') as Archetype[];
const oldDraw = (sd: string) => { const r = rng('old' + sd); return r.chance(0.33) ? crucible(sd) : generate(sd, r.pick(OLD)); };
function run(label: string, draw: (sd: string) => ReturnType<typeof generate>) {
  const keys = new Map<string, number>(), srcs = new Set<string>(); let near = 0, t = 0, costs: number[] = [];
  const prints: string[][] = [], sigs: number[][] = [];
  for (let i = 0; i < N; i++) {
    const a = Date.now(); const s = draw('d' + i); t += Date.now() - a;
    // skeleton: what each visible layer is, without numbers (program bodies keep only their operators)
    const sk = s.layers.filter(l => l.visible).map(l => `${l.shape.type}/${l.shade.type}/${Math.round(l.shape.params.reading ?? l.shape.params.kind ?? l.shape.params.motif ?? 0)}/${(l.shape.program ?? '').replace(/"p":\{[^}]*\}/g, '')}`).sort().join('|');
    keys.set(sk, (keys.get(sk) ?? 0) + 1);
    srcs.add(compile(s, 'export').source.replace(/[0-9.]+/g, '#'));   // program text without numbers
    if (noveltyOf(s, prints.slice(-10), sigs.slice(-10)) < 0.25) near++;
    prints.push(sceneFingerprint(s)); if (s.meta?.sig) sigs.push(sigBits(s.meta.sig));
    costs.push(sceneCost(s));
  }
  costs.sort((a, b) => a - b);
  let coll = 0; for (const c of keys.values()) coll += (c / N) ** 2;
  console.log(`${label}: ${N} draws · ${keys.size} distinct skeletons · P(two draws share a skeleton) ≈ ${(coll * 100).toFixed(2)}% · ${srcs.size} distinct GLSL programs · near-repeats of the last 10: ${(near / N * 100).toFixed(1)}% · ${(t / N).toFixed(0)} ms/draw · cost p50 ${costs[N >> 1]} p95 ${costs[Math.floor(N * 0.95)]}`);
}
run('antes (mezcla anterior)', oldDraw);
run('ahora (varita)', sd => generate(sd));
run('solo formas', sd => generate(sd, 'forma'));
