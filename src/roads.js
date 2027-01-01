// Surveyed roads: paint, kerbs, railings, signals.
import { placed } from './chapter.js';
import * as THREE from 'three';
import { fetchBlob } from './teximg.js';
import { shared, LIGHT, ROADGLOW } from './citylight.js';
import { NOISE_TEX, ATMOS, SHADOW } from './glsl.js';
import { groundAt } from './world.js';

const END = `#include <tonemapping_fragment>
#include <colorspace_fragment>`;
const R6 = 100;
export const ROADS = `
  uniform sampler2D uRoad, uMkN, uMkF; uniform vec4 uMkA;      // uMkA: middle of the sharp one, middle of the wide one
  uniform vec2 uMkS;
  float kerbDist(vec2 p) { return (texture2D(uRoad, (p + 3000.0) / 6000.0).r * 255.0 - 128.0) / 14.0; }
  vec4 paintAt(vec2 p) { vec2 a = (p - uMkA.xy) / uMkS.x, b = (p - uMkA.zw) / uMkS.y; float ka = 1.0 - smoothstep(0.88, 0.99, max(abs(a.x), abs(a.y))), kb = 1.0 - smoothstep(0.86, 0.99, max(abs(b.x), abs(b.y))); vec4 A = texture2D(uMkN, a * 0.5 + 0.5), B = texture2D(uMkF, b * 0.5 + 0.5) * kb; return mix(B, A, ka); }
  // col: what the photo shows (light, not paint); w: grass, bare earth
  vec3 paved(vec3 col, vec3 tx, vec2 p, float up, vec2 w, float dist, vec2 fw) {
    float sd = kerbDist(p), px = max(fw.x, fw.y), aa = max(0.14, px), on = smoothstep(-aa, aa, sd) * up; vec4 mk = paintAt(p) * up; float l0 = max(dot(col, vec3(0.3, 0.59, 0.11)), 0.003), big = vnoise(p * 0.045), mid = vnoise(p * 0.31 + 7.0);
    // the walks: small blocks in greys and brick red, larger slabs on the squares; grass and earth stay
    float leaf = smoothstep(0.004, 0.035, tx.g - max(tx.r, tx.b)), gr = max(clamp(w.x * 1.6, 0.0, 1.0), max(clamp(w.y * 1.4, 0.0, 1.0), leaf)), walk = (1.0 - on) * (1.0 - gr) * up; { float lw = gr * (1.0 - clamp(w.y * 1.4, 0.0, 1.0)) * (1.0 - on) * up; col = mix(col, vec3(0.040, 0.062, 0.018) * (0.62 + 0.55 * mid + 0.35 * big) * (0.75 + 0.5 * vnoise(p * 3.1) * (1.0 - smoothstep(0.2, 0.9, px))) * clamp(pow(l0 / 0.06, 0.22), 0.7, 1.4), lw * 0.80); } if (walk > 0.003) { float edge = smoothstep(-7.0, -4.5, sd), a = hash12(floor(p / 83.0 + 0.35 * vnoise(p * 0.02)) + 3.0); vec3 t = a < 0.42 ? vec3(0.205, 0.200, 0.190) : a < 0.66 ? vec3(0.215, 0.125, 0.100) : a < 0.85 ? vec3(0.255, 0.228, 0.180) : vec3(0.165, 0.165, 0.165); t = 0.78 * mix(vec3(0.23, 0.225, 0.212), t, 0.35 + 0.65 * edge);
      vec2 S = mix(vec2(0.62), vec2(0.42, 0.21), step(0.5, edge)), q = p / S; q.x += 0.5 * mod(floor(q.y), 2.0) * step(0.5, edge); vec2 f = abs(fract(q) - 0.5), id = floor(q), jw = 0.012 / S + fw / S * 0.6; float near = 1.0 - smoothstep(0.12, 0.42, px / S.y); float j = max(smoothstep(0.5 - jw.x, 0.5, f.x), smoothstep(0.5 - jw.y, 0.5, f.y)) * near; t *= (1.0 + (hash12(id) - 0.5) * 0.24 * near) * (1.0 - 0.42 * j) * (0.86 + 0.28 * mid) * (0.92 + 0.16 * big);
      { vec2 b = abs(fract(p / 6.2) - 0.5) * 6.2; float bn = smoothstep(0.12 + px, 0.0, 3.1 - max(b.x, b.y)) * (1.0 - edge) * (1.0 - smoothstep(0.3, 1.2, px)); t *= 1.0 - 0.28 * bn; }      // (bands across the squares)
      float nr = 1.0 - smoothstep(40.0, 260.0, dist), tone = clamp(pow(l0 / 0.16, mix(0.16, 0.085, nr)), 0.68, 1.35); vec3 hue = clamp(col / l0, 0.6, 1.5); col = mix(col, t * tone * mix(vec3(1.0), hue, 0.12), walk * mix(0.96, 0.86, smoothstep(200.0, 1500.0, dist))); }
    // tarmac: dark, worn paler where wheels run, with patches laid over old trenches, seams, oil and manhole covers
    if (on > 0.003) { vec2 r = mat2(0.86, 0.51, -0.51, 0.86) * p, c = floor(r / vec2(17.0, 6.5)), fr = fract(r / vec2(17.0, 6.5)); float h = hash12(c + 5.0), pt = 0.0, det = 1.0 - smoothstep(0.10, 0.45, px); if (h > 0.70) { vec2 o = vec2(hash12(c + 1.0), hash12(c + 2.0)) * 0.4, s = vec2(0.16 + 0.35 * hash12(c + 3.0), 0.2 + 0.3 * hash12(c + 4.0)); vec2 d = (abs(fr - o - s * 0.5 - 0.06) - s * 0.5) * vec2(17.0, 6.5); float e = max(d.x, d.y); pt = (1.0 - smoothstep(-0.08, 0.08 + px, e)); pt -= det * 0.9 * smoothstep(0.10, 0.02, abs(e)); }
      float v = 0.062 * (0.80 + 0.34 * big + 0.20 * mid) * (1.0 - 0.14 * pt) * clamp(pow(l0 / 0.11, 0.16), 0.86, 1.18); v *= mix(0.72, 1.0, smoothstep(0.02, 0.75, sd)); v *= 1.0 - 0.30 * smoothstep(0.70, 0.95, vnoise(p * vec2(0.8, 0.8) + 31.0)) * det; vec3 t = v * vec3(0.975, 1.0, 1.02);
      if (det > 0.0) { vec2 g = floor(p / 13.0), o = (vec2(hash12(g + 9.0), hash12(g + 15.0)) * 0.7 + 0.15) * 13.0, d = p - g * 13.0 - o; float R = length(d); if (hash12(g + 21.0) > 0.45) { float m = 1.0 - smoothstep(0.34, 0.34 + px + 0.02, R); t = mix(t, vec3(0.045, 0.043, 0.040) * (0.8 + 0.5 * step(0.5, fract(d.x * 9.0)) * step(0.5, fract(d.y * 9.0))), m * det); t *= 1.0 - 0.45 * det * smoothstep(0.05, 0.0, abs(R - 0.37)); } }
      float wear = 0.62 + 0.38 * smoothstep(0.22, 0.60, vnoise(p * 2.1) * 0.65 + vnoise(p * 9.0) * 0.35); t = mix(t, vec3(0.50, 0.50, 0.48), mk.r * wear * 0.92); t = mix(t, vec3(0.46, 0.29, 0.030), mk.g * wear * 0.92); col = mix(col, t, on); }
    float k = mk.b * (1.0 - gr * 0.3); col = mix(col, vec3(0.255, 0.250, 0.238) * (0.82 + 0.3 * mid) * (1.0 - 0.35 * step(0.93, fract((p.x + p.y) * 0.71)) * step(px, 0.12)), k * 0.9);
    return col; }`;
async function picture(e) {
  let t = await createImageBitmap(await fetchBlob(e, 5), { colorSpaceConversion: `none`, premultiplyAlpha: `none` }),
    n = t.width,
    r = new OffscreenCanvas(n, 400).getContext(`2d`, { willReadFrequently: !0 }),
    i = new Uint8Array(n * n);
  for (let e = 0; e < n; e += 400) {
    r.drawImage(t, 0, -e);
    let a = r.getImageData(0, 0, n, 400).data,
      o = e * n;
    for (let e = 0; e < n * 400; e++) i[o + e] = a[e * 4];
    await new Promise((e) => setTimeout(e, 0));
  }
  t.close();
  let a = new THREE.DataTexture(i, n, n, THREE.RedFormat, THREE.UnsignedByteType);
  return ((a.magFilter = a.minFilter = THREE.LinearFilter), (a.colorSpace = ``), (a.needsUpdate = !0), { t: a, D: i, n });
}
export const Roads = class {
  constructor(e, t, { fast: n = !1, phone: r = !1, renderer: i } = {}) {
    let a = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    ((a.needsUpdate = !0), (this.renderer = i), (this.fast = n), (this.phone = r), (this.on = !0));
    let o = r ? 1024 : n ? 1536 : 2048;
    ((this.S = [r ? 70 : 96, r ? 380 : 560]),
      (this.rt = [0, 1].map(
        () =>
          new THREE.WebGLRenderTarget(o, o, {
            depthBuffer: !1,
            generateMipmaps: !0,
            minFilter: THREE.LinearMipmapLinearFilter,
            magFilter: THREE.LinearFilter,
            anisotropy: n ? 4 : 8,
          }),
      )),
      (this.at = [new THREE.Vector2(1e6, 1e6), new THREE.Vector2(1e6, 1e6)]),
      (this.n = o),
      (this.uni = {
        uRoad: { value: a },
        uMkN: { value: this.rt[0].texture },
        uMkF: { value: this.rt[1].texture },
        uMkA: { value: new THREE.Vector4(1e6, 1e6, 1e6, 1e6) },
        uMkS: { value: new THREE.Vector2(...this.S) },
      }),
      (this.u = shared(t)),
      (this.group = new THREE.Group()),
      (this.group.name = `roads`),
      (this.group.userData.still = !0),
      e.add(this.group),
      (this.ready = this._load().catch((e) => console.warn(`roads`, e))));
  }
  async _load() {
    let e = async (e) => await fetchBlob(new URL(placed(`data/hongkong/city/`) + e, document.baseURI).href, 5),
      t = async (t) => (await e(t)).arrayBuffer(),
      [n, r, i, a] = await Promise.all([t(`marks.bin`), t(`rails.bin`), t(`signals.bin`), picture(new URL(placed(`data/hongkong/city/road.png`), document.baseURI).href)]);
    ((this.uni.uRoad.value = a.t), (this.F = a));
    let o = n.byteLength / 12,
      s = new Int16Array(n),
      c = new Uint8Array(n),
      l = new Uint16Array(n),
      u = (this.cells = new Map());
    ((this.A = s), (this.B = c), (this.U = l));
    for (let e = 0; e < o; e++) {
      let t = Math.floor((s[e * 6] + s[e * 6 + 2]) / 20 / R6) * 1e3 + Math.floor((s[e * 6 + 1] + s[e * 6 + 3]) / 20 / R6),
        n = u.get(t);
      n ? (n[1] = e + 1) : u.set(t, (n = [e, e + 1]));
    }
    let d = (this.cap = 9e4),
      f = (this.g = new THREE.InstancedBufferGeometry());
    (f.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)),
      f.setIndex([0, 1, 2, 0, 2, 3]),
      (this.a0 = new THREE.InstancedBufferAttribute(new Float32Array(d * 4), 4).setUsage(THREE.DynamicDrawUsage)),
      (this.a1 = new THREE.InstancedBufferAttribute(new Float32Array(d * 3), 3).setUsage(THREE.DynamicDrawUsage)),
      f.setAttribute(`iP`, this.a0),
      f.setAttribute(`iQ`, this.a1),
      (f.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9)),
      (this.cu = { uC: { value: new THREE.Vector4() } }),
      (this.mesh = new THREE.Mesh(
        f,
        new THREE.ShaderMaterial({
          depthTest: !1,
          depthWrite: !1,
          side: 2,
          transparent: !0,
          blending: 5,
          blendEquation: 104,
          blendSrc: 201,
          blendDst: 201,
          uniforms: this.cu,
          vertexShader: `attribute vec4 iP; attribute vec3 iQ; uniform vec4 uC; varying vec4 vQ; varying float vK; void main() { vec2 d = iP.zw - iP.xy; float l = max(length(d), 1e-3); vec2 t = d / l, n = vec2(-t.y, t.x); float r = iQ.y * 0.5 + uC.w * 1.2; vec2 p = iP.xy + t * mix(-r, l + r, position.x) + n * position.y * r; vQ = vec4(mix(-r, l + r, position.x), position.y * r, l, iQ.x); vK = iQ.z + iQ.y; gl_Position = vec4((p - uC.xy) / uC.z, 0.0, 1.0); }`,
          fragmentShader: `uniform vec4 uC; varying vec4 vQ; varying float vK; void main() { float k = floor(vK + 0.01), w = vK - k, px = uC.w, h = max(w, px) * 0.5, c = clamp((h - abs(vQ.y)) / px + 0.5, 0.0, 1.0) * min(1.0, w / px), e = clamp(min(vQ.x + h, vQ.z + h - vQ.x) / px + 0.5, 0.0, 1.0); c *= e; if (k == 1.0 || k == 6.0) { float s = mod(vQ.w + vQ.x, 6.0); c *= clamp(min(s, 2.0 - s) / px + 0.5, 0.0, 1.0); } gl_FragColor = vec4(k < 1.5 ? c : 0.0, k > 1.5 && k < 3.5 ? c : 0.0, k > 3.5 && k < 4.5 ? c : 0.0, k > 4.5 ? c : 0.0); }`,
        }),
      )),
      (this.mesh.frustumCulled = !1),
      (this.sc = new THREE.Scene()),
      this.sc.add(this.mesh),
      (this.oc = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1)),
      this._rails(new Int16Array(r)),
      this._signals(new Int16Array(i)),
      (this.ok = !0));
  }
  _draw(e, t, n) {
    let r = this.S[e],
      i = this.cells,
      a = this.a0.array,
      o = this.a1.array,
      s = this.A,
      c = this.B,
      l = this.U,
      u = e === 1 && !this.phone ? 4.5 : 9,
      d = 0,
      f = Math.floor((t - r) / R6),
      p = Math.floor((t + r) / R6),
      m = Math.floor((n - r) / R6),
      h = Math.floor((n + r) / R6);
    for (let e = f; e <= p; e++)
      for (let t = m; t <= h; t++) {
        let n = i.get(e * 1e3 + t);
        if (n)
          for (let e = n[0]; e < n[1] && d < this.cap; e++) {
            let t = c[e * 12 + 11];
            if (t > u) continue;
            let n = e * 6;
            ((a[d * 4] = s[n] / 10),
              (a[d * 4 + 1] = s[n + 1] / 10),
              (a[d * 4 + 2] = s[n + 2] / 10),
              (a[d * 4 + 3] = s[n + 3] / 10),
              (o[d * 3] = l[n + 4] / 10),
              (o[d * 3 + 1] = c[e * 12 + 10] * 0.02),
              (o[d * 3 + 2] = t),
              d++);
          }
      }
    this.g.instanceCount = d;
    for (let e of [this.a0, this.a1]) (e.clearUpdateRanges(), e.addUpdateRange(0, d * e.itemSize), (e.needsUpdate = !0));
    (this.cu.uC.value.set(t, n, r, (r * 2) / this.n), this.at[e].set(t, n));
    let g = this.renderer,
      _ = g.getRenderTarget(),
      v = g.autoClear,
      y = g.getClearColor(new THREE.Color()),
      b = g.getClearAlpha();
    (g.setRenderTarget(this.rt[e]),
      g.setClearColor(0, 0),
      (g.autoClear = !0),
      g.clear(),
      g.render(this.sc, this.oc),
      g.setRenderTarget(_),
      (g.autoClear = v),
      g.setClearColor(y, b));
    let x = this.uni.uMkA.value;
    e ? ((x.z = t), (x.w = n)) : ((x.x = t), (x.y = n));
  }
  _set(e, t, n, r) {
    let i = {};
    for (let [t, a] of Object.entries(r))
      ((i[t] = new THREE.InstancedBufferAttribute(new Float32Array(n * a), a).setUsage(THREE.DynamicDrawUsage)), e.setAttribute(t, i[t]));
    ((e.instanceCount = 0), (e.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9)));
    let a = new THREE.Mesh(e, t);
    return ((a.frustumCulled = !1), (a.userData.still = !0), this.group.add(a), { g: e, m: a, D: i, cap: n, n: 0 });
  }
  _grid(e, t) {
    let n = new Map();
    for (let r = 0; r < e.length; r += 4) {
      let i = Math.floor(e[r] / 10 / t) * 1e3 + Math.floor(e[r + 1] / 10 / t),
        a = n.get(i);
      (a || n.set(i, (a = [])), a.push(r));
    }
    return n;
  }
  _rails(e) {
    ((this.R = e), (this.rg = this._grid(e, 40)));
    let t = [],
      n = [],
      r = [],
      i = (e, i, a, o, s) => {
        let c = t.length / 3;
        (t.push(...e, ...i, ...a, ...o), n.push(...s), r.push(c, c + 1, c + 2, c, c + 2, c + 3));
      };
    i([-0.5, 0, 0], [0.5, 0, 0], [0.5, 1.12, 0], [-0.5, 1.12, 0], [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
    for (let [e, t] of [
      [
        [-0.5, 0, -0.035],
        [-0.5, 0, 0.035],
      ],
      [
        [-0.5, 0, 0.035],
        [-0.5, 0, -0.035],
      ],
    ])
      i(e, t, [t[0], 1.16, t[2]], [e[0], 1.16, e[2]], [0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]);
    i([-0.5, 1.1, -0.03], [0.5, 1.1, -0.03], [0.5, 1.1, 0.03], [-0.5, 1.1, 0.03], [0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]);
    let a = new THREE.InstancedBufferGeometry();
    (a.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array(t), 3)),
      a.setAttribute(`aK`, new THREE.BufferAttribute(new Float32Array(n), 3)),
      a.setIndex(r),
      (this.rails = this._set(
        a,
        new THREE.ShaderMaterial({
          side: 2,
          uniforms: this.u,
          vertexShader: `attribute vec3 aK; attribute vec4 iA; attribute vec2 iB; varying vec3 vW, vN; varying vec3 vK; varying float vL; void main() { float c = cos(iB.x), s = sin(iB.x); vec3 p = position; p.x *= iB.y; vK = aK; vL = iB.y; vN = vec3(-s, 0.0, c); vW = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c) + iA.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
          fragmentShader: `${NOISE_TEX}\n${ATMOS}\n${SHADOW}\n${LIGHT}\n${ROADGLOW}\nvarying vec3 vW, vN; varying vec3 vK; varying float vL; void main() { vec3 n = normalize(vN), V = normalize(cameraPosition - vW); if (dot(n, V) < 0.0) n = -n; float d = length(cameraPosition - vW); if (vK.z < 0.5) { float x = vK.x * vL, y = vK.y * 1.12, f = max(fwidth(x), fwidth(y)), b = abs(fract(x / 0.125) - 0.5) * 0.125, bar = step(b, 0.0125) * step(0.14, y), r = max(step(1.04, y), step(abs(y - 0.13), 0.022)), on = max(bar, r); float thin = smoothstep(0.02, 0.08, f); if (mix(on, max(r, step(0.75, fract((gl_FragCoord.x + 2.0 * gl_FragCoord.y) * 0.25))), thin) < 0.5) discard; } if (hash12(floor(gl_FragCoord.xy) + 9.0) < smoothstep(70.0, 108.0, d)) discard; vec3 a = vec3(0.17, 0.175, 0.175); float sh = sunShadow(vW + n * 0.2, 0.0012) * landSun(vW.xz); vec3 c = a * (uPhotoLight * (0.42 + 0.6 * abs(dot(n, uSunDir)) * sh) + street(1.0, n, vW.xz) * 0.6 + roadGlow(vW.xz, 0.5) * 0.9); gl_FragColor = vec4(applyHaze(c, vW), 1.0);\n${END}\n}`,
        }),
        this.phone ? 500 : this.fast ? 1400 : 2600,
        { iA: 4, iB: 2 },
      )));
  }
  _signals(e) {
    this.G = e;
    let t = [],
      n = [],
      r = [],
      i = [],
      a = [],
      o = (e, o, s, c, l, u, d, f = 0) => {
        for (let [p, m] of [
          [
            [1, 0, 0],
            [
              [o, s, u],
              [o, s, l],
              [o, c, l],
              [o, c, u],
            ],
          ],
          [
            [-1, 0, 0],
            [
              [e, s, l],
              [e, s, u],
              [e, c, u],
              [e, c, l],
            ],
          ],
          [
            [0, 1, 0],
            [
              [e, c, u],
              [o, c, u],
              [o, c, l],
              [e, c, l],
            ],
          ],
          [
            [0, 0, 1],
            [
              [e, s, u],
              [o, s, u],
              [o, c, u],
              [e, c, u],
            ],
          ],
          [
            [0, 0, -1],
            [
              [o, s, l],
              [e, s, l],
              [e, c, l],
              [o, c, l],
            ],
          ],
        ]) {
          let e = t.length / 3;
          (m.forEach((e) => {
            (t.push(...e), n.push(...p), r.push(...d), i.push(f));
          }),
            a.push(e, e + 1, e + 2, e, e + 2, e + 3));
        }
      },
      s = (e, o, s, c, l, u = 1) => {
        let d = t.length / 3;
        (t.push(e, o, s), n.push(u, 0, 0), r.push(1, 1, 1), i.push(l));
        for (let a = 0; a <= 12; a++) {
          let d = (a / 12) * 6.2832;
          (t.push(e, o + Math.sin(d) * c, s + Math.cos(d) * c), n.push(u, 0, 0), r.push(1, 1, 1), i.push(l));
        }
        for (let e = 0; e < 12; e++) a.push(d, d + 1 + e, d + 2 + e);
      },
      c = [0.3, 0.31, 0.31],
      l = [0.014, 0.014, 0.015],
      u = (e, t) => {
        (o(-0.1, 0.1, t, t + 1, e - 0.17, e + 0.17, l),
          o(0.085, 0.092, t - 0.1, t + 1.1, e - 0.27, e + 0.27, l),
          o(0.08, 0.084, t - 0.13, t + 1.13, e - 0.3, e + 0.3, [0.6, 0.6, 0.58]),
          [
            [0.82, 1],
            [0.5, 2],
            [0.18, 3],
          ].forEach(([n, r]) => {
            (s(0.105, t + n, e, 0.105, r),
              o(0.1, 0.27, t + n + 0.11, t + n + 0.125, e - 0.12, e + 0.12, l),
              o(0.1, 0.23, t + n - 0.02, t + n + 0.12, e - 0.13, e - 0.12, l),
              o(0.1, 0.23, t + n - 0.02, t + n + 0.12, e + 0.12, e + 0.13, l));
          }));
      };
    (o(-0.055, 0.055, 0, 3.5, -0.055, 0.055, c),
      o(-0.1, 0.1, 0, 0.5, -0.1, 0.1, c),
      u(0, 2.45),
      o(-0.09, 0.09, 1, 1.32, 0.06, 0.2, [0.5, 0.3, 0.02]),
      o(-0.16, 0.16, 2.2, 2.75, -0.42, -0.2, l),
      s(0.165, 2.6, -0.31, 0.085, 4),
      s(0.165, 2.36, -0.31, 0.085, 5),
      t.length / 3);
    let d = a.length;
    (o(-0.07, 0.07, 3.5, 5.7, -0.07, 0.07, c), o(-0.05, 0.05, 5.55, 5.66, -0.05, 3.9, c), u(3.7, 4.55));
    let f = new THREE.InstancedBufferGeometry();
    (f.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array(t), 3)),
      f.setAttribute(`aN`, new THREE.BufferAttribute(new Float32Array(n), 3)),
      f.setAttribute(`aC`, new THREE.BufferAttribute(new Float32Array(r), 3)),
      f.setAttribute(`aK`, new THREE.BufferAttribute(new Float32Array(i), 1)),
      f.setIndex(a));
    let p = new THREE.ShaderMaterial({
        side: 2,
        uniforms: this.u,
        vertexShader: `attribute vec3 aN, aC; attribute float aK; attribute vec4 iA; attribute vec2 iB; varying vec3 vW, vN, vC; varying float vK, vS; void main() { float c = cos(iA.w), s = sin(iA.w); vec3 p = position; vN = vec3(aN.x * c - aN.z * s, aN.y, aN.x * s + aN.z * c); vW = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c) + iA.xyz; vC = aC; vK = aK; vS = iB.x; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
        fragmentShader: `${NOISE_TEX}\n${ATMOS}\n${SHADOW}\n${LIGHT}\n${ROADGLOW}\nvarying vec3 vW, vN, vC; varying float vK, vS; void main() { vec3 n = normalize(vN), V = normalize(cameraPosition - vW); if (dot(n, V) < 0.0) n = -n; float k = floor(vK + 0.5), t = mod(uTime + vS, 44.0); vec3 e = vec3(0.0), a = vC; if (k > 0.5) { a = vec3(0.012); float red = step(t, 22.0), am = step(20.0, t) * step(t, 22.0) + step(41.0, t), gn = step(22.0, t) * step(t, 41.0); if (k < 1.5) e = vec3(5.0, 0.16, 0.06) * max(red, 0.012); else if (k < 2.5) e = vec3(5.0, 1.9, 0.08) * max(am, 0.012); else if (k < 3.5) e = vec3(0.10, 4.2, 1.7) * max(gn, 0.012); else if (k < 4.5) e = vec3(3.6, 0.12, 0.05) * max(1.0 - red, 0.012); else e = vec3(0.08, 3.0, 1.0) * max(red, 0.012); } float sh = sunShadow(vW + n * 0.2, 0.0012) * landSun(vW.xz); vec3 c = a * (uPhotoLight * (0.42 + 0.6 * max(dot(n, uSunDir), 0.0) * sh) + street(vW.y * 0.0 + 1.0, n, vW.xz) + roadGlow(vW.xz, 0.5)) + e * (0.8 + 0.5 * uNight); gl_FragColor = vec4(applyHaze(c, vW), 1.0);\n${END}\n}`,
      }),
      m = f.clone();
    (m.setIndex(a.slice(0, d)),
      (this.poles = this._set(m, p, this.fast ? 90 : 160, { iA: 4, iB: 2 })),
      (this.arms = this._set(f, p, this.fast ? 50 : 90, { iA: 4, iB: 2 })));
    let h = new THREE.InstancedBufferGeometry();
    (h.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)),
      h.setIndex([0, 1, 2, 0, 2, 3]),
      (this.halo = this._set(
        h,
        new THREE.ShaderMaterial({
          transparent: !0,
          depthWrite: !1,
          blending: 2,
          uniforms: this.u,
          vertexShader: `attribute vec4 iA; attribute vec2 iB; uniform float uTime; varying vec2 vU; varying vec3 vC; void main() { float t = mod(uTime + iB.x, 44.0), h = t < 22.0 ? 0.82 : t < 41.0 ? 0.18 : 0.50; vC = t < 22.0 ? vec3(1.0, 0.05, 0.02) : t < 41.0 ? vec3(0.03, 1.0, 0.42) : vec3(1.0, 0.42, 0.02); float c = cos(iA.w), s = sin(iA.w); vec3 o = iB.y > 0.5 ? vec3(0.14, 4.55 + h, 3.7) : vec3(0.14, 2.45 + h, 0.0); vec3 w = vec3(o.x * c - o.z * s, o.y, o.x * s + o.z * c) + iA.xyz; vec3 V = normalize(cameraPosition - w); vC *= smoothstep(0.05, 0.6, dot(V, vec3(c, 0.0, s))); vec4 m = viewMatrix * vec4(w, 1.0); m.xy += position.xy * (0.55 + 0.004 * -m.z); m.z += 0.3; vU = position.xy; gl_Position = projectionMatrix * m; }`,
          fragmentShader: `uniform float uNight; varying vec2 vU; varying vec3 vC; void main() { float r = length(vU); gl_FragColor = vec4(vC * pow(max(0.0, 1.0 - r), 2.6) * (0.10 + 0.75 * uNight), 1.0);\n${END}\n}`,
        }),
        this.fast ? 140 : 250,
        { iA: 4, iB: 2 },
      )),
      (this.halo.m.renderOrder = 5),
      (this.sg = this._grid(e, 100)));
  }
  _fill(e) {
    ((e.g.instanceCount = e.n), (e.m.visible = e.n > 0));
    for (let t in e.D) {
      let n = e.D[t];
      (n.clearUpdateRanges(), n.addUpdateRange(0, e.n * n.itemSize), (n.needsUpdate = !0));
    }
  }
  update(e, t) {
    if (!this.ok) return;
    let n = groundAt(e.x, e.z),
      r = Math.max(0, e.y - n),
      i = t ? t.x : 0,
      a = t ? t.z : 0,
      o = Math.hypot(i, a) || 1,
      s = Math.min(r * 0.6 + 30, this.S[0] * 0.55),
      c = e.x + (i / o) * s,
      l = e.z + (a / o) * s;
    if (Math.hypot(c - this.at[0].x, l - this.at[0].y) > 18) this._draw(0, c, l);
    else {
      let t = e.x + (i / o) * 260,
        n = e.z + (a / o) * 260;
      Math.hypot(t - this.at[1].x, n - this.at[1].y) > 90 && this._draw(1, t, n);
    }
    if ((this.f = (this.f || 0) + 1) % 6 != 1) return;
    let u = (t, n, r, o) => {
        let s = Math.ceil(r / n),
          c = Math.floor(e.x / n),
          l = Math.floor(e.z / n);
        for (let u = -s; u <= s; u++)
          for (let d = -s; d <= s; d++) {
            let s = t.get((c + u) * 1e3 + l + d);
            if (!s) continue;
            let f = (c + u + 0.5) * n - e.x,
              p = (l + d + 0.5) * n - e.z,
              m = Math.hypot(f, p);
            if (!(m > r + n * 0.71 || (m > n * 1.5 && f * i + p * a < -n * 0.3))) for (let e of s) o(e);
          }
      },
      d = this.rails,
      f = this.R;
    ((d.n = 0),
      r < 95 &&
        u(this.rg, 40, 108, (t) => {
          if (d.n >= d.cap) return;
          let n = f[t] / 10,
            i = f[t + 1] / 10;
          if (Math.hypot(n - e.x, i - e.z, r) > 112) return;
          let a = d.n++;
          (d.D.iA.array.set([n, groundAt(n, i), i, 0], a * 4), d.D.iB.array.set([f[t + 2] / 5e3, f[t + 3] / 100], a * 2));
        }),
      this._fill(d));
    for (let e of [this.poles, this.arms, this.halo]) e.n = 0;
    let p = this.G;
    r < 260 &&
      u(this.sg, 100, this.fast ? 260 : 380, (e) => {
        let t = p[e + 3] === 0 ? this.arms : this.poles;
        if (t.n >= t.cap) return;
        let n = p[e] / 10,
          r = p[e + 1] / 10,
          i = [n, groundAt(n, r), r, p[e + 2] / 5e3],
          a = (Math.abs(Math.floor(n / 60) * 7 + Math.floor(r / 60) * 13) % 44) + (Math.abs(Math.sin(i[3])) > 0.7 ? 22 : 0);
        (t.D.iA.array.set(i, t.n * 4), t.D.iB.array.set([a, 0], t.n * 2), t.n++);
        let o = this.halo;
        (o.n < o.cap && (o.D.iA.array.set(i, o.n * 4), o.D.iB.array.set([a, 0], o.n * 2), o.n++),
          t === this.arms && o.n < o.cap && (o.D.iA.array.set(i, o.n * 4), o.D.iB.array.set([a, 1], o.n * 2), o.n++));
      });
    for (let e of [this.poles, this.arms, this.halo]) this._fill(e);
  }
};
