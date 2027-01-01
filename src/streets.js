import { setPosts } from './world.js';
// Traffic, people and street lamps.
import * as THREE from 'three';
import { outOfSight } from './horizon.js';
import { NOISE_TEX, ATMOS, SHADOW } from './glsl.js';
import { LIGHT, shared } from './citylight.js';
import { fetchBlob } from './teximg.js';

const hash = (e, t) => {
  let n = Math.imul(e + 7, 0x9e3779b1) ^ Math.imul(t + 13, 0x85ebca6b);
  return ((n ^= n >>> 15), (n = Math.imul(n, 739982445)), (n ^= n >>> 12), (n >>> 0) / 4294967296);
};
const db = 0.4;
const fb = [
  [0.62, 0.62, 0.6],
  [0.62, 0.62, 0.6],
  [0.7, 0.7, 0.68],
  [0.012, 0.012, 0.014],
  [0.012, 0.012, 0.014],
  [0.02, 0.022, 0.026],
  [0.3, 0.31, 0.32],
  [0.34, 0.35, 0.36],
  [0.12, 0.13, 0.14],
  [0.05, 0.055, 0.06],
  [0.02, 0.05, 0.16],
  [0.26, 0.015, 0.02],
  [0.14, 0.1, 0.06],
  [0.42, 0.38, 0.3],
  [0.03, 0.09, 0.07],
  [0.16, 0.03, 0.05],
];
const pb = [
  [0.36, 0.012, 0.02],
  [0.36, 0.012, 0.02],
  [0.6, 0.36, 0.02],
  [0.02, 0.1, 0.3],
  [0.5, 0.5, 0.47],
];
const mb = [
  [0.012, 0.13, 0.06],
  [0.012, 0.13, 0.06],
  [0.012, 0.13, 0.06],
  [0.45, 0.3, 0.03],
  [0.3, 0.02, 0.05],
  [0.03, 0.12, 0.3],
];
const hb = [
  [0.02, 0.2, 0.08],
  [0.02, 0.2, 0.08],
  [0.42, 0.02, 0.02],
];
const gb = [
  [0.55, 0.55, 0.53],
  [0.55, 0.55, 0.53],
  [0.03, 0.12, 0.3],
  [0.02, 0.18, 0.1],
  [0.5, 0.25, 0.02],
];
const MIXES = [[[`taxi`, 0.12], [`saloon`, 0.15], [`mpv`, 0.13], [`suv`, 0.12], [`hatch`, 0.1], [`van`, 0.06], [`van2`, 0.045], [`estate`, 0.05], [`moto`, 0.06], [`sport`, 0.05], [`police`, 0.01]], [[`mini`, 0.045], [`lorry`, 0.05], [`tipper`, 0.015], [`mixer`, 0.012], [`ambulance`, 0.006], [`fire`, 0.004]]].map((L) => { let e = 0; const all = L.reduce((a, b) => a + b[1], 0); return L.map(([t, n]) => [t, (e += n) / all]); });
const vb = [
  [0.5, 0.5, 0.48],
  [0.02, 0.16, 0.22],
  [0.3, 0.02, 0.1],
  [0.45, 0.34, 0.1],
  [0.08, 0.08, 0.1],
];
const yb = [
  [0.42, 0.02, 0.03],
  [0.02, 0.14, 0.3],
  [0.45, 0.26, 0.02],
];
const bb = [
  [0.03, 0.16, 0.3],
  [0.4, 0.24, 0.02],
  [0.05, 0.2, 0.1],
  [0.32, 0.32, 0.31],
];
const xb = [
  [0.03, 0.2, 0.34],
  [0.38, 0.06, 0.02],
  [0.04, 0.26, 0.16],
];
const Sb = [
  [0.45, 0.3, 0.01],
  [0.45, 0.1, 0.01],
  [0.02, 0.12, 0.42],
  [0.5, 0.5, 0.48],
  [0.01, 0.01, 0.012],
  [0.03, 0.26, 0.1],
];
const Cb = [
  [0.55, 0.55, 0.53],
  [0.55, 0.55, 0.53],
  [0.015, 0.015, 0.018],
  [0.015, 0.015, 0.018],
  [0.3, 0.31, 0.32],
  [0.05, 0.045, 0.05],
  [0.02, 0.04, 0.1],
];
const LONG = {
  van2: 4.9,
  citybus: 10.5,
  mpv: 5,
  sport: 4.2,
  moto: 2,
  police: 4.7,
  coach: 11.8,
  opentop: 11,
  ambulance: 5.8,
  fire: 8,
  tipper: 8,
  mixer: 8.2,
  taxi: 4.7,
  saloon: 4.7,
  hatch: 4.3,
  suv: 4.3,
  estate: 4.7,
  van: 4.9,
  mini: 6.9,
  lorry: 6,
  bus: 12,
  tram: 9.1,
};
const WIDE = {
  van2: 1.95,
  citybus: 2.5,
  moto: 0.7,
  coach: 2.5,
  opentop: 2.5,
  ambulance: 2.1,
  fire: 2.45,
  tipper: 2.5,
  mixer: 2.4,
  van: 1.8,
  mini: 2.05,
  lorry: 2.3,
  bus: 2.5,
  tram: 2,
};
const HIGH = {
  van2: 1.93,
  citybus: 2.6,
  mpv: 1.8,
  coach: 3.4,
  opentop: 3.6,
  ambulance: 2.5,
  fire: 3.3,
  tipper: 2.5,
  mixer: 3.4,
  van: 1.9,
  mini: 2.6,
  lorry: 3.2,
  bus: 4.4,
  tram: 4.6,
};
const PRE = `
  ${NOISE_TEX}
  ${ATMOS}
  ${SHADOW}
  ${LIGHT}`;
const END = `#include <tonemapping_fragment>
#include <colorspace_fragment>`;
export const Streets = class {
  constructor(e, t, { base: n, fast: r = !1, phone: i = !1, renderer: a = null } = {}) {
    (Object.assign(this, { base: n, fast: r, phone: i, renderer: a }),
      (this.u = shared(t)),
      (this.group = new THREE.Group()),
      (this.group.name = `streets`),
      (this.group.userData.still = !0),
      e.add(this.group),
      (this.t = 5e3),
      (this.on = !0),
      (this.moved = []),
      (this.lim = i ? [16, 60, 260] : r ? [38, 130, 560] : [70, 240, 900]),
      (this.heroD = i ? 8 : r ? 20 : 34),
      (this.tC = { value: null }),
      (this.folkFar = i ? 60 : r ? 170 : 320),
      (this.ready = this._load().catch((e) => {
        (console.warn(`streets`, e), (this.off = !0));
      })));
  }
  async _load() {
    let e = (e) => fetchBlob(new URL(this.base + e, document.baseURI).href, 5),
      [t, n, r, i, a, tt] = await Promise.all([
        e(`street.json`)
          .then((e) => e.text())
          .then(JSON.parse),
        e(`street.bin`).then((e) => e.arrayBuffer()),
        e(`fleet.json`)
          .then((e) => e.text())
          .then(JSON.parse),
        e(`fleet.bin`).then((e) => e.arrayBuffer()),
        e(`atlas.webp`).then((e) => createImageBitmap(e, { premultiplyAlpha: `none`, colorSpaceConversion: `none`, imageOrientation: `none` })),
        e(`traffic.json`)
          .then((e) => e.text())
          .then(JSON.parse),
      ]);
    (e(`buses.webp`)
      .then((e) => createImageBitmap(e, { premultiplyAlpha: `none`, colorSpaceConversion: `none`, imageOrientation: `none`, ...(this.phone ? { resizeWidth: 1024, resizeHeight: 2048 } : {}) }))
      .then((e) => {
        const t = new THREE.Texture(e);
        (Object.assign(t, { flipY: !1, premultiplyAlpha: !1, generateMipmaps: !0, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: this.fast ? 4 : 8, colorSpace: ``, needsUpdate: !0 }), (this.tC.value = t));
      })
      .catch((e) => console.warn(`buses`, e)),
      (this.J = t));
    let o = new Float32Array(n);
    ((this.tt = tt), this._lanes(t, o), this._models(r, i, a), this._people(o, t), this._lamps(t, o), this._sparks(), this._portals(t.portals || []));
    {
      let e = t.spots,
        n = e ? o.slice(e[0], e[0] + e[1] * 3) : null;
      this.sites = n;
    }
    ((this.fair = t.fair),
      (this.warm = t.fair.items
        .filter((e) => e.a && e.k !== `box`)
        .map((e) => (e.b ? [(e.a[0] + e.b[0]) / 2, e.y, (e.a[1] + e.b[1]) / 2, 0] : [e.a[0], e.y, e.a[1], 0]))),
      (this.ok = !0));
  }
  _lanes(e, t) {
    this.lanes = e.routes.map(([e, n, r], i) => {
      let a = new Float32Array(n),
        o = (n, r) => t[(e + n) * 4 + r];
      for (let e = 1; e < n; e++) a[e] = a[e - 1] + (Math.hypot(o(e, 0) - o(e - 1, 0), o(e, 2) - o(e - 1, 2)) * 2) / (o(e, 3) + o(e - 1, 3));
      let s = Math.max(2, Math.ceil(a[n - 1] / db)),
        c = new Float32Array(s * 3),
        l = 1,
        u = 1e9,
        d = -1e9,
        f = 1e9,
        p = -1e9;
      for (let e = 0; e < s; e++) {
        let t = (e * a[n - 1]) / (s - 1);
        for (; l < n - 1 && a[l] < t;) l++;
        let r = (t - a[l - 1]) / (a[l] - a[l - 1] || 1);
        for (let t = 0; t < 3; t++) c[e * 3 + t] = o(l - 1, t) + (o(l, t) - o(l - 1, t)) * r;
        ((u = Math.min(u, c[e * 3])), (d = Math.max(d, c[e * 3])), (f = Math.min(f, c[e * 3 + 2])), (p = Math.max(p, c[e * 3 + 2])));
      }
      return {
        id: i,
        Q: c,
        m: s,
        T: a[n - 1],
        tram: r & 1,
        main: r & 2,
        left: r & 16,
        go: this._plan(this.tt.l[i]),
        c: [(u + d) / 2, (f + p) / 2],
        h: [(d - u) / 2, (p - f) / 2],
      };
    });
    let [n, r] = e.cars;
    this.stand = [];
    const out = new Set(this.tt.s || []);
    for (let e = 0; e < r; e++) {
      let r = t.subarray(n + e * 9, n + e * 9 + 9);
      out.has(e) || this.stand.push({ x: r[0], y: r[1], z: r[2], a: r[3], k: r[4], s: r[5], c: [r[6], r[7], r[8]] });
    }
  }
  // the timetable of a lane (tools/hongkong_traffic.c, made so that no two vehicles ever need the same spot): when each one sets off, its class, its
  // number, and how it gets on: a-z on its way, A-Z slowly, 0-9 standing, for so many times 0.8 s
  _plan(l) {
    const R = [];
    for (let i = 0; l && i < l.length; i += 4) {
      const way = [0];
      for (const ch of l[i + 3]) { const c = ch.charCodeAt(0), v = c > 96 ? 0.8 : c > 64 ? 0.4 : 0; for (let n = c - (c > 96 ? 96 : c > 64 ? 64 : 47); n > 0; n--) way.push(way[way.length - 1] + v); }
      R.push({ t: l[i], c: l[i + 1], id: l[i + 2], way: Float32Array.from(way) });
    }
    return R;
  }
  // what kind a vehicle is: c 0 a car, 1 something longer, 2 a bus, 3 a tram
  _kind(c, seed) {
    if (c === 3) return `tram`;
    let n = hash(seed + 911, 5);
    if (c === 2) return n < 0.8 ? `bus` : `coach`;
    for (let [e, t] of MIXES[c]) if (n < t) return e;
    return c ? `lorry` : `saloon`;
  }
  _tint(e, t) {
    let n = (e) => e[Math.floor(hash(t, 77) * e.length)];
    return e === `taxi`
      ? hash(t, 9) < 0.84
        ? [0.4, 0.008, 0.012]
        : [0.03, 0.22, 0.06]
      : e === `coach`
        ? n(vb)
        : e === `opentop`
          ? n(yb)
          : e === `tipper`
            ? n(bb)
            : e === `mixer`
              ? n(xb)
              : e === `sport`
                ? n(Sb)
                : e === `mpv`
                  ? n(Cb)
                  : e === `bus`
                    ? n(pb)
                    : e === `tram`
                      ? n(mb)
                      : e === `mini`
                        ? n(hb)
                        : e === `lorry`
                          ? n(gb)
                          : e === `van` && hash(t, 5) < 0.6
                            ? [0.62, 0.62, 0.6]
                            : n(fb);
  }
  _models(e, t, n) {
    let r = this.u,
      i = e.verts,
      a = new THREE.InterleavedBuffer(new Int16Array(t, 0, i * 10), 10),
      o = new THREE.InterleavedBuffer(new Int8Array(t, 0, i * 20), 20),
      s = new THREE.InterleavedBuffer(new Uint8Array(t, 0, i * 20), 20),
      c = new THREE.InterleavedBuffer(new Uint16Array(t, 0, i * 10), 10),
      l = new Uint16Array(t, i * 20, e.inds),
      u = (this.atlas = new THREE.Texture(n));
    ((u.flipY = !1),
      (u.premultiplyAlpha = !1),
      (u.generateMipmaps = !0),
      (u.minFilter = THREE.LinearMipmapLinearFilter),
      (u.anisotropy = this.fast ? 4 : 8),
      (u.colorSpace = ``),
      (u.needsUpdate = !0));
    let d = (this.carMat = new THREE.ShaderMaterial({
      uniforms: { ...r, tAt: { value: u }, tC: this.tC },
      vertexShader: `
      attribute vec4 aP; attribute vec4 aN; attribute vec4 aC; attribute vec2 aU; attribute vec4 iA, iB; attribute vec3 iC;      // iA: place, heading; iB: colour, lean; iC: size, brake, seed
      varying vec3 vW, vN, vC; varying vec2 vU; varying vec4 vK; varying vec3 vS; varying vec3 vL; flat varying float vE; flat varying vec3 vH;
      void main() { vE = iC.z; vH = vec3(cos(iA.w), sin(iA.w), iB.x * 3.7 + iB.z + floor(iA.w * 3.0)); vec3 p = aP.xyz * 12.0, n = normalize(aN.xyz); vL = p; float c = cos(iB.w), s = sin(iB.w); p.yz = vec2(c * p.y + s * p.z, c * p.z - s * p.y); n.yz = vec2(c * n.y + s * n.z, c * n.z - s * n.y); p *= iC.x; c = cos(iA.w); s = sin(iA.w);
        vW = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x) + iA.xyz; vN = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x); vC = aC.rgb * aC.rgb; vU = aU; vK = vec4(floor(aP.w * 32767.0 + 0.5), aN.w, aC.a, iC.y); vS = iB.rgb; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
      fragmentShader: `${PRE}
      uniform sampler2D tAt, tC; varying vec3 vW, vN, vC; varying vec2 vU; varying vec4 vK; varying vec3 vS; varying vec3 vL; flat varying float vE; flat varying vec3 vH;
      // what is seen through the panes of a bus: floor, lamps along the ceiling, rows of seats, people on some of them, the windows across the way
      vec3 cabin(vec3 p, vec3 d, vec3 b, float seed, vec3 out_) {
        float up = step(b.y, p.y) * step(b.y + 0.3, b.z), fl = up > 0.5 ? b.y + 0.06 : 0.38, ce = up > 0.5 ? b.z - 0.14 : min(b.y, b.z) - 0.12, hw = b.x - 0.05; d += vec3(d.x < 0.0 ? -1e-4 : 1e-4, d.y < 0.0 ? -1e-4 : 1e-4, d.z < 0.0 ? -1e-4 : 1e-4); p.x = clamp(p.x, -hw + 0.01, hw - 0.01); p.y = clamp(p.y, fl + 0.01, ce - 0.01); p.z -= 0.31;
        float tx = ((d.x > 0.0 ? hw : -hw) - p.x) / d.x, ty = ((d.y > 0.0 ? ce : fl) - p.y) / d.y, t = min(tx, ty); vec3 h = p + d * t, c;
        if (ty < tx) c = d.y > 0.0 ? vec3(0.50, 0.50, 0.48) + 2.6 * smoothstep(0.10, 0.05, abs(abs(h.x) - 0.52)) * step(0.12, fract(h.z / 1.7)) : mix(vec3(0.10, 0.10, 0.115), vec3(0.17, 0.165, 0.15), step(abs(h.x), 0.24));
        else { float yy = h.y - fl, w = step(0.74, yy) * step(yy, 1.60) * step(0.07, fract((h.z + 0.31) / 1.46)); c = mix(vec3(0.40, 0.41, 0.39), out_, w); }
        for (int i = 0; i < 6; i++) { float k = d.z > 0.0 ? floor(p.z / 0.84) + 1.0 + float(i) : ceil(p.z / 0.84) - 1.0 - float(i), tz = (k * 0.84 - p.z) / d.z; if (tz > t) break; vec3 q = p + d * tz; float yy = q.y - fl, ax = abs(q.x), sd = ax > 0.72 ? 0.96 : 0.49, id = hash12(vec2(k * 3.1 + seed * 7.0, (q.x > 0.0 ? 1.0 : -1.0) * (sd + 3.0) * 9.0 + up * 40.0));
          if (id < 0.46) { vec2 e = vec2(ax - sd, yy - 1.25); if (length(e * vec2(1.0, 0.80)) < 0.112) { c = e.y > 0.03 ? vec3(0.03, 0.025, 0.022) : vec3(0.42, 0.27, 0.19); break; } }
          if (ax > 0.25 && ax < hw - 0.03 && yy < 1.06 - 0.10 * smoothstep(0.17, 0.235, abs(ax - sd))) { c = yy < 0.42 ? vec3(0.07) : mix(vec3(0.05, 0.10, 0.25), vec3(0.16, 0.045, 0.17), up) * (0.75 + 0.5 * step(0.5, fract(q.x * 9.0 + yy * 7.0))); if (yy > 0.99) c = vec3(0.65, 0.50, 0.06); if (id < 0.46 && yy > 0.84 && d.z < 0.0) c = vec3(id * 1.4, 0.18, 0.36 - id * 0.6); break; } }
        return c; }
      void main() { if (vE < 0.99 && hash12(gl_FragCoord.xy) > vE) discard;
        float k = floor(vK.x + 0.5), rough = vK.y, glass = 0.0, coat = 0.0; vec3 col = vC, glow = vec3(0.0), n = normalize(vN), V = normalize(cameraPosition - vW); if (dot(n, V) < 0.0) n = -n;
        if (k == 1.0) { col = vS; coat = 1.0; float dt = smoothstep(0.75, 0.15, vL.y) * (0.35 + 0.65 * vnoise(vL.zy * vec2(2.2, 5.0) + vS.r * 30.0)); col = mix(col * (0.94 + 0.10 * vnoise(vL.zx * 1.4)), vec3(0.085, 0.075, 0.062), dt * 0.40); coat = 1.0 - 0.6 * dt; } else if (k == 2.0) glass = 1.0;
        else if (k == 6.0) { vec4 t = texture2D(tAt, vU); col = lin(t.rgb); glass = 1.0 - smoothstep(0.05, 0.40, t.a); float own = smoothstep(0.55, 0.95, t.a); col = mix(col, col * vS * 1.65, own); coat = 0.7 * (1.0 - glass);
          glow += vec3(1.0, 0.82, 0.58) * glass * uNight * (0.30 + 0.45 * vnoise(vL.zy * 1.3)) * smoothstep(0.9, 1.6, vL.y); float led = smoothstep(0.35, 0.7, t.r) * smoothstep(0.35, 0.1, t.b) * (1.0 - own) * (1.0 - glass) * step(1.4, vL.y) * step(4.3, abs(vL.z)); glow += col * led * (0.4 + 1.6 * uNight); }
        else if (k == 16.0) { vec4 t = texture2D(tC, vU); vec3 b = sqrt(vC) * vec3(2.0, 5.0, 5.0); col = lin(t.rgb); glass = 1.0 - smoothstep(0.10, 0.40, t.a); float own = smoothstep(0.60, 0.92, t.a); col = mix(col, col * vS * 1.7, own); coat = (0.35 + 0.65 * own) * (1.0 - glass) * smoothstep(0.02, 0.10, max(col.r, max(col.g, col.b)) + own);
          float dt = smoothstep(1.1, 0.25, vL.y) * (0.25 + 0.75 * vnoise(vL.zy * vec2(1.7, 4.0) + vS.r * 30.0)); col = mix(col, vec3(0.085, 0.075, 0.062), dt * 0.34 * (1.0 - glass)); coat *= 1.0 - 0.5 * dt;
          float lit = smoothstep(0.80, 0.97, t.r) * smoothstep(0.30, 0.45, t.g) * smoothstep(0.78, 0.66, t.g) * smoothstep(0.35, 0.18, t.b) * (1.0 - own) * (1.0 - glass) * step(1.7, vL.y); glow += col * lit * (0.6 + 2.6 * uNight);
          float ad = (1.0 - own) * (1.0 - glass) * step(2.1, vL.y) * step(vL.y, 2.75) * step(4.0, b.z) * smoothstep(0.03, 0.12, max(col.r, max(col.g, col.b))); glow += col * ad * 0.55 * uNight;
          if (glass > 0.02) { float dist = length(cameraPosition - vW); vec3 w = -V, d = vec3(vH.x * w.x - vH.y * w.z, w.y, vH.y * w.x + vH.x * w.z), o = mix(uPhotoLight * 0.75 * vec3(0.8, 0.9, 1.0), vec3(0.05, 0.055, 0.075) + vec3(0.5, 0.36, 0.2) * smoothstep(0.62, 0.8, vnoise(vW.xz * 1.3 + vW.y)), uNight), i = dist < 90.0 ? cabin(vL, d, b, vH.z, o) : vec3(0.26, 0.26, 0.25);
            col = mix(col, vec3(0.012, 0.015, 0.017), glass); glow += i * glass * mix(uPhotoLight * 0.15, vec3(1.0, 0.90, 0.74) * 0.82, uNight) * vec3(0.86, 0.96, 0.94); } }
        else if (k == 10.0) { col = lin(texture2D(tAt, vU).rgb); glow += col * (0.06 + 1.6 * uNight); }
        float cs = cloudShadow(vW.xz), nl = max(dot(n, uSunDir), 0.0), sh = sunShadow(vW + n * 0.12, 0.0007) * landSun(vW.xz), sky = 0.5 + 0.5 * n.y, ao = vK.z * mix(0.55, 1.0, smoothstep(0.0, 0.7, vL.y + 0.35 * max(n.y, 0.0)));
        vec3 light = uPhotoLight * ((0.26 + 0.36 * sky) * ao + 0.85 * nl * sh * (1.0 - 0.6 * cs)); vec3 c = col * light * (1.0 - 0.55 * glass);
        c += (col * 0.9 + 0.01) * street(2.0, n, vW.xz) * 0.6 * ao;
        vec3 R = reflect(-V, n); float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0), open = smoothstep(-0.2, 0.5, R.y) * mix(0.55, 1.0, sh), ek = uEnvK > 0.5 ? 1.0 : 0.45 + 0.55 * open;
        // lacquer over paint; every third car has metal in its paint, which shines in its own colour and sparkles close by; drops of rain on all of them
        float mt = coat * (k == 1.0 ? step(0.38, fract(vS.r * 57.3 + vS.g * 91.7)) * 0.65 : k == 16.0 || k == 6.0 ? 0.12 : 0.0) + (k == 8.0 ? 0.8 : 0.0), dcam = length(cameraPosition - vW); vec3 nc = n; if (uWet > 0.05 && dcam < 45.0) { vec2 rq = (abs(n.y) > 0.6 ? vL.xz : vec2(vL.z, vL.y)) * 26.0, ri = floor(rq), rf = fract(rq) - 0.5; float rd = length(rf) * 2.2; if (hash12(ri + 3.0) < 0.55 && rd < 1.0) nc = normalize(n + vec3(rf.x, rf.y, rf.x) * 1.5 * uWet * (1.0 - smoothstep(15.0, 45.0, dcam))); }
        c = mix(c, envIn(reflect(-V, nc), 0.0) * ek, clamp(glass * (0.14 + 0.86 * fr) * ao, 0.0, 0.95)); if (coat + mt > 0.01) { c = shine(c, col, nc, V, mt, 0.34, coat * (1.0 + 0.5 * uWet), ao * ek); if (mt > 0.1 && dcam < 30.0) { float fk = hash12(floor(vL.zy * 210.0) + floor(vL.x * 210.0)); c += col * step(0.965, fk) * envIn(normalize(R + (fk - 0.98) * vec3(9.0, 5.0, -7.0)), 3.0) * 0.8 * (1.0 - smoothstep(12.0, 30.0, dcam)) * coat; } }
        float g = max(dot(R, uSunDir), 0.0); c += uSunColor * sh * (1.0 - cs) * ao * (glass * 4.0 * pow(g, 700.0) + coat * (1.6 * pow(g, 380.0) + 0.10 * pow(g, 24.0)) + (k == 8.0 ? 0.5 * pow(g, 40.0) : 0.0));
        if (uNight > 0.02) { vec2 e = vec2(atan(R.z, R.x) * 5.0 + vW.x * 0.12, R.y * 7.0); float b = smoothstep(0.55, 0.92, vnoise(e) * 0.6 + vnoise(e * 2.7 + vW.zx * 0.09) * 0.4) * smoothstep(-0.12, 0.12, R.y) * smoothstep(0.95, 0.30, R.y); c += mix(vec3(1.0, 0.76, 0.48), vec3(0.66, 0.82, 1.0), vnoise(e * 0.5 + 9.0)) * b * (glass * 0.9 + coat) * (0.12 + 0.88 * fr) * uNight * 1.5 * ao * (1.0 - 0.8 * uEnvK); }      // (lamps, windows and signs of the street in the paint)
        if (k == 11.0) { glow += col * (0.15 + 9.0 * step(0.0, sin(uTime * 11.0 + sign(vL.x) * 1.57 + vS.r * 40.0)) * (0.35 + 0.65 * uNight)); } if (k == 3.0) glow += vec3(1.0, 0.94, 0.82) * (0.10 + 14.0 * uNight); if (k == 4.0) glow += vec3(1.0, 0.03, 0.02) * (0.05 + 3.6 * uNight + 1.8 * vK.w); if (k == 5.0) glow += vec3(1.0, 0.03, 0.02) * 2.2 * vK.w; if (k == 7.0) glow += vec3(1.0, 0.86, 0.5) * (0.06 + 3.0 * uNight);
        gl_FragColor = vec4(applyHaze(c + glow, vW), 1.0);
        ${END}
      }`,
    }));
    ((this.sets = new Map()), (this.heroes = new Map()));
    let f = (e, t) => {
      let n = new THREE.InstancedBufferGeometry(),
        r = (e, t, r, i, a) => n.setAttribute(e, new THREE.InterleavedBufferAttribute(t, r, i, a));
      (r(`position`, a, 3, 0, !0), r(`aP`, a, 4, 0, !0), r(`aN`, o, 4, 8, !0), r(`aC`, s, 4, 12, !0), r(`aU`, c, 2, 8, !0));
      let i = new Uint32Array(e[3]);
      for (let t = 0; t < e[3]; t++) i[t] = l[e[2] + t] + e[0];
      n.setIndex(new THREE.BufferAttribute(i, 1));
      let u = t < 0 ? (this.fast ? 6 : 12) : t === 0 ? 90 : 640,
        f = {};
      for (let [e, t] of [
        [`iA`, 4],
        [`iB`, 4],
        [`iC`, 3],
      ])
        ((f[e] = new THREE.InstancedBufferAttribute(new Float32Array(u * t), t).setUsage(THREE.DynamicDrawUsage)), n.setAttribute(e, f[e]));
      ((n.instanceCount = 0), (n.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)));
      let p = new THREE.Mesh(n, d);
      return ((p.frustumCulled = !1), (p.userData.still = !0), this.group.add(p), { m: p, g: n, D: f, cap: u, n: 0 });
    };
    for (let t in e.m) this.sets.set(t, e.m[t].map(f));
    for (let t in e.h || {}) this.heroes.set(t, [f(e.h[t], -1)]);
    this.all = [...this.sets.values(), ...this.heroes.values()];
    let p = (e, t, n, i) => {
      let a = new THREE.InstancedBufferGeometry();
      (a.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1]), 3)), a.setIndex([0, 1, 2, 0, 2, 3]));
      let o = {};
      for (let [e, n] of [
        [`iA`, 4],
        [`iB`, 4],
      ])
        ((o[e] = new THREE.InstancedBufferAttribute(new Float32Array(t * n), n).setUsage(THREE.DynamicDrawUsage)), a.setAttribute(e, o[e]));
      a.instanceCount = 0;
      let s = new THREE.Mesh(
        a,
        new THREE.ShaderMaterial({
          transparent: !0,
          depthWrite: !1,
          polygonOffset: !0,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          uniforms: r,
          vertexShader: i,
          fragmentShader: `${PRE}\n${e}`,
          ...n,
        }),
      );
      return ((s.frustumCulled = !1), (s.userData.still = !0), this.group.add(s), { m: s, g: a, D: o, cap: t, n: 0 });
    };
    ((this.shade = p(
      `varying vec2 vQ; varying vec4 vB; varying vec3 vW; varying vec2 vO; float bx(vec2 p, vec2 h, float r) { vec2 d = abs(p) - h + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
      void main() { vec2 h = vB.xy * 0.5; float a = 0.78 * smoothstep(0.42, -0.42, bx(vQ, h, 0.35)); float s = 0.0; if (vB.z > 0.0) { for (int i = 1; i < 4; i++) s = max(s, smoothstep(0.16, -0.16, bx(vQ - vO * float(i) / 3.0, h * (i == 3 ? vec2(0.8, 0.55) : vec2(1.0)), 0.3))); s *= 0.62 * sunShadow(vW + vec3(0.0, 0.1, 0.0), 0.0012) * landSun(vW.xz) * (1.0 - cloudShadow(vW.xz)) * (1.0 - uNight) * min(1.0, uSunColor.r * 0.6); } a = max(a, s); a *= vB.w * exp(-pow(length(cameraPosition - vW) * uFogDensity, 1.35)); if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.0), a); }`,
      900,
      { blending: 1 },
      `attribute vec4 iA, iB; uniform vec3 uSunDir; varying vec2 vQ; varying vec4 vB; varying vec3 vW; varying vec2 vO; void main() { float c = cos(iA.w), s = sin(iA.w), H = iB.z; vec2 sd = -uSunDir.xz / max(uSunDir.y, 0.22) * H; vO = vec2(c * sd.x - s * sd.y, s * sd.x + c * sd.y); vB = vec4(iB.xy, H, iB.w); vec2 e = iB.xy * 0.5 + 0.5, lo = min(-e, vO - e), hi = max(e, vO + e); vQ = mix(lo, hi, position.xz * 0.5 + 0.5); vW = vec3(c * vQ.x + s * vQ.y, 0.05, c * vQ.y - s * vQ.x) + iA.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    )),
      (this.beam = p(
        `varying vec2 vQ; varying vec4 vB; varying vec3 vW; void main() { float d = vQ.y, w = 0.5 + d * 0.17, a = smoothstep(0.0, 2.5, d) * exp(-d / 6.5) * (exp(-pow((vQ.x - 0.7) / w, 2.0)) + exp(-pow((vQ.x + 0.7) / w, 2.0))); if (vB.x > 0.5) a = 1.25 * exp(-dot(vQ, vQ) / 58.0); vec3 c = mix(vec3(1.0, 0.93, 0.80), vec3(1.0, 0.60, 0.26), vB.x) * a * vB.y * uNight * (0.6 - 0.22 * uWet); gl_FragColor = vec4(c * mix(0.40, 0.34, vB.x), 1.0); gl_FragColor.rgb *= exp(-pow(length(cameraPosition - vW) * uFogDensity, 1.35)); }`,
        700,
        { blending: 2 },
        `attribute vec4 iA, iB; varying vec2 vQ; varying vec4 vB; varying vec3 vW; void main() { float c = cos(iA.w), s = sin(iA.w); vQ = iB.x > 0.5 ? position.xz * 17.0 : vec2(position.x * 5.0, position.z * 11.0 + 11.0); vB = iB; float z = vQ.y + iB.z; vW = vec3(c * vQ.x + s * z, 0.07 + vQ.y * iB.w, c * z - s * vQ.x) + iA.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
      )),
      (this.beam.m.material.uniforms = r));
  }
  _put(e, t, n, r, i, a, o, s, c, l, u, d) {
    let f = this.sets.get(e),
      p = this.lim,
      m = u < p[0] ? 0 : u < p[1] ? 1 : 2;
    m === 0 && f[0].n >= f[0].cap && (m = 1);
    let h = u < this.heroD && this.heroes.get(e),
      g = h && h[0].n < h[0].cap ? h[0] : f[Math.min(m, f.length - 1)];
    if (g.n >= g.cap) return;
    let _ = g.n++,
      v = g.D.iA.array,
      y = g.D.iB.array,
      b = g.D.iC.array;
    ((v[_ * 4] = t),
      (v[_ * 4 + 1] = n),
      (v[_ * 4 + 2] = r),
      (v[_ * 4 + 3] = i),
      (y[_ * 4] = a[0]),
      (y[_ * 4 + 1] = a[1]),
      (y[_ * 4 + 2] = a[2]),
      (y[_ * 4 + 3] = o),
      (b[_ * 3] = s),
      (b[_ * 3 + 1] = c),
      (b[_ * 3 + 2] = l),
      u < 260 && this._quad(this.shade, t, n, r, i, WIDE[e] || 1.86, LONG[e] * s, HIGH[e] || 1.35, Math.min(1, s) * l * Math.min(1, (260 - u) / 40)),
      d > 0.05 && u < 300 && c >= 0 && this._quad(this.beam, t, n, r, i, 0, 1, LONG[e] / 2, o));
  }
  _quad(e, t, n, r, i, a, o, s, c) {
    if (e.n >= e.cap) return;
    let l = e.n++ * 4,
      u = e.D.iA.array,
      d = e.D.iB.array;
    ((u[l] = t), (u[l + 1] = n), (u[l + 2] = r), (u[l + 3] = i), (d[l] = a), (d[l + 1] = o), (d[l + 2] = s), (d[l + 3] = c));
  }
  _person(e) {
    let t = [],
      n = [],
      r = [],
      i = [],
      a = (e, a, o, s = !0) => {
        let c = t.length / 3;
        e.forEach(([i, s, c, l, u], d) => {
          let f = e[Math.max(0, d - 1)],
            p = e[Math.min(e.length - 1, d + 1)],
            m = -(p[3] + p[4] - (f[3] + f[4])) / 2 / (p[0] - f[0] || 1);
          for (let e = 0; e <= o; e++) {
            let d = (e / o) * Math.PI * 2,
              f = Math.cos(d),
              p = Math.sin(d);
            t.push(s + f * l, i, c + p * u);
            let h = f / l,
              g = p / u,
              _ = Math.hypot(h, g) || 1,
              v = Math.hypot(1, m);
            (n.push(h / _ / v, m / v, g / _ / v), r.push(a));
          }
        });
        for (let t = 0; t < e.length - 1; t++)
          for (let e = 0; e < o; e++) {
            let n = c + t * (o + 1) + e,
              r = n + o + 1;
            i.push(n, r, n + 1, r, r + 1, n + 1);
          }
        if (s)
          for (let [s, l] of [
            [0, -1],
            [e.length - 1, 1],
          ]) {
            let u = t.length / 3,
              d = e[s];
            (t.push(d[1], d[0], d[2]), n.push(0, l, 0), r.push(a));
            for (let e = 0; e < o; e++) {
              let t = c + s * (o + 1) + e;
              i.push(...(l < 0 ? [u, t, t + 1] : [u, t + 1, t]));
            }
          }
      },
      o = e ? 10 : 5,
      s = e ? 8 : 4;
    (a(
      e
        ? [
            [0.9, 0, 0, 0.15, 0.1],
            [0.98, 0, 0, 0.165, 0.115],
            [1.1, 0, 0, 0.145, 0.1],
            [1.25, 0, 0.005, 0.165, 0.115],
            [1.38, 0, 0, 0.185, 0.11],
            [1.45, 0, -0.005, 0.13, 0.085],
            [1.49, 0, 0, 0.06, 0.06],
          ]
        : [
            [0.9, 0, 0, 0.16, 0.11],
            [1.38, 0, 0, 0.185, 0.11],
            [1.48, 0, 0, 0.07, 0.06],
          ],
      0,
      o,
    ),
      a(
        e
          ? [
              [1.47, 0, 0, 0.052, 0.055],
              [1.54, 0, 0.008, 0.055, 0.062],
              [1.6, 0, 0.012, 0.07, 0.085],
              [1.66, 0, 0.01, 0.074, 0.09],
              [1.71, 0, 0.004, 0.064, 0.08],
              [1.745, 0, 0, 0.03, 0.04],
            ]
          : [
              [1.47, 0, 0, 0.05, 0.055],
              [1.62, 0, 0.01, 0.074, 0.09],
              [1.74, 0, 0, 0.035, 0.045],
            ],
        1,
        e ? 9 : 5,
      ),
      a(
        e
          ? [
              [1.6, 0, -0.03, 0.078, 0.072],
              [1.67, 0, -0.016, 0.083, 0.088],
              [1.73, 0, -0.006, 0.07, 0.084],
              [1.765, 0, -0.004, 0.032, 0.042],
            ]
          : [
              [1.6, 0, -0.03, 0.08, 0.075],
              [1.76, 0, -0.006, 0.05, 0.06],
            ],
        2,
        e ? 9 : 5,
      ));
    for (let t of [1, -1])
      (a(
        e
          ? [
              [1.41, t * 0.195, 0, 0.05, 0.052],
              [1.28, t * 0.215, 0, 0.044, 0.047],
              [1.13, t * 0.222, 0.005, 0.038, 0.04],
            ].reverse()
          : [
              [1.12, t * 0.22, 0.005, 0.038, 0.04],
              [1.41, t * 0.195, 0, 0.05, 0.05],
            ],
        t > 0 ? 3 : 4,
        e ? 7 : 3,
      ),
        a(
          e
            ? [
                [0.8, t * 0.222, 0.035, 0.022, 0.036],
                [0.88, t * 0.224, 0.03, 0.028, 0.034],
                [1.13, t * 0.222, 0.008, 0.036, 0.038],
              ]
            : [
                [0.82, t * 0.222, 0.03, 0.026, 0.036],
                [1.12, t * 0.222, 0.008, 0.036, 0.038],
              ],
          t > 0 ? 5 : 6,
          e ? 7 : 3,
        ),
        a(
          e
            ? [
                [0.5, t * 0.085, 0.005, 0.058, 0.062],
                [0.72, t * 0.088, 0, 0.074, 0.08],
                [0.93, t * 0.085, 0, 0.084, 0.096],
              ]
            : [
                [0.5, t * 0.085, 0, 0.06, 0.064],
                [0.93, t * 0.085, 0, 0.084, 0.096],
              ],
          t > 0 ? 7 : 8,
          s,
        ),
        a(
          e
            ? [
                [0.07, t * 0.088, -0.01, 0.04, 0.046],
                [0.3, t * 0.087, -0.008, 0.054, 0.058],
                [0.5, t * 0.085, 0.003, 0.057, 0.061],
              ]
            : [
                [0.07, t * 0.088, -0.01, 0.044, 0.05],
                [0.5, t * 0.085, 0, 0.057, 0.061],
              ],
          t > 0 ? 9 : 10,
          s,
        ),
        a(
          [
            [0, t * 0.092, 0.045, 0.046, 0.128],
            [0.05, t * 0.092, 0.042, 0.046, 0.125],
            [0.095, t * 0.09, 0, 0.036, 0.06],
          ],
          t > 0 ? 11 : 12,
          e ? 7 : 4,
        ));
    (a(
      e
        ? [
            [0.98, 0, -0.17, 0.11, 0.05],
            [1.02, 0, -0.175, 0.13, 0.07],
            [1.3, 0, -0.175, 0.13, 0.075],
            [1.4, 0, -0.16, 0.09, 0.05],
          ]
        : [
            [0.98, 0, -0.17, 0.12, 0.06],
            [1.38, 0, -0.17, 0.12, 0.06],
          ],
      13,
      e ? 8 : 4,
    ),
      a(
        [
          [1.92, 0.16, 0.05, 0.56, 0.56],
          [2, 0.16, 0.05, 0.46, 0.46],
          [2.07, 0.16, 0.05, 0.26, 0.26],
          [2.1, 0.16, 0.05, 0.02, 0.02],
        ],
        14,
        e ? 10 : 7,
        !1,
      ),
      a(
        [
          [1.1, 0.16, 0.05, 0.008, 0.008],
          [2.08, 0.16, 0.05, 0.008, 0.008],
        ],
        15,
        3,
        !1,
      ));
    let c = new THREE.InstancedBufferGeometry();
    return (
      c.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array(t), 3)),
      c.setAttribute(`aN`, new THREE.BufferAttribute(new Float32Array(n), 3)),
      c.setAttribute(`aK`, new THREE.BufferAttribute(new Float32Array(r), 1)),
      c.setIndex(i),
      c
    );
  }
  _people(e, t) {
    let [n, r] = t.walks,
      i = (this.walks = []),
      a = this.phone ? 0.5 : this.fast ? 1.35 : 2.2,
      o = t.fair.rect;
    for (let t = 0; t < r; t++) {
      let r = e.subarray(n + t * 6, n + t * 6 + 6),
        s = Math.hypot(r[3] - r[0], r[5] - r[2]),
        c = r[0] > o[0] && r[0] < o[0] + o[2] && r[2] > o[1] && r[2] < o[1] + o[3],
        l = Math.floor(a * (c ? 1.8 : 1) + hash(t, 3));
      for (; l-- > 0;) {
        let e = i.length,
          t = hash(e, 9) < 0.34 ? 2 : 1,
          n = 1.05 + 0.5 * hash(e, 4),
          a = hash(e, 5),
          o = (hash(e, 6) - 0.5) * 1.1;
        for (let l = 0; l < t; l++) i.push({ a: r, L: s, sp: n, ph: a, o: o + l * 0.62, id: e + l * 7919, stay: c && hash(e, 8) < 0.42 });
      }
    }
    let s = (this.folkMat = new THREE.ShaderMaterial({
      side: 2,
      uniforms: this.u,
      vertexShader: `
      attribute vec3 aN; attribute float aK; attribute vec4 iA, iB; varying vec3 vW, vN, vC; varying float vA; uniform float uWet, uTime;      // iB: step, size, walking, seed
      float h1(float x) { return fract(sin(x * 127.1 + iB.w * 311.7) * 43758.5453); }
      vec3 cloth(float r) { return r < 0.20 ? vec3(0.62, 0.61, 0.58) : r < 0.38 ? vec3(0.018, 0.019, 0.022) : r < 0.5 ? vec3(0.03, 0.05, 0.12) : r < 0.6 ? vec3(0.22, 0.23, 0.24) : r < 0.68 ? vec3(0.38, 0.03, 0.04) : r < 0.76 ? vec3(0.10, 0.22, 0.38) : r < 0.83 ? vec3(0.50, 0.36, 0.10) : r < 0.9 ? vec3(0.42, 0.32, 0.22) : r < 0.95 ? vec3(0.06, 0.20, 0.12) : vec3(0.55, 0.25, 0.32); }
      vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
      void main() { vec3 p = position, n = aN; float k = aK, w = iB.z, a = iB.x, sd = mod(k, 2.0) < 0.5 ? 1.0 : -1.0; bool lft = k == 7.0 || k == 9.0 || k == 11.0 || k == 3.0 || k == 5.0; float ph = lft ? a : a + 3.14159, sw = sin(ph) * w;
        if (k > 6.5 && k < 12.5) { if (k > 8.5) { float b = (0.12 + 0.62 * max(0.0, sin(ph + 1.9))) * w; p.yz = rot(p.yz - vec2(0.50, 0.0), b) + vec2(0.50, 0.0); n.yz = rot(n.yz, b); } p.yz = rot(p.yz - vec2(0.93, 0.0), -0.42 * sw) + vec2(0.93, 0.0); n.yz = rot(n.yz, -0.42 * sw); }
        if (k > 2.5 && k < 6.5) { float hold = (uWet > 0.35 && h1(8.0) < 0.75 && lft) ? 1.0 : 0.0, up = hold; if (k > 4.5) { float b = -mix(0.18 + 0.2 * w, 1.75, up); p.yz = rot(p.yz - vec2(1.13, 0.0), b) + vec2(1.13, 0.0); n.yz = rot(n.yz, b); } float b = mix(0.40 * sw, -0.25, up); p.yz = rot(p.yz - vec2(1.40, 0.0), b) + vec2(1.40, 0.0); n.yz = rot(n.yz, b); }
        if (k == 13.0 && h1(5.0) > 0.38) p = vec3(0.0, 1.2, 0.0); if (k > 13.5 && (uWet < 0.35 || h1(8.0) >= 0.75)) p = vec3(0.0, 1.2, 0.0);
        p.y += (abs(cos(a)) * 0.035 - 0.02) * w; p.x += 0.018 * sin(a) * w; if (w < 0.5 && k < 6.5) p.x += 0.02 * sin(uTime * 0.7 + iB.w * 40.0) * p.y; float fem = step(0.5, h1(1.0)); if (k == 2.0 && fem > 0.5) { float l = smoothstep(1.70, 1.60, p.y); p.y -= 0.16 * l; p.z -= 0.02 * l; } if (k == 0.0 && fem > 0.5) p.x *= 0.90;
        float r1 = h1(2.0), r2 = h1(3.0); vec3 top = cloth(r1), leg = r2 < 0.42 ? vec3(0.02, 0.022, 0.028) : r2 < 0.7 ? vec3(0.035, 0.055, 0.11) : r2 < 0.85 ? vec3(0.26, 0.22, 0.16) : vec3(0.14, 0.145, 0.15), skin = mix(vec3(0.58, 0.36, 0.24), vec3(0.40, 0.22, 0.13), h1(4.0) * h1(4.5));
        vC = k == 0.0 ? top : k == 1.0 ? skin : k == 2.0 ? mix(vec3(0.010, 0.008, 0.007), vec3(0.10, 0.05, 0.025), step(0.85, h1(6.0))) : k < 4.5 ? top : k < 6.5 ? (h1(7.0) < 0.55 && position.y > 0.90 ? top : skin) : k < 8.5 ? leg : k < 10.5 ? (r2 > 0.92 ? skin : leg) : k < 12.5 ? (h1(9.0) < 0.5 ? vec3(0.55) : vec3(0.02)) : k == 13.0 ? cloth(h1(10.0)) : k == 14.0 ? cloth(h1(11.0)) : vec3(0.1);
        vA = k > 6.5 && k < 12.5 ? 0.6 + 0.4 * smoothstep(0.0, 0.8, p.y) : 1.0; p *= iB.y; float c = cos(iA.w), s = sin(iA.w); vW = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x) + iA.xyz; vN = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
      fragmentShader: `${PRE}
      varying vec3 vW, vN, vC; varying float vA; void main() { vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float cs = cloudShadow(vW.xz), nl = max(dot(n, uSunDir), 0.0), sh = sunShadow(vW + n * 0.1, 0.0009) * landSun(vW.xz); vec3 c = vC * (uPhotoLight * ((0.30 + 0.34 * (0.5 + 0.5 * n.y)) * vA + 0.85 * nl * sh * (1.0 - 0.6 * cs)) + street(2.0, n, vW.xz) * 0.9); gl_FragColor = vec4(applyHaze(c, vW), 1.0);
        ${END}
      }`,
    }));
    this.folk = [!0, !1].map((e, t) => {
      let n = this._person(e),
        r = t ? 1400 : 160,
        i = {};
      for (let e of [`iA`, `iB`]) ((i[e] = new THREE.InstancedBufferAttribute(new Float32Array(r * 4), 4).setUsage(THREE.DynamicDrawUsage)), n.setAttribute(e, i[e]));
      n.instanceCount = 0;
      let a = new THREE.Mesh(n, s);
      return ((a.frustumCulled = !1), (a.userData.still = !0), this.group.add(a), { m: a, g: n, D: i, cap: r, n: 0 });
    });
  }
  _lamps(e, t) {
    let n = [];
    {
      let [r, i] = e.lamps;
      for (let e = 0; e < i; e++) n.push(Array.from(t.subarray(r + e * 4, r + e * 4 + 4)));
    }
    this.lampAt = n;
    { const G = new Map(), C = 8; n.forEach((l) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = `${Math.floor(l[0] / C) + i},${Math.floor(l[2] / C) + j}`; let q = G.get(k); if (!q) G.set(k, (q = [])); q.push(l); } });
      setPosts((x, z, y, m) => { const q = G.get(`${Math.floor(x / C)},${Math.floor(z / C)}`); if (!q) return !1; for (const l of q) { const h = y - l[1]; if (h > 9.8 + m * 0.6) continue; const dx = x - l[0], dz = z - l[2]; if (dx * dx + dz * dz < (0.15 + m) * (0.15 + m)) return !0; if (h > 8.4 - m * 0.6) { const s = Math.sin(l[3]), c = Math.cos(l[3]), t = Math.max(0, Math.min(2.5, dx * s + dz * c)); if ((dx - s * t) ** 2 + (dz - c * t) ** 2 < (0.2 + m * 0.7) ** 2) return !0; } } return !1; }); }
    let r = [],
      i = [],
      a = [],
      o = [],
      s = (e, t, n, s, c, l = 6) => {
        let u = new THREE.Vector3(...e),
          d = new THREE.Vector3(...t),
          f = d.clone().sub(u).normalize(),
          p = new THREE.Vector3(+(Math.abs(f.y) > 0.9), Math.abs(f.y) > 0.9 ? 0 : 1, 0).cross(f).normalize(),
          m = f.clone().cross(p),
          h = r.length / 3;
        for (let [e, t] of [
          [u, n],
          [d, s],
        ])
          for (let n = 0; n <= l; n++) {
            let o = (n / l) * 6.2832,
              s = Math.cos(o),
              u = Math.sin(o);
            (r.push(e.x + (p.x * s + m.x * u) * t, e.y + (p.y * s + m.y * u) * t, e.z + (p.z * s + m.z * u) * t),
              i.push(p.x * s + m.x * u, p.y * s + m.y * u, p.z * s + m.z * u),
              a.push(c));
          }
        for (let e = 0; e < l; e++) o.push(h + e, h + e + 1, h + e + l + 1, h + e + 1, h + e + l + 2, h + e + l + 1);
      };
    (s([0, 0, 0], [0, 1.1, 0], 0.13, 0.12, 0, 8),
      s([0, 1.1, 0], [0, 8.6, 0], 0.085, 0.055, 0),
      s([0, 8.6, 0], [0, 9.3, 0.7], 0.05, 0.045, 0, 5),
      s([0, 9.3, 0.7], [0, 9.5, 1.9], 0.045, 0.04, 0, 5));
    {
      let e = r.length / 3;
      for (let [e, t, n, o, s] of [
        [-0.17, 9.55, 1.6, 1, 0],
        [0.17, 9.55, 1.6, 1, 0],
        [0.14, 9.55, 2.5, 1, 0],
        [-0.14, 9.55, 2.5, 1, 0],
        [-0.17, 9.46, 1.6, -1, 1],
        [0.17, 9.46, 1.6, -1, 1],
        [0.14, 9.46, 2.5, -1, 1],
        [-0.14, 9.46, 2.5, -1, 1],
      ])
        (r.push(e, t, n), i.push(0, o, 0), a.push(s));
      o.push(e, e + 2, e + 1, e, e + 3, e + 2, e + 4, e + 5, e + 6, e + 4, e + 6, e + 7);
    }
    let c = new THREE.InstancedBufferGeometry(),
      l = { iA: new THREE.InstancedBufferAttribute(new Float32Array(1680), 4).setUsage(THREE.DynamicDrawUsage) };
    (c.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array(r), 3)),
      c.setAttribute(`aN`, new THREE.BufferAttribute(new Float32Array(i), 3)),
      c.setAttribute(`aK`, new THREE.BufferAttribute(new Float32Array(a), 1)),
      c.setAttribute(`iA`, l.iA),
      c.setIndex(o),
      (c.instanceCount = 0));
    let u = new THREE.Mesh(
      c,
      new THREE.ShaderMaterial({
        side: 2,
        uniforms: this.u,
        vertexShader: `attribute vec3 aN; attribute float aK; attribute vec4 iA; varying vec3 vW, vN; varying float vK; void main() { float c = cos(iA.w), s = sin(iA.w); vec3 p = position; vW = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x) + iA.xyz; vN = vec3(c * aN.x + s * aN.z, aN.y, c * aN.z - s * aN.x); vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
        fragmentShader: `${PRE}\nvarying vec3 vW, vN; varying float vK; void main() { vec3 n = normalize(vN); float sh = sunShadow(vW + n * 0.2, 0.001) * landSun(vW.xz); vec3 c = vec3(0.24, 0.25, 0.25) * (uPhotoLight * (0.45 + 0.75 * max(dot(n, uSunDir), 0.0) * sh) + street(5.0, n, vW.xz)); c += vK * vec3(1.0, 0.66, 0.32) * (0.05 + 14.0 * uNight); gl_FragColor = vec4(applyHaze(c, vW), 1.0);\n${END}\n}`,
      }),
    );
    ((u.frustumCulled = !1), (u.userData.still = !0), this.group.add(u), (this.lamp = { m: u, g: c, D: l, cap: 420, n: 0 }));
  }
  // the mouths of the road tunnels: a concrete frame, and behind it a tiled tube with two rows of lamps that runs on into the dark
  _portals(L) {
    if (!L.length) return;
    const P = [], K = [], Q = [], I = [], put = (o, d, w, x0, y0, z0, x1, y1, z1, k) => {
      for (const f of [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7]]) { const b = P.length / 3; for (const i of f) { const x = (i & 1) ^ ((i >> 1) & 1) ? x1 : x0, y = i & 2 ? y1 : y0, z = i & 4 ? z1 : z0; P.push(o[0] + d[0] * z - d[1] * x, o[1] + y, o[2] + d[1] * z + d[0] * x); K.push(k); Q.push(x, y, z, w); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); } };
    const D = []; for (const [x, y, z, dx, dz, w] of L) { const o = [x, y - 0.3, z], d = [dx, dz]; for (const s of [1, -1]) { const a = s > 0 ? w : -w - 0.9; put(o, d, w, a, 0, -0.5, a + 0.9, 6.6, 14, 0); } put(o, d, w, -w, 5.5, -0.5, w, 6.6, 14, 0); put(o, d, w, -w - 1.2, 6.6, -0.7, w + 1.2, 7.4, 0.1, 0); put(o, d, w, -w, 0, 13.8, w, 5.6, 14, 2); const b = P.length / 3; for (const [u, v] of [[-w, 0], [w, 0], [w, 5.5], [-w, 5.5]]) { const deep = y < 12 ? 0.5 : 12; P.push(o[0] + d[0] * deep - d[1] * u, o[1] + v, o[2] + d[1] * deep + d[0] * u); K.push(1); Q.push(u, v, 0, w); D.push(dx, dz); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new THREE.BufferGeometry(), dir = new Float32Array(K.length * 2); { let j = 0; for (let i = 0; i < K.length; i++) if (K[i] === 1) { dir[i * 2] = D[j++]; dir[i * 2 + 1] = D[j++]; } } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(K), 1)); g.setAttribute('aQ', new THREE.BufferAttribute(new Float32Array(Q), 4)); g.setAttribute('aD', new THREE.BufferAttribute(dir, 2)); g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: 2, uniforms: this.u, vertexShader: `attribute float aK; attribute vec4 aQ; attribute vec2 aD; varying vec3 vW; varying vec4 vQ; varying vec2 vD; varying float vK; void main() { vW = position; vQ = aQ; vD = aD; vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `${PRE}
      varying vec3 vW; varying vec4 vQ; varying vec2 vD; varying float vK; void main() { vec3 V = normalize(cameraPosition - vW), c;
        if (vK > 0.5 && vK < 1.5) { vec3 d = vec3(dot(-V.xz, vec2(-vD.y, vD.x)), -V.y, max(0.02, dot(-V.xz, vD))); vec2 e = vec2(d.x > 0.0 ? vQ.w : -vQ.w, d.y > 0.0 ? 5.5 : 0.0); vec2 q = (e - vQ.xy) / (d.xy + sign(d.xy) * 1e-4); float t = min(q.x, q.y); vec3 h = vec3(vQ.xy, 0.0) + d * t; float z = h.z, l = exp(-z / 60.0); c = q.y < q.x ? (d.y > 0.0 ? vec3(0.10) + vec3(1.0, 0.84, 0.60) * 3.0 * step(abs(abs(h.x) - vQ.w * 0.55), 0.22) * step(0.4, fract(z / 5.0)) : vec3(0.075, 0.07, 0.062) + vec3(0.3) * step(abs(fract(h.x / 3.4 + 0.5) - 0.5), 0.022) * step(0.5, fract(z / 7.0))) : vec3(0.42, 0.38, 0.28) * (0.8 + 0.2 * step(0.06, fract(z / 1.2)) * step(0.06, fract(h.y / 0.6))) * (0.55 + 0.45 * h.y / 5.5); c *= (0.25 + 0.75 * l) * 0.75; }
        else { vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(n, V) < 0.0) n = -n; float in_ = smoothstep(0.2, 9.0, vQ.z) * step(abs(vQ.x), vQ.w + 0.02), st = vnoise(vec2(dot(vW.xz, vec2(0.7, 0.7)) * 1.3, vW.y * 0.25)); vec3 a = vec3(0.30, 0.295, 0.28) * (0.72 + 0.4 * st) * (1.0 - 0.18 * step(0.96, fract(vW.y / 1.1))); float sh = sunShadow(vW + n * 0.2, 0.001) * landSun(vW.xz); c = a * (uPhotoLight * (0.42 + 0.75 * max(dot(n, uSunDir), 0.0) * sh) * (1.0 - 0.85 * in_) + street(2.0, n, vW.xz) + vec3(1.0, 0.82, 0.56) * 0.5 * in_); }
        gl_FragColor = vec4(applyHaze(c, vW), 1.0);\n${END}\n}` })); m.userData.still = true; this.group.add(m); this.portals = m;
  }
  _sparks() {
    let e = 3e3,
      t = new THREE.BufferGeometry();
    ((this.sp = { n: 0, cap: e, P: new THREE.BufferAttribute(new Float32Array(e * 4), 4).setUsage(THREE.DynamicDrawUsage) }),
      t.setAttribute(`position`, this.sp.P),
      t.setDrawRange(0, 0),
      (t.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)),
      (this.sp.m = new THREE.Points(
        t,
        new THREE.ShaderMaterial({
          transparent: !0,
          depthWrite: !1,
          blending: 2,
          uniforms: this.u,
          vertexShader:
            `attribute vec4 aK4; varying vec3 vC; uniform float uNight; uniform float uFogDensity; void main() { vec4 v = viewMatrix * vec4(position.xyz, 1.0); float d = -v.z, k = position4.w; vC = (k < 0.5 ? vec3(1.0, 0.72, 0.42) * 1.0 : k < 1.5 ? vec3(1.0, 0.95, 0.85) * 1.1 : vec3(1.0, 0.05, 0.03) * 0.8) * uNight * exp(-pow(d * uFogDensity, 1.35)); float s = (k < 0.5 ? 900.0 : 420.0) / d; gl_PointSize = clamp(s, 2.6, 9.0); vC *= clamp(s / 2.6, 0.30, 1.0) * smoothstep(8.0, 60.0, d); gl_Position = projectionMatrix * v; }`.replace(
              /position4\.w/g,
              `aK4.w`,
            ),
          fragmentShader: `varying vec3 vC; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); gl_FragColor = vec4(vC * (exp(-r * 5.0) * 1.6) * (1.0 - smoothstep(0.8, 1.0, r)), 1.0); }`,
        }),
      )),
      t.setAttribute(`aK4`, this.sp.P),
      (this.sp.m.frustumCulled = !1),
      (this.sp.m.userData.still = !0),
      this.group.add(this.sp.m));
  }
  _spark(e, t, n, r) {
    let i = this.sp;
    if (i.n >= i.cap) return;
    let a = i.n++ * 4,
      o = i.P.array;
    ((o[a] = e), (o[a + 1] = t), (o[a + 2] = n), (o[a + 3] = r));
  }
  update(e, t, n) {
    if (!this.ok || !this.on) {
      this.group.visible = !1;
      return;
    }
    ((this.group.visible = !0), (this.t += Math.min(t, 0.1)));
    let r = this.t,
      i = this.lim[2],
      a = this.u.uNight.value,
      o = e.x,
      s = e.y,
      c = e.z,
      l = n ? n.x : 0,
      u = n ? n.y : 0,
      d = n ? n.z : 0;
    this.moved.length = 0;
    let f = (e, t, r, i) => i < 45 || !n || (e - o) * l + (t - s) * u + (r - c) * d > i * 0.35;
    for (let e of this.all) for (let t of e) t.n = 0;
    this.shade.n = this.beam.n = this.lamp.n = this.sp.n = 0;
    for (let e of this.folk) e.n = 0;
    for (let e of this.lampAt) {
      let t = Math.hypot(e[0] - o, e[1] - s, e[2] - c);
      (a > 0.05 && t < 1800 && f(e[0], e[1], e[2], t) && this._spark(e[0] + Math.sin(e[3]) * 2, e[1] + 9.4, e[2] + Math.cos(e[3]) * 2, 0),
        t > i * 0.62 ||
          !f(e[0], e[1], e[2], t) ||
          this.lamp.n >= this.lamp.cap ||
          (this.lamp.D.iA.array.set(e, this.lamp.n++ * 4),
          a > 0.05 && t < i * 0.5 && this._quad(this.beam, e[0] + Math.sin(e[3]) * 2, e[1], e[2] + Math.cos(e[3]) * 2, e[3], 1, 1, 0, 0)));
    }
    if (a > 0.05) for (let e of this.warm) Math.hypot(e[0] - o, e[1] - s, e[2] - c) < i * 0.7 && this._quad(this.beam, e[0], e[1] + 0.05, e[2], 0, 1, 1.3, 0, 0);
    const d0 = this.t;
    for (let e of this.lanes) {
      let n = Math.max(0, Math.abs(o - e.c[0]) - e.h[0]),
        l = Math.max(0, Math.abs(c - e.c[1]) - e.h[1]);
      if (n * n + l * l > i * i) continue;
      const round = this.tt.c;
      for (const go of e.go)
      for (let w0 = (((d0 - go.t) % round) + round) % round, W = go.way, E0 = (W.length - 1) * 0.8; w0 < E0; w0 += round) {
        // (between the steps of the timetable it gathers speed and slows down softly)
        const st = w0 / 0.8, sk = Math.min(W.length - 2, Math.floor(st)), sf = st - sk, lim = W.length - 1, v0 = W[sk + 1] - W[sk], vb = sk > 0 ? W[sk] - W[sk - 1] : v0, vn = sk < lim - 1 ? W[sk + 2] - W[sk + 1] : v0, ga = (vb + v0) / 2, gb = (v0 + vn) / 2;
        const r = W[sk] + ga * sf + (gb - ga) * sf * sf / 2 + (v0 - (ga + gb) / 2) * sf * sf * (3 - 2 * sf), pace = (ga + (gb - ga) * sf + (v0 - (ga + gb) / 2) * 6 * sf * (1 - sf)) / 0.8;
        if (r < 0 || r >= e.T) continue;
        let l = (r / e.T) * (e.m - 1),
          p = Math.min(e.m - 2, Math.floor(l)),
          m = l - p,
          h = e.Q,
          g = p * 3,
          _ = h[g + 3] - h[g],
          v = h[g + 4] - h[g + 1],
          y = h[g + 5] - h[g + 2],
          b = h[g] + _ * m,
          x = h[g + 1] + v * m,
          S = h[g + 2] + y * m,
          C = Math.hypot(b - o, x - s, S - c);
        if (C > i || !f(b, x, S, C) || (C > 45 && outOfSight(b, x, S, 5, 4.5))) continue;
        let T = go.id + 99991 * Math.round((d0 - go.t - w0) / round),
          w = this._kind(go.c, T),
          E = Math.min(e.m - 1, p + 2) * 3,
          D = Math.max(0, p - 1) * 3,
          O = h[E] - h[D],
          k = h[E + 2] - h[D + 2],
          A = Math.hypot(O, k) || 1,
          j = Math.hypot(_, y),
          M = Math.hypot(h[E] - h[Math.min(e.m - 1, p + 1) * 3], h[E + 2] - h[Math.min(e.m - 1, p + 1) * 3 + 2]),
          ee = Math.min(1, r * 0.9, (e.T - r) * 0.9);      // (where a lane begins or ends they dissolve; most run on into the next one or into a tunnel)
        if (a > 0.05 && C > 25) {
          let e = O / A,
            t = k / A,
            n = LONG[w] / 2,
            r = e * (o - b) + t * (c - S) > 0 ? 1 : -1;
          for (let i of [0.7, -0.7]) this._spark(b + e * n * r - t * i, x + 0.75, S + t * n * r + e * i, r > 0 ? 1 : 2);
        }
        (this._put(w, b, x, S, Math.atan2(O, k), this._tint(w, T), Math.atan2(h[E + 1] - h[D + 1], A), 1, +(M < j * 0.93 || pace < 0.8), ee, C, a),
          C < 160 &&
            this.moved.length < 90 &&
            this.moved.push([b, x + 1, S, LONG[w] * 0.55, (_ / e.T) * (e.m - 1) * t * pace, (v / e.T) * (e.m - 1) * t * pace, (y / e.T) * (e.m - 1) * t * pace]));
      }
    }
    for (let e of this.stand) {
      let t = Math.hypot(e.x - o, e.y - s, e.z - c);
      t > i * 0.8 || !f(e.x, e.y, e.z, t) || this._put(this.J.names[e.k], e.x, e.y, e.z, e.a, e.c, 0, e.s, -1, 1, t, 0);
    }
    let p = this.folkFar;
    for (let e of this.walks) {
      let t = e.a;
      if (Math.abs((t[0] + t[3]) / 2 - o) > p + e.L || Math.abs((t[2] + t[5]) / 2 - c) > p + e.L) continue;
      let n = e.stay ? e.ph * e.L : (r * e.sp + e.ph * 2 * e.L) % (2 * e.L),
        i = 0;
      n > e.L && ((n = 2 * e.L - n), (i = 1));
      let a = n / e.L,
        l = (t[3] - t[0]) / e.L,
        u = (t[5] - t[2]) / e.L,
        d = t[0] + l * n - u * e.o,
        m = t[2] + u * n + l * e.o,
        h = t[1] + (t[4] - t[1]) * a,
        g = Math.hypot(d - o, h - s, m - c);
      if (g > p || !f(d, h, m, g)) continue;
      let _ = g < (this.fast ? 26 : 60) && this.folk[0].n < this.folk[0].cap ? this.folk[0] : this.folk[1];
      if (_.n >= _.cap) continue;
      let v = Math.min(n, e.L - n),
        y = e.stay ? hash(e.id, 12) * 6.28 : Math.atan2(l, u) + (i ? Math.PI : 0) + (v < 0.7 ? (n < e.L / 2 ? 1 : -1) * (i ? -1 : 1) * (1 - v / 0.7) * 1.57 : 0),
        b = _.n++ * 4,
        x = _.D.iA.array,
        S = _.D.iB.array,
        C = (0.92 + 0.14 * hash(e.id, 13)) * (hash(e.id, 14) < 0.07 ? 0.68 : 1);
      ((x[b] = d),
        (x[b + 1] = h),
        (x[b + 2] = m),
        (x[b + 3] = y),
        (S[b] = r * e.sp * 4.6 + e.id),
        (S[b + 1] = C),
        (S[b + 2] = +!e.stay),
        (S[b + 3] = hash(e.id, 15)),
        g < 90 && this._quad(this.shade, d, h, m, y, 0.42, 0.4, 1.5, 0.8));
    }
    let m = (e) => {
      if (((e.g.instanceCount = e.n), (e.m.visible = e.n > 0), e.n))
        for (let t in e.D) {
          let n = e.D[t];
          (n.clearUpdateRanges(), n.addUpdateRange(0, e.n * n.itemSize), (n.needsUpdate = !0));
        }
    };
    for (let e of this.all) e.forEach(m);
    (this.folk.forEach(m), m(this.shade), m(this.beam), m(this.lamp));
    {
      let e = this.sp;
      (e.m.geometry.setDrawRange(0, e.n), (e.m.visible = e.n > 0), e.n && (e.P.clearUpdateRanges(), e.P.addUpdateRange(0, e.n * 4), (e.P.needsUpdate = !0)));
    }
  }
};
