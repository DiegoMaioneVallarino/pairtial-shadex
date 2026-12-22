import { randomProgram, measureProgram, programGLSL, hamming, describeProgram, DEFAULT_PROGRAM } from '../src/shadex/engine/program';
let s = 12345; const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
console.log('default', measureProgram(DEFAULT_PROGRAM));
const sigs: number[][] = []; const t0 = Date.now(); let costs: number[] = [], ms: number[] = [];
for (let i = 0; i < 40; i++) {
  const a = Date.now();
  const g = randomProgram(rand, { avoid: sigs.slice(-12) });
  ms.push(Date.now() - a);
  sigs.push(g.info.sig); costs.push(g.info.cost);
  const glsl = programGLSL(g.program, 'f');
  if (i < 8) console.log(i, g.info.radius.toFixed(2), g.info.lip.toFixed(2), g.info.fill.toFixed(3), g.info.cost, describeProgram(g.program).slice(0, 160));
}
let dmin = 99, dsum = 0, np = 0;
for (let i = 0; i < sigs.length; i++) for (let j = i + 1; j < sigs.length; j++) { const d = hamming(sigs[i], sigs[j]); dmin = Math.min(dmin, d); dsum += d; np++; }
console.log('time', Date.now() - t0, 'ms; per', Math.max(...ms), 'max; cost max', Math.max(...costs), 'mean dist', (dsum / np).toFixed(1), 'min', dmin);
