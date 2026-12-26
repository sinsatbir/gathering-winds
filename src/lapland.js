// Lapland, Christmas Eve: everything that stands on the snow. The forest grows where the aerial photos show forest, the moon
// throws shadows, the gorge holds a frozen waterfall, and the village lies at the head of the lake (xmas-village.js) with its
// animals and its visitor in the sky (xmas-life.js).
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS, SHADOW } from './glsl.js';
import { groundAt, height, PHOTO, AT, ROUTE_LENGTH, progress } from './world.js';
import { AUR, LAMPS, Aurora } from './northlight.js';
import { SnowTrees, T, RH } from './snowtrees.js';
import { Solids } from './solid.js';
import { Village } from './xmas-village.js';
import { Life } from './xmas-life.js';
import { loadSculpts } from './xmas-beasts.js';
import { fetchBlob, stamped } from './teximg.js';

const rnd = (x, z, k) => { const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };
const sst = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const vnoise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (rnd(i, j, 1) * (1 - u) + rnd(i + 1, j, 1) * u) * (1 - v) + (rnd(i, j + 1, 1) * (1 - u) + rnd(i + 1, j + 1, 1) * u) * v; };
const B = 250, CELL = 8.4;

export async function loadLapland(base) {
  const [sheet, meta, blob] = await Promise.all([fetch(stamped(`${base}textures/plants.json`)).then((r) => r.json()), fetch(stamped(`${base}meta.json`)).then((r) => r.json()), fetchBlob(PHOTO.overview), loadSculpts(base)]);
  // the land's cover, kept at 8 m for planting: forest, rock, ice
  const CW = meta.cols, CH = meta.rows, bmp = await createImageBitmap(blob, { resizeWidth: CW, resizeHeight: CH, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = document.createElement('canvas'); c.width = CW; c.height = CH; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0); bmp.close();
  const px = g.getImageData(0, 0, CW, CH).data, land = new Uint8Array(CW * CH * 3); for (let i = 0, j = 0; j < land.length; i += 4, j += 3) { land[j] = px[i]; land[j + 1] = px[i + 1]; land[j + 2] = px[i + 2]; } c.width = c.height = 1;
  if (PHOTO.hq) Object.assign(sheet, { cw: 256, ch: 416, color: '../hq/plants', data: '../hq/plantsd' });
  return { sheet, meta, land };
}

export class Lapland {
  constructor(scene, uniforms, base, renderer, data, opt = {}) {
    Object.assign(this, { scene, u: uniforms, base, renderer, meta: data.meta, land: data.land, opt });
    this.solids = new Solids({}); this.solids.movers = []; this.keep = [];
    this.aurora = new Aurora(renderer, uniforms); this.trees = new SnowTrees(scene, uniforms, base, renderer, data.sheet);
    this.village = new Village(this); this.life = new Life(this); this._fall(); { const Y = []; for (const [x, z, h, k] of this.village.yard) { const y = groundAt(x, z); Y.push(x, y - 0.3, z, h, T[k], (x * 1.7) % 6.28, rnd(x, z, 7)); if (h > 10) this.solids.plant(x, y, z, h, h * RH[T[k]] * 0.7); } this.trees.add(Y); } this.blocks = new Map(); this.jobs = []; this.eve = 0;
  }
  coverAt(x, z) { const c = Math.round((x - PHOTO.x0) / 8 - 0.5), r = Math.round((z - PHOTO.z0) / 8 - 0.5); const W = this.meta.cols; if (c < 0 || r < 0 || c >= W || r >= this.meta.rows) return [0, 0, 0]; const i = (r * W + c) * 3; return [this.land[i] / 255, this.land[i + 1] / 255, this.land[i + 2] / 255]; }
  // ---- the forest, a 250 m patch at a time: the same tree always stands in the same place
  *_grow(key, bx, bz) {
    const L = [], n = Math.floor(B / CELL), V = this.meta.village, near = this.village.clear;
    for (let j = 0; j < n; j++) { if (j % 5 === 4) yield; for (let i = 0; i < n; i++) {
      const gx = bx * B + (i + 0.5) * B / n, gz = bz * B + (j + 0.5) * B / n, a = rnd(gx, gz, 2), b = rnd(gx, gz, 3), x = gx + (a - 0.5) * CELL * 1.15, z = gz + (b - 0.5) * CELL * 1.15; const [cov, rock, ice] = this.coverAt(x, z); if (ice > 0.12) continue;
      const p = rnd(gx, gz, 4), q = rnd(gx, gz, 5), s = rnd(gx, gz, 6), stand = vnoise(x * 0.006, z * 0.006), asl = height(x, z) / 1.45 + 236, edge = sst(395, 470, asl), d = Math.min(1, cov * 1.12);
      if (p > d * (0.82 - 0.22 * edge)) { if (p > 0.988 && cov > 0.03 && asl < 520) { if (near(x, z, 6)) continue; const y = groundAt(x, z), k = q < 0.34 ? T.birchA + Math.floor(q * 8.8) : q < 0.75 ? T.youngB : T.youngA; L.push(x, y - 0.4, z, k >= T.birchA ? 8 + 7 * s : 1.8 + 4.5 * s * s, k, s * 6.28, q); } continue; }
      if (near(x, z, 9)) continue; const y = groundAt(x, z);
      // low down tall spires and spruces; dry flats carry pines; toward the treeline the trees shrink and vanish inside their snow
      let k, h; const m = q + 0.35 * (stand - 0.5);
      if (edge > 0.35 + 0.5 * s) { k = m < 0.52 ? T.crownA : m < 0.9 ? T.crownB : T.birchB; h = k === T.birchB ? 6 + 5 * s : (k === T.crownA ? 15 : 11) + 8 * s - 5 * edge; }
      else if (stand > 0.52 && asl < 350) { k = m < 0.30 ? T.pineA : m < 0.60 ? T.pineB : m < 0.80 ? T.pineC : m < 0.92 ? T.youngA + Math.floor(s * 2.999) : T.birchA + Math.floor(s * 2.999); h = k >= T.birchA && k <= T.birchC ? 10 + 7 * s : k <= T.youngC ? 3 + 7 * ((s * 7.3) % 1) : 21 + 11 * s; }
      else if (m < 0.18) { k = T.spruceA; h = 21 + 10 * s; } else if (m < 0.36) { k = T.spruceB; h = 22 + 11 * s; } else if (m < 0.50) { k = T.spruceC; h = 16 + 9 * s; } else if (m < 0.64) { k = T.spireA; h = 22 + 12 * s; } else if (m < 0.74) { k = T.spireB; h = 19 + 11 * s; } else if (m < 0.82) { k = T.pineC; h = 22 + 10 * s; }
      else if (m < 0.93) { k = T.youngA + Math.floor(s * 2.999); h = 6 + 9 * ((s * 7.3) % 1); } else { k = T.birchA + Math.floor(s * 2.999); h = 9 + 8 * s; }
      h *= 1 - 0.28 * edge; const steep = Math.abs(groundAt(x + 4, z) - y) + Math.abs(groundAt(x, z + 4) - y); L.push(x, y - 0.3 - steep * 0.25, z, h, k, a * 6.28, rnd(gx, gz, 7)); this.solids.plant(x, y, z, h, h * RH[k] * 0.7);
    } }
    const t = this.blocks.get(key); if (t) t.m = this.trees.add(L); if (t) t.done = true;
  }
  _stream(cam) {
    const R = this.u.uTreeFar.value + 260, i0 = Math.floor((cam.x - R) / B), i1 = Math.floor((cam.x + R) / B), j0 = Math.floor((cam.z - R) / B), j1 = Math.floor((cam.z + R) / B), W = [];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const d = Math.hypot((i + 0.5) * B - cam.x, (j + 0.5) * B - cam.z); if (d < R) { const k = i * 4096 + j; if (!this.blocks.has(k)) W.push([d, k, i, j]); } }
    W.sort((a, b) => a[0] - b[0]); for (const [d, k, i, j] of W.slice(0, 60)) { const t = { i, j, m: null, done: false }; this.blocks.set(k, t); this.jobs.push({ k, d, g: this._grow(k, i, j) }); } if (W.length) this.jobs.sort((a, b) => a.d - b.d);
    for (const [k, t] of this.blocks) if (t.done && Math.hypot((t.i + 0.5) * B - cam.x, (t.j + 0.5) * B - cam.z) > R + 500) { if (t.m) this.trees.remove(t.m); this.blocks.delete(k); }
  }
  get ready() { return this.tick > 20 && this.jobs.length === 0; }

  // ---- the frozen waterfall: curtains of icicle columns, built up from many small freezes, with snow on every shelf
  _fall() {
    const F = this.meta.fall, a = F.ang * Math.PI / 180, fx = Math.cos(a), fz = Math.sin(a), W = 210, H = F.top - F.foot + 5, NX = 210, NY = 120, P = [], I = [], C = [], cols = []; let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 90; i++) { const top = r(), big = r(); cols.push({ v: (r() - 0.5) * W * 0.96, w: 2 + 7 * big * big, t0: top < 0.55 ? 1.02 : 0.35 + r() * 0.6, t1: r() < 0.6 ? -0.05 : r() * 0.55, d: 3 + 9 * big, k: r() * 9 }); }
    const line = []; const off = (v, t) => { let o = 0; for (const c of cols) { if (t > c.t0 || t < c.t1 - 0.12) continue; const w = c.w * (0.55 + 0.8 * (1 - t) + 0.25 * Math.sin(t * 13 + c.k)), e = Math.abs(v - c.v - 1.6 * Math.sin(t * 5 + c.k)) / w; if (e < 1) { const tip = sst(c.t1 - 0.12, c.t1 + 0.12, t) * sst(c.t0, c.t0 - 0.05, t); o = Math.max(o, c.d * Math.sqrt(1 - e * e) * tip * (0.6 + 0.7 * (1 - t))); } } return o + 2.2 * vnoise(v * 0.3, t * 30) + 1.1 * vnoise(v * 0.9 + 7, t * 70); };
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      const t = 1 - j / NY, v = (i / NX - 0.5) * W, wv = v + 2.5 * Math.sin(t * 5 + v * 0.03) + 9 * (vnoise(v * 0.05, t * 5) - 0.5); let edge = 0; for (const [c, w0, w1] of [[-52, 17, 30], [2, 27, 40], [62, 11, 24]]) edge = Math.max(edge, sst(1.12, 0.72, Math.abs(wv - c) / (w1 + (w0 - w1) * t)));
      const sh1 = 0.50 + 0.10 * (vnoise(v * 0.045, 3) - 0.5) + 0.05 * (vnoise(v * 0.2, 8) - 0.5), sh2 = 0.80 + 0.12 * (vnoise(v * 0.06, 11) - 0.5), shelf = 7 * vnoise(v * 0.05, 5) * sst(sh1 + 0.02, sh1 - 0.05, t) + 5 * vnoise(v * 0.07, 9) * sst(sh2 + 0.02, sh2 - 0.05, t), o = off(v, t), yy = F.foot - 4 + t * H; let D = 70; while (D > -70 && groundAt(F.x + fx * D - fz * v, F.z + fz * D + fx * v) < yy) D -= 2.5;      // out from the real face of the cliff
      line[i] = j && line[i] !== undefined ? Math.max(D, line[i] - 2.6) : D; D = line[i] + (2.5 + (shelf + o) * 0.8) * edge - (1 - edge) * 7;
      const x = F.x + fx * D - fz * v, z = F.z + fz * D + fx * v; P.push(x, F.foot - 4 + t * H - (1 - edge) * 3, z); C.push(Math.min(1, o / 9), t); if (j < NY && i < NX) { const k = j * (NX + 1) + i; I.push(k, k + 1, k + NX + 1, k + 1, k + NX + 2, k + NX + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 2)); g.setIndex(I); g.computeVertexNormals();
    { const n = g.attributes.normal; let d = 0; for (let i = 0; i < n.count; i += 37) d += n.getX(i) * fx + n.getZ(i) * fz; if (d < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g.setIndex(I); g.computeVertexNormals(); } }
    this.fallMat = new THREE.ShaderMaterial({ uniforms: { ...this.u }, side: THREE.DoubleSide,
      vertexShader: 'attribute vec2 aC; varying vec3 vW, vN; varying vec2 vC; void main(){ vW = position; vN = normal; vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `varying vec3 vW, vN; varying vec2 vC;
        ${NOISE}
        ${ATMOS}
        ${SHADOW}
        ${AUR}
        void main(){
          vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW), al = atan(vN.x, vN.z) * 6.0 + vW.x * 0.35 + vW.z * 0.35;
          float gr = vnoise(vec2(al * 2.2, vW.y * 0.10)) * 0.6 + vnoise(vec2(al * 6.0, vW.y * 0.32)) * 0.4, fk = 1.0 - smoothstep(200.0, 700.0, dist); n = normalize(n + (vec3(vnoise(vW.xy * vec2(1.3, 0.5)), vnoise(vW.zy * vec2(1.1, 0.7) + 3.0), vnoise(vW.xz * 1.2 + 7.0)) - 0.5) * 0.55 * fk);
          float sn = smoothstep(0.38, 0.66, normalize(vN).y + 0.25 * (gr - 0.5)), thick = vC.x, sh = sunShadow(vW + n * 3.0, 0.0012), nl = dot(n, uSunDir), wr = clamp((nl + 0.45) / 1.45, 0.0, 1.0);
          vec3 amb = mix(uHaze * 0.72, uSkyColor * 1.3, 0.5 + 0.5 * n.y) + uAur * 0.9, deep = mix(vec3(0.10, 0.34, 0.46), vec3(0.52, 0.76, 0.86), clamp(thick * 0.55 + gr * 0.5, 0.0, 1.0));      // clear water ice is blue where it is deep, white where it holds air
          float back = pow(max(dot(-v, uSunDir), 0.0), 2.0), f = 0.04 + 0.96 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0); vec3 r = reflect(-v, n);
          vec3 c = deep * (amb * 1.05 + uSunColor * sh * (0.60 * wr + 0.55 * back * vec3(0.7, 1.0, 1.1))) + f * (mix(uHaze, uSkyColor, clamp(r.y, 0.0, 1.0)) + auroraAt(vec3(r.x, abs(r.y), r.z))) + uSunColor * sh * (pow(max(dot(r, uSunDir), 0.0), 90.0) * 2.6 + pow(max(dot(r, uSunDir), 0.0), 14.0) * 0.18);
          c = mix(c, vec3(0.83, 0.88, 0.95) * (amb + uSunColor * sh * clamp((normalize(vN).y * 0.6 + nl * 0.6), 0.0, 1.0)), sn); c *= mix(0.55, 1.0, smoothstep(-0.2, 0.5, thick + 0.25));
          gl_FragColor = vec4(applyHaze(c, vW), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.fallMesh = new THREE.Mesh(g, this.fallMat); this.scene.add(this.fallMesh);
  }

  // ---- moon shadows: what the trees, houses and hills look like from the moon, redrawn only when the view has moved on
  shadows(renderer, cam, u) {
    const S = 2048, R = 1050, L = u.uSunDir.value;
    if (!this.shCam) { this.shCam = new THREE.OrthographicCamera(-R, R, R, -R, 10, 9000); this.shPair = [0, 1].map(() => { const t = new THREE.WebGLRenderTarget(S, S, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); t.depthTexture = new THREE.DepthTexture(S, S, THREE.UnsignedIntType); return t; }); this.shI = 0; this.shRT = this.shPair[0]; this.shS = new THREE.Scene(); this.shAt = new THREE.Vector3(1e9, 0, 0); this.shL = new THREE.Vector3(); this.shW = 0; }
    if (this.shJob) { this._shGo(renderer, u); return; }
    const f = this._sf || (this._sf = new THREE.Vector3()); cam.getWorldDirection(f); f.y = 0; f.normalize(); const cx = cam.position.x + f.x * R * 0.62, cz = cam.position.z + f.z * R * 0.62; this.shW--;
    const grown = this.trees.meshes.size !== this.shN; if (grown) this.shOld = (this.shOld || 0) + 1; if (Math.hypot(cx - this.shAt.x, cz - this.shAt.z) < 190 && this.shL.dot(L) > 0.9996 && !(grown && this.shOld > 50)) return; if (this.shW > 0) return; this.shW = 12; this.shN = this.trees.meshes.size; this.shOld = 0; this.shAt.set(cx, 0, cz); this.shL.copy(L);
    const y = groundAt(cx, cz), C = this.shCam; C.position.set(cx + L.x * 4000, y + L.y * 4000, cz + L.z * 4000); C.up.set(0, 1, 0); C.lookAt(cx, y, cz); C.updateMatrixWorld();
    // steady texels: the picture moves in whole steps, so shadow edges don't crawl
    const px = 2 * R / S, q = this._sq || (this._sq = new THREE.Vector3()), e = C.matrixWorld.elements; q.set(C.position.x, C.position.y, C.position.z); const a = q.x * e[0] + q.y * e[1] + q.z * e[2], b = q.x * e[4] + q.y * e[5] + q.z * e[6], da = Math.round(a / px) * px - a, db = Math.round(b / px) * px - b; C.position.x += e[0] * da + e[4] * db; C.position.y += e[1] * da + e[5] * db; C.position.z += e[2] * da + e[6] * db; C.updateMatrixWorld(); C.updateProjectionMatrix();
    // drawn beside the map in use, a few pieces a frame, and swapped in when done: all in one go it held the picture for a moment, most of all by day while the sun moves
    this.shJob = { L: [...this.village.shades(cx, cz, R * 1.2), ...this.trees.shades(cx, cz, R * 1.05)], fresh: true }; this._shGo(renderer, u);
  }
  _shGo(renderer, u) {
    const J = this.shJob, X = this.shS.children, C = this.shCam, T = this.shPair[this.shI ^ 1], first = u.uShadowOn.value < 0.5, rt = renderer.getRenderTarget(), au = renderer.autoClear; let load = 0; X.length = 0;
    while (J.L.length && (first || load < 1)) { const m = J.L.pop(), g = m.geometry; X.push(m); load += 0.03 + ((g.index ? g.index.count : g.attributes.position.count) / 3) * (g.isInstancedBufferGeometry && isFinite(g.instanceCount) ? g.instanceCount : m.count || 1) / 90000; }
    renderer.setRenderTarget(T); if (J.fresh) { renderer.clear(); J.fresh = false; } renderer.autoClear = false; renderer.render(this.shS, C); renderer.autoClear = au; renderer.setRenderTarget(rt); X.length = 0; if (J.L.length) return;
    this.shJob = null; this.shI ^= 1; this.shRT = T; u.uShadowMap.value = T.depthTexture; u.uShadowTexel.value = 1.4 / T.width; u.uShadowOn.value = 1; u.uShadowMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(C.projectionMatrix).multiply(C.matrixWorldInverse);
  }

  movers(A) { return this.village.bodies(A).concat(this.life.bodies(A)); }
  update(dt, t, A, cam, st) {
    this.eye = cam.position; this.tick = (this.tick || 0) + 1; if (this.tick % 12 === 1) this._stream(cam.position); const t0 = performance.now(), ms = st.loading ? 16 : 2.0; while (this.jobs.length && performance.now() - t0 < ms) { const J = this.jobs[0]; if (!this.blocks.has(J.k) || J.g.next().done) this.jobs.shift(); } this.trees.sort(cam.position);
    const s = progress(A.pos.x, A.pos.z); this.s = s; if (st.fly) this.eve = Math.max(this.eve, sst(0.02, 0.72, s)); else if (!st.playing) this.eve = Math.min(this.eve, 0.12);
    this.aurora.update(t, st.aurora); this.village.update(dt, t, A, cam, st); this.life.update(dt, t, A, cam, st);
  }
}
