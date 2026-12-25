// Live close-up imagery. When the game can reach swisstopo (run from your own folder or your
// own website; the claude.ai page is sealed off from the internet), the ground right around
// you is sharpened with swisstopo's SWISSIMAGE photos streamed live:
//   - within ~350 m: 10 cm photos (shown at ~12.5 cm, 2048 px per 256 m patch)
//   - within ~900 m: 25 cm photos (1024 px per patch)
// beyond that the packaged 0.5 m tiles carry on. Patches are colour-matched to the tile
// underneath and fade in, so the sharpening is seamless.
//
// OFF BY DEFAULT: the game ships fully offline and never contacts any outside server. Set
// ONLINE to true to bring the live close-ups back (the packaged 0.5 m tiles are used otherwise).
const ONLINE = false;
import * as THREE from 'three';
import { waterMask, height } from './world.js';

const WMTS = (z, c, r) => `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/2056/${z}/${c}/${r}.jpeg`;
const RES = { 27: 0.25, 28: 0.1 };                     // metres per pixel of the WMTS zoom level
const toLV95 = (x, z) => [x + 2619500, 1159500 - z];

export class LiveImagery {
  constructor(terrain, opts = {}) {
    this.t = terrain; this.on = false; this.wet = {}; this.patches = new Map(); this.queue = 0;
    this.maxNear = opts.maxNear ?? 9; this.maxMid = opts.maxMid ?? 24;
    this.ready = ONLINE && terrain && terrain.makePatch && !opts.disabled ? this._probe() : Promise.resolve(false);
  }

  // can we fetch (and read: CORS) a swisstopo tile?
  async _probe() {
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch(WMTS(27, 3101, 3120), { signal: ctl.signal, mode: 'cors' });
      clearTimeout(to);
      if (!r.ok) return false;
      await createImageBitmap(await r.blob());
      this.on = true;
      return true;
    } catch (e) { return false; }
  }

  // tile images for one patch at one zoom, drawn into a canvas
  async _compose(x0, z0, size, z) {
    const res = RES[z], ts = 256 * res, px = z === 28 ? 2048 : 1024, k = px / size;
    const [E0, N0] = toLV95(x0, z0);                 // north-west corner
    const c0 = Math.floor((E0 - 2420000) / ts), c1 = Math.floor((E0 + size - 2420000 - 1e-6) / ts);
    const r0 = Math.floor((1350000 - N0) / ts), r1 = Math.floor((1350000 - (N0 - size) - 1e-6) / ts);
    const cv = document.createElement('canvas'); cv.width = cv.height = px;
    const g = cv.getContext('2d');
    const jobs = [];
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) jobs.push((async () => {
      for (let a = 0; a < 2; a++) {
        try {
          const b = await fetch(WMTS(z, c, r), { mode: 'cors' }).then((x) => { if (!x.ok) throw 0; return x.blob(); });
          const im = await createImageBitmap(b);
          g.drawImage(im, (2420000 + c * ts - E0) * k, (N0 - (1350000 - r * ts)) * k, ts * k, ts * k);
          im.close && im.close();
          return;
        } catch (e) { /* retry once */ }
      }
    })());
    await Promise.all(jobs);
    return cv;
  }

  // per-channel gain/bias that makes the patch match the tile underneath (mean and contrast)
  _match(cv, x0, z0, size) {
    const one = new THREE.Vector3(1, 1, 1), zero = new THREE.Vector3(0, 0, 0);
    const under = this.t.detailUnder(x0 + size / 2, z0 + size / 2);
    if (!under || !under.image) return [one, zero];
    const stats = (src, sx, sy, sw, sh) => {
      const c = document.createElement('canvas'); c.width = c.height = 24;
      const g = c.getContext('2d'); g.drawImage(src, sx, sy, sw, sh, 0, 0, 24, 24);
      const d = g.getImageData(0, 0, 24, 24).data, m = [0, 0, 0], v = [0, 0, 0], n = 24 * 24;
      for (let i = 0; i < d.length; i += 4) for (let ch = 0; ch < 3; ch++) m[ch] += d[i + ch] / 255;
      for (let ch = 0; ch < 3; ch++) m[ch] /= n;
      for (let i = 0; i < d.length; i += 4) for (let ch = 0; ch < 3; ch++) v[ch] += (d[i + ch] / 255 - m[ch]) ** 2;
      return [m, v.map((x) => Math.sqrt(x / n) + 1e-3)];
    };
    try {
      const W = under.image.width, s = W / under.size;
      const [mr, sr] = stats(under.image, (x0 - under.x0) * s, (z0 - under.z0) * s, size * s, size * s);
      const [mp, spp] = stats(cv, 0, 0, cv.width, cv.height);
      const gain = new THREE.Vector3(), bias = new THREE.Vector3();
      for (let ch = 0; ch < 3; ch++) {
        const gg = Math.min(1.6, Math.max(0.6, sr[ch] / spp[ch]));
        gain.setComponent(ch, gg); bias.setComponent(ch, mr[ch] - mp[ch] * gg);
      }
      return [gain, bias];
    } catch (e) { return [one, zero]; }
  }

  async _make(key, x0, z0, z) {
    const P = this.t.PATCH;
    this.queue++;
    try {
      const cv = await this._compose(x0, z0, P, z);
      const cur = this.patches.get(key);
      if (!cur || cur.want !== z) return;                // no longer needed at this level
      let tex = null;
      if (this.t.compressCanvas && cv.width % 4 === 0) try { tex = await this.t.compressCanvas(cv); } catch (e) { tex = null; }
      if (!tex) tex = new THREE.CanvasTexture(cv);
      if (!this.patches.has(key) || this.patches.get(key).want !== z) { tex.dispose(); return; }
      tex.colorSpace = THREE.NoColorSpace; tex.flipY = false; tex.anisotropy = 8;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      const [gain, bias] = this._match(cv, x0, z0, P);
      const mesh = this.t.makePatch(x0, z0, tex, gain, bias);
      if (cur.mesh) { cur.old = cur.mesh; }              // cross-fade from the previous level
      cur.mesh = mesh; cur.level = z; cur.fade = 0;
    } finally { this.queue--; }
  }

  _drop(p) {
    for (const m of [p.mesh, p.old]) if (m) { m.parent && m.parent.remove(m); m.geometry.dispose(); m.material.uniforms.uDetail.value.dispose(); m.material.dispose(); }
  }

  update(dt, focus, camera) {
    if (!this.on) return;
    // the live photos only add detail when you're low: from higher up the packaged 0.5 m photos
    // already match the screen, and any colour difference between the two would just show as squares
    const agl = camera ? camera.position.y - height(camera.position.x, camera.position.z) : 0;
    const want1 = 1 - Math.min(1, Math.max(0, (agl - 230) / 120));
    this.altK = this.altK === undefined ? want1 : this.altK + (want1 - this.altK) * Math.min(1, dt * 1.2);
    if (agl > 480) { for (const [k, p] of this.patches) { this._drop(p); this.patches.delete(k); } return; }
    const P = this.t.PATCH, G = this.t.grid;
    const ci = Math.floor((focus.x - G.x0) / P), cj = Math.floor((focus.z - G.z0) / P);
    const want = new Map();
    const cells = [];
    for (let j = cj - 4; j <= cj + 4; j++) for (let i = ci - 4; i <= ci + 4; i++) {
      const x0 = G.x0 + i * P, z0 = G.z0 + j * P;
      const d = Math.hypot(x0 + P / 2 - focus.x, z0 + P / 2 - focus.z);
      if (d > 900) continue;
      const u = this.t.detailUnder(x0 + P / 2, z0 + P / 2);
      if (!u || !u.fine) continue;                       // only over the detailed terrain along the route
      // never over lakes: a live photo of the water lay on top of the moving water surface as a
      // flat square with bright fringes
      const wk = `${i},${j}`;
      if (!(wk in this.wet)) { let w = 0; for (let b = 0; b <= 6; b++) for (let a2 = 0; a2 <= 6; a2++) w = Math.max(w, waterMask(x0 + a2 * P / 6, z0 + b * P / 6)); this.wet[wk] = w > 0.05; }
      if (this.wet[wk]) continue;
      cells.push({ key: `${i},${j}`, x0, z0, d });
    }
    cells.sort((a, b) => a.d - b.d);
    let nNear = 0, nMid = 0;
    for (const c of cells) {
      let z = 0;
      if (c.d < 380 && nNear < this.maxNear) { z = 28; nNear++; } else if (nMid < this.maxMid) { z = 27; nMid++; }
      if (z) want.set(c.key, { ...c, z });
    }
    // drop patches no longer wanted
    for (const [k, p] of this.patches) if (!want.has(k)) { this._drop(p); this.patches.delete(k); }
    // request new / upgraded ones, nearest first, a few at a time
    for (const [k, c] of want) {
      let p = this.patches.get(k);
      if (!p) { p = { want: c.z, level: 0 }; this.patches.set(k, p); }
      if (p.want !== c.z) p.want = c.z;
      if (p.level !== c.z && !p.loading && this.queue < 3) {
        p.loading = true;
        this._make(k, c.x0, c.z0, c.z).finally(() => { p.loading = false; });
      }
    }
    // which sides have a fully shown live neighbour (no fade needed there)
    const shown = (i, j) => { const q = this.patches.get(`${i},${j}`); return q && q.mesh && q.fade >= 1 ? 1 : 0; };
    for (const [k, p] of this.patches) {
      if (!p.mesh) continue;
      const [i, j] = k.split(',').map(Number);
      p.mesh.material.uniforms.uPEdge.value.set(shown(i - 1, j), shown(i + 1, j), shown(i, j - 1), shown(i, j + 1));
    }
    // fade patches in (and the old level out)
    for (const p of this.patches.values()) {
      if (!p.mesh) continue;
      p.fade = Math.min(1, (p.fade || 0) + dt * 1.5);
      p.mesh.material.uniforms.uPAlpha.value = p.fade * this.altK;
      if (p.old && p.fade >= 1) { const o = p.old; p.old = null; this._drop({ mesh: o }); }
    }
  }
}
