// A texture of many layers, each packed for the chip in the background and put in as it arrives (city.js, cityground.js)
import * as THREE from 'three';
import { compressBitmap, compressorBroken } from './texcomp.js';
import { trickleLayer } from './trickle.js';

export class Layers {
  constructor(renderer, n, { aniso = 4, wrap = false, pack = true, half = false } = {}) { Object.assign(this, { renderer, n, aniso, wrap, pack, half }); const e = new THREE.DataArrayTexture(new Uint8Array([128, 126, 122, 255]), 1, 1, 1); e.needsUpdate = true; this.u = { value: e }; this.tex = null; }
  get can() { return this.pack && !compressorBroken(); }
  // blocks made ready beforehand (tools/hongkong_bc1.py), with all smaller copies -> layer i
  async putPacked(i, blob, w, h) {
    const d = new Uint8Array(await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), M = []; for (let a = w, b = h; ; a = Math.max(1, a >> 1), b = Math.max(1, b >> 1)) { M.push([a, b, ((a + 3) >> 2) * ((b + 3) >> 2) * 8]); if (a === 1 && b === 1) break; }
    if (!this.tex) this._set(this._empty(M, w, h, THREE.RGB_S3TC_DXT1_Format)); let o = 0; M.forEach(([, , z], k) => { this.tex.mipmaps[k].data.set(d.subarray(o, o + z), z * i); o += z; }); this.tex.addLayerUpdate(i); this.tex.needsUpdate = true;
  }
  // (what has not arrived yet is grey, not black)
  _empty(M, w, h, format) { const grey = new Uint8Array([0xef, 0x7b, 0xef, 0x7b, 0, 0, 0, 0]); return new THREE.CompressedArrayTexture(M.map(([a, b, z]) => { const d = new Uint8Array(z * this.n); if (format === THREE.RGB_S3TC_DXT1_Format) { d.set(grey); for (let n = 8; n < d.length; n *= 2) d.copyWithin(n, 0, Math.min(n, d.length - n)); } return { width: a, height: b, data: d }; }), w, h, this.n, format, THREE.UnsignedByteType); }
  // all layers are in and on the chip: the copy in memory (hundreds of MB for the city) can go
  done() { const t = this.tex; if (t && t.isCompressedArrayTexture) { this.renderer.initTexture(t); for (const m of t.mipmaps) m.data = new Uint8Array(0); } }
  // bitmap (used up here) -> layer i
  async put(i, b) {
    if (this.can) {
      const t = await compressBitmap(b); if (!this.tex) this._set(this._empty(t.mipmaps.map((m) => [m.width, m.height, m.data.byteLength]), t.mipmaps[0].width, t.mipmaps[0].height, t.format));
      if (!this.tex.isCompressedArrayTexture) return; const bit = this.soft && trickleLayer(this.renderer, this.tex, i, t); if (bit) { await bit; return; } t.mipmaps.forEach((m, k) => { const z = m.data.byteLength; this.tex.mipmaps[k].data.set(new Uint8Array(m.data.buffer, m.data.byteOffset, z), z * i); });
    } else {
      const w = b.width, h = b.height, cv = new OffscreenCanvas(w, h), g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); b.close(); if (!this.tex) { const t = new THREE.DataArrayTexture(new Uint8Array(w * h * 4 * this.n), w, h, this.n); t.generateMipmaps = true; this._set(t); }
      if (this.tex.isCompressedArrayTexture) return; this.tex.image.data.set(g.getImageData(0, 0, w, h).data, i * w * h * 4);
    }
    this.tex.addLayerUpdate(i); this.tex.needsUpdate = true;
  }
  _set(t) { t.wrapS = t.wrapT = this.wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = this.aniso; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; this.renderer.initTexture(t); this.u.value.dispose(); this.u.value = this.tex = t; }
}
