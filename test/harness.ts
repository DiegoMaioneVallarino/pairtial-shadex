import { ShadexRenderer } from '../src/shadex/core/runtime';
import { PRESETS } from '../src/shadex/core/presets';
import '../src/shadex/core/generate';
(window as any).renderPreset = (name: string, time: number) => {
  const s = PRESETS[name]();
  const c = document.getElementById('c') as HTMLCanvasElement;
  c.width = Math.round(400 * s.aspect); c.height = 400;
  c.style.width = c.width + 'px'; c.style.height = '400px';
  const r = new ShadexRenderer(c);
  r.sync(s);
  r.draw(s, time);
  return r.lastError;
};
(window as any).renderPresetOnly = (name: string, time: number, only: number) => {
  const s = PRESETS[name]();
  s.layers.forEach((l, i) => { l.visible = i === only; });
  const c = document.getElementById('c') as HTMLCanvasElement;
  c.width = Math.round(400 * s.aspect); c.height = 400;
  c.style.width = c.width + 'px'; c.style.height = '400px';
  const r = new ShadexRenderer(c); r.sync(s); r.draw(s, time);
  return r.lastError;
};
(window as any).renderJSON = (json: string, time: number) => {
  const s = JSON.parse(json);
  const c = document.getElementById('c') as HTMLCanvasElement;
  c.width = Math.round(400 * s.aspect); c.height = 400;
  c.style.width = c.width + 'px'; c.style.height = '400px';
  const r = new ShadexRenderer(c); r.sync(s); r.draw(s, time);
  return r.lastError;
};
(window as any).PRESETS = PRESETS;
