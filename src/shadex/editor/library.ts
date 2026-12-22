/**
 * Persistent scene library. One interface, three homes:
 *  - ClaudeDbStore : inside a published Claude artifact — the viewer's private subtree
 *                    (data/users/<id>/…), synced across their devices, invisible to others
 *  - IdbStore      : any other site/app — IndexedDB in this browser
 *  - MemoryStore   : last resort (private mode, storage blocked) — lost on reload, and says so
 */
import type { Scene } from '../core/ir';
import { validateScene } from '../core/export';

export interface LibraryItem {
  id: string;
  name: string;
  scene: Scene;
  thumb: string;      // small JPEG data URL
  created: number;
  updated: number;
  favorite: boolean;
  tags: string[];
}

export interface LibraryStore {
  readonly kind: 'cloud' | 'local' | 'memory';
  readonly label: string;
  list(): Promise<LibraryItem[]>;
  put(item: LibraryItem): Promise<void>;
  remove(id: string): Promise<void>;
}

const clean = (raw: unknown): LibraryItem | null => {
  const r = raw as Partial<LibraryItem> | undefined;
  if (!r || typeof r.id !== 'string') return null;
  const scene = validateScene(r.scene);
  if (!scene) return null;
  return {
    id: r.id, name: String(r.name ?? scene.name ?? 'Sin título'), scene,
    thumb: typeof r.thumb === 'string' && r.thumb.startsWith('data:image/') ? r.thumb : '',
    created: Number(r.created) || Date.now(), updated: Number(r.updated) || Date.now(),
    favorite: !!r.favorite, tags: Array.isArray(r.tags) ? r.tags.map(String).slice(0, 20) : [],
  };
};

/* Claude artifact db ---------------------------------------------------------------------- */
type DocSnap = { id: string; exists: boolean; data(): Record<string, unknown> | undefined };
type ClaudeDb = {
  collection(path: string): {
    doc(id: string): { set(d: Record<string, unknown>): Promise<void>; delete(): Promise<void> };
    where(f: string, op: string, v: unknown): { limit(n: number): { get(): Promise<{ docs: DocSnap[] }> } };
  };
};

export class ClaudeDbStore implements LibraryStore {
  readonly kind = 'cloud' as const;
  readonly label = 'En tu cuenta · privada, en todos tus dispositivos';
  constructor(private db: ClaudeDb, private uid: string) {}
  private coll() { return this.db.collection(`data/users/${this.uid}`); }
  private docId(id: string) { return `sx-${id.replace(/[^A-Za-z0-9_-]/g, '')}`; }
  async list() {
    const snap = await this.retry(() => this.coll().where('kind', '==', 'shadex-scene').limit(1000).get());
    return snap.docs.map(d => clean(d.data())).filter((x): x is LibraryItem => !!x);
  }
  async put(item: LibraryItem) {
    await this.retry(() => this.coll().doc(this.docId(item.id)).set({ kind: 'shadex-scene', v: 1, ...JSON.parse(JSON.stringify(item)) }));
  }
  async remove(id: string) { await this.retry(() => this.coll().doc(this.docId(id)).delete()); }
  /** one retry on a transient error, as the platform recommends */
  private async retry<T>(fn: () => Promise<T>): Promise<T> {
    try { return await fn(); } catch (e) {
      if ((e as { code?: string }).code !== 'unavailable') throw e;
      await new Promise(r => setTimeout(r, 400 + Math.random() * 600));
      return fn();
    }
  }
}

/* IndexedDB ------------------------------------------------------------------------------- */
export class IdbStore implements LibraryStore {
  readonly kind = 'local' as const;
  readonly label = 'En este navegador';
  private dbp: Promise<IDBDatabase>;
  constructor(name = 'shadex') {
    this.dbp = new Promise((res, rej) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('library', { keyPath: 'id' });
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  }
  private async tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.dbp;
    return new Promise((res, rej) => {
      const r = fn(db.transaction('library', mode).objectStore('library'));
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async list() { return (await this.tx('readonly', s => s.getAll())).map(clean).filter((x): x is LibraryItem => !!x); }
  async put(item: LibraryItem) { await this.tx('readwrite', s => s.put(JSON.parse(JSON.stringify(item)))); }
  async remove(id: string) { await this.tx('readwrite', s => s.delete(id)); }
}

export class MemoryStore implements LibraryStore {
  readonly kind = 'memory' as const;
  readonly label = 'Solo en esta sesión: se perderá al recargar';
  private items = new Map<string, LibraryItem>();
  async list() { return [...this.items.values()]; }
  async put(item: LibraryItem) { this.items.set(item.id, JSON.parse(JSON.stringify(item))); }
  async remove(id: string) { this.items.delete(id); }
}

const withTimeout = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<null>(r => setTimeout(() => r(null), ms))]);

/** Pick the best home available here. Never throws. */
export async function detectStore(): Promise<LibraryStore> {
  const use = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude?.use;
  if (typeof use === 'function') {
    try {
      const [db, user] = await Promise.all([withTimeout(use('db'), 10000), withTimeout(use('user'), 10000)]);
      const uid = user ? await withTimeout((user as { id(): Promise<string | null> }).id(), 10000) : null;
      if (db && uid) return new ClaudeDbStore(db as ClaudeDb, uid);
    } catch { /* fall through */ }
  }
  try {
    if (typeof indexedDB !== 'undefined') {
      const s = new IdbStore();
      await s.list();
      return s;
    }
  } catch { /* blocked (private mode, sandbox) */ }
  return new MemoryStore();
}

/** Save files: platform download when inside Claude, a normal link elsewhere. */
export async function saveFile(filename: string, data: string): Promise<'saved' | 'declined' | 'unavailable'> {
  const use = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude?.use;
  if (typeof use === 'function') {
    const dl = await withTimeout(use('downloads'), 3000) as { save(r: { filename: string; data: string }): Promise<unknown> } | null;
    if (dl) {
      try { await dl.save({ filename, data }); return 'saved'; } catch (e) {
        const code = (e as { code?: string }).code;
        return code === 'declined' || code === 'rate_limited' ? 'declined' : 'unavailable';
      }
    }
  }
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'text/plain' }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    return 'saved';
  } catch { return 'unavailable'; }
}

/* binary files ------------------------------------------------------------------------------ */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (d: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** uncompressed (store) zip: the files go in byte-for-byte */
export function zipStore(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let off = 0;
  for (const f of files) {
    const nm = enc.encode(f.name), crc = crc32(f.data);
    const lh = new Uint8Array(30 + nm.length), lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(8, 0, true); lv.setUint32(14, crc, true);
    lv.setUint32(18, f.data.length, true); lv.setUint32(22, f.data.length, true); lv.setUint16(26, nm.length, true); lh.set(nm, 30);
    const ch = new Uint8Array(46 + nm.length), cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint32(16, crc, true);
    cv.setUint32(20, f.data.length, true); cv.setUint32(24, f.data.length, true); cv.setUint16(28, nm.length, true); cv.setUint32(42, off, true); ch.set(nm, 46);
    parts.push(lh, f.data); central.push(ch); off += lh.length + f.data.length;
  }
  const cdSize = central.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, cdSize, true); ev.setUint32(16, off, true);
  const out = new Uint8Array(off + cdSize + 22); let o = 0;
  for (const p of [...parts, ...central, end]) { out.set(p, o); o += p.length; }
  return out;
}
/** Save a binary file. Inside Claude only some extensions can be downloaded, so other formats travel in a .zip. */
export async function saveBinary(filename: string, data: Uint8Array): Promise<{ status: 'saved' | 'declined' | 'unavailable'; as: string }> {
  const use = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude?.use;
  if (typeof use === 'function') {
    const dl = await withTimeout(use('downloads'), 3000) as { save(r: { filename: string; data: Uint8Array }): Promise<unknown> } | null;
    if (dl) {
      const allowed = /\.(gif|png|jpe?g|webp|txt|json|md|csv|html|svg|pdf|zip)$/i.test(filename);
      const name = allowed ? filename : `${filename}.zip`;
      const payload = allowed ? data : zipStore([{ name: filename, data }]);
      try { await dl.save({ filename: name, data: payload }); return { status: 'saved', as: name }; } catch (e) {
        const code = (e as { code?: string }).code;
        return { status: code === 'declined' || code === 'rate_limited' ? 'declined' : 'unavailable', as: name };
      }
    }
  }
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data as BlobPart], { type: 'application/octet-stream' }));
    a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    return { status: 'saved', as: filename };
  } catch { return { status: 'unavailable', as: filename }; }
}
