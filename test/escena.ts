// Escena programable: every module combination must compile and draw (browser harness)
import { PRESETS } from '../src/shadex/core/presets';
import '../src/shadex/core/generate';
import { compile } from '../src/shadex/core/compiler';
import { wrapFragment } from '../src/shadex/core/runtime';
import { ESCENA_MODES, ESCENA_PARAMS, ESCENA_PROGRAMS } from '../src/shadex/core/escena';
import { ESCENA_PRESETS } from '../src/shadex/core/escenaPresets';
(window as any).escenaCombos = (n: number) => {
  let s = 12345; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const out: { label: string; src: string }[] = [];
  const progs = Object.keys(ESCENA_PROGRAMS);
  for (let i = 0; i < n; i++) {
    const sc = PRESETS.tunelazulejos();
    const l = sc.layers[0];
    const label: string[] = [];
    for (const k of ESCENA_MODES) { const d = ESCENA_PARAMS.find(x => x.key === k)!; l.shape.params[k] = Math.floor(rnd() * (d.max + 1)); label.push(`${k}=${l.shape.params[k]}`); }
    const pk = progs[Math.floor(rnd() * progs.length)];
    l.shape.program = JSON.stringify(ESCENA_PROGRAMS[pk]);
    l.shape.params.pasos = 24;
    out.push({ label: `${pk} ${label.join(' ')}`, src: wrapFragment(compile(sc, 'export').source) });
  }
  for (const k of Object.keys(ESCENA_PRESETS)) out.push({ label: `plantilla ${k}`, src: wrapFragment(compile(PRESETS[k](), 'export').source) });
  return out;
};
