// The ground of the city close up: the survey's own photo at 10 to 20 cm a dot (lane markings, manhole covers, parked cars), in squares of 100 m
// (tools/hongkong_ground.py). The squares round the camera share one texture with many layers, packed for the chip; a small picture of the map says
// which layer holds which square, and how far it has faded in. Without packed textures (few machines) the coarser photo stays.
import * as THREE from 'three';
import { fetchBlob } from './teximg.js';
import { Layers } from './layers.js';

const RAW = new URLSearchParams(location.search).has('rawground');      // (tests on machines without packed textures)
const N = 60, C = 100, S = 1024;
export const GROUND_HI = /* glsl */`
  uniform highp sampler2DArray uGA; uniform highp sampler2D uGI;
  // colour (as in the photo), and how far this square has come in
  vec4 groundHi(vec2 xz) { vec2 q = (xz + 3000.0) / 100.0, X = dFdx(q), Y = dFdy(q); vec4 o = vec4(0.0); if (q.x > 0.0 && q.y > 0.0 && q.x < 60.0 && q.y < 60.0) { vec4 e = texelFetch(uGI, ivec2(q), 0); if (e.r > 0.001) o = vec4(textureGrad(uGA, vec3(fract(q), floor(e.r * 255.0 + 0.5) - 1.0), X, Y).rgb, e.g); } return o; }`;

export class CityGround {
  constructor(base, { compress, fast, phone, renderer }) {
    this.base = base; this.renderer = renderer; this.L = phone ? 10 : fast ? 26 : 48; this.R = phone ? 110 : fast ? 190 : 330; this.busy = 0; this.slot = new Array(this.L).fill(null); this.at = new Map();
    this.idx = new Uint8Array(N * N * 4); const t = this.idxT = new THREE.DataTexture(this.idx, N, N); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
    this.T = new Layers(renderer, this.L, { aniso: fast ? 6 : 8, pack: !!compress }); this.T.soft = true; this.u = { uGA: this.T.u, uGI: { value: t } }; this.on = !!compress || RAW;
    if (this.on) fetchBlob(new URL(base + 'list.json', document.baseURI).href, 5).then((b) => b.text()).then((s) => { this.have = new Set(JSON.parse(s)); }).catch(() => { this.on = false; });
  }
  update(cam, dt = 0.016) {
    if (!this.have || !this.on) return; let moved = false;
    for (const s of this.slot) if (s && s.ok && s.a < 1) { s.a = Math.min(1, s.a + dt * 2.2); this.idx[s.k * 4 + 1] = Math.round(s.a * 255); moved = true; }
    if (moved) this.idxT.needsUpdate = true; if (((this.f = (this.f || 0) + 1) & 7) !== 1 || (!this.T.can && !RAW)) return;
    const x = (cam.x + 3000) / C, z = (cam.z + 3000) / C, r = this.R / C, W = []; const dist = (k) => { const i = k % N, j = (k - i) / N; return Math.hypot(Math.max(0, Math.abs(x - i - 0.5) - 0.5), Math.max(0, Math.abs(z - j - 0.5) - 0.5)); };
    for (let j = Math.max(0, Math.floor(z - r)); j <= Math.min(N - 1, z + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(N - 1, x + r); i++) { const k = j * N + i, d = dist(k); if (d < r && this.have.has(k)) W.push([d, k]); }
    W.sort((a, b) => a[0] - b[0]); W.length = Math.min(W.length, this.L);
    for (const [d, k] of W) {
      if (this.busy > 1) break; if (this.at.has(k)) continue; let s = this.slot.indexOf(null); if (s < 0) { let far = d + 0.15; this.slot.forEach((q, i) => { const e = dist(q.k); if (q.ok && e > far) { far = e; s = i; } }); } if (s < 0) break; this._get(k, s);
    }
  }
  async _get(k, s) {
    const old = this.slot[s]; if (old) { this.at.delete(old.k); this.idx[old.k * 4] = this.idx[old.k * 4 + 1] = 0; this.idxT.needsUpdate = true; } const q = this.slot[s] = { k, a: 0, ok: false }; this.at.set(k, s); this.busy++;
    try {
      const b = await createImageBitmap(await fetchBlob(new URL(`${this.base}${k % N}-${Math.floor(k / N)}.webp`, document.baseURI).href, 3), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: S, resizeHeight: S, resizeQuality: 'high' }); await this.T.put(s, b); q.ok = true; this.idx[k * 4] = s + 1; this.idx[k * 4 + 1] = 0; this.idxT.needsUpdate = true;
    } catch (e) { this.slot[s] = null; this.at.delete(k); if ((this.bad = (this.bad || 0) + 1) > 8) this.on = false; else this.have.delete(k); } this.busy--;
  }
}
