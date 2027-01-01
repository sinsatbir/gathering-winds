// Ships of the harbour.
import * as THREE from 'three';
import { outOfSight } from './horizon.js';
import { shared, LIGHT, SURFACE } from './citylight.js';
import { fetchBlob } from './teximg.js';
import { NOISE_TEX, ATMOS, SHADOW } from './glsl.js';

const END = `#include <tonemapping_fragment>
#include <colorspace_fragment>`;
const SEA_Y = 11.3;
const hash = (e, t) => {
  let n = Math.imul(e + 7, 0x9e3779b1) ^ Math.imul(t + 13, 0x85ebca6b);
  return ((n ^= n >>> 15), (n = Math.imul(n, 739982445)), (n ^= n >>> 12), (n >>> 0) / 4294967296);
};
let Jb = !1;
const Build = class {
  constructor() {
    ((this.P = []), (this.N = []), (this.C = []), (this.K = []), (this.I = []));
  }
  quad(e, t, n, r, i, a = 0, o = null) {
    let s = new THREE.Vector3().subVectors(t, e),
      c = new THREE.Vector3().subVectors(r, e),
      l = s.clone().cross(c);
    (l.lengthSq() < 1e-9 && l.crossVectors(new THREE.Vector3().subVectors(n, e), c), l.normalize());
    let u = this.P.length / 3,
      d = s.length() || 1;
    ([e, t, n, r].forEach((e, t) => {
      (this.P.push(e.x, e.y, e.z), this.N.push(l.x, l.y, l.z), this.C.push(...i));
      let n = o ? o[t] : [t === 1 || t === 2 ? d : 0, e.y];
      this.K.push(a, n[0], n[1]);
    }),
      this.I.push(u, u + 1, u + 2, u, u + 2, u + 3));
  }
  box(e, t, n, r, i, a, o, s = 0, c = o, l = 0) {
    let u = (e, t, n) => new THREE.Vector3(e, t, n);
    return (
      this.quad(u(t, n, a), u(t, n, i), u(t, r, i), u(t, r, a), o, s),
      this.quad(u(e, n, i), u(e, n, a), u(e, r, a), u(e, r, i), o, s),
      this.quad(u(e, n, a), u(t, n, a), u(t, r, a), u(e, r, a), o, s),
      this.quad(u(t, n, i), u(e, n, i), u(e, r, i), u(t, r, i), o, s),
      this.quad(u(e, r, a), u(t, r, a), u(t, r, i), u(e, r, i), c, l),
      this
    );
  }
  ring(e, t, n, r, i, a = 1.5, o = 6) {
    let s = [];
    for (let t = 0; t <= o; t++) {
      let r = t / o;
      s.push([(n / 2) * (i > 0 ? Math.sqrt(Math.max(4e-4, 1 - (1 - r) ** 2)) : 1), e + i * r]);
    }
    for (let e = 0; e <= o; e++) {
      let i = e / o;
      s.push([(n / 2) * (r > 0 ? Math.max(0.004, 1 - i ** a) : 1), t - r + r * i]);
    }
    return s;
  }
  loft(e, t, n, r, i, a = 0) {
    let o = 0,
      s = (e, t, n) => new THREE.Vector3(e[0] * n, t, e[1]);
    for (let c = 0; c < e.length - 1; c++) {
      let l = Math.hypot(n[c + 1][0] - n[c][0], n[c + 1][1] - n[c][1]);
      if (!(l < 1e-4 && Math.hypot(e[c + 1][0] - e[c][0], e[c + 1][1] - e[c][1]) < 1e-4)) {
        for (let u of [1, -1]) {
          let d = [s(e[c], t, u), s(e[c + 1], t, u), s(n[c + 1], r, u), s(n[c], r, u)],
            f = [
              [o, t],
              [o + l, t],
              [o + l, r],
              [o, r],
            ];
          u > 0 ? this.quad(d[1], d[0], d[3], d[2], i, a, [f[1], f[0], f[3], f[2]]) : this.quad(d[0], d[1], d[2], d[3], i, a, f);
        }
        o += l;
      }
    }
    for (let o of [0, e.length - 1]) {
      let c = e[o],
        l = n[o];
      if (Math.max(c[0], l[0]) < 0.12) continue;
      let u = [s(c, t, 1), s(c, t, -1), s(l, r, -1), s(l, r, 1)];
      o === 0 ? this.quad(u[0], u[1], u[2], u[3], i, a) : this.quad(u[1], u[0], u[3], u[2], i, a);
    }
    return this;
  }
  lid(e, t, n, r = 0) {
    let i = (e, n) => new THREE.Vector3(e[0] * n, t, e[1]);
    for (let t = 0; t < e.length - 1; t++)
      this.quad(i(e[t], -1), i(e[t], 1), i(e[t + 1], 1), i(e[t + 1], -1), n, r, [
        [-e[t][0], e[t][1]],
        [e[t][0], e[t][1]],
        [e[t + 1][0], e[t + 1][1]],
        [-e[t + 1][0], e[t + 1][1]],
      ]);
    return this;
  }
  deck(e, t, n, r, i, a, o, s, c, l = s, u = 2, d = 0) {
    let f = this.ring(e, t, n, r, i, u);
    return this.loft(f, a, f, o, s, c).lid(f, o, l, d);
  }
  hull(
    e,
    t,
    n,
    {
      d: r = 1.2,
      f: i = e * 0.38,
      b: a = e * 0.06,
      rake: o = e * 0.05,
      under: s = [0.22, 0.03, 0.02],
      line: c = null,
      col: l = [1, 1, 1],
      ck: u = 1,
      deck: d = [0.3, 0.28, 0.25],
      dk: f = 0,
      sheer: p = 0,
      sharp: m = 1.7,
    } = {},
  ) {
    let h = this.ring(-e / 2 + o * 0.4, e / 2 - o * 1.6, t * 0.7, i * 0.95, a, m),
      g = this.ring(-e / 2, e / 2 - o, t * 0.93, i, a, m),
      _ = this.ring(-e / 2, e / 2 - o * 0.9, t * 0.94, i, a, m),
      v = this.ring(-e / 2, e / 2, t, i * 0.92, a, m + 0.25);
    this.loft(h, -r, g, 0.12, s);
    let y = Math.min(0.45, n * 0.25);
    (this.loft(g, 0.12, _, y, c || l, c ? 0 : u), this.loft(_, y, v, n, l, u), this.lid(v, n - (p ? 0.01 : 0), d, f), (this.D = v));
    {
      let r = (e, t, n, r, i, a, o) =>
        e > n - i
          ? (r / 2) * Math.max(0.004, 1 - Math.min(1, (e - n + i) / i) ** o)
          : e < t + a
            ? (r / 2) * Math.sqrt(Math.max(4e-4, 1 - (1 - (e - t) / a) ** 2))
            : r / 2;
      this.hx = (s, c) => {
        let l = Math.max(0, Math.min(1, (c - 0.45) / (n - 0.45)));
        return (
          r(s, -e / 2, e / 2 - o * 0.9, t * 0.94, i, a, m) * (1 - l) +
          r(s, -e / 2, e / 2, t, i * 0.92, a, m + 0.25) * l +
          (e > 200 ? 0.24 : 0.07) +
          (s > e / 2 - i ? 0.012 * i : 0)
        );
      };
    }
    return this;
  }
  pole(e, t, n, r, i, a, o = 0, s = 0) {
    let c = (n, a) => new THREE.Vector3(e + Math.cos(n) * i, a, r + Math.sin(n) * i + (a - t) * s);
    for (let e = 0; e < 5; e++) {
      let r = (-e / 5) * 6.2832,
        i = (-(e + 1) / 5) * 6.2832;
      this.quad(c(r, t), c(i, t), c(i, n), c(r, n), a, o);
    }
    return this;
  }
  beam(e, t, n, r, i = 0) {
    let a = new THREE.Vector3(...e),
      o = new THREE.Vector3(...t),
      s = o.clone().sub(a).normalize(),
      c = new THREE.Vector3(0, 1, 0).cross(s);
    (c.lengthSq() < 1e-4 && c.set(1, 0, 0), c.normalize().multiplyScalar(n));
    let l = s.clone().cross(c).normalize().multiplyScalar(n),
      u = (e, t, n) => e.clone().addScaledVector(c, t).addScaledVector(l, n);
    for (let [e, t, s, c] of [
      [1, 1, 1, -1],
      [1, -1, -1, -1],
      [-1, -1, -1, 1],
      [-1, 1, 1, 1],
    ])
      this.quad(u(a, e, t), u(a, s, c), u(o, s, c), u(o, e, t), r, i, [
        [0, 0],
        [2 * n, 0],
        [2 * n, a.distanceTo(o)],
        [0, a.distanceTo(o)],
      ]);
    return this;
  }
  lamp(e, t, n, r = 0.16, i = [1, 0.8, 0.5], a = 3) {
    return (Jb && (r *= 0.55), this.box(e - r, e + r, t - r, t + r, n - r, n + r, i, a, i, a));
  }
  chain(e, t, n, r, i, a = 9, o = 0.13) {
    for (let s = 0; s <= n; s++) {
      let c = s / n;
      this.lamp(e[0] + (t[0] - e[0]) * c, e[1] + (t[1] - e[1]) * c - r * 4 * c * (1 - c), e[2] + (t[2] - e[2]) * c, o, i, a);
    }
    return this;
  }
  buoy(e, t, n) {
    return this.box(e - 0.05, e + 0.05, t - 0.35, t + 0.35, n - 0.35, n + 0.35, [0.62, 0.1, 0.03]);
  }
  sign(e, t, n, r, i, a = null, o = a, s = !1) {
    let [c, l, u, d] = ROW[e],
      f = a === null ? Math.max(1, Math.min(16, Math.round(n / 4))) : 1,
      p = (l + 1) / 1024,
      m = (l + d - 1) / 1024,
      h = this.hx,
      g = (e, t, n) => (a === null ? h(e, t) : n);
    for (let e of [1, -1])
      for (let l = 0; l < f; l++) {
        let d = t + e * n * (0.5 - l / f),
          h = t + e * n * (0.5 - (l + 1) / f),
          _ = s && e > 0,
          v = (e) => (c + 1 + (u - 2) * (_ ? 1 - e : e)) / 2048,
          y = v(l / f),
          b = v((l + 1) / f);
        this.quad(
          new THREE.Vector3(e * g(d, r, a), r, d),
          new THREE.Vector3(e * g(h, r, a), r, h),
          new THREE.Vector3(e * g(h, i, o), i, h),
          new THREE.Vector3(e * g(d, i, o), i, d),
          [1, 1, 1],
          18,
          [
            [y, m],
            [b, m],
            [b, p],
            [y, p],
          ],
        );
      }
    return this;
  }
  shift(e, t) {
    for (let n = e; n < this.P.length; n += 3) this.P[n] += t;
    return this;
  }
  dome(e, t, n, r, i = [0.74, 0.74, 0.72], a = 0) {
    let o = Jb ? 10 : 6,
      s = Jb ? 5 : 3;
    for (let c = 0; c < o; c++)
      for (let l = 0; l < s; l++) {
        let u = (i, a) => {
          let c = (i / o) * 6.2832,
            l = (a / s) * 2.2 - 0.63;
          return new THREE.Vector3(e + Math.cos(c) * Math.cos(l) * r, t + r * 0.6 + Math.sin(l) * r, n + Math.sin(c) * Math.cos(l) * r);
        };
        this.quad(u(c + 1, l), u(c, l), u(c, l + 1), u(c + 1, l + 1), i, a);
      }
    return this;
  }
  rail(e, t, n, r, i, a, o = 1.05, s = 2, c = [0.7, 0.7, 0.68]) {
    if (!Jb) return this;
    let l = this.ring(e, t, n, r, i, s),
      u = (e, t, n) => new THREE.Vector3(e[0] * n, a + t, e[1]),
      d = 0;
    for (let e = 0; e < l.length - 1; e++) {
      let t = Math.hypot(l[e + 1][0] - l[e][0], l[e + 1][1] - l[e][1]);
      if (!(t < 0.001)) {
        for (let n of [1, -1])
          this.quad(u(l[e], 0, n), u(l[e + 1], 0, n), u(l[e + 1], o, n), u(l[e], o, n), c, 13, [
            [d, 0],
            [d + t, 0],
            [d + t, o],
            [d, o],
          ]);
        d += t;
      }
    }
    for (let e of [0, l.length - 1]) {
      let t = l[e];
      t[0] < 0.2 ||
        this.quad(u(t, 0, 1), u(t, 0, -1), u(t, o, -1), u(t, o, 1), c, 13, [
          [0, 0],
          [2 * t[0], 0],
          [2 * t[0], o],
          [0, o],
        ]);
    }
    return this;
  }
  ringof(e, t, n, r, i, a, o = `x`, s = 0, c = 12, l = 5) {
    if (!Jb) return this;
    let u = (a, s) => {
      let c = r + i * Math.cos(s),
        l = i * Math.sin(s);
      return o === `x` ? new THREE.Vector3(e + l, t + c * Math.sin(a), n + c * Math.cos(a)) : new THREE.Vector3(e + c * Math.cos(a), t + l, n + c * Math.sin(a));
    };
    for (let e = 0; e < c; e++)
      for (let t = 0; t < l; t++) {
        let n = (e / c) * 6.2832,
          r = ((e + 1) / c) * 6.2832,
          i = (t / l) * 6.2832,
          o = ((t + 1) / l) * 6.2832;
        this.quad(u(n, i), u(n, o), u(r, o), u(r, i), a, s);
      }
    return this;
  }
  tyres(e, t, n, r, i = 0.55) {
    if (Jb) for (let a = 0; a < r; a++) for (let o of [1, -1]) this.ringof(o * e, n, -t / 2 + (t * (a + 0.5)) / r, i * 0.68, i * 0.32, [0.018, 0.018, 0.019]);
    return this;
  }
  bollards(e, t, n) {
    if (Jb)
      for (let r of n)
        for (let n of [1, -1])
          for (let i of [-0.28, 0.28])
            this.pole(n * e, t, t + 0.5, r + i, 0.12, [0.04, 0.04, 0.045]).box(
              n * e - 0.17,
              n * e + 0.17,
              t + 0.42,
              t + 0.52,
              r + i - 0.17,
              r + i + 0.17,
              [0.04, 0.04, 0.045],
            );
    return this;
  }
  winch(e, t, n) {
    if (!Jb) return this;
    this.box(e - 0.7, e + 0.7, t, t + 0.25, n - 0.5, n + 0.5, [0.05, 0.13, 0.07])
      .box(e - 0.6, e - 0.45, t, t + 0.9, n - 0.35, n + 0.35, [0.05, 0.13, 0.07])
      .box(e + 0.45, e + 0.6, t, t + 0.9, n - 0.35, n + 0.35, [0.05, 0.13, 0.07]);
    for (let r = 0; r < 7; r++) this.ringof(e - 0.36 + r * 0.12, t + 0.55, n, 0.25, 0.055, [0.34, 0.27, 0.15], `x`, 0, 10, 4);
    return this;
  }
  coil(e, t, n) {
    for (let r = 0; r < 4; r++) this.ringof(e, t + 0.05 + (r % 2) * 0.07, n, 0.2 + r * 0.09, 0.045, [0.4, 0.33, 0.2], `y`, 0, 12, 4);
    return this;
  }
  radar(e, t, n, r = 2.2) {
    if (!Jb) return this;
    this.pole(e, t, t + r, n, 0.07, [0.6, 0.6, 0.6]);
    for (let i of [-0.9, -0.5, 0.5, 0.9]) this.pole(e + i, t + r * 0.7, t + r * 0.7 + 1.5, n, 0.018, [0.7, 0.7, 0.7]);
    return this.box(e - 1.05, e + 1.05, t + r * 0.68, t + r * 0.73, n - 0.04, n + 0.04, [0.6, 0.6, 0.6])
      .box(e - 0.16, e + 0.16, t + r, t + r + 0.16, n - 0.16, n + 0.16, [0.6, 0.6, 0.6])
      .box(e - 1, e + 1, t + r + 0.16, t + r + 0.32, n - 0.09, n + 0.09, [0.72, 0.72, 0.7]);
  }
  raft(e, t, n) {
    if (!Jb) return this;
    let r = [0.72, 0.72, 0.69];
    return (
      this.pole(e, t + 0.1, t + 0.75, n - 0.45, 0.33, r).pole(e, t + 0.1, t + 0.75, n + 0.45, 0.33, r),
      this.box(e - 0.42, e + 0.42, t, t + 0.12, n - 0.8, n + 0.8, [0.3, 0.3, 0.3])
    );
  }
  door(e, t, n, r) {
    return Jb
      ? this.box(e - 0.03, e + 0.03, t, t + 1.95, n - 0.42, n + 0.42, [0.1, 0.16, 0.2]).box(e - 0.05, e + 0.05, t + 1.2, t + 1.6, n - 0.2, n + 0.2, [0.02, 0.03, 0.04], 2)
      : this;
  }
  strake(e, t, n, r, i, a, o, s = 1.7) {
    if (!Jb) return this;
    let c = this.ring(-e / 2, e / 2, t, n, r, s),
      l = this.ring(-e / 2, e / 2, t + a * 2, n, r, s);
    return this.loft(l, i - a, l, i + a, o)
      .loft(c, i + a * 1.6, l, i + a, o)
      .loft(l, i - a, c, i - a * 1.6, o);
  }
  ports(e, t, n, r, i, a, o, s, c = 1.9) {
    if (!Jb) return this;
    for (let e = a; e < o; e += s)
      for (let n of [1, -1])
        this.ringof(((n * t) / 2) * 0.99, i, e, 0.2, 0.05, [0.5, 0.42, 0.2], `x`, 8, 10, 4).box(
          ((n * t) / 2) * 0.985 - 0.03,
          ((n * t) / 2) * 0.985 + 0.03,
          i - 0.15,
          i + 0.15,
          e - 0.15,
          e + 0.15,
          [1, 0.8, 0.5],
          14,
          [1, 0.8, 0.5],
          14,
        );
    return this;
  }
  flag(e, t, n, r, i = 1.4) {
    if (!Jb) return this;
    this.pole(e, t, t + 2.6, n, 0.03, [0.8, 0.8, 0.8]);
    let a = (r, a) => new THREE.Vector3(e + 0.14 * Math.sin(r * 5), t + a - r * 0.12, n - r * i);
    for (let e = 0; e < 4; e++) this.quad(a(e / 4, 1.7), a((e + 1) / 4, 1.7), a((e + 1) / 4, 2.6), a(e / 4, 2.6), r, 0);
    return this;
  }
  crowd(e, t, n, r, i, a, o = 0) {
    let s = Jb ? e : Math.ceil(e / 4);
    for (let e = 0; e < s; e++) this.person(t + (n - t) * hash(e, o + 1), r, i + (a - i) * hash(e, o + 2), n8[(e + o) % 5]);
    return this;
  }
  person(e, t, n, r) {
    return this.box(e - 0.16, e + 0.16, t, t + 0.85, n - 0.1, n + 0.1, [0.02, 0.025, 0.05])
      .box(e - 0.2, e + 0.2, t + 0.85, t + 1.42, n - 0.12, n + 0.12, r)
      .box(e - 0.09, e + 0.09, t + 1.46, t + 1.72, n - 0.09, n + 0.09, [0.36, 0.22, 0.14]);
  }
  done() {
    let e = new THREE.InstancedBufferGeometry();
    return (
      e.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array(this.P), 3)),
      e.setAttribute(`aN`, new THREE.BufferAttribute(new Float32Array(this.N), 3)),
      e.setAttribute(`aC`, new THREE.BufferAttribute(new Float32Array(this.C), 3)),
      e.setAttribute(`aK`, new THREE.BufferAttribute(new Float32Array(this.K), 3)),
      e.setIndex(this.I),
      e
    );
  }
};
const G = [0.78, 0.78, 0.75];
const Xb = [0.32, 0.33, 0.34];
const Zb = [0.02, 0.022, 0.025];
const Qb = [0.62, 0.16, 0.02];
const $b = [0.2, 0.105, 0.05];
const e8 = [1, 0.74, 0.42];
const t8 = [0.85, 0.93, 1];
const n8 = [
  [0.5, 0.12, 0.05],
  [0.05, 0.15, 0.4],
  [0.6, 0.6, 0.58],
  [0.5, 0.4, 0.1],
  [0.05, 0.3, 0.2],
];
function r8(e, t = 0) {
  let n = e.P.length;
  e.hull(27, 9.4, 2.4, { d: 2, f: 9, b: 4, col: [1, 1, 1], ck: 1, line: Zb, deck: [0.16, 0.05, 0.03] })
    .deck(-3, 7, 6.6, 3, 1, 2.4, 4.9, G, 2, Xb)
    .deck(-0.5, 5.2, 5, 2.4, 0.6, 4.9, 7.4, G, 2, G)
    .box(-2.2, -1, 4.9, 7.6, -3.4, -1.8, Qb, 0, Zb)
    .box(1, 2.2, 4.9, 7.6, -3.4, -1.8, Qb, 0, Zb)
    .pole(0, 7.4, 12.4, 1.5, 0.09, G)
    .lamp(0, 12.5, 1.5, 0.2, t8)
    .lamp(0, 10.8, 1.6, 0.16, t8)
    .box(-0.9, 0.9, 2.4, 3.7, -7.6, -6.1, Zb);
  for (let t = -4; t < 5; t++) for (let n of [1, -1]) e.box(n * 4.55 - 0.18, n * 4.55 + 0.18, 0.7, 1.9, t * 2.2 - 0.55, t * 2.2 + 0.55, Zb);
  if (
    (e
      .strake(27, 9.4, 9, 4, 1.9, 0.18, Zb)
      .rail(-13, 3, 8.6, 0.5, 3.6, 2.4)
      .rail(-1.4, 5.8, 6, 2.6, 0.6, 4.9)
      .tyres(4.95, 20, 1.2, 9)
      .winch(0, 2.4, 8.4)
      .winch(0, 2.4, -5)
      .bollards(3.4, 2.4, [-11, -8, 9.5])
      .coil(2, 2.4, -9.5)
      .coil(-2.1, 2.4, -8.6)
      .radar(0, 7.4, 3.4, 2.6)
      .raft(2, 4.9, -1.4)
      .door(3.32, 2.45, -1.6)
      .door(-3.32, 2.45, -1.6)
      .ringof(0, 3.6, 13.3, 0.9, 0.42, Zb, `y`)
      .ringof(3.35, 3.9, 3, 0.36, 0.09, Qb)
      .ringof(-3.35, 3.9, 3, 0.36, 0.09, Qb)
      .flag(0, 2.4, -13.2, [0.5, 0.02, 0.02])
      .crowd(3, -2.5, 2.5, 2.4, -10, -7, 3),
    e.lamp(2.6, 5.4, 6.6, 0.14, e8).lamp(-2.6, 5.4, 6.6, 0.14, e8),
    t)
  )
    for (let r = n + 2; r < e.P.length; r += 3) e.P[r] += t;
  return e;
}
function i8(e, t, n, r, i = 0) {
  let a = e.P.length;
  e.hull(t, n, 2.3, { d: 1.4, f: 5, b: 4, col: [0.17, 0.075, 0.045], ck: 0, line: Zb, deck: [0.17, 0.12, 0.09], sharp: 4 });
  for (let r = -4; r < 5; r++) for (let i of [1, -1]) e.box((i * n) / 2 - 0.2, (i * n) / 2 + 0.2, 0.7, 1.8, r * t * 0.1 - 0.6, r * t * 0.1 + 0.6, Zb);
  if (
    (e
      .strake(t, n, 5, 4, 1.9, 0.16, [0.05, 0.03, 0.025], 4)
      .tyres(n / 2 + 0.3, t * 0.9, 1, 12, 0.7)
      .bollards(n / 2 - 1, 2.3, [-t * 0.42, -t * 0.15, t * 0.15, t * 0.42])
      .coil(n / 2 - 2, 2.3, t * 0.45)
      .coil(-n / 2 + 2, 2.3, -t * 0.46)
      .winch(3, 2.3, t * 0.44)
      .winch(-3, 2.3, t * 0.44)
      .rail(-t / 2 + 0.4, t / 2 - 0.4, n - 0.6, 5, 4, 2.3, 1, 4, [0.5, 0.42, 0.1])
      .crowd(4, -n * 0.4, n * 0.4, 2.3, t * 0.4, t * 0.44, 5),
    r === `sand`)
  ) {
    let r = (e, t, n) => new THREE.Vector3(e, t, n),
      i = n * 0.4,
      a = t * 0.33;
    for (let [t, n] of [
      [r(i, 2.3, a), r(i, 2.3, -a)],
      [r(i, 2.3, -a), r(-i, 2.3, -a)],
      [r(-i, 2.3, -a), r(-i, 2.3, a)],
      [r(-i, 2.3, a), r(i, 2.3, a)],
    ])
      e.quad(t, n, r(0, 5.6, Math.sign(n.z + t.z) * a * 0.7), r(0, 5.6, Math.sign(t.z + n.z) * a * 0.7 || -a * 0.7), [0.36, 0.27, 0.16]);
    e.box(-i, i, 2.3, 3.2, -a, a, [0.2, 0.1, 0.07], 0, [0.36, 0.27, 0.16]);
  } else {
    let i = r === `derrick` ? 1 : 2;
    e.box(-n * 0.36, n * 0.36, 2.3, 2.3 + 2.6 * i, -t * 0.18, t * 0.38, G, 5, G, 5);
  }
  if (r === `derrick`) {
    let n = [0.42, 0.3, 0.03];
    e.box(-5, 5, 2.3, 5.4, -t * 0.44, -t * 0.3, G, 2, Xb).box(-3.6, 3.6, 5.4, 8.2, -t * 0.42, -t * 0.33, G, 2, Xb);
    for (let r of [1, -1]) e.beam([r * 5.2, 2.3, -t * 0.24], [r * 0.7, 27, -t * 0.22], 0.36, n, 12).beam([r * 1.1, 3.2, -t * 0.2], [r * 0.6, 24, t * 0.26], 0.34, n, 12);
    e.beam([0, 27, -t * 0.22], [0, 24, t * 0.26], 0.07, Zb)
      .beam([0, 27, -t * 0.22], [0, 5, -t * 0.42], 0.07, Zb)
      .beam([0, 24, t * 0.26], [0, 9, t * 0.26], 0.05, Zb)
      .box(-0.8, 0.8, 7.4, 9.2, t * 0.26 - 0.8, t * 0.26 + 0.8, Zb)
      .lamp(0, 27.5, -t * 0.22, 0.3, [1, 0.2, 0.1])
      .lamp(3, 9, -t * 0.33, 0.3, t8)
      .lamp(-3, 9, -t * 0.33, 0.3, t8);
  } else e.box(-3, 3, 2.3, 5, -t * 0.42, -t * 0.33, G, 2, Xb).lamp(0, 6, -t * 0.36, 0.22, t8);
  if (i) for (let t = a + 2; t < e.P.length; t += 3) e.P[t] += i;
  return e;
}
const SHIPS = {
  star() {
    let e = new Build(),
      t = [0.012, 0.13, 0.065],
      n = e.ring(-15, 15, 6.2, 9, 9),
      r = e.ring(-16.4, 16.4, 8.2, 8, 8, 1.7),
      i = e.ring(-17, 17, 9, 7, 7, 2);
    if (
      (e.loft(n, -1.6, r, 0.15, [0.2, 0.03, 0.02]).loft(r, 0.15, i, 1.5, t).lid(i, 1.5, [0.2, 0.18, 0.15]),
      e.deck(-14.5, 14.5, 8.7, 5, 5, 1.5, 4, t, 6, [0.45, 0.44, 0.4]).deck(-15.2, 15.2, 9, 5.4, 5.4, 3.95, 4.15, G, 0, [0.3, 0.27, 0.22]),
      e.deck(-13, 13, 8.4, 4.5, 4.5, 4.15, 6.5, G, 6, G).deck(-14.4, 14.4, 9, 5, 5, 6.45, 6.75, G, 0, [0.5, 0.52, 0.5]),
      e
        .strake(34, 9, 7, 7, 1.35, 0.14, [0.35, 0.28, 0.08], 2)
        .rail(-13.9, 13.9, 8.2, 4.6, 4.6, 6.75, 0.8)
        .tyres(4.62, 24, 0.9, 7, 0.45)
        .bollards(3, 1.5, [-15.4, 15.4])
        .radar(0, 9.3, 8.6, 1.6)
        .raft(2.6, 6.75, 3.4)
        .raft(-2.6, 6.75, 3.4)
        .raft(2.6, 6.75, -3.4)
        .raft(-2.6, 6.75, -3.4)
        .coil(1.2, 1.5, 15.4)
        .coil(-1.2, 1.5, -15.4)
        .flag(0, 6.75, -13.6, [0.55, 0.02, 0.02])
        .crowd(14, -3.2, 3.2, 1.55, -12.5, -8, 1)
        .crowd(12, -3.2, 3.2, 1.55, 8, 12.5, 4),
      Jb)
    )
      for (let t of [-3.4, -1.8, 1.8, 3.4]) e.box(-0.45, 0.45, 6.75, 7.35, t - 0.3, t + 0.3, [0.5, 0.5, 0.48]).pole(1.6, 6.75, 7.6, t, 0.16, [0.6, 0.6, 0.58]);
    for (let n of [1, -1]) {
      if (Jb) for (let t of [-9, -3, 3, 9]) e.ringof(n * 4.62, 5, t, 0.32, 0.09, Qb);
      e.box(-1.9, 1.9, 6.75, 9.1, n * 8.6 - 1.5, n * 8.6 + 1.5, G, 2, t)
        .box(-2.2, 2.2, 9.1, 9.3, n * 8.6 - 1.8, n * 8.6 + 1.8, t)
        .lamp(0, 9.7, n * 8.6, 0.16, t8)
        .lamp(0, 5.9, n * 13.6, 0.18, e8);
      for (let t of [-9, -3, 3, 9]) e.buoy(n * 4.55, 5, t);
      e.chain([n * 4.3, 6.3, -12], [n * 4.3, 6.3, 12], 14, 0, e8, 3, 0.09);
    }
    return (
      e.pole(0, 6.75, 11.4, 0, 1, G).pole(0, 9.6, 10.6, 0, 1.04, t).pole(0, 11.3, 11.7, 0, 1.05, Zb).pole(0, 6.75, 13.8, 4, 0.08, G).lamp(0, 13.9, 4, 0.18, t8),
      e.sign(`star`, 0, 7, 1.68, 2.4, 4.42),
      e
    );
  },
  ferry() {
    let e = new Build();
    if (
      (e.hull(64, 13.5, 3.6, { f: 20, line: [0.5, 0.12, 0.02] }),
      e
        .deck(-30, 22, 13, 9, 2, 3.6, 6.4, G, 2, Xb)
        .deck(-29, 19, 12.4, 8, 2, 6.4, 9.1, G, 2, Xb)
        .deck(-27, -4, 11.6, 0, 2, 9.1, 11.4, G, 6, G)
        .deck(-4, 14, 11, 7, 0, 9.1, 11.7, G, 2, G),
      e
        .strake(64, 13.5, 18, 4, 3, 0.2, [0.4, 0.4, 0.38])
        .rail(-31, 28, 12.8, 14, 3, 3.6)
        .rail(-28.6, 18, 11.8, 8, 2, 9.1)
        .rail(-26.6, -4.4, 11.2, 0, 2, 11.4)
        .bollards(5, 3.6, [-29, 24])
        .winch(0, 3.6, 25)
        .coil(3, 3.6, 24)
        .tyres(6.95, 44, 1.6, 10)
        .radar(0, 11.7, 7, 2.6)
        .ports(64, 13.2, 18, 4, 2.2, -24, 10, 2.6)
        .flag(0, 9.1, -28.6, [0.55, 0.02, 0.02], 2)
        .crowd(26, -5, 5, 9.1, -26.5, -5, 7),
      Jb)
    ) {
      for (let t = 0; t < 7; t++) e.box(-3.6 + (t % 2) * 6.4, -2.8 + (t % 2) * 6.4, 11.4, 12.2, -25 + t * 2.6, -23.6 + t * 2.6, [0.6, 0.6, 0.58]);
      for (let t = 0; t < 9; t++) e.box(-2.44, 2.44, 12.2 + t * 0.28, 12.32 + t * 0.28, -9.04, -4.96, [0.1, 0.03, 0.01]);
    }
    e.box(-2.4, 2.4, 11.7, 15, -9, -5, Qb, 0, Zb).pole(0, 11.7, 17, 5, 0.12, G).lamp(0, 17.1, 5, 0.25, t8);
    for (let t of [1, -1]) {
      e.chain([t * 6.3, 9.2, -28], [t * 6, 9.2, 10], 20, 0, e8, 3, 0.1);
      for (let n = 0; n < 6; n++) e.box(t * 6.4 - 0.7, t * 6.4 + 0.7, 9.6, 10.8, -24 + n * 3.4, -21.6 + n * 3.4, Qb);
    }
    return (e.sign(`rib`, -6, 44, 0.8, 3.4, null, null, !0).sign(`spirit`, 2, 9, 3.68, 4.38, 6.57).sign(`marks`, -28, 1.6, 0.3, 2.4), e);
  },
  cat() {
    let e = new Build(),
      t = [1, 1, 1];
    for (let t of [1, -1]) {
      let n = e.P.length;
      e.hull(45, 3.2, 2.6, { d: 1.4, f: 18, b: 0.5, rake: 3, line: Zb });
      for (let r = n; r < e.P.length; r += 3) e.P[r] += t * 4.2;
    }
    if (
      (e
        .deck(-22, 17, 11.8, 12, 0.5, 2.4, 3.4, t, 1, Xb, 2.4)
        .deck(-21, 15.5, 11.4, 12, 0.5, 3.4, 5.9, G, 2, G, 2.4)
        .deck(-15, 10, 9.6, 10, 1, 5.9, 8, G, 2, G, 2.2)
        .deck(1, 7.5, 5, 4, 1, 8, 10, G, 2, t, 2),
      e
        .rail(-21.6, -15.4, 10.4, 0, 0.5, 5.9)
        .rail(-22, 15, 11.6, 11, 0.5, 3.4, 0.6, 2.4)
        .radar(0, 10, 3, 2.2)
        .raft(4, 5.9, -12)
        .raft(-4, 5.9, -12)
        .raft(4, 5.9, -10)
        .raft(-4, 5.9, -10)
        .bollards(4.6, 3.4, [13, -21])
        .flag(0, 5.9, -21, [0.55, 0.02, 0.02])
        .crowd(6, -4, 4, 5.9, -21, -16, 9)
        .door(5.72, 3.45, -8)
        .door(-5.72, 3.45, -8),
      Jb)
    )
      for (let t of [1, -1]) e.beam([t * 5.75, 3.6, -20], [t * 5.75, 3.6, 4], 0.07, Xb).box(t * 4.2 - 0.9, t * 4.2 + 0.9, -0.2, 0.7, -23.2, -22.3, Zb);
    return (
      e
        .pole(0, 9.6, 14, 1, 0.1, G)
        .lamp(0, 14, 1, 0.22, t8)
        .box(-4.6, -3, 6, 8.6, -19, -15, t, 1, Zb)
        .box(3, 4.6, 6, 8.6, -19, -15, t, 1, Zb)
        .lamp(5.2, 7, 6, 0.15, [0.1, 1, 0.3])
        .lamp(-5.2, 7, 6, 0.15, [1, 0.1, 0.1]),
      e.sign(`heron`, -4, 13, 2.5, 3.35, 5.98, 5.98).sign(`rib2`, -6, 26, 0.7, 2.5, 5.8, 5.9, !0),
      e
    );
  },
  cat2() {
    return SHIPS.cat();
  },
  cruise() {
    let e = new Build(),
      t = [0.012, 0.03, 0.1];
    e.hull(298, 37, 15, { d: 3, f: 78, b: 9, rake: 12, col: G, ck: 19, line: t, deck: [0.34, 0.25, 0.16], dk: 8, sharp: 1.9 });
    let n = e.ring(-149, 149, 37.1, 72, 9, 2.15);
    e.loft(n, 14.2, n, 14.9, t);
    for (let t of [1, -1]) {
      for (let n = 0; n < 14; n++) {
        let r = -88 + n * 13.4,
          i = e.P.length;
        (e
          .deck(r - 5.2, r + 5.2, 3.4, 2.6, 2.2, 15.7, 16.5, Qb, 0, Qb, 1.8)
          .deck(r - 5.2, r + 5.2, 3.5, 2.6, 2.2, 16.5, 17.2, Qb, 0, Qb, 1.8)
          .deck(r - 5, r + 5, 3.3, 2.6, 2.2, 17.2, 17.45, [0.74, 0.74, 0.72], 0, Qb, 1.8)
          .deck(r - 4.6, r + 4.4, 3, 2.6, 2, 17.45, 18.7, [0.74, 0.4, 0.1], 2, Qb, 1.9)
          .deck(r - 3.6, r + 3, 2.3, 2.2, 1.6, 18.7, 19.15, Qb, 0, Qb, 1.9),
          Jb && e.pole(0, 19.1, 20.1, r - 2.4, 0.05, G).box(-0.5, 0.5, 18.7, 19.7, r + 1.4, r + 2.6, Qb, 2, Qb),
          e.shift(i, t * 18.7));
      }
      e.chain([t * 18.6, 9.2, -140], [t * 18.6, 9.2, 80], 60, 0, e8, 3, 0.3);
    }
    (e.deck(-130, 98, 32, 22, 4, 15, 20.6, G, 2, G, 2.4),
      e
        .deck(-128, 94, 36, 20, 6, 20.6, 29.6, G, 4, G, 2.4)
        .deck(-124, 88, 36, 20, 6, 29.6, 38.6, G, 4, G, 2.4)
        .deck(-116, 84, 35, 18, 6, 38.6, 44.6, G, 4, [0.34, 0.25, 0.16], 2.4, 8)
        .deck(72, 88, 38, 6, 0, 32, 35, G, 2, G, 3),
      e.deck(-104, -34, 31, 0, 5, 44.6, 48, G, 2, [0.34, 0.25, 0.16], 2, 8).deck(34, 74, 31, 16, 0, 44.6, 48.4, G, 2, G, 2.4));
    for (let [t, n] of [
      [4, 22],
      [-20, 14],
    ])
      e.box(-6, 6, 44.6, 45.6, t - n / 2, t + n / 2, G, 0, [0.03, 0.42, 0.52], 3);
    e.deck(-86, -58, 13, 7, 7, 48, 62, t, 0, Zb).deck(-84.6, -60, 13.3, 6, 6, 55, 57, [0.6, 0.4, 0.06], 0).box(-13, 13, 57.5, 58.6, -90, -76, G);
    for (let t of [1, -1])
      e.pole(t * 6, 48.4, 53.2, 52, 2.2, G)
        .chain([t * 15, 49.6, 30], [t * 9, 62, -66], 40, 5, e8, 3, 0.22)
        .chain([t * 9, 62, -80], [t * 14, 46.4, -120], 18, 3, e8, 3, 0.22)
        .chain([t * 15, 49.6, 30], [0, 66, 58], 14, 1, e8, 3, 0.3)
        .chain([0, 66, 58], [t * 2, 17, 140], 34, 6, e8, 3, 0.22);
    if (
      (e.pole(0, 48.4, 66, 58, 0.5, G).lamp(0, 66.6, 58, 0.6, t8),
      e
        .rail(-103, -36, 30, 0, 5, 48)
        .rail(35, 72, 30, 15, 0, 48.4, 1.2, 2.4)
        .rail(-115, 83, 34, 17, 6, 44.65, 1.3, 2.4)
        .rail(-129, 97, 31.4, 21, 4, 15, 1.2, 2.4)
        .rail(100, 146, 30, 44, 0, 15, 1.2, 1.9)
        .winch(3, 15, 118)
        .winch(-3, 15, 118)
        .bollards(8, 15, [104, 112])
        .radar(0, 48.4, 66, 7)
        .ports(298, 36.6, 78, 9, 11.5, -128, 62, 5)
        .ports(298, 36.4, 78, 9, 8.2, -128, 62, 5),
      Jb)
    ) {
      for (let t = 0; t < 70; t++) {
        let n = t % 2 ? 1 : -1,
          r = -30 + Math.floor(t / 2) * 1.7;
        if (
          (e
            .box(n * 9.5 - 0.35, n * 9.5 + 0.35, 44.9, 45.05, r - 0.9, r + 0.7, [0.05, 0.22, 0.42])
            .box(n * 9.5 - 0.35, n * 9.5 + 0.35, 45, 45.6, r - 0.95, r - 0.85, [0.05, 0.22, 0.42]),
          t % 7 == 3)
        ) {
          e.pole(n * 10.6, 44.6, 47, r, 0.05, G);
          for (let t = 0; t < 6; t++) {
            let i = (t / 6) * 6.283,
              a = ((t + 1) / 6) * 6.283,
              o = n * 10.6;
            e.quad(
              new THREE.Vector3(o, 47.3, r),
              new THREE.Vector3(o + Math.cos(a) * 1.3, 46.8, r + Math.sin(a) * 1.3),
              new THREE.Vector3(o + Math.cos(i) * 1.3, 46.8, r + Math.sin(i) * 1.3),
              new THREE.Vector3(o, 47.3, r),
              t % 2 ? [0.6, 0.6, 0.58] : [0.55, 0.06, 0.04],
            );
          }
        }
      }
      e.crowd(70, -13, 13, 44.62, -32, 32, 11);
      for (let t of [1, -1])
        for (let n = 0; n < 14; n++) {
          let r = -88 + n * 13.4;
          for (let n of [-3.6, 3.6]) e.beam([t * 17, 20.4, r + n], [t * 19.6, 20.6, r + n], 0.16, G).beam([t * 19.4, 20.6, r + n], [t * 19.4, 19, r + n], 0.05, Zb);
        }
      for (let t = 0; t < 12; t++)
        e.box(-3 + (t % 3) * 3 - 0.8, -3 + (t % 3) * 3 + 0.8, 48, 49.4, -100 + Math.floor(t / 3) * 4, -97.6 + Math.floor(t / 3) * 4, [0.6, 0.6, 0.58]);
    }
    let r = null;
    for (let t = 0; t <= 46; t++) {
      let n = t * 0.42,
        i = 5.5 + 1.4 * Math.sin(t * 0.3),
        a = [Math.cos(n) * i + 4, 59.5 - t * 0.3, -46 + Math.sin(n) * i];
      (r && e.beam(r, a, 0.7, [0.65, 0.42, 0.03]), (r = a));
    }
    e.sign(`pearl`, 84, 52, 9.6, 13.4)
      .sign(`rib`, -34, 170, 3.2, 12.4, null, null, !0)
      .sign(`thr`, 112, 5.2, 2, 4.6)
      .sign(`marks`, 128, 2.4, 0.4, 3.6)
      .sign(`marks`, -138, 2.4, 0.4, 3.6)
      .sign(`badge`, -72, 9, 55.5, 61.5, 6.75, 6.75);
    for (let [t, n, r, i] of [
      [-8, 48.6, 60, 2.6],
      [8, 48.6, 60, 2.6],
      [0, 48.6, 44, 1.8],
      [-9, 48.4, -98, 2.2],
      [9, 48.4, -98, 2.2],
    ])
      e.pole(t, n - 0.4, n + 0.8, r, i * 0.5, G).dome(t, n + 0.6, r, i);
    for (let t of [1, -1])
      if ((e.box(t * 19 - 2.6, t * 19 + 2.6, 34.6, 37.4, 78, 84, G, 2, G).box(t * 17.9 - 0.5, t * 17.9 + 0.9, 15, 46.5, -3.4, 3.4, [0.5, 0.52, 0.54], 2, G), Jb)) {
        e.box(t * 14.6 - 0.5, t * 14.6 + 0.5, 8.2, 11.6, 126, 127.2, Zb).beam([t * 14.9, 8.4, 125.2], [t * 14.9, 8.4, 128], 0.3, Zb);
        for (let n = 0; n < 24; n++) {
          let r = -100 + n * 7.6;
          e.lamp(t * 18.7, 14.7, r, 0.22, e8);
        }
      }
    if (
      (e
        .box(-9, 9, 48.2, 57.2, 33.2, 34, Zb, 0, Zb)
        .quad(
          new THREE.Vector3(8.6, 48.6, 33.15),
          new THREE.Vector3(-8.6, 48.6, 33.15),
          new THREE.Vector3(-8.6, 56.8, 33.15),
          new THREE.Vector3(8.6, 56.8, 33.15),
          [1, 1, 1],
          20,
          [
            [17.2, 0],
            [0, 0],
            [0, 8.2],
            [17.2, 8.2],
          ],
        ),
      Jb)
    ) {
      e.P.length;
      for (let t = 0; t < 5; t++) e.box(-13 + t * 6.5 - 2.4, -13 + t * 6.5 + 2.4, 44.65, 47.4, -31.5, -29.5, [0.56, 0.36, 0.16], 2, [0.1, 0.3, 0.34]);
      for (let t = 0; t < 9; t++)
        for (let n of [1, -1]) {
          let r = -28 + t * 7;
          e.pole(n * 14.2, 44.65, 46, r, 0.5, [0.4, 0.38, 0.35]).dome(n * 14.2, 45.6, r, 0.95, [0.03, 0.1, 0.03]);
        }
    }
    return e;
  },
  junk() {
    let e = new Build(),
      t = (e, t, n) => new THREE.Vector3(e, t, n),
      n = [0.33, 0.017, 0.012],
      r = [0.62, 0.36, 0.05],
      i = [0.215, 0.105, 0.048],
      a = [0.135, 0.062, 0.03],
      o = [0.33, 0.2, 0.1],
      s = [0.42, 0.28, 0.12],
      c = Jb,
      l = c ? 26 : 12,
      u = (e) => 4 + 5.2 * Math.max(0, (0.34 - e) / 0.34) ** 1.5 + 2.8 * Math.max(0, (e - 0.58) / 0.42) ** 1.7,
      d = (e) => 6.1 * (e < 0.45 ? 0.74 + 0.26 * Math.sin(((e / 0.45) * Math.PI) / 2) : 1 - 0.66 * ((e - 0.45) / 0.55) ** 2.3),
      f = (e, n, r = 0) => {
        let i = -1.7 + n * (u(e) + 1.7),
          a = n < 0.3 ? 0.42 + 0.42 * Math.sin(((n / 0.3) * Math.PI) / 2) : 0.84 + 0.16 * ((n - 0.3) / 0.7) ** 0.8;
        return t(d(e) * a + r, i, -20.5 + 40 * e + Math.max(0, i) * (e > 0.6 ? (0.34 * (e - 0.6)) / 0.4 : e < 0.2 ? (-0.3 * (0.2 - e)) / 0.2 : 0));
      },
      p = (e, n) => t(e.x * n, e.y, e.z),
      m = [0, 0.16, 0.3, 0.42, 0.56, 0.7, 0.83, 0.86, 1];
    for (let t = 0; t < l; t++)
      for (let o = 0; o < m.length - 1; o++)
        for (let s of [1, -1]) {
          let c = t / l,
            u = (t + 1) / l,
            d = m[o],
            h = m[o + 1],
            g = o < 2 ? [0.05, 0.1, 0.075] : o === 6 ? r : o === 7 ? n : o === 2 ? a : i,
            _ = o === 6 ? 0.1 : 0,
            v = [f(c, d, _), f(u, d, _), f(u, h, _), f(c, h, _)].map((e) => p(e, s)),
            y = [
              [c * 40, d * 9],
              [u * 40, d * 9],
              [u * 40, h * 9],
              [c * 40, h * 9],
            ],
            b = o < 2 || o === 6 ? 0 : 15;
          s > 0 ? e.quad(v[1], v[0], v[3], v[2], g, b, [y[1], y[0], y[3], y[2]]) : e.quad(v[0], v[1], v[2], v[3], g, b, y);
        }
    for (let [t, i] of [
      [0, 1],
      [1, 0],
    ])
      for (let o = 0; o < m.length - 1; o++) {
        let s = f(t, m[o]),
          c = f(t, m[o + 1]),
          l = o < 2 ? [0.05, 0.1, 0.075] : o >= 6 ? r : t ? n : a,
          u = [p(s, 1), p(s, -1), p(c, -1), p(c, 1)],
          d = [
            [0, o],
            [2 * s.x, o],
            [2 * c.x, o + 1],
            [0, o + 1],
          ];
        i ? e.quad(u[0], u[1], u[2], u[3], l, 15, d) : e.quad(u[1], u[0], u[3], u[2], l, 15, d);
      }
    let h = (n, r, i) => {
        let a = c ? 10 : 4;
        for (let s = 0; s < a; s++) {
          let c = n + ((r - n) * s) / a,
            l = n + ((r - n) * (s + 1)) / a,
            u = (e) => d(e) * 0.97;
          e.quad(t(-u(c), i, -20.5 + 40 * c), t(u(c), i, -20.5 + 40 * c), t(u(l), i, -20.5 + 40 * l), t(-u(l), i, -20.5 + 40 * l), o, 8);
        }
      },
      g = (n, r, a) => {
        let o = d(n) * 0.97,
          s = -20.5 + 40 * n;
        e.quad(t(o, r, s), t(-o, r, s), t(-o, a, s), t(o, a, s), i, 15, [
          [0, 0],
          [2 * o, 0],
          [2 * o, 4],
          [0, 4],
        ]);
      };
    if ((h(0, 0.17, 7.6), h(0.17, 0.31, 5.4), h(0.31, 0.74, 3.1), h(0.74, 1, 4.4), g(0.17, 5.4, 7.6), g(0.31, 3.1, 5.4), g(0.74, 3.1, 4.4), c))
      for (let t of [1, -1]) {
        for (let r = 0; r < 40; r++) {
          let i = f((r + 0.5) / 40, 1);
          e.box(t * i.x - 0.07, t * i.x + 0.07, i.y, i.y + 0.55, i.z - 0.07, i.z + 0.07, n);
        }
        for (let n = 0; n < 26; n++) {
          let r = f(n / 26, 1),
            i = f((n + 1) / 26, 1);
          e.beam([t * r.x, r.y + 0.58, r.z], [t * i.x, i.y + 0.58, i.z], 0.075, a).beam([t * r.x, r.y + 0.02, r.z], [t * i.x, i.y + 0.02, i.z], 0.12, a);
          for (let r of [0.47, 0.63]) {
            let i = f(n / 26, r, 0.05),
              o = f((n + 1) / 26, r, 0.05);
            e.beam([t * i.x, i.y, i.z], [t * o.x, o.y, o.z], 0.085, a);
          }
        }
        e.tyres(6.15, 18, 1.2, 4, 0.5);
      }
    for (let r of [1, -1]) {
      let i = f(0.9, 0.66, 0.06),
        a = f(0.955, 0.66, 0.06),
        o = a.z - i.z,
        s = a.x - i.x,
        l = (n, a, c, l = 0) => {
          for (let u = 0; u < 14; u++) {
            let d = [0, u, u + 1].map((e, a) => {
              let l = (e / 14) * 6.2832,
                u = a ? Math.cos(l) * n : 0,
                d = a ? Math.sin(l) * n : 0;
              return t(r * (i.x + (s * u) / o + c), i.y + d, i.z + u);
            });
            e.quad(d[0], d[1], d[2], d[2], a, l);
          }
        };
      (l(0.72, n, 0.02),
        l(0.6, [0.75, 0.74, 0.7], 0.05),
        l(0.3, [0.01, 0.01, 0.012], 0.08),
        c &&
          e
            .beam([r * 2.9, 4.9, 18.6], [r * 3.6, 1.7, 19.2], 0.09, Zb)
            .beam([r * 3.9, 1.7, 18.6], [r * 3.2, 1.7, 19.9], 0.09, Zb)
            .beam([r * 2.4, 5.4, 17.4], [r * 2.9, 4.9, 18.6], 0.05, Zb));
    }
    e.box(-3.6, 3.6, 5.2, 7.2, -22.15, -21.299999999999997, n, 2, r);
    for (let t = 0; t <= 8; t++) e.box(-3.7 + t * 0.925 - 0.05, -3.7 + t * 0.925 + 0.05, 5.1, 7.3, -22.259999999999998, -22.139999999999997, r);
    for (let t of [5.1, 6.2, 7.3]) e.box(-3.8, 3.8, t - 0.06, t + 0.06, -22.279999999999998, -22.119999999999997, r);
    if ((e.box(-2.4, 2.4, 3.2, 4.2, -21.5, -20.4, r), e.box(-0.22, 0.22, -1.4, 5.2, -22.2, -20.5, a), c))
      for (let t = 0; t < 15; t++) {
        let i = (t - 7) / 7;
        e.box(i * 4.2 - 0.24, i * 4.2 + 0.24, 9.2, 9.9 + 1.1 * (1 - i * i), -22.02, -21.799999999999997, t % 2 ? n : r);
      }
    let _ = (n, i, a, o, s = [1, 0.1, 0.025], l = 17) => {
      let u = c ? 9 : 5,
        d = c ? 6 : 3;
      for (let r = 0; r < u; r++)
        for (let c = 0; c < d; c++) {
          let f = (e, r) => {
            let s = (e / u) * 6.2832,
              c = (r / d - 0.5) * Math.PI * 0.86;
            return t(n + Math.cos(s) * Math.cos(c) * o, i + Math.sin(c) * o * 0.86, a + Math.sin(s) * Math.cos(c) * o);
          };
          e.quad(f(r + 1, c), f(r, c), f(r, c + 1), f(r + 1, c + 1), r % 3 ? s : s.map((e) => e * 0.6), l);
        }
      (e
        .box(n - o * 0.35, n + o * 0.35, i + o * 0.78, i + o * 0.98, a - o * 0.35, a + o * 0.35, r)
        .box(n - o * 0.3, n + o * 0.3, i - o * 0.98, i - o * 0.78, a - o * 0.3, a + o * 0.3, r),
        c && e.box(n - 0.03, n + 0.03, i - o * 1.9, i - o * 0.98, a - 0.03, a + 0.03, r));
    };
    for (let t of [-3.2, 0, 3.2]) (e.beam([t, 8.8, -21.4], [t, 10.7 + (t ? 0 : 0.7), -22.6], 0.07, Zb), _(t, 10.2 + (t ? 0 : 0.7), -22.9, t ? 0.52 : 0.68));
    let v = (o, s, l, u, d, f = 0.9) => {
      e.box(-l, l, u, d, o, s, i, 2, a);
      for (let r of [1, -1]) {
        if (c) for (let t = o; t <= s + 0.01; t += (s - o) / Math.max(2, Math.round((s - o) / 1.9))) e.box(r * l - 0.09, r * l + 0.09, u, d, t - 0.09, t + 0.09, n);
        let i = c ? 5 : 2;
        for (let n = 0; n < i; n++) {
          let a = (e) => e / i,
            c = (e, n) => t(r * (0.12 + (l + f) * a(e)), d + 1.45 * (1 - a(e)) ** 1.7 + 0.32 * a(e) ** 6 * (Math.abs(n - (o + s) / 2) > (s - o) / 2 ? 1.6 : 1), n),
            u = [o - f, o, s, s + f];
          for (let t = 0; t < 3; t++) {
            let i = [c(n, u[t]), c(n + 1, u[t]), c(n + 1, u[t + 1]), c(n, u[t + 1])];
            r > 0
              ? e.quad(i[3], i[2], i[1], i[0], [0.035, 0.13, 0.085], 16, [
                  [u[t + 1], n * 0.6],
                  [u[t + 1], n * 0.6 + 0.6],
                  [u[t], n * 0.6 + 0.6],
                  [u[t], n * 0.6],
                ])
              : e.quad(i[0], i[1], i[2], i[3], [0.035, 0.13, 0.085], 16, [
                  [u[t], n * 0.6],
                  [u[t], n * 0.6 + 0.6],
                  [u[t + 1], n * 0.6 + 0.6],
                  [u[t + 1], n * 0.6],
                ]);
          }
        }
        if (c) for (let e of [o - f, s + f]) _(r * (l + f * 0.7), d - 0.15, e, 0.24);
      }
      e.box(-0.16, 0.16, d + 1.36, d + 1.62, o - f, s + f, r);
      for (let t of [o - f, s + f]) e.box(-0.1, 0.1, d + 1.5, d + 2.2, t - 0.25, t + 0.25, r);
    };
    (v(-19.2, -14.8, 2.9, 7.6, 9.9), v(-12, -8.6, 3, 5.4, 7.6, 0.7), v(-3.4, 1.4, 2.7, 3.1, 5.2, 0.8));
    for (let [i, a, o, l, f, p] of [
      [4, 34, 18.5, 0.45, 7, 0.36],
      [14.6, 25.5, 12.5, -0.35, 7.4, 0.27],
      [-13.2, 27, 10.5, -0.35, 12.2, 0.24],
    ]) {
      let m = c ? 4 : 1,
        h = c ? 8 : 3;
      for (let n = 0; n < (c ? 8 : 5); n++) {
        let r = (-n / (c ? 8 : 5)) * 6.2832,
          o = (-(n + 1) / (c ? 8 : 5)) * 6.2832,
          s = (e, n, r) => t(Math.cos(e) * r, n, i + Math.sin(e) * r - (n - 3) * 0.02);
        e.quad(s(r, 3, p), s(o, 3, p), s(o, a + 2.4, p * 0.45), s(r, a + 2.4, p * 0.45), [0.26, 0.15, 0.075], 15, [
          [n * 0.3, 3],
          [n * 0.3 + 0.3, 3],
          [n * 0.3 + 0.3, a],
          [n * 0.3, a],
        ]);
      }
      let g = (e, n) => {
        let r = (e * 8) % 1,
          s = 0.06 + e * 0.62,
          c = n > 0.5 ? -0.055 * Math.sin(Math.PI * r) * (n - 0.5) * 2 : 0,
          u = o * (1 - 0.12 * e * e),
          d = -0.27 + (1 + c) * n;
        return t(
          l + (0.9 * Math.sin(Math.PI * n) + 0.28 * Math.sin(Math.PI * r) * Math.sin(Math.PI * Math.min(1, n * 1.1))) * Math.sign(l),
          f + (a - f) * e * (1 - 0.18 * n) + Math.sin(s) * u * n * 0.62,
          i - u * d * Math.cos(s * 0.55),
        );
      };
      for (let t = 0; t < 8 * m; t++)
        for (let r = 0; r < h; r++) {
          let i = t / (8 * m),
            a = (t + 1) / (8 * m),
            s = r / h,
            c = (r + 1) / h;
          e.quad(g(i + 1e-6, s), g(i + 1e-6, c), g(a - 1e-6, c), g(a - 1e-6, s), n, 7, [
            [s * o, i * 8],
            [c * o, i * 8],
            [c * o, a * 8],
            [s * o, a * 8],
          ]);
        }
      for (let t = 0; t <= 8; t++) {
        let n = Math.min(0.99999, t / 8),
          r = g(n + 1e-6, 0),
          a = g(n + 1e-6, 0.5),
          l = g(n + 1e-6, 1),
          u = t === 0 || t === 8 ? 0.15 : 0.075;
        for (let t of c ? [0.1, -0.1] : [0]) e.beam([r.x + t, r.y, r.z + 0.3], [a.x + t, a.y, a.z], u, s).beam([a.x + t, a.y, a.z], [l.x + t, l.y, l.z - 0.3], u, s);
        c &&
          (e.beam([l.x, l.y, l.z - 0.3], [l.x * 0.5, f - 1.2 + t * 0.12, i - o * 0.86 - 1.6], 0.022, [0.4, 0.33, 0.22]),
          e.ringof(0, r.y + (a.y - r.y) * 0.55, i - (r.y - 3) * 0.02, p + 0.1, 0.035, s, `y`, 0, 8, 3),
          t > 0 && t < 8 && _(l.x, l.y - 0.42, l.z - 0.35, 0.17));
      }
      if (c)
        for (let t of [1, -1]) {
          let n = d(Math.max(0.05, Math.min(0.95, (i + 20.5) / 40))),
            r = u((i + 20.5) / 40);
          for (let o of [-1.7, 0, 1.7]) e.beam([0, a - 1.5, i], [t * n, r, i + o], 0.035, Zb);
          for (let o = 1; o < 15; o++) {
            let s = o / 26,
              c = t * n * (1 - s),
              l = r + (a - 1.5 - r) * s;
            e.beam([c, l, i - 1.7 * (1 - s)], [c, l, i + 1.7 * (1 - s)], 0.018, [0.35, 0.28, 0.18]);
          }
        }
      e.box(-0.05, 0.05, a + 2.4, a + 4.2, i - 0.05, i + 0.05, r);
      for (let o = 0; o < 5; o++) {
        let s = (e, n) => t(0.35 * Math.sin(e * 1.7), a + 3.9 - n * (1 - e / 6) - e * 0.1, i - e * 0.95);
        e.quad(s(o, 0.9), s(o + 1, 0.9), s(o + 1, 0), s(o, 0), o % 2 ? r : n);
      }
      e.lamp(0, a + 4.3, i, 0.16, [1, 0.5, 0.2]);
    }
    e.chain([0, 6.8, 20.8], [0, 27.2, 14.6], 14, 0.6, e8, 9, 0.11)
      .chain([0, 27.2, 14.6], [0, 36, 4], 12, 0.5, e8, 9, 0.11)
      .chain([0, 36, 4], [0, 28.6, -13.2], 18, 1.4, e8, 9, 0.11)
      .chain([0, 28.6, -13.2], [0, 11, -22.4], 16, 0.8, e8, 9, 0.11);
    for (let e of [1, -1])
      for (let t = 0; t < 13; t++) {
        let n = f(0.06 + t * 0.072, 1);
        _(e * (n.x + 0.35), n.y - 0.55, n.z, 0.3);
      }
    if (c) {
      e.ringof(0, 8.9, -13.9, 0.62, 0.06, a, `x`, 0, 14, 4);
      for (let t = 0; t < 4; t++) {
        let n = t * 0.785;
        e.beam([0, 8.9 - Math.sin(n) * 0.85, -13.9 - Math.cos(n) * 0.85], [0, 8.9 + Math.sin(n) * 0.85, -13.9 + Math.cos(n) * 0.85], 0.03, a);
      }
      e.box(-0.2, 0.2, 7.6, 8.7, -14.1, -13.7, a);
      for (let [t, n] of [
        [-3.2, 5.6],
        [3.2, 5.6],
        [-3.2, 8.4],
        [3.2, 8.4],
        [0, 7.2],
        [-3.4, 2.6],
        [3.4, 2.6],
      ]) {
        e.pole(t, 3.1, 3.85, n, 0.07, a)
          .box(t - 0.55, t + 0.55, 3.85, 3.93, n - 0.55, n + 0.55, [0.55, 0.06, 0.03])
          .lamp(t, 4.12, n, 0.1, [1, 0.62, 0.25]);
        for (let [r, i] of [
          [0.95, 0],
          [-0.95, 0],
          [0, 0.95],
          [0, -0.95],
        ])
          e.box(t + r - 0.2, t + r + 0.2, 3.1, 3.55, n + i - 0.2, n + i + 0.2, a);
      }
      for (let t = 0; t < 5; t++) for (let n of [1, -1]) e.pole(n * (1.2 + (t % 2) * 0.9), 4.4, 5.3, 11.6 + t * 0.75, 0.32, [0.24, 0.13, 0.06]);
      e.coil(2.2, 4.4, 16.6).coil(-2.3, 4.4, 16.2).coil(3.6, 5.4, -7.6).winch(0, 4.4, 17.2).flag(0, 9.2, -21.2, [0.55, 0.02, 0.02], 2.2);
    }
    return (
      e.crowd(26, -4.2, 4.2, 3.1, 2.4, 9.2, 3).crowd(7, -3.6, 3.6, 7.6, -20.2, -13.6, 8).crowd(6, -3.6, 3.6, 5.4, -8.2, -7.2, 5).crowd(5, -2.8, 2.8, 4.4, 11, 16.4, 9),
      e
    );
  },
  sampan() {
    let e = new Build();
    e.hull(8.6, 2.7, 0.75, { d: 0.35, f: 3.4, b: 1, rake: 1.2, col: [1, 1, 1], ck: 1, line: [0.3, 0.04, 0.02], deck: [0.26, 0.17, 0.09], dk: 8 });
    let t = (e, t) => new THREE.Vector3(Math.cos(e) * 1.2, 0.8 + Math.sin(e) * 1.55, t);
    for (let n = 0; n < 6; n++) {
      let r = (n / 6) * Math.PI,
        i = ((n + 1) / 6) * Math.PI;
      e.quad(t(r, 1.2), t(r, -2.4), t(i, -2.4), t(i, 1.2), [0.03, 0.17, 0.12], 7, [
        [0, n],
        [3.6, n],
        [3.6, n + 1],
        [0, n + 1],
      ]);
    }
    return e.person(0, 0.75, -3.1, n8[0]).person(0.3, 0.75, 1.9, n8[2]).lamp(0, 1.9, 1, 0.13, e8).box(-0.35, 0.35, 0.4, 1.5, -4.5, -3.9, Zb);
  },
  tug: () => r8(new Build()),
  tugbarge() {
    let e = r8(new Build(), 34);
    return (i8(e, 52, 17, `sand`, -38), e.beam([0.6, 3, 26], [4, 2.6, -12], 0.07, Zb).beam([-0.6, 3, 26], [-4, 2.6, -12], 0.07, Zb), e);
  },
  derrick: () => i8(new Build(), 50, 18, `derrick`),
  lighter: () => i8(new Build(), 46, 16, `box`),
  cargo() {
    let e = new Build();
    (e.hull(118, 19.5, 7, { d: 4, f: 26, b: 6, rake: 6, line: [0.24, 0.03, 0.02], deck: [0.18, 0.07, 0.05] }), e.deck(52, 58, 7, 6, 0, 7, 8.4, [1, 1, 1], 1, Xb));
    for (let t = 0; t < 6; t++) {
      let n = -26 + t * 13.1,
        r = [3, 4, 3, 4, 3, 2][t],
        i = 7.32 + (t < 5 ? 2.44 : 0);
      e.box(-i + 0.02, i - 0.02, 7.8, 7.8 + r * 2.6, n, n + 12.2, G, 5, G, 5);
    }
    if (
      (e
        .strake(118, 19.5, 26, 6, 6.2, 0.2, Zb)
        .rail(-58, 54, 18.8, 22, 6, 7)
        .winch(4, 7, 48)
        .winch(-4, 7, 48)
        .winch(4, 7, -55)
        .winch(-4, 7, -55)
        .bollards(7.5, 7, [46, -56, 40])
        .radar(0, 23.8, -39, 5)
        .raft(8.4, 10, -46)
        .raft(-8.4, 10, -46)
        .ports(118, 19, 26, 6, 5.2, -50, -36, 2.4)
        .coil(5, 7, 44)
        .rail(-51.6, -34.4, 16.8, 0, 0, 10)
        .crowd(5, -8, 8, 7, 41, 46, 2),
      Jb)
    ) {
      for (let t = 0; t < 7; t++)
        for (let n of [1, -1])
          e.box(n * 9.4 - 0.25, n * 9.4 + 0.25, 7, 12.5, -27.4 + t * 13.1, -26.6 + t * 13.1, [0.45, 0.32, 0.05]).beam(
            [n * 9.4, 7.2, -26 + t * 13.1],
            [n * 9.4, 12, -20 + t * 13.1],
            0.05,
            Xb,
          );
      for (let t of [1, -1])
        e.beam([t * 8.8, 13, -51], [t * 11, 14.4, -51], 0.18, G)
          .beam([t * 8.8, 13, -44], [t * 11, 14.4, -44], 0.18, G)
          .box(t * 10.4 - 1.1, t * 10.4 + 1.1, 11.2, 13.4, -51.4, -43.6, Qb, 2, Qb);
    }
    e.box(-8.6, 8.6, 7, 10, -52, -34, G, 2, Xb);
    for (let t = 0; t < 4; t++) e.box(-7 + t * 0.4, 7 - t * 0.4, 10 + t * 2.8, 12.8 + t * 2.8, -48, -37 - t * 0.4, G, 2, G);
    return (
      e
        .box(-9.8, 9.8, 21.2, 23.8, -44, -38, G, 2, G)
        .box(-2.2, 2.2, 12, 24, -53, -48.5, [1, 1, 1], 1, Zb)
        .pole(0, 23.8, 30, -41, 0.25, G)
        .lamp(0, 30, -41, 0.35, t8)
        .pole(0, 8, 18, 54, 0.2, G)
        .lamp(0, 18, 54, 0.35, t8)
        .lamp(-9.7, 22, -40, 0.3, [1, 0.1, 0.1])
        .lamp(9.7, 22, -40, 0.3, [0.1, 1, 0.3]),
      e.sign(`lark`, 0, 62, 1.6, 6.2).sign(`marks`, -50, 2.2, 0.4, 3.2),
      e
    );
  },
  yacht() {
    let e = new Build();
    e.hull(23, 5.8, 2.2, { f: 11, rake: 2.6, col: G, ck: 0, line: [0.02, 0.04, 0.1], deck: [0.34, 0.24, 0.15], dk: 8 })
      .deck(-9, 5.5, 5, 6, 0.6, 2.2, 4.3, G, 2, G, 1.8)
      .deck(-7.5, 1.6, 4.3, 3.6, 0.6, 4.3, 4.9, G, 0, [0.34, 0.24, 0.15], 2, 8)
      .deck(-5.6, 0.6, 3.8, 2.4, 0.4, 4.9, 6, G, 2, G)
      .deck(-7.6, 0.2, 4.2, 1.5, 0.4, 6.7, 6.9, G, 0);
    for (let t of [1, -1]) e.beam([t * 1.9, 4.9, -7], [t * 1.9, 6.8, -5.8], 0.09, G).chain([t * 2.6, 2.6, -10], [t * 2.3, 2.6, 5], 7, 0, t8, 3, 0.07);
    return (
      e
        .rail(-10.8, 9.4, 5.3, 9, 0.6, 2.2, 0.85, 1.7, [0.75, 0.75, 0.75])
        .rail(-7.4, -5.6, 4, 0, 0.4, 4.9, 0.8)
        .strake(23, 5.8, 11, 1.4, 1.9, 0.08, [0.3, 0.18, 0.08])
        .ports(23, 5.7, 11, 1.4, 1.35, -7, 3, 1.7)
        .radar(0, 6.9, -3, 1.2)
        .bollards(2.2, 2.2, [8, -10.2]),
      Jb &&
        e
          .box(-1.9, 1.9, 2.2, 2.65, -9.2, -8.4, [0.62, 0.6, 0.55])
          .box(-1.9, 1.9, 2.65, 3.1, -9.3, -9.1, [0.62, 0.6, 0.55])
          .box(-0.7, 0.7, 2.7, 2.78, -10.4, -9.6, $b)
          .box(-0.05, 0.05, 2.2, 2.7, -10.05, -9.95, G)
          .box(-1.2, 1.2, 2.25, 2.5, 6, 8, [0.66, 0.64, 0.58])
          .box(-2.6, 2.6, 0.35, 0.5, -12.6, -11.3, $b),
      e.pole(0, 6.9, 9, -4, 0.07, G).lamp(0, 9, -4, 0.14, t8).person(0.8, 2.2, -10, n8[2]).person(-0.7, 4.9, -6.6, n8[1])
    );
  },
  sail() {
    let e = new Build();
    return (
      e.hull(11.5, 3.5, 1.1, { d: 0.6, f: 6, rake: 1, col: G, ck: 0, line: [0.02, 0.06, 0.2], deck: [0.55, 0.52, 0.46] }).deck(-2, 2.8, 2.2, 2, 0.4, 1.1, 1.7, G, 2, G),
      e
        .pole(0, 1.1, 15.5, 0.8, 0.075, [0.6, 0.62, 0.63])
        .beam([0, 2.5, 0.8], [0, 2.4, -4], 0.16, [1, 1, 1], 1)
        .beam([0, 15.4, 0.8], [0, 1.2, 5.6], 0.018, Xb)
        .beam([0, 15.4, 0.8], [0, 1.2, -5.6], 0.018, Xb),
      e
    );
  },
  launch() {
    let e = new Build();
    return (
      e
        .hull(15, 4.4, 1.5, { f: 6, rake: 1.3, line: [0.35, 0.04, 0.02], deck: [0.3, 0.29, 0.26] })
        .deck(-5, 2.6, 3.4, 1.4, 0.3, 1.5, 3.6, G, 2, G)
        .deck(-6.4, 3.4, 3.8, 1.6, 0.3, 3.6, 3.75, G, 0),
      e
        .rail(-7, 6.2, 4, 5, 0.8, 1.5, 0.75)
        .tyres(2.3, 10, 0.9, 4, 0.34)
        .strake(15, 4.4, 6, 1, 1.35, 0.08, Zb)
        .radar(0, 3.75, 1.2, 1.1)
        .bollards(1.5, 1.5, [5.4, -6.6])
        .coil(0.9, 1.5, 4.8)
        .flag(0, 1.5, -7, [0.55, 0.02, 0.02], 0.9)
        .raft(0.9, 3.75, -3),
      e.pole(0, 3.7, 6, 0, 0.05, G).lamp(0, 6, 0, 0.13, t8).person(0.5, 1.5, -5.8, n8[3]).lamp(1.5, 3.3, -5.4, 0.1, e8)
    );
  },
  party() {
    let e = new Build();
    e.hull(33, 9, 2.2, { f: 10, rake: 2, line: [0.4, 0.28, 0.04], deck: [0.3, 0.2, 0.12], dk: 8 })
      .deck(-15, 10.5, 8.4, 6, 1, 2.2, 5, G, 2, [0.3, 0.2, 0.12], 2, 8)
      .deck(-14, 5, 7.8, 5, 1, 5, 7.6, G, 6, G)
      .deck(-14.6, 5.8, 8.6, 5, 1, 7.55, 7.85, G, 0, [0.3, 0.2, 0.12])
      .deck(0, 6.4, 4.8, 3, 0.4, 7.85, 9.7, G, 2, G);
    for (let t of [1, -1])
      e.chain([t * 4.2, 7.9, -14], [t * 4.2, 7.9, 3], 22, 0, e8, 11, 0.13)
        .chain([t * 4.3, 5.1, -14.5], [t * 4.2, 5.1, 6], 26, 0, e8, 11, 0.13)
        .chain([t * 3.8, 8, -14], [0, 13, 0], 12, 0.4, e8, 11, 0.11)
        .chain([0, 13, 0], [0, 2.8, 15.6], 14, 0.6, e8, 11, 0.11);
    if (
      (e
        .rail(-15.6, 14, 8.6, 9, 1.5, 2.2)
        .rail(-14.4, 5.6, 8.4, 5, 1, 7.85)
        .strake(33, 9, 10, 2, 1.9, 0.12, [0.4, 0.28, 0.04])
        .tyres(4.65, 22, 1.1, 6, 0.42)
        .raft(3, 7.85, 4.4)
        .raft(-3, 7.85, 4.4)
        .bollards(3, 2.2, [12.4, -15])
        .radar(0, 9.7, 3.4, 1.6)
        .flag(0, 7.85, -14.2, [0.55, 0.02, 0.02]),
      Jb)
    )
      for (let t = 0; t < 8; t++) {
        let n = t % 2 ? 2.4 : -2.4,
          r = -12 + Math.floor(t / 2) * 3;
        e.pole(n, 7.85, 8.6, r, 0.05, Xb).ringof(n, 8.6, r, 0.25, 0.25, [0.6, 0.58, 0.52], `y`, 0, 10, 4);
      }
    e.pole(0, 7.8, 13, 0, 0.09, G);
    for (let t = 0; t < 14; t++) e.person(-2.6 + hash(t, 1) * 5.2, 7.85, -13 + hash(t, 2) * 11, n8[t % 5]);
    return (e.sign(`jade`, -2, 11, 0.9, 1.9), e);
  },
  police() {
    let e = new Build();
    if (
      (e
        .hull(27, 6.2, 2.4, { f: 11, rake: 2, col: [0.01, 0.025, 0.11], ck: 0, line: G, deck: Xb })
        .deck(-7, 5, 4.8, 3.6, 0.5, 2.4, 4.7, G, 2, G)
        .deck(-3, 3.6, 3.9, 2.6, 0.5, 4.7, 6.8, G, 2, G)
        .box(-0.03, 0.03, 0, 0.01, 0, 0.01, G)
        .beam([1.5, 6.8, -1], [0, 9.6, -1.4], 0.1, G)
        .beam([-1.5, 6.8, -1], [0, 9.6, -1.4], 0.1, G),
      e
        .rail(-12.6, 11, 5.6, 9, 1, 2.4, 0.95)
        .strake(27, 6.2, 11, 1.6, 2.1, 0.1, Zb)
        .tyres(3.25, 16, 1.2, 5, 0.38)
        .raft(1.7, 4.7, -4.8)
        .raft(-1.7, 4.7, -4.8)
        .bollards(2, 2.4, [9.6, -12])
        .winch(0, 2.4, 9)
        .coil(1.4, 2.4, -9.4)
        .radar(0, 6.8, 0.4, 1.7)
        .flag(0, 2.4, -13, [0.55, 0.02, 0.02])
        .crowd(4, -2, 2, 2.4, -11.5, -8, 6),
      Jb)
    )
      for (let t of [1, -1]) e.box(t * 3.12 - 0.02, t * 3.12 + 0.02, 1, 1.7, -4, 1.5, G);
    return (
      e.sign(`patrol`, -2, 12, 0.7, 1.7),
      e
        .box(-1.1, -0.3, 6.8, 7.15, 0.6, 1, [0.03, 0.16, 1], 10, [0.03, 0.16, 1], 10)
        .box(0.3, 1.1, 6.8, 7.15, 0.6, 1, [0.03, 0.16, 1], 10, [0.03, 0.16, 1], 10)
        .lamp(0, 9.8, -1.4, 0.16, t8)
    );
  },
  fire() {
    let e = new Build(),
      t = [0.44, 0.02, 0.015];
    e.hull(37, 9, 3, { f: 13, rake: 2.4, col: t, ck: 0, line: G, deck: Xb }).deck(-10, 7, 7, 4.6, 0.6, 3, 5.7, G, 2, G).deck(-5, 5, 5.6, 3.6, 0.6, 5.7, 8.2, G, 2, t);
    for (let [n, r, i] of [
      [0, 10.6, 3],
      [2, -4, 8.2],
      [-2, -4, 8.2],
    ])
      e.pole(n, i, i + 1.4, r, 0.3, t).beam([n, i + 1.3, r], [n, i + 2.2, r + 1.8], 0.16, [0.6, 0.45, 0.1]);
    return (
      e
        .rail(-17.6, 15, 8.4, 11, 2, 3)
        .rail(-9.6, 6.6, 6.6, 4, 0.6, 5.7)
        .strake(37, 9, 13, 2, 2.6, 0.13, G)
        .tyres(4.65, 24, 1.5, 7, 0.45)
        .raft(2.6, 5.7, -7)
        .raft(-2.6, 5.7, -7)
        .winch(0, 3, 13)
        .bollards(3.2, 3, [12, -16])
        .coil(2.2, 3, -13)
        .coil(-2.2, 3, -12)
        .radar(0, 8.2, 2, 2.4)
        .flag(0, 3, -17.8, [0.55, 0.02, 0.02])
        .crowd(6, -3, 3, 3, -16, -11, 8),
      e.sign(`fire`, -3, 15, 0.8, 2.1),
      e
        .box(-1.4, -0.4, 8.2, 8.6, 1.4, 1.9, [0.03, 0.16, 1], 10, [0.03, 0.16, 1], 10)
        .box(0.4, 1.4, 8.2, 8.6, 1.4, 1.9, [0.03, 0.16, 1], 10, [0.03, 0.16, 1], 10)
        .pole(0, 8.2, 12.6, -1, 0.1, G)
        .lamp(0, 12.6, -1, 0.2, t8)
    );
  },
};
const o8 = [0.42, 0.02, 0.02];
const s8 = [0.012, 0.05, 0.22];
const c8 = [0.01, 0.16, 0.17];
const l8 = [0.74, 0.74, 0.71];
const u8 = [0.02, 0.022, 0.03];
const d8 = [0.02, 0.15, 0.07];
const SPECS = {
  star: [34, 9, 8, 1, [l8]],
  ferry: [64, 13.5, 12, 1.2, [l8, l8, s8]],
  cat: [45, 12, 9, 1, [o8, c8, l8]],
  cat2: [45, 12, 9, 1, [s8, l8]],
  cruise: [298, 37, 52, 0.9, [l8]],
  junk: [46, 12.5, 26, 1.6, [l8]],
  sampan: [8.6, 2.7, 2, 0.4, [$b, [0.03, 0.13, 0.22], d8]],
  tug: [27, 9, 8, 0.6, [o8, u8, s8, [0.5, 0.2, 0.02]]],
  tugbarge: [100, 17, 8, 0.4, [o8, u8, s8]],
  derrick: [50, 18, 12, 0.35, [l8]],
  lighter: [46, 16, 6, 0.25, [l8]],
  cargo: [118, 19.5, 18, 0.5, [s8, o8, u8, d8]],
  yacht: [23, 5.8, 5, 0.7, [l8]],
  sail: [11.5, 3.5, 3, 0, [s8, d8, o8, [0.5, 0.48, 0.42]]],
  launch: [15, 4.4, 4, 0.5, [l8, s8, l8, d8]],
  party: [33, 9, 10, 1.4, [l8, o8, s8]],
  police: [27, 6.2, 7, 0.8, [l8]],
  fire: [37, 9, 9, 0.7, [l8]],
};
const p8 = 22;
function paintwork() {
  let e = document.createElement(`canvas`);
  ((e.width = 2048), (e.height = 1024));
  let t = e.getContext(`2d`);
  (t.clearRect(0, 0, 2048, 1024), (t.textBaseline = `middle`), (t.textAlign = `center`));
  let n = (e, n, r, i, a, o, s = `Georgia, "Times New Roman", serif`, c = 700) => {
    (t.save(), (t.font = `${c} ${a}px ${s}`));
    let l = t.measureText(e).width,
      u = Math.min(1.6, (i - 24) / l);
    (t.translate(n + i / 2, r), t.scale(u, 1), (t.fillStyle = o), t.fillText(e, 0, 0), t.restore());
  };
  n(`PEARL MERIDIAN`, 0, 66, 2048, 108, `#0b1c46`);
  let r = `Arial, Helvetica, sans-serif`;
  (n(`HARBOUR SPIRIT`, 0, 192, 1024, 92, `#ffffff`, r, 800),
    n(`JADE LANTERN`, 1024, 192, 1024, 92, `#f2d489`),
    n(`LARK LINE`, 0, 320, 2048, 118, `#ffffff`, r, 900),
    n(`MORNING STAR`, 0, 448, 1024, 84, `#f4ecd2`),
    n(`SWIFT HERON`, 1024, 448, 1024, 88, `#ffffff`, r, 800),
    n(`HARBOUR PATROL`, 0, 576, 1024, 86, `#0d2a66`, r, 900),
    n(`FIRE & RESCUE`, 1024, 576, 1024, 88, `#ffffff`, r, 900));
  for (let [e, n, r, i] of [
    [640, `#0c2a6b`, `#1f7fb8`, `#d9a441`],
    [768, `#0e8c86`, `#ffffff`, `#f08a24`],
  ]) {
    let a = (n, r, i, a) => {
      t.beginPath();
      for (let n = 0; n <= 2048; n += 8) {
        let o = n / 2048,
          s = e + 64 + Math.sin(o * 5.2 + r) * a * (0.35 + 0.65 * o),
          c = i * (0.18 + Math.sin(Math.PI * Math.min(1, o * 1.04)) * 0.9);
        n ? t.lineTo(n, s - c) : t.moveTo(n, s - c);
      }
      for (let n = 2048; n >= 0; n -= 8) {
        let o = n / 2048,
          s = e + 64 + Math.sin(o * 5.2 + r) * a * (0.35 + 0.65 * o),
          c = i * (0.18 + Math.sin(Math.PI * Math.min(1, o * 1.04)) * 0.9);
        t.lineTo(n, s + c);
      }
      ((t.fillStyle = n), t.fill());
    };
    (a(n, 0.2, 21, 34), a(r, 1.5, 12, 30), a(i, 0.75, 5, 36));
  }
  (t.save(), t.translate(64, 960), (t.fillStyle = `#e8c469`), t.beginPath());
  for (let e = 0; e < 16; e++) {
    let n = (e / 16) * 6.2832 - 1.5708,
      r = e % 2 ? 22 : 56;
    t.lineTo(Math.cos(n) * r, Math.sin(n) * r);
  }
  (t.closePath(), t.fill(), t.restore(), (t.fillStyle = `#ffffff`), (t.font = `800 20px ${r}`));
  for (let e = 0; e < 6; e++) (t.fillText(String(10 - e) + `0`, 176, 908 + e * 21), t.fillRect(146, 907 + e * 21, 12, 3));
  ((t.strokeStyle = `#12306e`), (t.lineWidth = 7));
  for (let e of [256, 384])
    (t.beginPath(),
      t.arc(e + 64, 960, 44, 0, 7),
      t.stroke(),
      t.beginPath(),
      t.moveTo(e + 34, 930),
      t.lineTo(e + 94, 990),
      t.moveTo(e + 94, 930),
      t.lineTo(e + 34, 990),
      t.stroke());
  (n(`HONG KONG`, 512, 960, 512, 70, `#0b1c46`), n(`HONG KONG`, 1024, 960, 512, 70, `#ffffff`, r, 800), n(`NO WASH`, 1536, 960, 512, 70, `#ffffff`, r, 800));
  let i = new THREE.CanvasTexture(e);
  return ((i.flipY = !1), (i.colorSpace = ``), (i.generateMipmaps = !0), (i.minFilter = THREE.LinearMipmapLinearFilter), (i.anisotropy = 8), i);
}
const ROW = {
  pearl: [0, 0, 2048, 128],
  spirit: [0, 128, 1024, 128],
  jade: [1024, 128, 1024, 128],
  lark: [0, 256, 2048, 128],
  star: [0, 384, 1024, 128],
  heron: [1024, 384, 1024, 128],
  patrol: [0, 512, 1024, 128],
  fire: [1024, 512, 1024, 128],
  rib: [0, 640, 2048, 128],
  rib2: [0, 768, 2048, 128],
  badge: [0, 896, 128, 128],
  marks: [128, 896, 96, 128],
  thr: [256, 896, 256, 128],
  hk: [512, 896, 512, 128],
  hkw: [1024, 896, 512, 128],
};
const g8 = {
  star: [10, 5, -0.8, 0.8],
  ferry: [15, 5, -0.95, 0.65],
  cat: [10.5, 4, -0.95, 0.7],
  cat2: [10.5, 4, -0.95, 0.7],
  cruise: [50, 17, -0.88, 0.62],
  junk: [35, 9, -0.85, 0.85],
  sampan: [2.6, 1.6, -0.7, 0.5],
  tug: [9, 4, -0.4, 0.5],
  tugbarge: [7, 5, -1, 1],
  derrick: [10, 6, -1, 0.9],
  lighter: [8, 4, -1, 0.9],
  cargo: [21, 9, -0.95, 0.92],
  yacht: [7, 3, -0.9, 0.5],
  sail: [12, 2, -0.5, 0.5],
  launch: [4.5, 2.4, -0.8, 0.5],
  party: [12, 4, -0.9, 0.6],
  police: [8, 3.5, -0.8, 0.5],
  fire: [10, 4.5, -0.9, 0.6],
};
const _8 = (e, t) => {
  let n = g8[e] || [8, 4, -1, 1];
  return t > n[2] && t < n[3] ? n[0] : n[1];
};
export const Harbour = class {
  constructor(e, t, { base: n, fast: r = !1, phone: i = !1 } = {}) {
    ((this.u = shared(t)),
      (this.u.tShip = { value: paintwork() }),
      (this.fast = r),
      (this.phone = i),
      (this.t = 9e3),
      (this.on = !0),
      (this.group = new THREE.Group()),
      (this.group.name = `harbour`),
      (this.group.userData.still = !0),
      e.add(this.group),
      (this.ready = this._load(n).catch((e) => {
        (console.warn(`harbour`, e), (this.off = !0));
      })));
  }
  async _load(e) {
    let t = JSON.parse(await (await fetchBlob(new URL(e + `harbour.json`, document.baseURI).href, 5)).text()),
      n = 1;
    ((this.lanes = t.lanes.map((e) => {
      let t = e.p.length / 2,
        r = new Float32Array(e.p),
        i = 0;
      for (let e = 1; e < t; e++) i += Math.hypot(r[e * 2] - r[e * 2 - 2], r[e * 2 + 1] - r[e * 2 - 1]);
      return { ...e, P: r, n: t, L: i, id: n++ };
    })),
      (this.still = t.still.map(([e, t, n, r], i) => ({ k: e, x: t, z: n, a: r, id: 5e3 + i, c: SPECS[e][4][Math.floor(hash(i, 5) * SPECS[e][4].length)] }))),
      this._models(),
      this._water(),
      (this.ok = !0));
  }
  _models() {
    let e = (this.mat = new THREE.ShaderMaterial({
        side: 2,
        uniforms: this.u,
        vertexShader: `attribute vec3 aN, aC, aK; attribute vec4 iA, iB, iC; varying vec3 vW, vN, vC, vK, vL; varying vec4 vB;      // iA: place, heading; iB: colour, own number; iC: size, pitch, roll, -
      void main() { vec3 p = position, n = aN; vL = p; float c = cos(iC.y), s = sin(iC.y); p.yz = mat2(c, -s, s, c) * p.yz; n.yz = mat2(c, -s, s, c) * n.yz; c = cos(iC.z); s = sin(iC.z); p.xy = mat2(c, s, -s, c) * p.xy; n.xy = mat2(c, s, -s, c) * n.xy; p *= iC.x; c = cos(iA.w); s = sin(iA.w); vW = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x) + iA.xyz; vN = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x); vC = aC; vK = aK; vB = iB; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
        fragmentShader: `${NOISE_TEX}\n${ATMOS}\n${SHADOW}\n${LIGHT}\n${SURFACE}
      varying vec3 vW, vN, vC, vK, vL; varying vec4 vB; uniform sampler2D tShip;
      void main() { float k = floor(vK.x + 0.5), glass = 0.0, sd = floor(vB.w * 4096.0 + 0.5) / 4096.0; vec2 q = vK.yz, fw = max(fwidth(q), 1e-4); vec3 n = normalize(vN), V = normalize(cameraPosition - vW), col = vC, glow = vec3(0.0); if (dot(n, V) < 0.0) n = -n; float far = 1.0;
        if (k == 13.0) { float P = 1.5, x = abs(fract(q.x / P + 0.5) - 0.5) * P, a = smoothstep(0.10, 0.5, max(fw.x, fw.y)), on = max(step(x, 0.030), max(step(1.0 - q.y, 0.035) * step(q.y, 1.06), max(step(abs(q.y - 0.62), 0.014), step(abs(q.y - 0.33), 0.014)))); if (mix(on, step(hs1(floor(gl_FragCoord.xy)), 0.16), a) < 0.5) discard; }
        if (k == 14.0) glow = vC * (0.6 + 1.6 * uNight);
        if (k == 18.0) { vec4 t = texture2D(tShip, q); if (t.a < 0.5) discard; col = lin(t.rgb / max(t.a, 0.01)) * (0.86 + 0.2 * vnoise(vL.zy * 1.7)); if (vL.y > 40.0) glow = col * 0.8; else glow = col * 0.22 * uNight; }
        if (k == 20.0) { vec2 p = q / vec2(17.2, 8.2); vec3 a = picture(vec2((p.x - 0.5) * 60.0, p.y * 30.0), 30.0, 0.37); float dots = mix(smoothstep(0.7, 0.3, length(fract(q / 0.16) - 0.5)) * 1.6, 1.0, smoothstep(0.03, 0.12, fw.x)); glow = a * dots * (0.5 + 1.2 * uNight); col = vec3(0.01); }
        if (k == 19.0) { col *= 0.97; float sc = abs(fract(vL.z / 7.6 + 0.15) - 0.5) * 7.6, dn = 14.6 - vL.y; if (abs(n.y) < 0.7 && dn > 0.0) glow = col * vec3(1.0, 0.84, 0.62) * (0.62 * exp(-dn / 3.4) * exp(-sc * sc / (2.5 + dn * 1.6)) + 0.075 * exp(-dn / 9.0)); }
        if (k == 1.0) col *= vB.rgb;
        if (k == 19.0) { float b1 = smoothstep(2.35, 2.20, vL.y); col = mix(col, vec3(0.012, 0.030, 0.095), b1); col = mix(col, vec3(0.42, 0.30, 0.07), smoothstep(2.20, 2.25, vL.y) * smoothstep(2.62, 2.57, vL.y)); }      // (dark blue at the water, a line of gold)
        if (k < 1.5 || k == 12.0 || k == 19.0) { float r = vnoise(vec2(vL.z * 0.9 + sd * 40.0, vL.y * 0.35)) * 0.6 + vnoise(vec2(vL.z * 4.0, vL.y * 0.5)) * 0.4; col *= 0.86 + 0.26 * r; col = mix(col, vec3(0.13, 0.05, 0.02), smoothstep(0.72, 0.95, r) * 0.45 * smoothstep(4.0, 0.0, vL.y)); if (abs(n.y) < 0.4) { float sx = abs(fract(vL.z / 3.2) - 0.5) * 3.2, sy = abs(fract(vL.y / 1.6) - 0.5) * 1.6, fz = max(fwidth(vL.z), fwidth(vL.y)); col *= 1.0 - 0.16 * (1.0 - smoothstep(0.02, 0.2, fz)) * max(smoothstep(0.03, 0.0, sx), smoothstep(0.03, 0.0, sy)); float st = vnoise(vec2(vL.z * 2.6, 3.0 + sd * 9.0)); col = mix(col, vec3(0.16, 0.07, 0.03), 0.30 * smoothstep(0.78, 0.95, st) * smoothstep(5.0, 0.5, vL.y) * smoothstep(-0.2, 1.0, vL.y)); } if (k == 12.0) { float a = fract(q.y / 1.1), b = q.x / 0.68; col *= mix(step(min(abs(a - b), abs(1.0 - a - b)), 0.16) + step(abs(b - 0.5), 1.0) * step(0.38, abs(b - 0.5)) > 0.5 ? 1.0 : 0.18, 0.6, smoothstep(0.2, 0.8, fw.y)); } }
        else if (k == 2.0) { float P = 1.25, H = 2.7, y = fract((vL.y - 0.2) / H + 0.02), x = fract(q.x / P), id = hs1(vec2(floor(q.x / P), floor((vL.y - 0.2) / H)) + sd * 91.0), a = smoothstep(0.3, 0.9, fw.x / P); float yy = smoothstep(0.30, 0.34, y) * smoothstep(0.84, 0.80, y), w = mix(smoothstep(0.08, 0.12, x) * smoothstep(0.92, 0.88, x), 0.8, a) * yy; if (abs(n.y) < 0.6) { glass = w; col = mix(col, vec3(0.02, 0.03, 0.04), w); glow = mix(vec3(1.0, 0.76, 0.46), vec3(0.88, 0.94, 1.0), step(0.75, sd)) * w * mix(step(0.18, id) * (0.22 + 0.5 * id) * (0.65 + 0.7 * y), 0.40, a); } }
        if (k == 2.0 && abs(n.y) < 0.6) { float P = 1.25, x = fract(q.x / P), y = fract((vL.y - 0.2) / 2.7 + 0.02), cl = 1.0 - smoothstep(0.04, 0.25, fw.x), id = hs1(vec2(floor(q.x / P), 5.0) + sd); float fr2 = cl * step(y, 0.88) * step(0.27, y) * (1.0 - step(0.30, y) * step(y, 0.84) * step(0.08, x) * step(x, 0.92)); col = mix(col, vec3(0.12, 0.125, 0.13), 0.75 * fr2); float cu = step(0.62, id) * step(fract(x * 1.0), 0.32) * step(0.10, x); glow *= mix(1.0, 0.55 + 0.35 * sin(x * 60.0), cl * cu); float head = step(length(vec2((x - 0.55) * 1.25, (y - 0.42) * 2.7)), 0.15) + step(abs(x - 0.55), 0.22) * step(y, 0.37); glow *= 1.0 - 0.75 * cl * step(0.45, fract(id * 7.0)) * min(1.0, head) * step(0.34, y + 0.06); }
        if (k == 3.0) { far = 0.0; col = vec3(0.6); glow = vC * (vC.b > vC.r * 2.0 && vC.g > 0.3 ? 1.1 : 6.0); }
        else if (k == 4.0) { vec2 c = q / vec2(3.1, 3.0) + vec2(0.0, 0.133), id = floor(c), f = fract(c); float r = hs1(id + 7.0), a = smoothstep(0.35, 0.95, max(fw.x / 3.1, fw.y / 3.0)), in_ = smoothstep(0.05, 0.07, f.x) * smoothstep(0.95, 0.93, f.x) * smoothstep(0.08, 0.10, f.y) * smoothstep(0.92, 0.90, f.y), rail = step(f.y, 0.44); vec3 room = mix(vec3(0.05, 0.055, 0.06), vec3(0.16, 0.13, 0.10), r); room = mix(mix(vec3(0.09, 0.115, 0.14), vec3(0.24, 0.22, 0.19), r * r), room, uNight); vec3 lit = vec3(1.0, 0.72, 0.42) * (0.10 + step(0.30, r) * (0.25 + 0.55 * fract(r * 7.0))) * (0.45 + 0.6 * f.y); col = mix(mix(col, mix(room, vec3(0.10, 0.17, 0.19), rail * 0.75), in_), mix(col, room, 0.62), a); lit *= r < 0.42 ? 0.10 : 0.35 + 0.65 * fract(r * 13.0); glow = mix(lit * in_ * (1.0 - 0.45 * rail), vec3(1.0, 0.74, 0.45) * 0.15, a) + vec3(1.0, 0.85, 0.65) * 0.03; glass = in_ * rail * 0.5 * (1.0 - a); }
        if (k == 4.0 && abs(n.y) < 0.6) { float cl = 1.0 - smoothstep(0.08, 0.22, max(fw.x, fw.y)); if (cl > 0.0) {      // close by: a balcony one can look into, a door of glass, the room behind it
          vec3 t = normalize(vec3(n.z, 0.0, -n.x)); t *= sign(dFdx(q.x) * dot(dFdx(vW), t) + dFdy(q.x) * dot(dFdy(vW), t) + 1e-9); vec2 c = q / vec2(3.1, 3.0) + vec2(0.0, 0.133), id = floor(c); vec3 o = vec3(fract(c) * vec2(3.1, 3.0), 0.0), D = vec3(dot(-V, t), -V.y, max(dot(V, n), 0.04)); float r = hs1(id + 7.0), r2 = hs1(id + 31.0), fr0 = max(step(o.x, 0.09), max(step(3.01, o.x), max(step(o.y, 0.16), step(2.86, o.y))));
          vec2 e2 = vec2(D.x > 0.0 ? 2.98 - o.x : 0.12 - o.x, D.y > 0.0 ? 2.84 - o.y : 0.18 - o.y) / (abs(D.xy) + 1e-5) * sign(D.xy) * 1.0; e2 = abs(e2); float tz = 1.55 / D.z, tm = min(tz, min(e2.x, e2.y)); vec3 h = o + D * tm, wall = vec3(0.60, 0.59, 0.565), cc, gg = vec3(0.0); float dayG = 0.0; float on = step(0.30, r), lampd = length(h - vec3(1.55, 2.80, 1.35)); on = r < 0.42 ? 0.0 : 0.35 + 0.65 * fract(r * 13.0);
          vec3 warm2 = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.86, 0.68), r2); gg = wall * warm2 * 0.55 * (0.35 + 0.65 * on) / (1.0 + lampd * lampd * 0.9);
          if (tm == tz) { float dx = step(0.45, h.x) * step(h.x, 2.65) * step(h.y, 2.42); cc = wall * 0.8; if (dx > 0.5) { float cu = step(r2 * 1.7 + 0.45, h.x) * step(0.35, r2), sl = step(abs(h.x - 1.55), 0.04); vec3 rm = warm2 * (0.55 + 0.35 * h.y * 0.4) * (0.75 + 0.25 * step(1.05, h.y)); rm *= 1.0 - 0.6 * step(h.y, 0.85) * step(1.0, h.x); cc = mix(vec3(0.055, 0.065, 0.075), vec3(0.50, 0.47, 0.42) * (0.8 + 0.2 * sin(h.x * 42.0)), cu * 0.85); dayG = (1.0 - cu) * 0.75; gg = on * mix(rm * 0.72, warm2 * (0.50 + 0.12 * sin(h.x * 42.0)), cu) + vec3(0.012, 0.014, 0.02); gg *= 1.0 - 0.8 * sl; if (r > 0.86) { vec2 b = vec2(h.x - 1.0 - r2, h.y - 0.2); float who = max(step(length(b - vec2(0.0, 1.42)), 0.13), step(abs(b.x), 0.20 - 0.05 * step(b.y, 0.7)) * step(b.y, 1.30)); gg *= 1.0 - 0.9 * who; } } }
          else if (tm == e2.y) { if (D.y > 0.0) { cc = wall; gg += vec3(1.0, 0.85, 0.6) * 1.6 * smoothstep(0.11, 0.07, length(h.xz - vec2(1.55, 0.9))) * on; } else { cc = vec3(0.26, 0.16, 0.085) * (0.7 + 0.4 * step(0.08, fract(h.x * 7.0))); gg = cc * warm2 * 0.30 * on; float ch = step(abs(h.x - 0.95), 0.28) * step(abs(h.z - 0.75), 0.30) + step(abs(h.x - 2.15), 0.28) * step(abs(h.z - 0.75), 0.30); cc = mix(cc, vec3(0.05, 0.12, 0.20), min(1.0, ch) * step(0.4, r2)); gg *= 1.0 - 0.5 * min(1.0, ch); } }
          else cc = wall * 0.92;
          cc *= mix(1.0, (0.92 - 0.50 * clamp(h.z / 1.55, 0.0, 1.0)) * (1.0 - 0.35 * smoothstep(1.6, 2.84, h.y)), 1.0 - uNight);      // (deeper in is darker by day)
          float bal = step(o.y, 1.16), hr = step(abs(o.y - 1.18), 0.035), po = step(abs(fract(o.x / 1.55) - 0.5) * 1.55, 0.02) * bal; cc = mix(cc, vec3(0.10, 0.16, 0.18), bal * 0.35); gg *= 1.0 - 0.30 * bal; float sol = max(fr0, max(hr, po)); vec3 fc = fr0 > 0.5 ? vC : vec3(0.42); col = mix(col, mix(cc, fc, sol), cl); glow = mix(glow, mix(gg, fc * vec3(1.0, 0.85, 0.65) * 0.05, sol), cl); glass = mix(glass, max(bal * 0.62, dayG * (1.0 - uNight) * 0.55) * (1.0 - sol), cl); } }
        else if (k == 5.0) { vec3 c = vec3(vL.x / 2.44, (vL.y - 0.0) / 2.6, vL.z / 6.1), id = floor(c + 0.001), f = fract(c + 0.001); float h = hs1(id.xz * 1.7 + id.y * 5.3 + sd * 60.0), h2 = fract(h * 37.0), h3 = fract(h * 113.0); col = h < 0.18 ? vec3(0.30, 0.035, 0.022) : h < 0.34 ? vec3(0.022, 0.065, 0.19) : h < 0.46 ? vec3(0.022, 0.13, 0.07) : h < 0.6 ? vec3(0.40, 0.13, 0.025) : h < 0.74 ? vec3(0.24, 0.25, 0.26) : h < 0.86 ? vec3(0.50, 0.50, 0.475) : h < 0.93 ? vec3(0.42, 0.29, 0.04) : vec3(0.03, 0.18, 0.24);
          bool top = abs(n.y) > 0.5, lng = fwidth(vL.x) < fwidth(vL.z); float L = top || lng ? 6.1 : 2.44, u = (top || lng ? f.z : f.x) * L, v = top ? f.x * 2.44 : f.y * 2.6, V2 = top ? 2.44 : 2.6, fz = max(fwidth(u) < 1.0 ? fwidth(u) : 0.1, 0.0), cl = 1.0 - smoothstep(0.07, 0.24, max(fw.x * 0.0 + length(fwidth(vL)), 0.0));
          // corrugated sheet between posts and rails of steel; at the ends two doors with their locking bars. Salt, sun and years: bleached paint, rust that runs down from every scratch
          float e = min(min(u, L - u), min(v, V2 - v)), rim = smoothstep(0.17, 0.14, e), p = fract(u / 0.28), up = smoothstep(0.08, 0.24, p) - smoothstep(0.52, 0.68, p), sl = (step(0.08, p) * step(p, 0.24) - step(0.52, p) * step(p, 0.68)) * (1.0 - rim) * cl; vec3 tg = normalize(vec3(n.z, 0.0, -n.x) + 1e-5);
          if (!top) { if (lng) { n = normalize(n + tg * sl * 0.7); col *= mix(0.88, 0.74 + 0.30 * up, cl * (1.0 - rim)); } else { float m = abs(u - 1.22), br = min(abs(m - 0.34), abs(m - 0.86)); col *= 1.0 - 0.6 * cl * smoothstep(0.03, 0.012, m); col = mix(col, vec3(0.34, 0.34, 0.33), cl * smoothstep(0.045, 0.030, br) * step(0.1, v) * 0.85); } } else col *= mix(0.9, 0.78 + 0.26 * up, cl * (1.0 - rim));
          col *= 1.0 - 0.72 * smoothstep(0.045, 0.02, e) * (0.35 + 0.65 * cl); col = mix(col, vec3(dot(col, vec3(0.34, 0.5, 0.16))) * 1.25 + 0.02, 0.18 + 0.34 * h2) * (0.78 + 0.34 * vnoise(vec2(u * 0.9 + h * 50.0, v * 0.6 + h2 * 9.0)));
          float run = vnoise(vec2(u * 5.5 + h * 71.0, v * 0.45 + h3 * 5.0)), pt = vnoise(vec2(u * 2.4 + h3 * 40.0, v * 2.0 + h * 20.0)) * 0.65 + vnoise(vec2(u * 9.0, v * 7.0 + h * 9.0)) * 0.35, ru = smoothstep(0.72 - 0.10 * h2, 0.90, pt) * 0.7 + smoothstep(0.70, 0.92, run) * 0.35 * (1.0 - v / V2) + rim * smoothstep(0.50, 0.80, pt) * 0.6; col = mix(col, vec3(0.13, 0.055, 0.025) * (0.7 + 0.6 * run), clamp(ru, 0.0, 0.85));
          if (!top && lng && cl > 0.0) { float mk = step(0.80, h3) * step(0.5, u) * step(u, 4.2) * step(1.45, v) * step(v, 2.05), lt = step(0.30, fract(u / 0.62)) * step(hs1(floor(vec2(u / 0.155, v / 0.15)) + h * 90.0), 0.74); col = mix(col, vec3(0.55, 0.55, 0.52), mk * lt * 0.55 * cl); float pl = step(4.7, u) * step(u, 5.75) * step(2.05, v) * step(v, 2.32); col = mix(col, vec3(0.55), pl * step(0.45, hs1(floor(vec2(u / 0.07, v / 0.09)) + 3.0)) * 0.75 * cl); } }
        else if (k == 6.0) { float P = 1.7, x = fract(q.x / P), y = fract((vL.y - 1.5) / 2.65), a = smoothstep(0.3, 0.9, fw.x / P), op = mix(smoothstep(0.05, 0.08, x) * smoothstep(0.95, 0.92, x), 0.82, a) * smoothstep(0.36, 0.39, y) * smoothstep(0.90, 0.87, y), r = hs1(vec2(floor(q.x / 0.62), floor(vL.y / 2.6) + sd * 20.0)), hd = step(length(vec2((fract(q.x / 0.62) - 0.5) * 0.62, (y - 0.50) * 2.65)), 0.14) + step(abs(fract(q.x / 0.62) - 0.5), 0.30) * step(y, 0.44), who = mix(step(0.45, r) * min(hd, 1.0), 0.25, a); if (abs(n.y) < 0.6) { col = mix(col, mix(vec3(0.07, 0.06, 0.05), vec3(0.03, 0.025, 0.025), who), op); glow = vec3(1.0, 0.80, 0.52) * op * (1.0 - 0.85 * who) * (0.16 + 0.42 * y); } }
        else if (k == 7.0) { float b = fract(q.y), l = smoothstep(0.05, 0.0, min(b, 1.0 - b)), cl = 1.0 - smoothstep(0.05, 0.3, fw.x), se = smoothstep(0.03, 0.0, abs(fract(q.x / 1.15) - 0.5) * 1.15) * cl, st = vnoise(q * vec2(0.45, 0.9) + sd * 20.0); col *= (0.72 + 0.34 * vnoise(q * vec2(1.3, 3.0)) + 0.22 * st) * (1.0 - 0.50 * l) * (1.0 - 0.22 * se); { vec2 c2 = floor(q / vec2(2.3, 0.5)); if (hs1(c2 + 5.0) > 0.93) col = mix(col, vec3(0.30, 0.05, 0.02), 0.7 * step(0.12, fract(q.x / 2.3)) * step(fract(q.x / 2.3), 0.8) * step(0.15, fract(q.y * 2.0))); } col *= 1.0 + 0.10 * sin(q.x * 14.0) * cl; glow = col * vec3(1.25, 0.85, 0.60) * (0.05 + 0.60 * exp(-max(vL.y - 6.0, 0.0) / 9.0)); }      // (lit from the deck at night)
        else if (k == 15.0) { float py = fract(q.y * 2.6), row = floor(q.y * 2.6), px = fract(q.x / 5.2 + row * 0.37), cl = 1.0 - smoothstep(0.02, 0.16, max(fw.x, fw.y)), g = vnoise(vec2(q.x * 0.8, q.y * 9.0 + row * 3.0)); col *= (0.74 + 0.30 * hs1(vec2(row, floor(q.x / 5.2 + row * 0.37))) + 0.30 * g) * (1.0 - 0.55 * cl * max(smoothstep(0.10, 0.0, min(py, 1.0 - py)), smoothstep(0.012, 0.0, min(px, 1.0 - px)))); }
        else if (k == 17.0) { col = vec3(0.55, 0.05, 0.02); glow = vC * vec3(1.0, 1.0, 0.9) * (1.05 + 0.25 * sin(uTime * 6.0 + vL.z * 3.0)); }
        else if (k == 16.0) { float cl = 1.0 - smoothstep(0.05, 0.25, fw.x), a = fract(q.x / 0.30); col *= 0.70 + 0.55 * mix(0.6, sin(a * 3.1416), cl) ; col *= 1.0 - 0.35 * cl * smoothstep(0.12, 0.0, fract(q.y * 3.0)); }
        else if (k == 8.0) { col *= (0.8 + 0.35 * hs1(vec2(floor(vL.x * 4.0), 3.0))) * mix(1.0, 0.6, step(0.92, fract(vL.x * 4.0)) * (1.0 - smoothstep(0.05, 0.3, fwidth(vL.x)))); }
        else if (k == 9.0) glow = vC * 5.0; else if (k == 10.0) glow = vC * (0.3 + 9.0 * step(0.55, fract(uTime * 1.9 + (vL.x > 0.0 ? 0.5 : 0.0)))) * (0.4 + 0.6 * uNight); else if (k == 11.0) glow = huec(vL.z * 0.05 + vL.y * 0.08 - uTime * 0.25 + sd) * (3.0 + 4.0 * step(0.6, fract(vL.z * 0.13 - uTime * 0.8)));
        float hull = (k < 1.5 || k == 19.0 || k == 18.0 || k == 15.0 || k == 12.0 || k == 16.0) ? 1.0 : 0.0; if (hull > 0.5 && abs(n.y) < 0.55) { float fz = max(fwidth(vL.z), fwidth(vL.y)), cl = 1.0 - smoothstep(0.15, 0.9, fz); vec3 tg = normalize(vec3(n.z, 0.0, -n.x)); vec2 pp = vec2(vL.z / 3.2, vL.y / 1.6); n = normalize(n + (tg * ((fract(pp.x) - 0.5) * 0.10 + (vnoise(pp * 1.9 + sd * 30.0) - 0.5) * 0.12) + vec3(0.0, 1.0, 0.0) * ((fract(pp.y) - 0.5) * 0.09 + (vnoise(pp.yx * 2.3 + 8.0) - 0.5) * 0.10)) * cl); }      // (welded plates are never quite flat: it shows in what they mirror)
        float cs = cloudShadow(vW.xz), nl = max(dot(n, uSunDir), 0.0), sh = sunShadow(vW + n * 0.3, 0.0012) * landSun(vW.xz), sky = 0.5 + 0.5 * n.y; if (k == 7.0) nl = max(nl, 0.6 * abs(dot(n, uSunDir)));
        if ((k < 1.5 || k == 19.0 || k == 15.0 || k == 18.0) && abs(n.y) < 0.8) { float wy = vL.y; col = mix(col, vec3(0.030, 0.045, 0.026), smoothstep(1.0, 0.15, wy + 0.35 * vnoise(vec2(vL.z * 1.3, 2.0))) * 0.75); vec2 cq = vec2(vL.z * 0.55, wy * 0.8) + 0.4 * vec2(sin(uTime * 0.7 + wy), cos(uTime * 0.5 + vL.z * 0.3)); float ca = abs(vnoise(cq * 1.7 + uTime * 0.35) - 0.5) + abs(vnoise(cq * 2.9 - uTime * 0.28) - 0.5); glow += col * smoothstep(0.24, 0.02, ca) * exp(-max(wy, 0.0) / 4.5) * (uSunColor * 0.35 * (1.0 - uNight) + vec3(0.55, 0.50, 0.45) * 0.34 * uNight); }      // (light thrown up by the waves)
        float low = exp(-max(vL.y, 0.0) / 9.0) * (1.0 - abs(n.y)), day = 1.0 - uNight; if (day > 0.02 && (k < 1.5 || k == 4.0 || k == 2.0 || k == 19.0 || k == 18.0)) { float g1 = vnoise(vec2(vL.z * 0.21, vL.y * 0.13) + 4.0), g2 = vnoise(vec2(vL.z * 1.9, vL.y * 0.24)); col *= mix(1.0, (0.80 + 0.16 * g1 + 0.10 * g2), day); }      // (big white walls are never one white)
        vec3 amb = mix(vec3(0.42), vec3(0.20, 0.235, 0.275) + vec3(0.17, 0.20, 0.235) * sky * sky * 1.5 + vec3(0.05, 0.085, 0.10) * low, day); vec3 light = uPhotoLight * (mix(vec3(0.34 + 0.30 * sky), amb, day) + mix(0.80, 1.02, day) * nl * sh * (1.0 - 0.6 * cs)) + vec3(0.050, 0.046, 0.050) * uNight * (1.0 + sky) * 1.4, c = col * light, R = reflect(-V, n); float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0); c = mix(c, skyIn(R), clamp(glass * (0.2 + 0.8 * fr), 0.0, 0.9)); if (hull > 0.5) c = shine(c, col, n, V, 0.0, 0.42, 0.62 * (1.0 - 0.5 * smoothstep(3.0, 0.5, vL.y)), 1.0); else if (k == 5.0 || k == 8.0) c = shine(c, col, n, V, 0.12, 0.62, 0.0, 1.0); c += uSunColor * sh * (1.0 - cs) * (glass * 3.0 * pow(max(dot(R, uSunDir), 0.0), 400.0) + (0.08 + (k == 19.0 ? 0.22 : 0.0)) * pow(max(dot(R, uSunDir), 0.0), 30.0));
        if (uNight > 0.02) { vec2 e = vec2(atan(R.z, R.x) * 5.0 + vW.x * 0.12, R.y * 7.0); float b = smoothstep(0.55, 0.92, vnoise(e) * 0.6 + vnoise(e * 2.7 + vW.zx * 0.09) * 0.4) * smoothstep(-0.12, 0.12, R.y) * smoothstep(0.95, 0.30, R.y); c += mix(vec3(1.0, 0.76, 0.48), vec3(0.66, 0.82, 1.0), vnoise(e * 0.5 + 9.0)) * b * (glass * 0.8 + (k < 1.5 || k == 19.0 ? 0.35 : 0.0)) * (0.12 + 0.88 * fr) * uNight * 0.7 * (1.0 - 0.6 * uEnvK); }      // (the lights of the shore in panes and paint)
        c += glow * (k == 10.0 || k == 18.0 || k == 20.0 ? 1.0 : k == 19.0 || k < 1.5 || k == 15.0 ? max(uNight, 0.35) : 0.03 + 0.97 * uNight); gl_FragColor = vec4(applyHaze(c, vW), 1.0);
        ${END}
      }`,
      })),
      t = {};
    for (let e of this.still) t[e.k] = (t[e.k] || 0) + 1;
    for (let e of this.lanes) {
      let n = e.m === `o` ? Math.ceil(e.L / e.v / e.g) + 2 : e.g;
      for (let r of new Set(e.k)) t[r] = (t[r] || 0) + Math.ceil((n * e.k.filter((e) => e === r).length) / e.k.length) + 2;
    }
    this.sets = {};
    let n = this.phone ? 1 : this.fast ? 4 : 9;
    for (let r of [...Object.keys(t), ...Object.keys(t).map((e) => e + `#`)]) {
      let i = r.replace(`#`, ``),
        a = r === i ? t[i] : n;
      Jb = r !== i;
      let o = SHIPS[i]().done(),
        s = {};
      Jb = !1;
      for (let e of [`iA`, `iB`, `iC`])
        ((s[e] = new THREE.InstancedBufferAttribute(new Float32Array(a * 4), 4).setUsage(THREE.DynamicDrawUsage)), o.setAttribute(e, s[e]));
      ((o.instanceCount = 0), (o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)));
      let c = new THREE.Mesh(o, e);
      ((c.frustumCulled = !1), (c.userData.still = !0), this.group.add(c), (this.sets[r] = { m: c, g: o, D: s, cap: a, n: 0 }));
    }
  }
  _water() {
    let e = (this.wcap = this.phone ? 30 : 90),
      t = e * p8 * 2,
      n = [];
    for (let t = 0; t < e; t++)
      for (let e = 0; e < 21; e++) {
        let r = (t * p8 + e) * 2;
        n.push(r, r + 1, r + 2, r + 1, r + 3, r + 2);
      }
    let r = new THREE.BufferGeometry();
    ((this.wP = new THREE.BufferAttribute(new Float32Array(t * 3), 3).setUsage(THREE.DynamicDrawUsage)),
      (this.wA = new THREE.BufferAttribute(new Float32Array(t * 3), 3).setUsage(THREE.DynamicDrawUsage)),
      r.setAttribute(`position`, this.wP),
      r.setAttribute(`aW`, this.wA),
      r.setIndex(n),
      (r.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)),
      (this.wake = new THREE.Mesh(
        r,
        new THREE.ShaderMaterial({
          transparent: !0,
          depthWrite: !1,
          side: 2,
          polygonOffset: !0,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -4,
          uniforms: this.u,
          vertexShader: `attribute vec3 aW; varying vec3 vA, vW; void main() { vA = aW; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `uniform vec3 uPhotoLight; uniform float uNight; varying vec3 vA, vW; ${NOISE_TEX}\n${ATMOS}
      void main() { float s = abs(vA.x), a = vA.y, m = vA.z; float b = vnoise(vW.xz * 0.4) * 0.55 + vnoise(vW.xz * 1.5 + uTime * 0.3) * 0.45, fe = 0.5 + 0.5 * sin(a * 90.0 + s * 26.0); float arm = smoothstep(0.62, 0.93, s) * smoothstep(1.0, 0.94, s) * (0.35 + 0.65 * fe), mid = smoothstep(0.42 + 0.1 * a, 0.0, s * (0.35 + 2.0 * a)) * exp(-a * 3.4) * 1.25; float lace = smoothstep(0.38, 0.72, vnoise(vW.xz * 0.85 + vec2(uTime * 0.15, 0.0)) * 0.55 + vnoise(vW.xz * 2.7 - uTime * 0.2) * 0.45), froth = smoothstep(0.30, 0.65, vnoise(vW.xz * 3.6 + uTime * 0.5)); float f = max(arm * smoothstep(0.75, 0.05, a) * 0.42 * lace, mid * mix(lace, froth, exp(-a * 9.0)) * (0.35 + 0.65 * exp(-a * 5.0))) * smoothstep(0.20, 0.60, b + 0.35 * exp(-a * 8.0)) * m; vec3 c = vec3(0.90, 0.95, 0.97) * (uPhotoLight * 0.55 + uSunColor * 0.1 + vec3(0.045, 0.048, 0.058) * uNight); gl_FragColor = vec4(applyHaze(c, vW), clamp(f, 0.0, 0.78));
        ${END}
      }`,
        }),
      )),
      (this.wake.frustumCulled = !1),
      (this.wake.renderOrder = 2),
      (this.wake.userData.still = !0),
      this.group.add(this.wake));
    let i = new THREE.InstancedBufferGeometry();
    (i.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 0, 1, -1, 0, 1]), 3)), i.setIndex([0, 1, 2, 0, 2, 3]), (this.lD = {}));
    let a = (this.lcap = 160);
    for (let e of [`iA`, `iB`])
      ((this.lD[e] = new THREE.InstancedBufferAttribute(new Float32Array(a * 4), 4).setUsage(THREE.DynamicDrawUsage)), i.setAttribute(e, this.lD[e]));
    ((i.instanceCount = 0),
      (i.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)),
      (this.light = new THREE.Mesh(
        i,
        new THREE.ShaderMaterial({
          transparent: !0,
          depthWrite: !1,
          side: 2,
          blending: 2,
          uniforms: this.u,
          vertexShader: `attribute vec4 iA, iB; varying vec2 vQ; varying vec4 vB; varying vec3 vW; void main() { vec2 d = normalize(cameraPosition.xz - iA.xz + 1e-3), s = vec2(-d.y, d.x); vQ = position.xz; vB = iB; vec2 p = iA.xz + s * position.x * iB.x + d * (position.z * iB.y - iA.w); vW = vec3(p.x, iA.y + 0.5, p.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
          fragmentShader: `uniform float uNight; varying vec2 vQ; varying vec4 vB; varying vec3 vW; ${NOISE_TEX}\n${ATMOS}
      void main() { float y = vQ.y; vec2 p = vW.xz; float sw = vnoise(p * 0.11 + vec2(uTime * 0.35, 0.0)) - 0.5, x = abs(vQ.x + sw * 0.35 * (0.3 + y)), fo = max(fwidth(p.x), fwidth(p.y)), d1 = vnoise(vec2(p.x * 0.30 + p.y * 0.12 + uTime * 0.3, p.y * 1.5 - p.x * 0.6 - uTime * 0.8)), d2 = vnoise(vec2(p.x * 0.9 + p.y * 0.35 - uTime * 0.4, p.y * 4.2 - p.x * 1.6 + uTime * 1.3)), dash = mix(smoothstep(0.36, 0.92, d1 * 0.55 + d2 * 0.45), 0.32, smoothstep(0.6, 2.5, fo)), col = vnoise(vec2((vQ.x + sw * 0.18) * 8.0 + vB.w * 50.0, 1.0)); float a = smoothstep(1.0, 0.45, x) * smoothstep(0.0, 0.04, y) * pow(max(0.0, 1.0 - y), 1.6) * dash * (0.30 + 1.9 * col * col); gl_FragColor = vec4(vec3(1.0, 0.70, 0.36) * a * vB.z * uNight * 0.34 * exp(-pow(length(cameraPosition - vW) * uFogDensity, 1.35)), 1.0);
        ${END}
      }`,
        }),
      )),
      (this.light.frustumCulled = !1),
      (this.light.renderOrder = 3),
      (this.light.userData.still = !0),
      this.group.add(this.light));
  }
  top(e, t, n = 0) {
    let r = 0;
    for (let i of this.hulls || []) {
      let a = e - i.x,
        o = t - i.z;
      if (Math.abs(a) > i.r + n || Math.abs(o) > i.r + n) continue;
      let s = a * i.s + o * i.c,
        c = a * i.c - o * i.s,
        l = s / i.l;
      Math.abs(s) > i.l + n || Math.abs(c) > i.w * (l > 0.7 ? 1.5 - l * 0.8 : 1) + n || (r = Math.max(r, SEA_Y + _8(i.k, l)));
    }
    return r;
  }
  push(e, t = 1.5) {
    let n = !1;
    for (let r of this.hulls || []) {
      let i = e.x - r.x,
        a = e.z - r.z;
      if (Math.abs(i) > r.r + t || Math.abs(a) > r.r + t) continue;
      let o = i * r.s + a * r.c,
        s = i * r.c - a * r.s,
        c = r.w + t,
        l = r.l + t;
      if (Math.abs(o) >= l || Math.abs(s) >= c) continue;
      let u = SEA_Y + _8(r.k, o / r.l) + t * 0.7 - e.y;
      if (u <= 0) continue;
      let d = c - Math.abs(s),
        f = l - Math.abs(o);
      if (((n = !0), u < d && u < f)) e.y += u;
      else if (d < f) {
        let t = (s < 0 ? -1 : 1) * d;
        ((e.x += r.c * t), (e.z -= r.s * t));
      } else {
        let t = (o < 0 ? -1 : 1) * f;
        ((e.x += r.s * t), (e.z += r.c * t));
      }
    }
    return n;
  }
  _at(e, t, n) {
    let r = Math.max(0, Math.min(e.n - 1.001, (t / e.L) * (e.n - 1))),
      i = Math.floor(r),
      a = r - i,
      o = e.P,
      s = (t, n) => o[Math.max(0, Math.min(e.n - 1, t)) * 2 + n];
    ((n.x = s(i, 0) + (s(i + 1, 0) - s(i, 0)) * a), (n.z = s(i, 1) + (s(i + 1, 1) - s(i, 1)) * a));
    let c = e.m === `l`,
      l = (t, n) => (c ? o[(((t % (e.n - 1)) + e.n - 1) % (e.n - 1)) * 2 + n] : s(t, n)),
      u = (l(i + 3, 0) - l(i - 2, 0)) * (1 - a) + (l(i + 4, 0) - l(i - 1, 0)) * a,
      d = (l(i + 3, 1) - l(i - 2, 1)) * (1 - a) + (l(i + 4, 1) - l(i - 1, 1)) * a,
      f = Math.hypot(u, d) || 1;
    return ((n.dx = u / f), (n.dz = d / f), n);
  }
  _run(e, t, n) {
    let r = e.L / (n - 14);
    return t < 14 ? ((0.5 * r) / 14) * t * t : t > n - 14 ? e.L - ((0.5 * r) / 14) * (n - t) ** 2 : r * (t - 7);
  }
  update(e, t, n) {
    if (!this.ok || !this.on) {
      this.group.visible = !1;
      return;
    }
    this.group.visible = !0;
    let r = (this.t += Math.min(t, 0.1)),
      i = this.u.uNight.value;
    for (let e in this.sets) this.sets[e].n = 0;
    this.hulls = [];
    let a = 0,
      o = 0,
      s = {},
      c = this.wP.array,
      l = this.wA.array,
      u = this.phone ? 1500 : 4200,
      d = (t, s, d, f, p, m, h, g, _) => {
        let v = Math.hypot(d - e.x, f - e.z),
          y = SPECS[t];
        if (
          (v < 330 + y[0] * 0.5 && h > 0.5 && this.hulls.push({ x: d, z: f, s: Math.sin(p), c: Math.cos(p), l: y[0] / 2, w: y[1] / 2, k: t, r: y[0] * 0.5 + y[1] }),
          (v > u && y[0] < 60) ||
            (v < 25 && y[0] < 20 && Math.abs(e.y - SEA_Y) < 4) ||
            (v > 260 && outOfSight(d, SEA_Y, f, y[0] * 0.55, Math.max(12, y[0] * 0.28))) ||
            (n && v > 200 && (d - e.x) * n.x + (f - e.z) * n.z + (SEA_Y - e.y) * n.y < v * 0.1))
        )
          return;
        let b = v < (this.fast ? 85 : 170) + y[0] * 1.1 ? this.sets[t + `#`] : null,
          x = b && b.n < b.cap ? b : this.sets[t];
        if (x.n >= x.cap) return;
        let S = x.n++ * 4,
          C = x.D.iA.array,
          w = x.D.iB.array,
          T = x.D.iC.array,
          E = hash(s, 9) * 6.28,
          D = 14 / (14 + y[0]);
        if (
          ((C[S] = d),
          (C[S + 1] = SEA_Y + Math.sin(r * 0.9 + E) * 0.16 * D),
          (C[S + 2] = f),
          (C[S + 3] = p),
          (w[S] = m[0]),
          (w[S + 1] = m[1]),
          (w[S + 2] = m[2]),
          (w[S + 3] = hash(s, 4)),
          (T[S] = h),
          (T[S + 1] = -(t.startsWith(`cat`) && g > 8 ? 0.012 : 0) + Math.sin(r * 1.1 + E) * 0.02 * D),
          (T[S + 2] = Math.sin(r * 0.8 + E * 2) * 0.055 * D + (t === `junk` && g > 1 ? 0.05 : 0)),
          _ && g > 1 && v < 2400 && a < this.wcap)
        ) {
          for (let e = 0; e < p8; e++) {
            let t = e * (g > 10 ? 1.5 : 2.4),
              n = _(t),
              r = y[1] * 0.42 + t * Math.min(g, 9) * 0.26,
              i = y[0] * 0.4;
            for (let t of [-1, 1]) {
              let o = ((a * p8 + e) * 2 + +(t > 0)) * 3;
              ((c[o] = n.x - n.dx * i * n.s + -n.dz * r * t),
                (c[o + 1] = SEA_Y + (v < 380 ? 0.55 : 0.2) + v * 4e-4),
                (c[o + 2] = n.z - n.dz * i * n.s + n.dx * r * t),
                (l[o] = t),
                (l[o + 1] = e / 21),
                (l[o + 2] = n.ok ? Math.min(1, g / 7) * Math.min(1, (2400 - v) / 600) : 0));
            }
          }
          a++;
        }
        if (i > 0.05 && y[3] > 0 && v < 2600 && o < this.lcap) {
          let t = o++ * 4,
            n = this.lD.iA.array,
            r = this.lD.iB.array,
            i = (d - e.x) / v,
            a = (f - e.z) / v,
            c = Math.abs(Math.sin(p) * -a + Math.cos(p) * i),
            l = 0.5 * (y[0] * c + y[1] * (1 - c)),
            u = 0.5 * (y[1] * c + y[0] * (1 - c));
          ((n[t] = d),
            (n[t + 1] = SEA_Y),
            (n[t + 2] = f),
            (n[t + 3] = -u * 0.8),
            (r[t] = l),
            (r[t + 1] = Math.min(v * 0.6, y[2] * 2.2 * Math.max(1, Math.min(6, (v / Math.max(20, e.y - SEA_Y)) * 0.9)))),
            (r[t + 2] = y[3]),
            (r[t + 3] = hash(s, 6)));
        }
      };
    for (let e of this.still) d(e.k, e.id, e.x, e.z, e.a + Math.sin(r * 0.05 + e.id) * (e.k === `cruise` || e.k === `cat` ? 0 : 0.05), e.c, 1, 0, null);
    for (let e of this.lanes) {
      if (e.m === `s`) {
        let t = e.L / e.v + 14,
          n = 2 * (t + 34);
        for (let i = 0; i < e.g; i++) {
          let a = (r) => {
              let a = (((r + (i * n) / e.g + hash(e.id, 1) * 50) % n) + n) % n,
                o = 0;
              a > t + 34 && ((a -= t + 34), (o = 1));
              let s = a < t,
                c = s ? this._run(e, a, t) : e.L,
                l = this._at(e, o ? e.L - c : c, {});
              return ((l.s = o ? -1 : 1), (l.ok = s && a > 4), (l.v = s ? Math.min(1, a / 14, (t - a) / 14) * e.v : 0), l);
            },
            o = a(r);
          d(e.k[i % e.k.length], e.id * 100 + i, o.x, o.z, Math.atan2(o.dx, o.dz), SPECS[e.k[0]][4][0], 1, o.v, (e) => {
            let t = a(r - e);
            return (t.s !== o.s && (t.ok = !1), t);
          });
        }
        continue;
      }
      let t = e.L / e.v,
        n = e.m === `l`,
        i = n ? t / e.g : e.g,
        a = r + hash(e.id, 2) * i,
        o = n ? 0 : Math.ceil((a - t) / i) - 1,
        c = n ? e.g - 1 : Math.floor(a / i) + 1;
      for (let r = o; r <= c; r++) {
        let o = n ? (a + r * i) % t : a - r * i - (hash(e.id, r) - 0.5) * i * 0.4;
        if (o < 0 || o >= t) continue;
        let c = e.id * 1e3 + (r & 511),
          l = e.k[((r % e.k.length) + e.k.length) % e.k.length],
          u = SPECS[l][4],
          f = this._at(e, o * e.v, s),
          p = n ? 1 : Math.min(1, o / 5, (t - o) / 5),
          m = (hash(c, 3) - 0.5) * (n ? 40 : 34);
        d(l, c, f.x - f.dz * m, f.z + f.dx * m, Math.atan2(f.dx, f.dz), u[Math.floor(hash(c, 5) * u.length)], p, e.v, (r) => {
          let i = o - r;
          n && (i = (i + t) % t);
          let a = this._at(e, Math.max(0, i) * e.v, {});
          return ((a.x -= a.dz * m), (a.z += a.dx * m), (a.s = 1), (a.ok = i > 0), a);
        });
      }
    }
    for (let e in this.sets) {
      let t = this.sets[e];
      if (((t.g.instanceCount = t.n), (t.m.visible = t.n > 0), t.n))
        for (let e in t.D) (t.D[e].clearUpdateRanges(), t.D[e].addUpdateRange(0, t.n * 4), (t.D[e].needsUpdate = !0));
    }
    (this.wake.geometry.setDrawRange(0, a * 21 * 6), (this.wake.visible = a > 0));
    for (let e of [this.wP, this.wA]) (e.clearUpdateRanges(), e.addUpdateRange(0, a * p8 * 6), (e.needsUpdate = !0));
    ((this.light.geometry.instanceCount = o), (this.light.visible = o > 0));
    for (let e in this.lD) (this.lD[e].clearUpdateRanges(), this.lD[e].addUpdateRange(0, o * 4), (this.lD[e].needsUpdate = !0));
  }
};
