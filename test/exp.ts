import { PRESETS } from '../src/shadex/core/presets';
import { compile } from '../src/shadex/core/compiler';
import { wrapFragment } from '../src/shadex/core/runtime';
(window as any).checkAll = () => {
  const gl = document.createElement('canvas').getContext('webgl2')!;
  const out: string[] = [];
  for (const [k, f] of Object.entries(PRESETS)) {
    const s = f();
    for (const mode of ['export', 'runtime'] as const) {
      const sh = gl.createShader(gl.FRAGMENT_SHADER)!;
      gl.shaderSource(sh, wrapFragment(compile(s, mode).source)); gl.compileShader(sh);
      const ok = gl.getShaderParameter(sh, gl.COMPILE_STATUS);
      out.push(`${k}/${mode}: ${ok ? 'ok' : 'ERROR ' + gl.getShaderInfoLog(sh)?.slice(0, 200)}`);
    }
  }
  return out.join('\n');
};
