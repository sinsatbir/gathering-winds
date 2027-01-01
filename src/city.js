// The buildings of Hong Kong.
import { placed } from './chapter.js';
import * as THREE from 'three';
import { groundTex } from './ground.js';
import { picture } from './greens.js';
import { CityGround, GROUND_HI } from './cityground.js';
import { fetchBlob } from './teximg.js';
import { shared, LIGHT, ROADGLOW, SURFACE } from './citylight.js';
import { NOISE_TEX, ATMOS, SHADOW } from './glsl.js';
import { waterMask, setBuildingHeight, groundAt, setUnderHeight, CORE, buildingH } from './world.js';
import { ROADS } from './roads.js';
import { Layers } from './layers.js';
import { compressorBroken, compressBitmap } from './texcomp.js';
import { trickleTexture } from './trickle.js';
import { Horizon, setHorizon } from './horizon.js';
import { Roofs } from './roofs.js';

const ob = new THREE.DataTexture(new Uint8Array([120, 118, 112, 255]), 1, 1);
ob.needsUpdate = !0;
const BLACK = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
BLACK.needsUpdate = !0;
const SPOTS = [
  [-185, 3, 6],
  [-291, -30, 1],
  [-283, 94, 7],
  [-393, -114, 3],
  [-446, -134, 2],
  [-433, -414, 5],
  [-660, -647, 1],
  [-420, -668, 2],
  [-889, -592, 3],
  [-194, -236, 1],
  [-34, -149, 2],
  [-4, -24, 6],
  [34, 7, 6],
  [-80, -199, 1],
  [1046, -88, 3],
  [915, -176, 2],
  [879, -51, 5],
  [986, -52, 7],
  [848, 510, 3],
  [1399, -117, 1],
  [-1076, -711, 6],
  [-516, -463, 2],
  [-527, -510, 2],
  [1079, -2028, 4],
  [1969, 98, 7],
];
const SITES = [[[-366, -2566], [334, -2572], [334, -2402], [-366, -2334]]], within = (p, x, z) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
// (online the shapes of the houses come packed)
const unzipped = async (b) => { const h = new Uint8Array(await b.slice(0, 2).arrayBuffer()); return h[0] === 31 && h[1] === 139 ? new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b.arrayBuffer(); };
export const City = class {
  constructor(
    e,
    t,
    {
      base: n = placed(`data/hongkong/city/`),
      phone: r = !1,
      plus: i = !1,
      fast: a = !1,
      compress: o = !1,
      bc1: s = !1,
      photo: c = null,
      rect: l = null,
      renderer: u = null,
      roads: d = null,
    } = {},
  ) {
    (Object.assign(this, { roads: d, u: t, bc1: s, base: n, phone: r, fast: a, compress: o, renderer: u, plus: i }),
      (this.group = new THREE.Group()),
      (this.group.name = `city`),
      e.add(this.group),
      (this.pics = []),
      (this.busy = 0),
      (this.max = r ? 3 : 4),
      (this.own3 = r ? n + `ph/` : n),      // (phones: the lighter copy, tools/hongkong_phone.mjs)
      (this.reach = r ? { c: 0, b: i ? 14 : 0, m: i ? 110 : 50 } : a ? { c: 28, b: 60, m: 270 } : { c: 75, b: 260, m: 560 }),
      (this.photo = { value: c }),
      (this.rect = { value: l || new THREE.Vector4(-3e3, -3e3, 6e3, 6e3) }),
      (this.loadedA = 0),
      (this.shoreU = { value: BLACK }),
      (this.classU = { value: BLACK, on: !1 }),
      (this.plan = { tPlan: { value: BLACK }, uPlanA: { value: new THREE.Vector4(0, 0, 1, 1) }, uPlanB: { value: new THREE.Vector4(0, 0, 1, 1) }, uPlanC: { value: new THREE.Vector4(0, 0, 0, 0) }, uPlanD: { value: new THREE.Vector4(0, 0, 0, 0) } }),
      (this.detU = { value: groundTex(a ? 4 : 8, `city`) }),
      picture(new URL(n + `class.png`, document.baseURI).href, r ? 1500 : 0)
        .then((e) => {
          ((this.classU.value = e), (this.classU.on = !0));
        })
        .catch((e) => console.warn(`class`, e)),
      (this.names = []),
      (this.detail = r ? 45 : a ? 95 : 240),
      (this.ground = new CityGround(n + `g/`, { compress: o, fast: a, phone: r, renderer: u })),
      (this.ready = this._load().catch((e) => {
        (console.warn(`city`, e), (this.off = !0));
      })));
  }
  async _load() {
    let e = (e) => fetchBlob(new URL(this.base + e, document.baseURI).href, 8),
      g = (e) => fetchBlob(new URL(this.own3 + e, document.baseURI).href, 8),
      t = g(`city.json`)
        .then((e) => e.text())
        .then(JSON.parse)
        .then(async (t) => {
          if (!t.geo) return (await g(`geo.bin`)).arrayBuffer();
          let n = new Uint8Array(t.verts * 16 + t.inds * 4),
            z = !!t.gz,
            r = 0,
            i = async () => {
              for (; r < t.geo;) {
                let t = r++;
                n.set(new Uint8Array(await unzipped(await g(`geo/${t}.bin${z ? `.gz` : ``}`))), t * 33554432);
              }
            };
          return (await Promise.all([i(), i()]), n.buffer);
        }),
      [n, r, i, a, o, s, c, l] = await Promise.all([
        g(`city.json`)
          .then((e) => e.text())
          .then(JSON.parse),
        t,
        e(`far.bin`).then((e) => e.arrayBuffer()),
        e(`names.json`)
          .then((e) => e.text())
          .then(JSON.parse),
        e(`trees.json`)
          .then((e) => e.text())
          .then(JSON.parse),
        e(`fronts.json`)
          .then((e) => e.text())
          .then(JSON.parse)
          .catch(() => []),
        e(`fronts.webp`).catch(() => null),
        e(`quay.bin`)
          .then((e) => e.arrayBuffer())
          .catch(() => null),
        this._shore(e),
        this._solid(e),
        this._leaf(e),
      ]);
    (this._quay(l), (this.names = a), (this.treesBy = o), (this.own = new Set()));
    for (const e in o) { const L = o[e], k = []; for (let t = 0; t < L.length; t += 7) SITES.some((p) => within(p, L[t], L[t + 1])) || k.push(...L.slice(t, t + 7)); o[e] = k; }
    for (let e in o) for (let t = 0; t < o[e].length; t += 7) this.own.add(Math.round(o[e][t] * 10) * 100003 + Math.round(o[e][t + 1] * 10));
    (this._near(n, r), this._far(new Int16Array(i), s, c), (this.ok = !0));
  }
  async _shore(e) {
    try {
      let t = await createImageBitmap(await e(`shore.png`), { colorSpaceConversion: `none`, premultiplyAlpha: `none`, imageOrientation: `none` }),
        n = new THREE.Texture(t);
      ((n.flipY = !1), (n.generateMipmaps = !1), (n.minFilter = n.magFilter = THREE.LinearFilter), (n.colorSpace = ``), (n.needsUpdate = !0), (this.shoreU.value = n));
    } catch (e) {
      console.warn(`shore`, e);
    }
  }
  _quay(e) {
    if (!e) return;
    let t = new Float32Array(e),
      n = t.length / 8,
      r = [],
      i = [],
      a = [];
    for (let e = 0; e < n; e++) {
      let [n, o, s, c, l, u, d, f] = t.subarray(e * 8, e * 8 + 8),
        p = r.length / 3;
      r.push(n, 8.6, o, c, 8.6, l, c, u + 0.02, l, n, s + 0.02, o);
      for (let e = 0; e < 4; e++) i.push(d, 0, f);
      a.push(p, p + 1, p + 2, p, p + 2, p + 3);
    }
    let o = new THREE.BufferGeometry();
    (o.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array(r), 3)),
      o.setAttribute(`normal`, new THREE.BufferAttribute(new Float32Array(i), 3)),
      o.setIndex(a));
    let s = (this.quay = new THREE.Mesh(
      o,
      new THREE.ShaderMaterial({
        side: 2,
        uniforms: shared(this.u),
        vertexShader: `varying vec3 vW, vN; void main() { vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `${NOISE_TEX}\n${ATMOS}\n${SHADOW}\n${LIGHT}\nvarying vec3 vW, vN; void main() { vec3 n = normalize(vN); float u = dot(vW.xz, vec2(-n.z, n.x)), h = vW.y - 11.3, b = fract(u / 3.0 + 0.5 * step(0.5, fract(vW.y / 2.4))), j = smoothstep(0.03, 0.0, min(b, 1.0 - b) * 3.0) + smoothstep(0.03, 0.0, abs(fract(vW.y / 1.2) - 0.5) * 1.2 - 0.0); vec3 c = vec3(0.19, 0.185, 0.17) * (0.7 + 0.6 * fbm3(vec2(u * 0.7, vW.y * 0.25))) * (1.0 - 0.35 * j); c = mix(c, vec3(0.022, 0.030, 0.016), smoothstep(1.1, 0.2, h + 0.7 * vnoise(vec2(u * 1.3, 2.0)))); float sh = sunShadow(vW + n * 0.4, 0.0012) * landSun(vW.xz); vec3 l = uPhotoLight * (0.42 + 0.7 * max(dot(n, uSunDir), 0.0) * sh * (1.0 - 0.6 * cloudShadow(vW.xz))) + street(h, n, vW.xz) * 0.5; gl_FragColor = vec4(applyHaze(c * l, vW), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
      }),
    ));
    ((s.userData.still = !0), this.group.add(s));
  }
  async _leaf(e) {
    let t = await createImageBitmap(await e(`../overview.jpg`), { resizeWidth: 1024, resizeHeight: 1024, resizeQuality: `high` }),
      n = new OffscreenCanvas(1024, 1024).getContext(`2d`, { willReadFrequently: !0 });
    n.drawImage(t, 0, 0);
    let r = n.getImageData(0, 0, 1024, 1024).data,
      i = new Uint8Array(1 << 20);
    for (let e = 0; e < i.length; e++) {
      let t = r[e * 4],
        n = r[e * 4 + 1],
        a = r[e * 4 + 2];
      i[e] = +(n > t * 1.05 && n > a * 1.08);
    }
    this.green = i;
  }
  async _solid(e) {
    let t = await createImageBitmap(await e(`solid.png`), { colorSpaceConversion: `none`, premultiplyAlpha: `none` }),
      n = (this.n = t.width),
      r = new OffscreenCanvas(n, n).getContext(`2d`, { willReadFrequently: !0 });
    r.drawImage(t, 0, 0);
    let i = (this.top = new Float32Array(n * n)),
      a = (this.low = new Uint8Array(n * n));
    for (let e = 0; e < n; e += 500) {
      let t = r.getImageData(0, e, n, Math.min(500, n - e)).data,
        o = e * n;
      for (let e = 0; e < t.length / 4; e++) ((i[o + e] = (t[e * 4] * 256 + t[e * 4 + 1]) / 10), (a[o + e] = t[e * 4 + 2]));
    }
    {
      let e = n / 2,
        t = new Uint16Array(e * e),
        r = THREE.DataUtils.toHalfFloat;
      for (let a = 0; a < e; a++)
        for (let o = 0; o < e; o++) {
          let s = a * 2 * n + o * 2;
          t[a * e + o] = r(Math.max(i[s], i[s + 1], i[s + n], i[s + n + 1]));
        }
      let a = new Float32Array(e * e);
      for (let t = 0; t < a.length; t++) {
        let r = t % e,
          o = (t - r) / e,
          s = o * 2 * n + r * 2;
        a[t] = i[s] > 12.6 || i[s + n + 1] > 12.6 || !waterMask(r * 4 - 2998, o * 4 - 2998) ? 0 : 4e3;
      }
      let s = 5.657;
      for (let t = 1; t < e - 1; t++)
        for (let n = 1; n < e - 1; n++) {
          let r = t * e + n;
          a[r] && (a[r] = Math.min(a[r], a[r - 1] + 4, a[r - e] + 4, a[r - e - 1] + s, a[r - e + 1] + s));
        }
      for (let t = e - 2; t > 0; t--)
        for (let n = e - 2; n > 0; n--) {
          let r = t * e + n;
          a[r] && (a[r] = Math.min(a[r], a[r + 1] + 4, a[r + e] + 4, a[r + e + 1] + s, a[r + e - 1] + s));
        }
      let c = new Uint16Array(e * e * 2);
      for (let e = 0; e < t.length; e++) ((c[e * 2] = t[e]), (c[e * 2 + 1] = r(a[e])));
      let l = new THREE.DataTexture(c, e, e, THREE.RGFormat, THREE.HalfFloatType);
      ((l.magFilter = l.minFilter = THREE.NearestFilter), (l.needsUpdate = !0), (this.topU = { value: l }), this.onTop && this.onTop(l));
    }
    this.hz = new Horizon(i, a, n, this.phone);
    setHorizon(this.hz);
    let s = (e, t) => {
      let r = Math.floor((e + 3e3) / 2),
        i = Math.floor((t + 3e3) / 2);
      return r < 0 || i < 0 || r >= n || i >= n ? -1 : i * n + r;
    };
    (setBuildingHeight((e, t) => {
      let n = s(e, t);
      return n < 0 || !i[n] ? 0 : Math.max(0, i[n] - groundAt(e, t));
    }),
      setUnderHeight((e, t) => {
        let n = s(e, t);
        return n < 0 ? 0 : a[n] * 0.5;
      }));
  }
  _near(e, t) {
    let n = shared(this.u),
      r = `
      ${NOISE_TEX}
      ${ATMOS}
      ${SHADOW}
      ${LIGHT}
      ${GROUND_HI}
      ${ROADGLOW}
      #if KIND == 0
      ${SURFACE}
      #endif
      flat varying vec4 vC; flat varying vec3 vP; varying vec3 vW; varying vec3 vN; varying vec2 vUv2;
            #define uBase vC.a
      uniform sampler2D uClass, tDet;
      #if KIND == 3
      uniform sampler2D tPlan; uniform vec4 uPlanA, uPlanB, uPlanC, uPlanD;      // the building sites: their ground as it was laid out (siteplan.js)
      vec4 planAt(vec2 p) { vec2 a = (p - uPlanA.xy) / uPlanA.zw, b = (p - uPlanB.xy) / uPlanB.zw, X = dFdx(p), Y = dFdy(p); if (uPlanC.z > 0.0 && a.x > 0.0 && a.y > 0.0 && a.x < 1.0 && a.y < 1.0) return textureGrad(tPlan, uPlanC.xy + a * uPlanC.zw, X / uPlanA.zw * uPlanC.zw, Y / uPlanA.zw * uPlanC.zw); if (uPlanD.z > 0.0 && b.x > 0.0 && b.y > 0.0 && b.x < 1.0 && b.y < 1.0) return textureGrad(tPlan, uPlanD.xy + b * uPlanD.zw, X / uPlanB.zw * uPlanD.zw, Y / uPlanB.zw * uPlanD.zw); return vec4(0.0); }
      #endif
      #if KIND == 3 || KIND == 1
      ${ROADS}
      #endif
      #if KIND == 3 || KIND == 1
      // the street as a dark mirror after rain: shop windows, signs and lamps hang upside down in it, drawn out towards the eye, sharp in the puddles and broad on the rough tarmac.
      // The ray looks for the houses in the map of the roofs, a few long steps
      uniform highp sampler2D uCityTop;
      vec3 wetNeon(vec3 c, vec3 w, vec3 n, vec3 V, float dist, float h) {
        float near = 1.0 - smoothstep(30.0, 110.0, dist), pud = smoothstep(0.50, 0.66, vnoise(w.xz * 0.34) * 0.55 + vnoise(w.xz * 1.1 + 5.0) * 0.45) * smoothstep(0.25, 0.9, uWet); vec2 rp = (vec2(vnoise(w.xz * 5.3 + uTime * vec2(2.1, 1.3)), vnoise(w.zx * 5.9 - uTime * vec2(1.7, 2.3))) - 0.5) * near * 0.05 + (vec2(vnoise(w.xz * 1.7), vnoise(w.zx * 1.9 + 7.0)) - 0.5) * 0.10 * (1.0 - pud);
        vec3 m = normalize(vec3(n.x * 0.3 + rp.x, 1.0, n.z * 0.3 + rp.y)), R = reflect(-V, m); R.y = max(R.y, 0.012); float l = max(length(R.xz), 1e-3), up = R.y / l, t = 3.5; vec2 D = R.xz / l; vec3 g = vec3(0.0); float hit = 0.0;
        for (int i = 0; i < 9; i++) { vec2 q = w.xz + D * t; float H = textureLod(uCityTop, (q + 3000.0) / 6000.0, 0.0).r, y = up * t; if (H > w.y + y + 2.5) { float along = dot(q, abs(D.x) > abs(D.y) ? vec2(0.25, 1.0) : vec2(1.0, 0.25)); vec2 cell = vec2(floor(along / 2.6), floor(dot(q, vec2(0.13, 0.11)) * 0.2)); float r = hash12(cell + 3.0), r2 = hash12(vec2(floor(along / 5.2), 17.0)), r3 = hash12(vec2(floor(y / 3.4), cell.x + cell.y * 7.0)), low = exp(-max(y - 1.0, 0.0) / 3.2);
            vec3 neon = r2 < 0.30 ? vec3(1.0, 0.07, 0.12) : r2 < 0.48 ? vec3(1.0, 0.13, 0.60) : r2 < 0.64 ? vec3(0.12, 0.38, 1.0) : r2 < 0.78 ? vec3(1.0, 0.45, 0.07) : r2 < 0.90 ? vec3(0.10, 0.85, 0.95) : vec3(0.9, 0.93, 1.0); g = mix(vec3(1.0, 0.72, 0.42), vec3(0.72, 0.88, 1.0), step(0.6, r2)) * low * (0.10 + 0.75 * step(0.45, r)) + neon * smoothstep(1.5, 4.0, y) * exp(-max(y - 8.0, 0.0) / 9.0) * (0.03 + 1.25 * step(0.58, r)) + vec3(1.0, 0.78, 0.5) * 0.30 * step(0.62, r3) * smoothstep(3.0, 7.0, y); g *= 0.15 + 0.85 * smoothstep(0.5, 0.22, abs(fract(along / 2.6) - 0.5)); hit = 1.0; break; } t *= 1.62; }
        // lamps and headlights between the houses: long bright streaks under where they stand
        float a = atan(D.y, D.x) * 46.0 + dot(floor(w.xz / 90.0), vec2(3.1, 7.7)), s = pow(vnoise(vec2(a, 3.0)) * 0.6 + vnoise(vec2(a * 2.7, 9.0)) * 0.4, 4.0) * 5.0; float G = textureLod(uShore, (w.xz + D * 14.0 + 3000.0) / 6000.0, 0.0).b; g += mix(vec3(1.0, 0.76, 0.44), vec3(1.0, 0.16, 0.10), step(0.78, hash12(vec2(floor(a), 2.0)))) * s * G * smoothstep(0.02, 0.10, up) * exp(-up * 2.2) * 2.0;
        float f = 0.06 + 0.94 * pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 2.6), k = uWet * mix(0.42, 1.0, pud) * f * (1.0 - smoothstep(260.0, 420.0, dist)) * (1.0 - smoothstep(6.0, 12.0, h)); c *= 1.0 - uWet * uNight * mix(0.70, 0.84, pud);
        { float gm = max(g.r, max(g.g, g.b)); g = mix(g, vec3(dot(g, vec3(0.3, 0.59, 0.11))), 0.30) * 0.62 / (1.0 + 0.35 * gm); } return c + g * k * uNight + skyOnly(R) * k * 0.35 * (1.0 - hit); }
      #endif
      vec3 calm(vec3 t) { float mx = max(t.r, max(t.g, t.b)), mn = min(t.r, min(t.g, t.b)); t = mix(t, vec3(dot(t, vec3(0.3, 0.59, 0.11))) * vec3(1.02, 1.0, 0.96), smoothstep(-0.004, 0.030, min(t.r, t.b) - t.g + 0.012 * step(t.g, t.b)) * smoothstep(0.34, 0.18, mx - mn)); float b = t.b - max(t.r, t.g); return t - vec3(0.0, 0.0, 0.75) * max(b, 0.0) * smoothstep(0.22, 0.10, mx - mn); }
      #ifdef ALL
      uniform highp sampler2DArray uAll; flat varying vec4 vR; flat varying float vL;
      #ifdef WRAP
      #define PIC (vL < 0.0 ? vec3(0.78) : textureGrad(uAll, vec3(vR.xy + fract(vUv2) * vR.zw, vL), dFdx(vUv2) * vR.zw, dFdy(vUv2) * vR.zw).rgb)
      #else
      #define PIC (vL < 0.0 ? vec3(0.78) : texture(uAll, vec3(vUv2, vL)).rgb)
      #endif
      #else
      uniform sampler2D map;
      #define PIC texture2D(map, vUv2).rgb
      #endif
      void main() {
        vec3 tx = PIC * vC.rgb, n = normalize(vN), V = normalize(cameraPosition - vW); if (dot(n, V) < 0.0) n = -n;
        #if KIND == 3
          float se = textureLod(uShore, (vW.xz + 3000.0) / 6000.0, 0.0).r; if (se > 0.502) discard;      // (the sea of the photo: the line of the quays comes from hongkong_shore.py)
          tx = calm(tx);      // (no violet in the shade)
          { float wl = 1.0 - smoothstep(0.42, 0.72, n.y); if (wl > 0.0) { vec2 wp = vec2(vW.x * 0.72 + vW.z * 0.69, vW.y); vec2 bk = wp / vec2(1.9, 0.62); bk.x += 0.5 * mod(floor(bk.y), 2.0); vec2 fb = fract(bk); float aw = fwidth(bk.y) * 1.2, jt = (1.0 - min(1.0, aw * 2.2)) * (1.0 - smoothstep(0.03, 0.05 + aw, fb.x) * smoothstep(0.06, 0.09 + aw, fb.y)), st = vnoise(vec2(wp.x * 0.9, wp.y * 0.12)) * 0.6 + vnoise(wp * 0.35) * 0.4; vec3 stn = vec3(0.52, 0.505, 0.475) * (0.74 + 0.36 * st + 0.16 * (hash12(floor(bk)) - 0.5)) * (1.0 - 0.42 * jt); stn = mix(stn, vec3(0.20, 0.23, 0.17), smoothstep(13.2, 11.8, vW.y) * 0.75); tx = mix(tx, stn, wl * (tx.g > tx.r * 1.06 ? 0.35 : 0.92)); } }      // (a photo from above has nothing for a steep wall but smears: dressed stone, stained, dark by the tide)
          { vec4 hi = groundHi(vW.xz); tx = mix(tx, hi.rgb, hi.a); float wetp = smoothstep(0.455, 0.49, se) * smoothstep(0.02, 0.07, min(tx.b, tx.g) - tx.r); tx = mix(tx, vec3(0.50, 0.49, 0.46) * (0.8 + 0.3 * vnoise(vW.xz * 0.8)), wetp); }
        #endif
        #if KIND == 0 || KIND == 1
          // roofs and decks from straight above: every pipe and fan of the aerial photo, where nothing else lies over them
          { float up = smoothstep(0.52, 0.72, abs(n.y)); if (up > 0.0) { vec4 hi = groundHi(vW.xz); up *= hi.a;
            #if KIND == 1
            up *= 1.0 - smoothstep(2.0, 4.0, texture2D(uCityTop, (vW.xz + 3000.0) / 6000.0).r - vW.y);
            #endif
            float a0 = dot(tx, vec3(0.3, 0.59, 0.11)); tx = mix(tx, clamp((calm(hi.rgb) - 0.5) * 1.06 + 0.5, 0.0, 1.0), up); } }
        #endif
        vec3 col = lin(tx);
        #if KIND == 1
          { float u2 = smoothstep(0.80, 0.95, n.y), l0 = dot(col, vec3(0.3, 0.59, 0.11)), st = smoothstep(0.05, 0.14, max(tx.r, max(tx.g, tx.b)) - min(tx.r, min(tx.g, tx.b))); vec2 fw1 = fwidth(vW.xz); float rd = smoothstep(-0.6, 0.6, kerbDist(vW.xz)) * u2; col = mix(col, vec3(0.074, 0.073, 0.071) * clamp(pow(max(l0, 0.004) / 0.11, 0.45), 0.6, 1.5), 0.30 * u2 * (1.0 - rd) * (1.0 - smoothstep(0.24, 0.42, l0)) * (1.0 - 0.7 * st)); if (rd > 0.0) { vec3 ta = vec3(0.061, 0.063, 0.064) * (0.80 + 0.34 * vnoise(vW.xz * 0.045) + 0.20 * vnoise(vW.xz * 0.31)) * clamp(pow(max(l0, 0.004) / 0.11, 0.14), 0.88, 1.16); ta = mix(ta, vec3(0.50, 0.50, 0.48), paintAt(vW.xz).a * 0.75); col = mix(col, ta, rd * (1.0 - 0.75 * smoothstep(0.14, 0.28, max(tx.r, max(tx.g, tx.b)) - min(tx.r, min(tx.g, tx.b)))) * 0.95); } }      // (tarmac on the flyovers too)
        #endif
        #if KIND == 3
          col *= 0.86; { float up2 = smoothstep(0.62, 0.86, n.y); if (up2 > 0.0) col = paved(col, tx, vW.xz, up2, texture2D(uClass, (vW.xz + 3000.0) / 6000.0).gb, length(cameraPosition - vW), fwidth(vW.xz)); }
        #endif
        #if KIND == 3
          vec4 pl = planAt(vW.xz); if (pl.a > 0.01) { pl.rgb /= pl.a; vec3 pc = lin(pl.rgb) * 0.80 * (0.90 + 0.20 * vnoise(vW.xz * 0.35)); col = mix(col, pc, pl.a); tx = mix(tx, pl.rgb, pl.a); }
        #endif
        float dist = length(cameraPosition - vW), lum = dot(tx, vec3(0.3, 0.59, 0.11)), 
        #if KIND == 3
          h = 2.5;      // (one light over all pieces of the ground)
        #else
          h = vW.y - uBase;
        #endif
        float glass = 0.0, glow = 0.0; vec3 warm = vec3(1.0, 0.70, 0.42);
        #if KIND == 0
          float wall = 1.0 - smoothstep(0.25, 0.5, abs(n.y)); vec3 t = normalize(vec3(n.z, 0.0, -n.x) + 1e-5); vec3 gn = cross(dFdx(vW), dFdy(vW)); if (length(fwidth(vN)) > 2.5e-4 || (dist < 160.0 && abs(dot(normalize(gn.xz + 1e-9), normalize(n.xz + 1e-9))) < 0.9995)) { float an = floor(atan(-gn.x, gn.z) / 0.19635 + 0.37) * 0.19635; t = vec3(cos(an), 0.0, sin(an)); }      // (round fronts in flat strips: the windows would smear)
          vec2 q = vec2(dot(vW, t) / 3.1, vW.y / 3.55), id = floor(q), f = fract(q); float r1 = hash12(id + 11.0), r2 = hash12(id * 1.7 + floor(uBase) + 5.0 + 3.1 * floor(uTime * 0.011 + r1 * 13.0)), aa = clamp(length(fwidth(q)) * 1.3, 0.0, 1.0);
          float hiT = smoothstep(170.0, 230.0, vP.y); glass = wall * clamp(max(1.0 - smoothstep(mix(0.16, 0.46, hiT), mix(0.42, 0.90, hiT), lum), smoothstep(0.015, 0.09, tx.b - tx.r) * (1.0 - smoothstep(0.62, 0.85, lum))), 0.0, 1.0);
          float pane = smoothstep(0.02, 0.06, f.x) * smoothstep(0.98, 0.94, f.x) * smoothstep(0.10, 0.14, f.y) * smoothstep(0.86, 0.82, f.y);
          float floorOn = step(0.72, hash12(vec2(id.y, floor(uBase * 3.0)))), on = max(step(0.78, r2), floorOn * step(0.25, r2)); col *= 1.0 - 0.62 * hiT * glass; lum = min(lum, mix(1.0, 0.30, hiT)); vec2 e = (f - vec2(0.5, 0.48)) * vec2(1.0, 1.1); glow = mix(on * pane * (0.10 + 0.75 * r1 * r1) * (1.25 - 1.7 * dot(e, e)) * (0.55 + 1.6 * lum), 0.13, smoothstep(0.35, 0.9, aa)) * mix(0.05, 1.0, glass) * wall; warm = mix(vec3(1.0, 0.66, 0.36), vec3(0.80, 0.92, 1.0), step(0.5, fract(vP.z * 17.3)) * 0.7 + 0.3 * step(0.6, hash12(vec2(id.y, 4.0))));
          // close by there are rooms behind the panes: where the look through this pane meets a wall, the ceiling with its lamps, the floor
          float inn = (1.0 - smoothstep(90.0, 170.0, dist)) * step(0.05, uNight) * step(0.001, glow); if (inn > 0.0) {
            vec3 d = vec3(-dot(V, t) / 3.1, -V.y / 3.55, max(dot(V, n), 0.05) / 5.2); d.xy += step(abs(d.xy), vec2(1e-4)) * 1e-4; vec2 e2 = (step(0.0, d.xy) - f) / d.xy; float tz = 1.0 / d.z, tm = min(tz, min(e2.x, e2.y)); vec3 H = vec3(f, 0.0) + d * tm; float s1 = hash12(id + 23.0), s2 = hash12(id + 37.0), office = step(0.35, r1), L; vec3 pt = mix(vec3(1.0, 0.94, 0.84), vec3(0.72, 0.80, 0.86), step(0.6, s1)); if (s1 < 0.25) pt = vec3(0.95, 0.78, 0.58);
            if (tm == tz) { L = 0.62 * (0.75 + 0.35 * H.y); float px = step(abs(H.x - 0.25 - 0.5 * s2), 0.16) * step(abs(H.y - 0.58), 0.13); pt = mix(pt, 0.25 + 0.6 * vec3(s1, s2, fract(s1 * 7.0)), px * 0.8); pt *= 1.0 - 0.78 * step(H.y, 0.22 + 0.13 * step(0.5, hash12(vec2(floor(H.x * 5.0), s2 * 50.0)))); }
            else if (tm == e2.y) { if (d.y > 0.0) { L = 0.70 + 2.6 * step(abs(fract(H.x * (1.0 + office)) - 0.5), 0.24) * step(abs(fract(H.z * 2.0) - 0.5), 0.14 + 0.1 * office); } else { L = 0.34 * (0.7 + 0.5 * H.z); pt *= mix(vec3(0.55, 0.42, 0.30), vec3(0.45, 0.48, 0.52), office); pt *= 1.0 - 0.6 * step(abs(H.x - 0.5), 0.32) * step(abs(H.z - 0.45), 0.22); } }
            else { L = 0.55 * (0.65 + 0.45 * H.y) * (0.75 + 0.35 * H.z); pt *= 1.0 - 0.5 * step(H.y, 0.30) * step(0.45, H.z); }
            if (s2 > 0.60) { float w0 = (s2 - 0.60) * 1.6, cu = max(step(f.x, w0), step(1.0 - w0, f.x)); L = mix(L, 0.60 + 0.12 * sin(f.x * 95.0), cu); pt = mix(pt, vec3(1.0, 0.90, 0.76), cu); } if (s2 < 0.16) { float bl = step(0.42 + 2.5 * s2, f.y); L = mix(L, 0.55 + 0.18 * step(0.4, fract(f.y * 26.0)), bl); pt = mix(pt, vec3(0.95), bl); }
            glow = mix(glow, on * pane * L * (0.35 + 0.65 * r1) * 0.72 * mix(0.05, 1.0, glass) * wall, inn); warm = mix(warm, warm * pt, inn); }
          { float fk = smoothstep(90.0, 190.0, dist) * wall * step(0.05, uNight); if (fk > 0.0) { vec2 wq = q * vec2(3.1, 3.55), wf = fwidth(q) * vec2(3.1, 3.55); vec3 fw3 = farWin(wq - vec2(0.0, uBase), min(wf, vec2(60.0)), vP.z, max(vP.y, 8.0)) * mix(0.42, 1.0, glass) * (vP.x > 3.5 && vP.x < 4.5 ? 0.30 : 1.0); float l3 = max(fw3.r, max(fw3.g, fw3.b)) + 1e-4; glow = mix(glow, l3 * 0.95, fk); warm = mix(warm, fw3 / l3, fk); col *= 1.0 - 0.58 * uNight * fk; } }      // (from afar: points of light on dark walls)
          n = normalize(n + glass * 0.016 * (vec3(r1, hash12(id + 71.0), r2) - 0.5) * (1.0 - aa));       // no two panes hang quite alike
          { float nw = (1.0 - smoothstep(14.0, 55.0, dist)) * (1.0 - glass); if (nw > 0.0) { vec2 wq = abs(n.y) > 0.5 ? vW.xz : vec2(dot(vW, t), vW.y); col *= exp((textureGrad(tDet, wq / 2.3, dFdx(wq) / 2.3, dFdy(wq) / 2.3).r - 0.5) * 0.9 * nw); } }      // (plaster and concrete have a grain)
        #elif KIND == 3 || KIND == 1
          // close by: scanned asphalt, turf, earth and laid blocks over the colours of the photo
          { float up1 = smoothstep(0.70, 0.90, n.y), nr = 1.0 - smoothstep(45.0, 170.0, dist); if (nr > 0.0) {
            vec2 P = up1 > 0.5 ? vW.xz : vec2(vW.x + vW.z, vW.y), X = dFdx(P), Y = dFdy(P); vec3 cl = texture2D(uClass, (vW.xz + 3000.0) / 6000.0).rgb; float grey = 1.0 - smoothstep(0.03, 0.10, max(tx.r, max(tx.g, tx.b)) - min(tx.r, min(tx.g, tx.b)));
            #if KIND == 1
              cl = vec3(0.85, 0.0, 0.0);
            #endif
            vec4 w = vec4(cl.r, cl.g, cl.b, 0.0); w.a = max(0.0, 1.0 - w.r - w.g - w.b) * up1; w.r += (1.0 - up1); w /= max(dot(w, vec4(1.0)), 0.01);
            vec4 A = textureGrad(tDet, P / 3.2, X / 3.2, Y / 3.2), B = textureGrad(tDet, mat2(0.829, 0.559, -0.559, 0.829) * P / 11.7, mat2(0.829, 0.559, -0.559, 0.829) * X / 11.7, mat2(0.829, 0.559, -0.559, 0.829) * Y / 11.7);
            float g = dot(w, (A - 0.5) * vec4(1.15, 1.8, 1.7, 1.25) + (B - 0.5) * vec4(0.55, 0.8, 0.9, 0.0)); { float nf = 1.0 - smoothstep(10.0, 46.0, dist); if (nf > 0.0) { vec4 D = textureGrad(tDet, P / 0.87, X / 0.87, Y / 0.87); g = g * (1.0 + 0.55 * nf) + dot(w, (D - 0.5) * vec4(1.1, 1.2, 1.3, 0.5)) * nf; } }
            #if KIND == 3
              { float nm = (1.0 - smoothstep(16.0, 140.0, dist)) * w.b * 0.82 * up1 * (1.0 - pl.a); if (nm > 0.0) { vec3 fl = vec3(0.235, 0.165, 0.105); float l0 = dot(col, vec3(0.3, 0.59, 0.11)); col = mix(col, fl * clamp(pow(max(l0, 0.004) / 0.177, 0.38), 0.55, 1.55) * (0.86 + 0.28 * vnoise(vW.xz * 0.23)), nm); vec2 tp = vW.xz; float ta = dot(tp, vec2(0.62, 0.78)) + 15.0 * vnoise(tp * 0.022) , tb = dot(tp, vec2(-0.80, 0.60)) + 17.0 * vnoise(tp * 0.019 + 9.0); vec2 tf = abs(abs(fract(vec2(ta, tb) / vec2(13.0, 21.0)) - 0.5) * vec2(13.0, 21.0) - 1.05), tr = smoothstep(0.30, 0.20, tf) * smoothstep(0.35, 0.6, vec2(vnoise(tp * 0.05 + 3.0), vnoise(tp * 0.045 + 21.0))); float tread = max(tr.x * (0.65 + 0.35 * step(0.45, fract(tb * 2.6))), tr.y * (0.65 + 0.35 * step(0.45, fract(ta * 2.6)))), nn = 1.0 - smoothstep(60.0, 190.0, dist); col *= 1.0 - 0.34 * tread * nn * nm; col *= 1.0 - 0.38 * nm * smoothstep(0.60, 0.74, vnoise(tp * 0.07 + 50.0) * 0.7 + vnoise(tp * 0.31) * 0.3) ; col *= 1.0 + 0.35 * nn * nm * (vnoise(tp * 1.7) - 0.5) + 0.25 * nn * nm * (step(0.93, hash12(floor(tp * 5.0))) - 0.07); } }      // (wheels have gone to and fro over it, water has stood in the hollows, and stones lie about)
                   // (on a building site the photo is only a hint)
            #endif
            col *= exp(g * nr); float lum2 = dot(col, vec3(0.3, 0.59, 0.11)); col = mix(col, lum2 * vec3(1.0, 0.99, 0.97), 0.55 * w.r * nr * (KIND == 3 ? 1.0 : 0.5) * (1.0 - smoothstep(0.10, 0.2, max(tx.r, max(tx.g, tx.b)) - min(tx.r, min(tx.g, tx.b)))));      // (asphalt is grey)
          } }
        #endif
        float cs = cloudShadow(vW.xz), nl = max(dot(n, uSunDir), 0.0), sh = sunShadow(vW + n * 0.35, 0.0009) * landSun(vW.xz), sky = 0.5 + 0.5 * n.y;
        col *= 1.0 - 0.22 * uWet * (1.0 - glass);
        // (a photo already holds some light and shade: less is laid over it than over plain paint)
        vec3 light = uPhotoLight * ((0.40 + 0.16 * sky) * mix(KIND == 3 ? 0.88 : 0.72, 1.0, smoothstep(0.0, 26.0, h)) + 0.62 * nl * sh * (1.0 - 0.6 * cs)) * mix(vec3(0.90, 0.95, 1.0), vec3(1.0), clamp(sh * nl * 2.0 + 0.25, 0.0, 1.0));
        light += vec3(1.5, 1.6, 2.0) * uFlash; vec3 c = col * light * (1.0 - 0.45 * glass) + (col * 0.9 + 0.012) * street(h, n, vW.xz) * STREETK; if (uNight > 0.02) c += (col * 1.25 + 0.014) * roadGlow(vW.xz + n.xz * 5.0, KIND == 0 ? h : 0.0) * (KIND == 3 ? 1.65 : KIND == 1 ? 1.4 : 1.0);
        vec3 R = reflect(-V, n); float fr = 0.05 + 0.95 * pow(1.0 - max(dot(n, V), 0.0), 5.0), wetUp = uWet * uWetK * smoothstep(0.7, 0.95, n.y) * 0.75, k = max(glass * (0.10 + 0.90 * fr), wetUp * (0.04 + 0.75 * fr));
        #if KIND == 0
          c = mix(c, dist < 320.0 ? mix(paneIn(R), skyOnly(R), max(smoothstep(120.0, 320.0, dist), 0.35)) : skyOnly(R), clamp(k, 0.0, 0.92));
        #else
          c = mix(c, skyOnly(R), clamp(k, 0.0, 0.92));      // (the graphics chip reads at most sixteen pictures in one go, and the ground needs them all)
        #endif
         float g = max(dot(R, uSunDir), 0.0); c += uSunColor * (glass * (5.0 * pow(g, 900.0) + 0.55 * pow(g, 60.0)) + wetUp * 0.8 * pow(g, 90.0)) * sh * (1.0 - cs);
        c += warm * glow * uNight * uNight * 1.5;
        #if KIND == 3 || KIND == 1
          if (uWet * uWetK > 0.04 && uNight > 0.04 && n.y > 0.72 && dist < 420.0) c = wetNeon(c, vW, n, V, dist, h);
        #endif
        #if KIND == 0
          if (vP.x > 0.5 && uNight > 0.05) c += towerShow(vP.x, vec2(dot(vW, t), vW.y - 12.0), vP.y, vP.z) * (1.0 - smoothstep(0.25, 0.5, abs(n.y)));
        #endif
        gl_FragColor = vec4(cityHaze(c, vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;
    ((this.survey = e.survey || []), (this.pics = e.pics.map((e, t) => ({ i: t, lv: e, at: `a`, want: `a`, tex: { value: ob }, d: 1e9, parts: [] }))));
    let i = e.sheets || 0;
    ((this.all = new Layers(this.renderer, Math.max(1, i), { aniso: this.phone ? 2 : 4, pack: !!this.compress })),
      (this.sheets = i),
      (this.loadedA = 0),
      (this.bc1 = this.bc1 && !!e.bc1 && typeof DecompressionStream < `u`),
      this._sheets());
    let a = new Uint16Array(t, 0, e.verts * 8),
      o = new Uint32Array(t, e.verts * 16, e.inds),
      s = 1024,
      c = new Float32Array(s * Math.ceil((e.parts.length * 4) / s) * 4);
    this.P = e.parts.map((t, n) => {
      for (let e = t.v[0], r = e + t.v[1]; e < r; e++) a[e * 8 + 7] = n;
      for (let e of [t.i, t.l, t.f]) if (e && t.v[0]) for (let n = e[0], r = n + e[1]; n < r; n++) o[n] += t.v[0];
      let r = t.s,
        i = t.b || [
          [0, 0, 0],
          [1, 1, 1],
        ],
        s = [0, 1, 2].map((e) => t.lo[e] + (r[e] * (i[0][e] + i[1][e])) / 2),
        l = [0, 1, 2].map((e) => (r[e] * (i[1][e] - i[0][e])) / 2),
        u = t.t >= 0 && e.pics[t.t].r,
        d = u ? [u[0], (u[1] + 0.5) / 2048, (u[2] + 0.5) / 2048, (u[3] - 1) / 2048, (u[4] - 1) / 2048] : [-1, 0, 0, 0, 0];
      c.set([...t.lo, t.us, ...r, d[0], ...(t.c || [1, 1, 1]), t.k === 0 ? this._programme(s, l, t.n) : 0, d[1], d[2], d[3], d[4]], n * 16);
      let f = { i: n, k: t.k, t: t.t, c: s, h: l, R: Math.hypot(...l), n: t.i, l: t.l || t.i, f: t.f || t.l || t.i, d: 0, one: null, set: t.k * 2 + +(t.us > 1) };
      return (t.t >= 0 && this.pics[t.t].parts.push(f), f);
    });
    let l = new THREE.DataTexture(c, s, c.length / 4 / s, THREE.RGBAFormat, THREE.FloatType);
    l.needsUpdate = !0;
    let u = new THREE.InterleavedBuffer(a, 8),
      d = new THREE.BufferAttribute(o, 1),
      f = (this.geo = new THREE.BufferGeometry());
    (f.setAttribute(`position`, new THREE.InterleavedBufferAttribute(u, 3, 0, !0)),
      f.setAttribute(`uv`, new THREE.InterleavedBufferAttribute(u, 2, 5, !0)),
      f.setAttribute(`aN`, new THREE.InterleavedBufferAttribute(u, 2, 3, !1)),
      f.setAttribute(`aI`, new THREE.InterleavedBufferAttribute(u, 1, 7, !1)),
      f.setIndex(d),
      u.onUpload(function () {
        this.array = new Uint16Array();
      }),
      d.onUpload(function () {
        this.array = new Uint32Array();
      }),
      (f.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)),
      (this.base3 = {
        ...n,
        ...this.ground.u,
        uPT: { value: l },
        uShore: this.shoreU,
        uClass: this.classU,
        ...this.plan,
        tDet: this.detU,
        ...this.roads,
        uCityTop: this.topU || { value: null },
      }),
      (this.shader = {
        vs: `
      uniform highp sampler2D uPT; attribute vec2 aN; attribute float aI; varying vec3 vW;
      #if KIND == 3
      uniform sampler2D uShore;
      #endif
      varying vec3 vN; varying vec2 vUv2; flat varying vec4 vC; flat varying vec3 vP;      // vP: programme of lights, how tall, a number of its own
      #ifdef ALL
      flat varying vec4 vR; flat varying float vL;
      #endif
      float sb(float b) { return b > 127.5 ? b - 256.0 : b; }
      void main() { int id = int(aI + 0.5) * 4; ivec2 q = ivec2(id % 1024, id / 1024); vec4 A = texelFetch(uPT, q, 0), S = texelFetch(uPT, q + ivec2(1, 0), 0), C = texelFetch(uPT, q + ivec2(2, 0), 0);
        vW = A.xyz + position * S.xyz;
        #if KIND == 3
        { vec2 sh = textureLod(uShore, (vW.xz + 3000.0) / 6000.0, 0.0).rg; if (sh.r > 0.376) vW.y = max(vW.y, 8.0 + sh.g * 25.5); }      // (the land stays level up to the edge, the shader cuts it there)
        #endif
        vC = vec4(C.rgb, A.y); vP = vec3(floor(C.a / 1000.0), floor(mod(C.a, 1000.0)), fract(C.a)); vN = vec3(sb(mod(aN.x, 256.0)), sb(floor(aN.x / 256.0)), sb(mod(aN.y, 256.0))) / 127.0; vUv2 = uv * A.w;
        #ifdef ALL
        vR = texelFetch(uPT, q + ivec2(3, 0), 0); vL = S.w;
        #ifndef WRAP
        vUv2 = vR.xy + vUv2 * vR.zw;
        #endif
        #endif
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
        fs: r,
      }),
      (this.mats = new Map()),
      (this.sets = new Map()));
    for (let e of this.P) this.sets.has(e.set) || this.sets.set(e.set, this._many(this._mat(e.k, null, e.set & 1), this.P.filter((t) => t.set === e.set).length));
    ((this.dark = this._many(
      new THREE.ShaderMaterial({
        side: 2,
        colorWrite: !1,
        uniforms: { uPT: this.base3.uPT },
        vertexShader: `uniform highp sampler2D uPT; attribute float aI; void main(){ int id = int(aI + 0.5) * 4; ivec2 q = ivec2(id % 1024, id / 1024); gl_Position = projectionMatrix * viewMatrix * vec4(texelFetch(uPT, q, 0).xyz + position * texelFetch(uPT, q + ivec2(1, 0), 0).xyz, 1.0); }`,
        fragmentShader: `void main(){ gl_FragColor = vec4(1.0); }`,
      }),
      this.P.length,
    )),
      this.group.remove(this.dark),
      (this.fru = new THREE.Frustum()),
      (this.mvp = new THREE.Matrix4()),
      (this.sph = new THREE.Sphere()));
  }
  _programme(e, t, n) {
    let r = 0;
    for (let e of n.slice(0, 11)) r = (r * 31 + e.charCodeAt(0)) % 100003;
    let i = Math.min(999, Math.max(1, Math.round(e[1] + t[1] - 12))),
      a = 0.01 + 0.97 * ((r * 0.6180339) % 1);
    if (i < 55 || t[1] < 22 || Math.min(t[0], t[2]) < 6) return i + a;
    let o = 0,
      s = 1e9;
    for (let [n, r, i] of SPOTS)
      Math.max(Math.abs(n - e[0]) - t[0], Math.abs(r - e[2]) - t[2]) < 4 && Math.hypot(n - e[0], r - e[2]) < s && ((s = Math.hypot(n - e[0], r - e[2])), (o = i));
    if (!o) {
      let e = (r * 0.7548776662) % 1,
        t = (r * 0.569840291) % 1;
      e < (i > 140 ? 0.62 : i > 90 ? 0.34 : 0.16) && (o = [1, 2, 2, 3, 5, 6, 7, 2][Math.floor(t * 8)]);
    }
    return o * 1e3 + i + a;
  }
  _mat(e, t, n) {
    let r = `${e}|${t ? t.i : `all`}|${n}`,
      i = this.mats.get(r);
    return (
      i ||
        ((i = new THREE.ShaderMaterial({
          side: 2,
          defines: { KIND: e, STREETK: e === 3 || e === 1 ? `0.42` : `0.75`, ...(t ? {} : { ALL: `` }), ...(n && !t ? { WRAP: `` } : {}) },
          uniforms: { ...this.base3, ...(t ? { map: t.tex } : { uAll: this.all.u }) },
          vertexShader: this.shader.vs,
          fragmentShader: this.shader.fs,
        })),
        this.mats.set(r, i)),
      i
    );
  }
  _many(e, t) {
    let n = new THREE.Mesh(this.geo, e);
    return (
      (n.isBatchedMesh = !0),
      (n._multiDrawStarts = new Int32Array(t)),
      (n._multiDrawCounts = new Int32Array(t)),
      (n._multiDrawCount = 0),
      (n._colorsTexture = null),
      (n._matricesTexture = null),
      (n._indirectTexture = null),
      (n.frustumCulled = !1),
      (n.matrixAutoUpdate = !1),
      (n.userData.many = !0),
      this.group.add(n),
      n
    );
  }
  async _sheets() {
    let e = 0,
      t = async () => {
        for (; e < this.sheets;) {
          let t = e++;
          try {
            this.bc1
              ? await this.all.putPacked(t, await fetchBlob(new URL(`${this.base}p/${t}.bc1`, document.baseURI).href, 5), 2048, 2048)
              : await this.all.put(
                  t,
                  await createImageBitmap(await fetchBlob(new URL(`${this.own3}p/${t}.webp`, document.baseURI).href, 5), {
                    colorSpaceConversion: `none`,
                    premultiplyAlpha: `none`,
                    ...(this.all.can ? {} : { resizeWidth: 1024, resizeHeight: 1024 }),
                  }),
                );
          } catch (e) {
            console.warn(`sheet`, t, e);
          }
          this.loadedA++;
        }
      };
    (await Promise.all([t(), t(), t(), t()]), this.all.done());
  }
  view(e) {
    if (!this.P) return;
    (e.updateMatrixWorld(), this.fru.setFromProjectionMatrix(this.mvp.multiplyMatrices(e.projectionMatrix, e.matrixWorldInverse)));
    let t = this.sets; this.v = (this.v || 0) + 1;
    for (let [, e] of t) e._multiDrawCount = 0;
    let r = 0;
    const hz = this.hz, cp = e.matrixWorld.elements, turn = this.v % 6; if (hz) hz.update(cp[12], cp[13], cp[14]); let left = 0;
    // first whole squares of the map, then what is in them
    const fr = this.fru, sp = this.sph; for (const q of this.cells || this._cells()) { sp.center.set(q.x, q.y, q.z); sp.radius = q.r; q.on = fr.intersectsSphere(sp); q.d = Math.hypot(q.x - cp[12], q.y - cp[13], q.z - cp[14]) - q.r; }
    // (nearest first, so that what stands behind is not painted in vain; within a square the order is put right now and then)
    const on = (this.onC ||= []); on.length = 0; for (const q of this.cells) if (q.on) { on.push(q); q.was = !0; } else if (q.was) { q.was = !1; for (const e of q.L) if (e.one) e.one.visible = !1; } on.sort((a, b) => a.d - b.d);
    for (let i = 0; i < 3 && on.length; i++) { const q = on[i === 0 ? this.v % Math.min(6, on.length) : (this.v * 2 + i) % on.length]; q.L.sort((a, b) => a.d - b.d); }
    for (const q of on) for (let e of q.L) {
      (this.sph.center.set(e.c[0], e.c[1], e.c[2]), (this.sph.radius = e.R));
      let n = this.fru.intersectsSphere(this.sph);
      if (n && hz && !hz.off) { if (e.i % 6 === turn || e.hid === undefined || this.jumped) e.hid = hz.hides(e.c[0], e.c[1], e.c[2], e.h[0], e.h[1], e.h[2]); if (e.hid) { n = !1; left++; } }
      let
        i = e.t >= 0 ? this.pics[e.t] : null,
        a = i && i.at !== `a`;
      if (a && n) {
        let t = e.one;
        (t ||
          ((t = e.one = new THREE.Mesh(this.geo, this._mat(e.k, i, 0))),
          (t.frustumCulled = !1),
          (t.matrixAutoUpdate = !1),
          (t.userData.one = e),
          (t.onBeforeRender = () => {
            let t = e.d < this.detail ? e.n : e.d < this.detail * 4 ? e.l : e.f;
            this.geo.setDrawRange(t[0], t[1]);
          }),
          this.group.add(t)),
          (t.visible = !0),
          (t.renderOrder = -1e3 + r++ * 0.001));
      } else e.one && (e.one.visible = !1);
      if (n && !a) {
        let n = t.get(e.set),
          r = e.d < this.detail ? e.n : e.d < this.detail * 4 ? e.l : e.f,
          i = n._multiDrawCount++;
        ((n._multiDrawStarts[i] = r[0] * 4), (n._multiDrawCounts[i] = r[1]));
      }
    }
    for (let [, e] of t) e.visible = e._multiDrawCount > 0; this.left = left;
  }
  _cells() {
    const M = new Map(); this.P.forEach((e, i) => { e.i = i; const k = Math.floor(e.c[0] / 160) + ',' + Math.floor(e.c[2] / 160); (M.get(k) || M.set(k, []).get(k)).push(e); });
    this.cells = []; for (const L of M.values()) { let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const e of L) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], e.c[k] - e.h[k]); b[k] = Math.max(b[k], e.c[k] + e.h[k]); } const q = { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, r: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2, on: !0, was: !0, L }; for (const e of L) e.q = q; this.cells.push(q); } return this.cells;
  }
  shades(e, t, n) {
    if (!this.P) return [];
    let r = [],
      i = null,
      a = 1e9;
    for (let o of this.P)
      o.k === 3 ||
        Math.hypot(o.c[0] - e, o.c[2] - t) > n * 1.45 + Math.hypot(o.h[0], o.h[2]) + o.h[1] ||
        (a > 45e3 && ((i = { starts: [], counts: [] }), r.push(i), (a = 0)), i.starts.push(o.l[0] * 4), i.counts.push(o.l[1]), (a += o.l[1] / 3));
    return r.map((e) => ({
      mesh: this.dark,
      load: a,
      set: () => {
        let t = this.dark;
        (e.starts.forEach((n, r) => {
          ((t._multiDrawStarts[r] = n), (t._multiDrawCounts[r] = e.counts[r]));
        }),
          (t._multiDrawCount = e.starts.length));
      },
    }));
  }
  update(e) {
    if (!this.ok) return;
    (this.ground.update(e), this.roofs && this.roofs.update(e));
    let t = this.reach;
    // how near every part is and which picture it wants: a slice with every frame (all at once they took long enough to be felt as a jerk)
    const P = this.P, G = this.pics, first = !this.sorted, far = (t) => { const x = Math.max(0, Math.abs(e.x - t.c[0]) - t.h[0]), y = Math.max(0, Math.abs(e.y - t.c[1]) - t.h[1]), z = Math.max(0, Math.abs(e.z - t.c[2]) - t.h[2]); return Math.sqrt(x * x + y * y + z * z); }, I = this.ahead;
    const near = (from, to) => { for (let i = from; i < to; i++) { const p = P[i], n = (p.d = far(p)); if (p.t < 0) continue; let r = n; if (I) { const x = Math.max(0, Math.abs(I.x - p.c[0]) - p.h[0]), y = Math.max(0, Math.abs(I.y - p.c[1]) - p.h[1]), z = Math.max(0, Math.abs(I.z - p.c[2]) - p.h[2]); r = Math.min(n, 22 + Math.sqrt(x * x + y * y + z * z)); } if (p.hid) r = r * 1.6 + 25; const g = G[p.t]; if (!(g.nd <= r)) g.nd = r; } };      // (what is hidden now can wait)
    const pick = (from, to) => { for (let j = from; j < to; j++) { const e = G[j]; e.d = e.nd === undefined ? 1e9 : e.nd; e.nd = 1e9; let n = e.at === `c` ? 1.6 : 1,
          r = e.at === `b` || e.at === `c` ? 1.35 : 1;
        let i = e.parts[0] && e.parts[0].k === 3 ? 1.8 : 1, q = e.at === `m` ? 1.25 : r; e.want = e.lv.c && e.d < t.c * n ? `c` : e.lv.b && e.d < t.b * r * i ? `b` : e.lv.b && t.m && e.d < t.m * q * i ? `m` : `a`; if (t.m && e.at === `a` && (e.want === `b` || e.want === `c`)) e.want = `m`;      // (the half-size picture first: it is there at once)
        if (e.want !== e.at) this.cand.push(e); } };
    if (first) { this.cand = []; near(0, P.length); pick(0, G.length); this.sorted = this.cand.sort((a, b) => a.d - b.d); this.f = 0; }
    else { const k = this.f = ((this.f || 0) + 1) % 10, p = P.length, g = G.length; if (k < 7) near(Math.floor(p * k / 7), Math.floor(p * (k + 1) / 7)); else { if (k === 7) this.cand = []; pick(Math.floor(g * (k - 7) / 3), Math.floor(g * (k - 6) / 3)); if (k === 9) this.sorted = this.cand.sort((a, b) => a.d - b.d); } }
    let n = performance.now();
    for (; this.busy < this.max && n - (this.lastPic || 0) > (this.fast ? 45 : 30);) {
      this.lastPic = n;
      let e = this.sorted.find((e) => !e.load && e.at !== e.want && !(e.fail > 2));
      if (!e) break;
      this._pic(e, e.want);
    }
  }
  async _pic(e, t) {
    if (t === `a`) {
      let t = e.tex.value;
      ((e.at = `a`), (e.tex.value = ob), t !== ob && t.dispose());
    } else {
      ((e.load = !0), this.busy++);
      try {
        let n = await createImageBitmap(await fetchBlob(new URL(`${this.base}${t}/${e.i}.webp`, document.baseURI).href, 3), {
            imageOrientation: `none`,
            colorSpaceConversion: `none`,
          }),
          r;
        (this.compress && !compressorBroken()
          ? ((n.width & 3 || n.height & 3) && (n = await createImageBitmap(n, { resizeWidth: Math.max(4, Math.round(n.width / 4) * 4), resizeHeight: Math.max(4, Math.round(n.height / 4) * 4), resizeQuality: `high` })), (r = await compressBitmap(n)))      // (packed pictures come in blocks of four by four)
          : ((r = new THREE.Texture(n)), (r.generateMipmaps = !0), (r.minFilter = THREE.LinearMipmapLinearFilter), (r.flipY = !1), (r.needsUpdate = !0)),
          (r.flipY = !1),
          (r.colorSpace = ``),
          (r.wrapS = r.wrapT = THREE.RepeatWrapping),
          (r.anisotropy = this.phone ? 2 : this.fast ? 4 : 8),
          this.renderer && (r.isCompressedTexture ? (r = await trickleTexture(this.renderer, r, this.phone ? 2 : this.fast ? 4 : 8)) : this.renderer.initTexture(r)));
        let i = e.tex.value;
        ((e.tex.value = r), i !== ob && i.dispose(), (e.at = t));
      } catch {
        e.fail = (e.fail || 0) + 1;
      }
      ((e.load = !1), this.busy--);
    }
  }
  // something that was built later stands there too (its place, turn, half sizes, top): nobody flies through it
  block([x, z, a, hw, hl, top]) { if (!this.top) return; const n = this.n, c = Math.cos(a), s = Math.sin(a), r = Math.hypot(hw, hl); for (let i = Math.floor((x - r + 3e3) / 2); i <= (x + r + 3e3) / 2; i++) for (let j = Math.floor((z - r + 3e3) / 2); j <= (z + r + 3e3) / 2; j++) { const dx = i * 2 - 2999 - x, dz = j * 2 - 2999 - z; if (Math.abs(dx * c - dz * s) < hw && Math.abs(dx * s + dz * c) < hl) { const o = j * n + i; if (top > this.top[o]) { this.top[o] = top; this.low[o] = 0; } } } }
  treesAt(e) {
    let t = this.treesBy && this.treesBy[e];
    return t ? new Float32Array(t) : null;
  }
  noTree(e, t) {
    return waterMask(e, t) || SITES.some((p) => within(p, e, t))
      ? !0
      : this.own && this.own.has(Math.round(e * 10) * 100003 + Math.round(t * 10))
        ? !1
        : CORE.some((n) => e > n[0] && e < n[2] && t > n[1] && t < n[3]) ||
          (this.survey || []).some((n) => e > n[0] && e < n[2] && t > n[1] && t < n[3]) ||
          buildingH(e, t) > 0 ||
          !this._green(e, t);
  }
  _green(e, t) {
    let n = this.green,
      r = Math.floor(((e + 3e3) / 6e3) * 1024),
      i = Math.floor(((t + 3e3) / 6e3) * 1024);
    return !n || r < 0 || i < 0 || r > 1023 || i > 1023 || !!n[i * 1024 + r];
  }
  readyNear() {
    return this.off || (this.ok && this.loadedA >= this.sheets);
  }
  _far(e, t, n) {
    let r = new Map(),
      i = 0;
    for (; i < e.length;) {
      let t = e[i],
        n = e[i + 1] / 5,
        a = e[i + 2] / 5,
        o = e[i + 3],
        s = [];
      for (let n = 0; n < t; n++) s.push([e[i + 4 + n * 2] / 5, e[i + 5 + n * 2] / 5]);
      i += 4 + t * 2;
      let c = `${Math.floor(s[0][0] / 750)},${Math.floor(s[0][1] / 750)}`;
      (r.get(c) || r.set(c, []).get(c)).push([n, a, o, s]);
    }
    ((this.roofs = new Roofs(this.group, this.u, [].concat(...r.values()), { fast: this.fast, phone: this.phone })),
      (this.fronts = new Layers(this.renderer, Math.max(1, t.length), { wrap: !0, aniso: this.phone ? 2 : this.fast ? 6 : 8, pack: !!this.compress })),
      (this.fr = { uFA: this.fronts.u, uFM: { value: t.map((e) => new THREE.Vector4(e[2], e[3], +(e[4] === `o`), 0)) } }),
      t.length && this._fronts(n));
    let a = new THREE.ShaderMaterial({
        side: 2,
        defines: { NF: Math.max(1, t.length) },
        uniforms: { ...shared(this.u), ...this.ground.u, ...this.fr, uShore: this.shoreU, tPhoto: this.photo, uRect: this.rect },
        vertexShader: `attribute vec4 aW; attribute vec2 aB; varying vec3 vW; varying vec3 vN; varying vec4 vA; varying float vH; flat varying float vL; void main() { vW = position; vN = normal; vA = aW; vH = aB.x; vL = aB.y; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
        ${NOISE_TEX}
        ${ATMOS}
        ${SHADOW}
        ${LIGHT}
        ${GROUND_HI}
        ${ROADGLOW}
        ${SURFACE}
        uniform highp sampler2DArray uFA; uniform vec4 uFM[NF];
        uniform sampler2D tPhoto; uniform vec4 uRect; varying vec3 vW; varying vec3 vN; varying vec4 vA; varying float vH; flat varying float vL;      // aW: place on its front (in pieces), its own number 0..1, how tall it is (m); aB: height over its foot (m), which front
        void main() {
          vec3 n = normalize(vN), V = normalize(cameraPosition - vW); if (dot(n, V) < 0.0 && n.y < 0.5) n = -n; float s = vA.z, r = fract(s * 7.31), r3 = fract(s * 23.7), tall = vA.w, glass = 0.0, glow = 0.0, h = vH; vec3 col, warm = mix(vec3(1.0, 0.68, 0.38), vec3(0.84, 0.93, 1.0), step(0.62, fract(s * 13.1)));
          vec3 fx = texture(uFA, vec3(vA.xy, floor(vL + 0.5))).rgb; vec4 hi = groundHi(vW.xz);
          if (n.y > 0.5) { vec3 rc = texture2D(tPhoto, (vW.xz - uRect.xy) / uRect.zw).rgb; col = lin(mix(rc, hi.rgb, hi.a)) * 1.1 + 0.01; }
          else {
            vec4 M = uFM[int(vL + 0.5)]; float lum = dot(fx, vec3(0.3, 0.59, 0.11)); glass = clamp(max(1.0 - smoothstep(0.17, 0.36, lum), smoothstep(0.02, 0.10, fx.b - fx.r) * (1.0 - smoothstep(0.6, 0.8, lum))), 0.0, 1.0) * (0.45 + 0.5 * M.z);
            vec3 pt = r3 < 0.22 ? vec3(1.10, 0.98, 0.90) : r3 < 0.45 ? vec3(1.06, 1.02, 0.90) : r3 < 0.62 ? vec3(0.96, 1.00, 1.02) : r3 < 0.78 ? vec3(1.04, 0.92, 0.82) : r3 < 0.9 ? vec3(0.92, 1.02, 0.97) : vec3(1.08, 1.06, 1.02);
            col = lin(fx) * mix(vec3(1.0), pt * (0.82 + 0.36 * r), 1.0 - 0.6 * M.z); vec2 q = vA.xy * M.xy * vec2(M.z > 0.5 ? 1.0 : 2.0, 1.0), id = floor(q), w2 = fwidth(q); float aa = clamp(max(w2.x, w2.y) * 1.2, 0.0, 1.0), r2 = hash12(id + s * 91.0);
            glow = mix((M.z > 0.5 ? step(0.55, hash12(vec2(floor(id.x / 3.0), id.y) + s * 57.0)) : step(0.58, r2)) * smoothstep(0.30, 0.12, lum) * (0.35 + 0.75 * fract(r2 * 9.0)), 0.10, aa); if (M.z > 0.5) warm = mix(warm, vec3(0.92, 0.96, 1.0), 0.6);
            col *= 0.86 + 0.22 * vnoise(vec2(vA.x * 9.0 + s * 60.0, h * 0.05));      // (rain has run down every one of them differently)
            if (h < 4.6 && tall > 9.0) {      // shops: a sign over a lit window, one beside the other
              float x = vA.x * M.x * 1.4, i = floor(x), f = fract(x), c = hash12(vec2(i, s * 300.0)), y = h / 4.6; vec3 sg = 0.5 + 0.5 * cos(6.2832 * (c * 3.0 + vec3(0.0, 0.36, 0.62))); sg = mix(sg, vec3(0.85, 0.10, 0.08), step(0.7, fract(c * 7.0)));
              float sign = smoothstep(0.70, 0.73, y) * smoothstep(0.96, 0.93, y), door = smoothstep(0.03, 0.06, f) * smoothstep(0.97, 0.94, f) * smoothstep(0.02, 0.05, y) * smoothstep(0.68, 0.65, y), ink = step(0.52, vnoise(vec2(x * 9.0, y * 26.0 + c * 50.0))) * smoothstep(0.76, 0.78, y) * smoothstep(0.90, 0.88, y);
              vec3 sh = vec3(0.10, 0.095, 0.09) + door * (0.10 + 0.22 * vec3(vnoise(vec2(x * 7.0, y * 9.0 + c * 9.0)), vnoise(vec2(x * 6.0 + 4.0, y * 8.0)), vnoise(vec2(x * 8.0 + 9.0, y * 7.0)))); sh = mix(sh, mix(sg * sg * 0.75, vec3(0.8), ink), sign); float nearK = 1.0 - smoothstep(0.25, 0.8, fwidth(x)); col = mix(vec3(0.13, 0.12, 0.11), sh, nearK); glass = 0.15 * door; glow = mix(0.45, max(door * 0.8, sign * 1.6), nearK); warm = mix(vec3(1.0, 0.86, 0.66), sg + 0.15, sign * nearK);
            }
          }
          float cs = cloudShadow(vW.xz), nl = max(dot(n, uSunDir), 0.0), sh = sunShadow(vW + n * 0.6, 0.0012) * landSun(vW.xz), sky = 0.5 + 0.5 * n.y; col *= 1.0 - 0.18 * uWet;
          vec3 light = uPhotoLight * ((0.40 + 0.18 * sky) * mix(0.70, 1.0, smoothstep(0.0, 34.0, h)) + 0.72 * nl * sh * (1.0 - 0.6 * cs)) * mix(vec3(0.88, 0.94, 1.0), vec3(1.0), clamp(nl * sh * 2.0 + 0.2, 0.0, 1.0)) + vec3(1.5, 1.6, 2.0) * uFlash;
          vec3 c = col * light * (1.0 - 0.4 * glass) + (col + 0.01) * street(h, n, vW.xz) * 0.5 + (col * 1.25 + 0.012) * roadGlow(vW.xz + n.xz * 5.0, h) * 1.7, R = reflect(-V, n); float fr = 0.05 + 0.95 * pow(1.0 - max(dot(n, V), 0.0), 5.0); c = mix(c, skyOnly(R), clamp(glass * (0.12 + 0.88 * fr), 0.0, 0.9)); c += uSunColor * glass * (3.5 * pow(max(dot(R, uSunDir), 0.0), 500.0) + 0.3 * pow(max(dot(R, uSunDir), 0.0), 40.0)) * sh * (1.0 - cs);
          if (n.y < 0.5 && uNight > 0.05) { vec2 wf = vec2(length(fwidth(vW.xz)), fwidth(vW.y)); float fk = smoothstep(120.0, 260.0, length(cameraPosition - vW)); vec3 fw3 = farWin(vec2(dot(vW, normalize(vec3(n.z, 0.0, -n.x) + 1e-5)), h), min(wf, vec2(60.0)), s, tall); float l3 = max(fw3.r, max(fw3.g, fw3.b)) + 1e-4; glow = mix(glow, l3 * 0.95, fk); warm = mix(warm, fw3 / l3, fk); c *= 1.0 - 0.5 * uNight * fk; }
          c += warm * glow * uNight * uNight * 1.15 * (0.55 + 0.9 * fract(s * 5.7));
          if (tall > 55.0 && n.y < 0.5 && uNight > 0.05) { float r5 = fract(s * 41.3), g = tall > 430.0 ? 4.0 : r5 < (tall > 140.0 ? 0.5 : 0.2) ? 1.0 + floor(fract(s * 67.9) * 7.0) : 0.0; if (g == 4.0 && tall < 430.0) g = 2.0; c += towerShow(g, vec2(dot(vW, normalize(vec3(n.z, 0.0, -n.x) + 1e-5)), h), tall, s); }
          gl_FragColor = vec4(cityHaze(c, vW), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      }),
      o = (e) => t.map((t, n) => (t[4] === e ? n : -1)).filter((e) => e >= 0),
      s = { o: o(`o`), h: o(`h`), r: o(`r`), t: o(`t`) };
    for (let [, e] of r) {
      let n = [],
        r = [],
        i = [],
        o = [],
        c = [];
      for (let [a, l, u, d] of e) {
        let e = d.length,
          f = ((u >> 4) * 0.6180339) % 1,
          p = l - a,
          m = (u & 15) == 2,
          h = (u & 15) == 1 ? 0.3 : 0,
          g = 0;
        for (let t = 0; t < e; t++) {
          let n = d[t],
            r = d[(t + 1) % e];
          g += n[0] * r[1] - r[0] * n[1];
        }
        g = Math.abs(g) / 2;
        let _ = (f * 31.7) % 1,
          v = (f * 77.3) % 1,
          y =
            p < 30
              ? _ < 0.78
                ? `t`
                : `h`
              : p < 72
                ? g > 1500 && _ < 0.6
                  ? `o`
                  : _ < 0.4
                    ? `t`
                    : _ < 0.78
                      ? `r`
                      : _ < 0.92
                        ? `h`
                        : `o`
                : g > 1e3
                  ? _ < 0.65
                    ? `o`
                    : _ < 0.8
                      ? `h`
                      : `r`
                  : _ < 0.8
                    ? `r`
                    : _ < 0.92
                      ? `h`
                      : `o`,
          b = s[y].length ? s[y] : t.length ? [0] : [],
          x = b.length ? b[Math.floor(v * b.length)] : 0,
          S = t[x] || [25, 50, 5, 15, `o`],
          C = S[0] / S[2],
          w = S[1] / S[3],
          T = Math.max(1, Math.round(p / w)) / S[3],
          E = Math.floor((f * 53) % S[3]) / S[3];
        for (let t = 0; t < e; t++) {
          let s = d[t],
            u = d[(t + 1) % e],
            g = u[0] - s[0],
            _ = u[1] - s[1],
            v = Math.hypot(g, _);
          if (v < 0.3) continue;
          let y = _ / v,
            b = -g / v,
            w = n.length / 3;
          if (m) continue;
          let D = Math.round(v / C),
            O = Math.floor(((f * 97 + t * 0.37) % 1) * S[2]) / S[2],
            k = O + (v > C * 0.7 ? Math.max(1, D) / S[2] : v / S[0]),
            A = y * h,
            j = b * h;
          n.push(s[0] + A, a, s[1] + j, u[0] + A, a, u[1] + j, u[0] + A, l, u[1] + j, s[0] + A, l, s[1] + j);
          for (let e = 0; e < 4; e++) r.push(y * 127, 0, b * 127, 0);
          (i.push(O, -E, f, p, k, -E, f, p, k, -E - T, f, p, O, -E - T, f, p), o.push(0, x, 0, x, p, x, p, x), c.push(w, w + 1, w + 2, w, w + 2, w + 3));
        }
        let D = n.length / 3,
          O = d.map((e) => new THREE.Vector2(e[0], e[1])),
          k = [];
        try {
          k = THREE.ShapeUtils.triangulateShape(O, []);
        } catch {}
        for (let e of d) (n.push(e[0], l, e[1]), r.push(0, 127, 0, 0), i.push(0, 0, f, p), o.push(p, x));
        for (let e of k) c.push(D + e[0], D + e[2], D + e[1]);
      }
      let l = new THREE.BufferGeometry();
      (l.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array(n), 3)),
        l.setAttribute(`normal`, new THREE.BufferAttribute(new Int8Array(r), 4, !0)),
        l.setAttribute(`aW`, new THREE.BufferAttribute(new Float32Array(i), 4)),
        l.setAttribute(`aB`, new THREE.BufferAttribute(new Float32Array(o), 2)),
        l.setIndex(c),
        l.computeBoundingSphere());
      let u = new THREE.Mesh(l, a);
      ((u.matrixAutoUpdate = !1), (u.userData.far = !0), this.group.add(u));
    }
  }
  async _fronts(e) {
    let t = 1024;
    if (this.bc1)
      await Promise.all(
        Array.from({ length: this.fronts.n }, (e, n) =>
          fetchBlob(new URL(`${this.base}fronts/${n}.bc1`, document.baseURI).href, 5)
            .then((e) => this.fronts.putPacked(n, e, 512, t))
            .catch((e) => console.warn(`front`, n, e)),
        ),
      );
    else
      for (let n = 0; n < this.fronts.n; n++)
        try {
          await this.fronts.put(n, await createImageBitmap(e, (n % 8) * 512, (n >> 3) * t, 512, t, { colorSpaceConversion: `none`, premultiplyAlpha: `none` }));
        } catch (e) {
          console.warn(`fronts`, e);
        }
  }
};
