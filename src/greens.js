// Grass and bushes close by.
import { placed } from './chapter.js';
import { Lifts } from './lifts.js';
import * as THREE from 'three';
import { outOfSight } from './horizon.js';
import { fetchBlob } from './teximg.js';
import { shared, LIGHT, ROADGLOW } from './citylight.js';
import { groundAt } from './world.js';
import { NOISE_TEX, ATMOS, SHADOW } from './glsl.js';

const END = `#include <tonemapping_fragment>
#include <colorspace_fragment>`;
const CELL = 32;
export const keepFree = { test: null };      // (where something else stands for a while: the flower market)
export async function picture(e, half) {
  let t = await createImageBitmap(await fetchBlob(e, 5), { colorSpaceConversion: `none`, premultiplyAlpha: `none`, ...(half ? { resizeWidth: half, resizeHeight: half, resizeQuality: `medium` } : {}) }),
    n = t.width,
    r = new OffscreenCanvas(n, 500).getContext(`2d`, { willReadFrequently: !0 }),
    i = new Uint16Array(n * n);
  for (let e = 0; e < n; e += 500) {
    r.drawImage(t, 0, -e);
    let a = r.getImageData(0, 0, n, 500).data,
      o = e * n;
    for (let e = 0; e < n * 500; e++) i[o + e] = ((a[e * 4] >> 4) << 12) | ((a[e * 4 + 1] >> 4) << 8) | ((a[e * 4 + 2] >> 4) << 4) | 15;
    await new Promise((e) => setTimeout(e, 0));
  }
  let a = new THREE.DataTexture(i, n, n, THREE.RGBAFormat, THREE.UnsignedShort4444Type);
  return ((a.magFilter = a.minFilter = THREE.LinearFilter), (a.colorSpace = ``), (a.needsUpdate = !0), a);
}
function leaves() {
  let e = document.createElement(`canvas`);
  e.width = e.height = 256;
  let t = e.getContext(`2d`);
  t.clearRect(0, 0, 256, 256);
  let n = 9,
    r = () => (n = (n * 16807) % 0x7fffffff) / 0x7fffffff;
  for (let e = 0; e < 46; e++) {
    let n = r() * 6.283,
      i = Math.sqrt(r()) * 92,
      a = 128 + Math.cos(n) * i,
      o = 128 + Math.sin(n) * i,
      s = 20 + r() * 17,
      c = s * (0.3 + r() * 0.14),
      l = Math.round(120 + r() * 110 * (0.45 + (0.55 * e) / 46));
    (t.save(), t.translate(a, o), t.rotate(n + (r() - 0.5) * 1.8 + 1.57));
    let u = t.createLinearGradient(-c, 0, c, 0);
    (u.addColorStop(0, `rgb(${l * 0.78},${l * 0.78},${l * 0.78})`),
      u.addColorStop(0.49, `rgb(${l},${l},${l})`),
      u.addColorStop(0.51, `rgb(${l * 0.88},${l * 0.88},${l * 0.88})`),
      u.addColorStop(1, `rgb(${Math.min(255, l * 1.1)},${Math.min(255, l * 1.1)},${Math.min(255, l * 1.1)})`),
      (t.fillStyle = u),
      t.beginPath(),
      t.moveTo(0, -s),
      t.quadraticCurveTo(c * 1.5, -s * 0.1, 0, s),
      t.quadraticCurveTo(-c * 1.5, -s * 0.1, 0, -s),
      t.fill(),
      t.restore());
  }
  let i = new THREE.CanvasTexture(e);
  return ((i.colorSpace = ``), (i.generateMipmaps = !0), (i.minFilter = THREE.LinearMipmapLinearFilter), (i.anisotropy = 4), i);
}
export const Greens = class {
  constructor(e, t, n, { fast: r = !1, phone: i = !1 } = {}) {
    ((this.city = n),
      (this.fast = r),
      (this.phone = i),
      (this.group = new THREE.Group()),
      (this.group.name = `greens`),
      (this.group.userData.still = !0),
      e.add(this.group),
      (this.u = {
        ...shared(t),
        uShore: n.shoreU,
        uClass: n.classU,
        tPhotoG: n.photo,
        uRectG: n.rect,
        uTopG: { value: null },
        uGr: { value: null },
        uAt: { value: new THREE.Vector4() },
        tLeaf: { value: leaves() },
      }));
    let a = new Uint16Array(1442401),
      s = THREE.DataUtils.toHalfFloat;
    for (let e = 0; e < 1201; e++) for (let t = 0; t < 1201; t++) a[e * 1201 + t] = s(groundAt(Math.min(2999, t * 5 - 3e3), Math.min(2999, e * 5 - 3e3)));
    let c = new THREE.DataTexture(a, 1201, 1201, THREE.RedFormat, THREE.HalfFloatType);
    ((c.magFilter = c.minFilter = THREE.LinearFilter),
      (c.needsUpdate = !0),
      (this.u.uGr.value = c),
      this._grass(),
      this._bushes(),
      (this.ready = this._load().catch((e) => {
        console.warn(`greens`, e);
      })),
      (this.on = !0));
  }
  async _load() {
    let e = new Int16Array(await (await fetchBlob(new URL(placed(`data/hongkong/city/bushes.bin`), document.baseURI).href, 5)).arrayBuffer()),
      t = (this.cells = new Map());
    for (let n = 0; n < e.length; n += 7) {
      let r = e[n] / 10,
        i = e[n + 1] / 10,
        a = Math.floor(r / CELL) * 1e3 + Math.floor(i / CELL),
        o = t.get(a);
      (o || t.set(a, (o = [])), o.push(n));
    }
    ((this.B = e), (this.made = new Map()));
  }
  _grass() {
    let e = [],
      t = [],
      n = [];
    for (let r = 0; r < 13; r++) {
      let i = r * 2.4,
        a = 0.05 + 0.03 * r,
        o = Math.cos(i) * a,
        s = Math.sin(i) * a,
        c = 0.62 + 0.38 * ((r * 0.618) % 1),
        l = 0.019,
        u = i + 1.2,
        d = e.length / 3;
      for (let [n, r] of [
        [-1, 0],
        [1, 0],
        [-0.8, 0.55],
        [0.8, 0.55],
        [0, 1],
      ])
        (e.push(o + Math.cos(u) * l * n, c * r, s + Math.sin(u) * l * n), t.push(Math.cos(i), Math.sin(i), r));
      n.push(d, d + 1, d + 2, d + 1, d + 3, d + 2, d + 2, d + 3, d + 4);
    }
    let r = (this.gn = this.phone ? 36 : this.fast ? 46 : 92),
      i = new THREE.InstancedBufferGeometry();
    (i.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array(e), 3)),
      i.setAttribute(`aA`, new THREE.BufferAttribute(new Float32Array(t), 3)),
      i.setIndex(n),
      (i.instanceCount = r * r),
      (i.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)),
      (this.grass = new THREE.Mesh(
        i,
        new THREE.ShaderMaterial({
          side: 2,
          defines: { GN: r },
          uniforms: this.u,
          vertexShader: `attribute vec3 aA; uniform vec4 uAt; uniform highp sampler2D uClass, uTopG, uGr; uniform float uTime; uniform sampler2D tPhotoG; uniform vec4 uRectG; varying vec3 vW, vC; varying float vT; ${NOISE_TEX}
      void main() { ivec2 g = ivec2(gl_InstanceID % GN, gl_InstanceID / GN) - GN / 2; vec2 id = floor(uAt.xy / uAt.z) + vec2(g); float r1 = hash12(id), r2 = hash12(id + 37.0), r3 = hash12(id + 71.0); vec2 p = (id + vec2(r1, r2)) * uAt.z, uv = (p + 3000.0) / 6000.0; vec3 cl = textureLod(uClass, uv, 0.0).rgb; float y = textureLod(uGr, (p + 3000.0) / 6005.0 + 0.5 / 1201.0, 0.0).r, top = textureLod(uTopG, uv, 0.0).r, d = length(p - uAt.xy) / (uAt.z * float(GN) * 0.5), k = step(0.16 + 0.55 * r3, cl.g) * step(cl.r, 0.35) * step(top, y + 1.3) * smoothstep(1.0, 0.72, d);
        float lawn = smoothstep(0.55, 0.95, cl.g), h = mix(0.30, 0.11, lawn) * (0.6 + 0.8 * r2) * (0.7 + 0.6 * vnoise(p * 0.25)); float c = cos(r1 * 6.28), s = sin(r1 * 6.28); vec3 q = position; q.xz = mat2(c, s, -s, c) * q.xz * (1.4 + r3 + 0.8 * lawn); vec2 out_ = mat2(c, s, -s, c) * aA.xy; float t = aA.z, sway = (sin(uTime * 1.9 + p.x * 0.35 + p.y * 0.21) * 0.10 + sin(uTime * 4.3 + r1 * 9.0) * 0.04); q.xz += out_ * (0.16 * t * t) * (0.5 + r2) + vec2(sway, sway * 0.6) * t * t * h * 2.2; q.y *= h; if (k <= 0.0) q = vec3(0.0, -9.0, 0.0);
        vW = vec3(p.x, y - 0.02, p.y) + q * vec3(1.0, k, 1.0); vT = t; vC = mix(vec3(0.050, 0.092, 0.018), vec3(0.105, 0.125, 0.036), r3 * 0.7 + 0.3 * vnoise(p * 0.08)); { vec3 ph = pow(textureLod(tPhotoG, (p - uRectG.xy) / uRectG.zw, 1.0).rgb, vec3(2.2)); vC = mix(vC, ph * vec3(1.05, 1.18, 0.85) + 0.004, 0.72) * (0.8 + 0.5 * r2); } gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
          fragmentShader: `${NOISE_TEX}\n${ATMOS}\n${SHADOW}\n${LIGHT}\n${ROADGLOW}\nvarying vec3 vW, vC; varying float vT; void main() { float sh = sunShadow(vW + vec3(0.0, 0.1, 0.0), 0.0009) * landSun(vW.xz) * (1.0 - 0.6 * cloudShadow(vW.xz)); vec3 V = normalize(vW - cameraPosition); float back = pow(max(dot(V, uSunDir), 0.0), 4.0); vec3 c = vC * mix(0.42, 1.25, vT) * (uPhotoLight * (0.40 + 0.62 * sh) + street(2.0, vec3(0.0, 1.0, 0.0), vW.xz) * 0.5 + roadGlow(vW.xz, 0.0) * 0.9) + vC * vec3(1.3, 1.5, 0.5) * back * sh * uSunColor * 0.6 * vT; gl_FragColor = vec4(applyHaze(c, vW), 1.0);\n${END}\n}`,
        }),
      )),
      (this.grass.frustumCulled = !1),
      (this.grass.userData.still = !0),
      this.group.add(this.grass));
  }
  _bushes() {
    let e = (e, t) => {
        let n = [],
          r = [],
          i = [],
          a = [];
        for (let o = 0; o < e; o++) {
          let s = 1 - ((o + 0.5) / e) * 1.18,
            c = o * 2.39996,
            l = Math.sqrt(Math.max(0, 1 - s * s)),
            u = 0.78 + 0.22 * ((o * 0.618) % 1),
            d = Math.cos(c) * l,
            f = Math.sin(c) * l,
            p = new THREE.Vector3(d * u, 0.42 + s * 0.58 * u, f * u),
            m = new THREE.Vector3(d, s * 0.9 + 0.25, f).normalize(),
            h = new THREE.Vector3(0, 1, 0)
              .cross(m)
              .normalize()
              .applyAxisAngle(m, o * 1.7),
            g = m.clone().cross(h),
            _ = (((o * 0.377) % 1) - 0.5) * 0.9;
          (h.addScaledVector(m, _ * 0.5), g.addScaledVector(m, -_ * 0.6));
          let v = n.length / 3;
          for (let [e, a] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ])
            (n.push(p.x + (h.x * e + g.x * a) * t, p.y + (h.y * e + g.y * a) * t * 0.8, p.z + (h.z * e + g.z * a) * t),
              r.push(m.x, m.y, m.z),
              i.push((e + 1) / 2, (a + 1) / 2));
          a.push(v, v + 1, v + 2, v, v + 2, v + 3);
        }
        let o = new THREE.InstancedBufferGeometry();
        return (
          o.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array(n), 3)),
          o.setAttribute(`aN`, new THREE.BufferAttribute(new Float32Array(r), 3)),
          o.setAttribute(`aU`, new THREE.BufferAttribute(new Float32Array(i), 2)),
          o.setIndex(a),
          o
        );
      },
      t = new THREE.ShaderMaterial({
        side: 2,
        uniforms: this.u,
        vertexShader: `attribute vec3 aN; attribute vec2 aU; attribute vec4 iA, iB; uniform float uTime; varying vec3 vW, vN, vC; varying vec2 vU; varying float vY; void main() { float s = iB.w * 6.283, c = cos(s); s = sin(s); vec3 p = position * vec3(iA.w, abs(iB.x) , iA.w); p.xz = mat2(c, s, -s, c) * p.xz; vN = vec3(mat2(c, s, -s, c) * aN.xz, aN.y).xzy; p.xz += vec2(0.03, 0.02) * sin(uTime * 1.7 + iA.x * 0.4 + p.y * 2.0) * p.y; vW = p + iA.xyz; vU = aU; vY = position.y; float r = floor(iB.y / 256.0), g = floor(mod(iB.y, 256.0)); vC = vec3(r, g, iB.z) / 255.0; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
        fragmentShader: `${NOISE_TEX}\n${ATMOS}\n${SHADOW}\n${LIGHT}\n${ROADGLOW}\nuniform sampler2D tLeaf; varying vec3 vW, vN, vC; varying vec2 vU; varying float vY; void main() { vec4 t = texture2D(tLeaf, vU); if (t.a < 0.42) discard; vec3 n = normalize(vN), a = lin(vC); a = mix(vec3(0.022, 0.040, 0.012), a * vec3(0.72, 0.92, 0.55), 0.42) * (0.30 + 1.15 * t.r / max(t.a, 0.4)) * (0.75 + 0.5 * vnoise(vW.xz * 0.9)); float ao = 0.35 + 0.65 * smoothstep(-0.1, 0.9, vY), sh = sunShadow(vW + n * 0.3, 0.0012) * landSun(vW.xz) * (1.0 - 0.6 * cloudShadow(vW.xz)), w = clamp((dot(n, uSunDir) + 0.35) / 1.35, 0.0, 1.0); vec3 V = normalize(vW - cameraPosition); vec3 c = a * (uPhotoLight * ((0.34 + 0.22 * n.y) * ao + 0.75 * w * sh) + street(vY, n, vW.xz) * 0.7 * ao + roadGlow(vW.xz, vY) * 1.1 * ao) + a * vec3(1.3, 1.5, 0.5) * pow(max(dot(V, uSunDir), 0.0), 4.0) * sh * uSunColor * 0.35; gl_FragColor = vec4(applyHaze(c, vW), 1.0);\n${END}\n}`,
      });
    this.sets = [
      [e(46, 0.42), this.phone ? 120 : this.fast ? 420 : 900],
      [e(12, 0.72), this.phone ? 500 : this.fast ? 1700 : 3600],
    ].map(([e, n]) => {
      let r = {};
      for (let t of [`iA`, `iB`]) ((r[t] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)), e.setAttribute(t, r[t]));
      ((e.instanceCount = 0), (e.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)));
      let i = new THREE.Mesh(e, t);
      return ((i.frustumCulled = !1), (i.userData.still = !0), this.group.add(i), { g: e, m: i, D: r, cap: n, n: 0 });
    });
  }
  _cell(e) {
    let t = this.made.get(e);
    if (t) return t;
    let r = this.B,
      n = this.cells.get(e).filter((e) => !Lifts.near(r[e] / 10, r[e + 1] / 10) && !(keepFree.test && keepFree.test(r[e] / 10, r[e + 1] / 10)));
    return (
      (t = new Float32Array(n.length * 8)),
      n.forEach((e, n) => {
        let i = r[e] / 10,
          a = r[e + 1] / 10;
        t.set([i, groundAt(i, a) - 0.06, a, r[e + 2] * 0.05, r[e + 3] * 0.05, r[e + 4] * 256 + r[e + 5], r[e + 6], (e * 0.618) % 1], n * 8);
      }),
      this.made.set(e, t),
      t
    );
  }
  update(e, t) {
    if (!this.on) {
      this.group.visible = !1;
      return;
    }
    ((this.group.visible = !0), !this.u.uTopG.value && this.city.topU && (this.u.uTopG.value = this.city.topU.value));
    let n = this.u.uGr.value,
      r = e.y - groundAt(e.x, e.z),
      i = this.fast ? 0.62 : 0.55;
    this.grass.visible = !!this.u.uTopG.value && !!n && r < 38 && this.city.classU.on;
    let a = i * this.gn * 0.5 * 0.62;
    if ((this.u.uAt.value.set(e.x + (t ? t.x : 0) * a, e.z + (t ? t.z : 0) * a, i, 0), !this.B || (this.f = (this.f || 0) + 1) % 5 != 1)) return;
    for (let e of this.sets) e.n = 0;
    let o = this.phone ? 90 : this.fast ? 150 : 240,
      s = this.phone ? 18 : this.fast ? 30 : 48,
      c = Math.floor(e.x / CELL),
      l = Math.floor(e.z / CELL),
      u = Math.ceil(o / CELL),
      d = [];
    if (r < 260)
      for (let n = -u; n <= u; n++)
        for (let r = -u; r <= u; r++) {
          let i = (c + n) * 1e3 + l + r;
          if (!this.cells.has(i)) continue;
          let a = (c + n + 0.5) * CELL - e.x,
            s = (l + r + 0.5) * CELL - e.z,
            u = Math.hypot(a, s);
          (u > 40 && outOfSight((c + n + 0.5) * CELL, groundAt(e.x + a, e.z + s) - 2, (l + r + 0.5) * CELL, CELL * 0.8, 9)) || u > o + 23 || (t && u > 60 && a * t.x + s * t.z + (t.y < -0.5 ? 60 : 0) < u * 0.25) || d.push([u, i]);
        }
    d.sort((e, t) => e[0] - t[0]);
    for (let [, t] of d) {
      let n = this._cell(t);
      for (let t = 0; t < n.length; t += 8) {
        let r = Math.hypot(n[t] - e.x, n[t + 1] - e.y, n[t + 2] - e.z);
        if (r > o) continue;
        let i = this.sets[r < s ? 0 : 1];
        if ((i.n >= i.cap && (i = this.sets[1]), i.n >= i.cap || (r > o * 0.6 && n[t + 7] > 1.6 - r / o))) continue;
        let a = i.n++ * 4,
          c = Math.min(1, (o - r) / 25);
        (i.D.iA.array.set([n[t], n[t + 1], n[t + 2], n[t + 3] * c], a), i.D.iB.array.set([n[t + 4] * c, n[t + 5], n[t + 6], n[t + 7]], a));
      }
      if (this.sets[1].n >= this.sets[1].cap) break;
    }
    for (let e of this.sets) {
      ((e.g.instanceCount = e.n), (e.m.visible = e.n > 0));
      for (let t in e.D) (e.D[t].clearUpdateRanges(), e.D[t].addUpdateRange(0, e.n * 4), (e.D[t].needsUpdate = !0));
    }
  }
};
