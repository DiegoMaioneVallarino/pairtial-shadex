import { PRESETS } from '../src/shadex/core/presets';
import '../src/shadex/core/generate';
import { toEmbed, toShadertoy } from '../src/shadex/core/export';
const f = PRESETS.filigrana(), plain = PRESETS.truchet();
const r = { embedPost: toEmbed(f).includes('u_bloom'), toyPost: toShadertoy(f).includes('iChannel0 = Buffer A'), embedPlain: toEmbed(plain).includes('u_bloom') };
console.log(JSON.stringify(r)); if (!r.embedPost || !r.toyPost || r.embedPlain) process.exit(1);
