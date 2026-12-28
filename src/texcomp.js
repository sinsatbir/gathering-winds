// Photo tiles compressed to the graphics chip's block format (BC1 on computers, ETC on phones) in background workers, with
// mipmaps: 8x less video memory and memory traffic than plain photos. Used where the chip
// supports it (practically every desktop and laptop); elsewhere the plain photo is used.
import * as THREE from 'three';

let etc = false;      // (set by photoFormat)
let workers = null, seq = 0, broken = false;
export const compressorBroken = () => broken;
const waiting = new Map();
export function canCompress(renderer) {
  return !!renderer.extensions.get('WEBGL_compressed_texture_s3tc') && typeof OffscreenCanvas !== 'undefined';
}
// the format this chip can take for photos: BC1 (computers), ETC (phones), or null
export function photoFormat(renderer, force) {
  if (typeof OffscreenCanvas === 'undefined') return null;
  if (canCompress(renderer) && force !== 'etc') return 'bc1';
  if (!renderer.extensions.get('WEBGL_compressed_texture_etc')) return null; etc = true; return 'etc';
}
function pool() {
  if (workers) return workers;
  const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));
  workers = [];
  for (let i = 0; i < n; i++) {
    const w = new Worker(new URL('./texcomp-worker.js', import.meta.url), { type: 'module' });
    w.busy = 0;
    // a worker that can't start (blocked by the page's security policy, say): stop compressing and
    // let every waiting tile fall back to the plain photo
    w.onerror = () => { broken = true; for (const p of waiting.values()) p.no(new Error('compressor unavailable')); waiting.clear(); };
    w.onmessage = (e) => { w.busy--; const p = waiting.get(e.data.id); waiting.delete(e.data.id); if (p) (e.data.error ? p.no(new Error(e.data.error)) : p.ok(e.data)); };
    workers.push(w);
  }
  return workers;
}
// ImageBitmap -> CompressedTexture (the bitmap is handed over to the worker and closed there)
export function compressBitmap(bitmap) {
  const ws = pool(), w = ws.reduce((a, b) => (b.busy < a.busy ? b : a));
  const id = ++seq;
  return new Promise((ok, no) => {
    if (broken) { no(new Error('compressor unavailable')); return; }
    const timer = setTimeout(() => { if (waiting.delete(id)) { w.busy--; no(new Error('compressor timed out')); } }, 20000);
    waiting.set(id, { ok: (v) => { clearTimeout(timer); ok(v); }, no: (er) => { clearTimeout(timer); no(er); } }); w.busy++;
    w.postMessage({ id, bitmap, etc }, [bitmap]);
  }).then(({ mips, width, height }) => {
    const t = new THREE.CompressedTexture(mips, width, height, etc ? THREE.RGB_ETC2_Format : THREE.RGB_S3TC_DXT1_Format, THREE.UnsignedByteType);
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  });
}
