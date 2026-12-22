import { generate, mutate, breed, ARCHETYPES } from '../src/shadex/core/generate';
import { ShadexRenderer } from '../src/shadex/core/runtime';
import { compile } from '../src/shadex/core/compiler';
import { wrapFragment } from '../src/shadex/core/runtime';
(window as any).genSheet = (seeds: string[], archs: (string|null)[], mutateFrom?: string) => {
  const c = document.getElementById('c') as HTMLCanvasElement; c.width = 320; c.height = 200;
  const r = new ShadexRenderer(c);
  const gl2 = document.createElement('canvas').getContext('webgl2')!;
  const out: { url: string; name: string; err?: string }[] = [];
  const base = mutateFrom ? generate(mutateFrom, archs[0] as any) : null;
  seeds.forEach((sd, i) => {
    const s = archs[0] === 'breed' ? breed(generate('pa' + sd), generate('pb' + sd), sd, i + 1)
      : base ? (i === 0 ? base : mutate(base, sd, 0.3)) : generate(sd, (archs[i % archs.length] ?? undefined) as any);
    // export-mode compile check
    const sh = gl2.createShader(gl2.FRAGMENT_SHADER)!; gl2.shaderSource(sh, wrapFragment(compile(s, 'export').source)); gl2.compileShader(sh);
    const err = gl2.getShaderParameter(sh, gl2.COMPILE_STATUS) ? undefined : gl2.getShaderInfoLog(sh)?.slice(0, 200);
    r.sync(s); r.draw(s, 3.2);
    out.push({ url: c.toDataURL('image/png'), name: s.name, err: err || r.lastError || undefined });
  });
  return out;
};
