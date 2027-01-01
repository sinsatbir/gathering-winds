// Building sites.
import * as THREE from 'three';
import { outOfSight } from './horizon.js';
import { groundAt } from './world.js';
import { Build } from './fair.js';
import { planWest, planOld, LINES } from './siteplan.js';

const y8 = [0.55, 0.33, 0.02];
const b8 = [0.52, 0.16, 0.02];
const x8 = [0.45, 0.03, 0.02];
const S8 = [0.62, 0.62, 0.6];
const C8 = [0.26, 0.27, 0.28];
const w8 = [0.22, 0.085, 0.04];
const T8 = [0.27, 0.262, 0.245];
const E8 = [0.025, 0.025, 0.028];
const D8 = [0.5, 0.62, 0.02];
const O8 = [0.4, 0.25, 0.17];
const k8 = [1, 0.88, 0.66];
const A8 = (() => {
  let e = 77;
  return () => (e = (e * 16807) % 0x7fffffff) / 0x7fffffff;
})();
const j8 = (e, t, n, r, i) => {
  let a = new THREE.Vector3(...t),
    o = new THREE.Vector3(...n).clone().sub(a),
    s = o.length();
  o.divideScalar(s);
  let c = new THREE.Vector3(0, 1, 0);
  (Math.abs(o.y) > 0.9 && c.set(1, 0, 0), c.cross(o).normalize());
  let l = o.clone().cross(c),
    u = Math.max(1, Math.round(s / r)),
    d = (e, t, n) => [
      a.x + o.x * s * e + ((c.x * t + l.x * n) * r) / 2,
      a.y + o.y * s * e + ((c.y * t + l.y * n) * r) / 2,
      a.z + o.z * s * e + ((c.z * t + l.z * n) * r) / 2,
    ];
  for (let [t, n, r, a] of [
    [-1, -1, 1, -1],
    [1, -1, 1, 1],
    [1, 1, -1, 1],
    [-1, 1, -1, -1],
  ])
    e.quad(d(0, t, n), d(0, r, a), d(1, r, a), d(1, t, n), i, 11, [
      [0, 0],
      [0, 1],
      [u, 1],
      [u, 0],
    ]);
};
const M8 = (e, t, n, r, i, a, o, s, c, l = 0, u = c, d = 0) => {
  let f = Math.cos(i),
    p = Math.sin(i),
    m = (e, i, a) => [t + f * e + p * a, n + i, r - p * e + f * a],
    h = a / 2,
    g = s / 2;
  (e.quad(m(h, 0, g), m(h, 0, -g), m(h, o, -g), m(h, o, g), c, l, [
    [0, 0],
    [s, 0],
    [s, o],
    [0, o],
  ]),
    e.quad(m(-h, 0, -g), m(-h, 0, g), m(-h, o, g), m(-h, o, -g), c, l, [
      [0, 0],
      [s, 0],
      [s, o],
      [0, o],
    ]),
    e.quad(m(-h, 0, g), m(h, 0, g), m(h, o, g), m(-h, o, g), c, l, [
      [0, 0],
      [a, 0],
      [a, o],
      [0, o],
    ]),
    e.quad(m(h, 0, -g), m(-h, 0, -g), m(-h, o, -g), m(h, o, -g), c, l, [
      [0, 0],
      [a, 0],
      [a, o],
      [0, o],
    ]),
    e.quad(m(-h, o, g), m(h, o, g), m(h, o, -g), m(-h, o, -g), u, d));
};
const N8 = {
  m: 3,
  frames: [[0, 19, [-322, -590]]],
  cranes: [
    [0, [-300, -632], 58, 44, y8],
    [0, [-338, -566], 47, 38, x8],
    [1, [-262, -566], 66, 46, y8],
    [2, [-240, -680], 42, 34, S8],
  ],
  diggers: [
    [0, [-282, -700], y8],
    [0, [-300, -660], b8],
    [0, [-345, -600], y8],
    [1, [-250, -590], y8],
    [1, [-262, -530], b8],
    [2, [-232, -650], y8],
    [0, [-275, -735], b8, !0],
    [1, [-280, -585], x8, !0],
    [2, [-245, -700], y8, !0],
  ],
  offices: [
    [0, [-318, -560]],
    [1, [-240, -515]],
    [2, [-215, -632]],
    [3, [-300, -460]],
  ],
  boxes: 26,
  store: 3,
  heaps: 9,
  stacks: 16,
  silos: [
    [0, [-290, -610]],
    [1, [-240, -560]],
  ],
  loos: 7,
  lights: 9,
  crew: 54,
  at: [-280, -610],
  a: 0.12,
};
const P8 = {
  polys: [
    [
      [-366, -2566],
      [-206, -2562],
      [-206, -2348],
      [-366, -2334],
    ],
    [
      [-196, -2562],
      [-10, -2558],
      [-10, -2372],
      [-196, -2348],
    ],
    [
      [0, -2556],
      [168, -2560],
      [168, -2392],
      [0, -2374],
    ],
    [
      [178, -2566],
      [334, -2572],
      [334, -2402],
      [178, -2392],
    ],
  ],
  m: 4,
  frames: [
    [0, 19, [-290, -2500]],
    [1, 19, [-110, -2500]],
    [2, 19, [84, -2500]],
    [3, 19, [262, -2500]],
    [0, 17, [-300, -2400]],
  ],
  cranes: [
    [0, [-262, -2478], 62, 46, y8],
    [0, [-330, -2420], 50, 38, x8],
    [1, [-140, -2466], 70, 48, S8],
    [1, [-60, -2530], 56, 42, y8],
    [2, [50, -2466], 64, 46, x8],
    [2, [120, -2530], 52, 40, y8],
    [3, [230, -2466], 72, 48, y8],
    [3, [300, -2530], 48, 36, x8],
  ],
  diggers: [
    [0, [-240, -2400], y8],
    [0, [-350, -2540], b8],
    [0, [-250, -2540], x8, !0],
    [1, [-60, -2430], y8],
    [1, [-170, -2400], b8],
    [1, [-30, -2480], y8, !0],
    [2, [30, -2420], y8],
    [2, [130, -2430], b8],
    [2, [150, -2480], b8, !0],
    [3, [200, -2430], y8],
    [3, [310, -2440], y8],
    [3, [200, -2540], x8, !0],
    [1, [-190, -2540], y8],
    [3, [280, -2420], b8],
  ],
  offices: [
    [0, [-226, -2362]],
    [1, [-30, -2392]],
    [2, [20, -2396]],
    [3, [320, -2420]],
    [1, [-180, -2370]],
    [2, [150, -2410]],
  ],
  boxes: 74,
  store: 1,
  heaps: 26,
  stacks: 52,
  silos: [
    [0, [-240, -2450]],
    [1, [-90, -2440]],
    [2, [100, -2440]],
    [3, [250, -2440]],
  ],
  loos: 14,
  lights: 20,
  crew: 96,
  at: [-20, -2460],
  a: 1.52,
};
export const Site = class {
  constructor(e, t, n, r = !1) {
    let i = (this.cfg = r ? P8 : N8),
      a = n.J,
      o = n.sites,
      s = r ? i.polys : a.site,
      c = [],
      l;
    if (r) {
      for (let e of s) {
        let t = e.map((e) => e[0]),
          n = e.map((e) => e[1]);
        for (let e = Math.min(...t) + 2; e < Math.max(...t); e += 4) for (let t = Math.min(...n) + 2; t < Math.max(...n); t += 4) c.push([e, t, groundAt(e, t)]);
      }
      l = c.length;
    } else {
      if (!s || !o) return;
      (a.spots[0], (l = a.spots[1]));
      for (let e = 0; e < l; e++) c.push([o[e * 3], o[e * 3 + 1], o[e * 3 + 2]]);
    }
    let u = (e, t, n = 7) => {
        if (r) return groundAt(e, t);
        let i = c
          .filter((r) => Math.hypot(r[0] - e, r[1] - t) < n)
          .map((e) => e[2])
          .sort((e, t) => e - t);
        return i.length ? i[i.length >> 1] : null;
      },
      d = (e, t, n) => {
        let r = !1;
        for (let i = 0, a = e.length - 1; i < e.length; a = i++)
          e[i][1] > n != e[a][1] > n && t < ((e[a][0] - e[i][0]) * (n - e[i][1])) / (e[a][1] - e[i][1]) + e[i][0] && (r = !r);
        return r;
      },
      f = (e, t, n, r) => {
        for (let i = 0; i < 8; i++) if (!d(e, t + Math.cos(i * 0.785) * r, n + Math.sin(i * 0.785) * r)) return !1;
        return !0;
      },
      p = [],
      m = (e, t, n = null) => {
        let r = s[e],
          i = null,
          a = 1e9;
        for (let e = 0; e < 260; e++) {
          let e = c[Math.floor(A8() * l)],
            o = e[0] + A8() * 3 - 1.5,
            s = e[1] + A8() * 3 - 1.5;
          if (!d(r, o, s) || !f(r, o, s, t * 0.85) || p.some((e) => Math.hypot(e[0] - o, e[1] - s) < e[2] + t)) continue;
          let m = u(o, s);
          if (m === null || Math.abs(e[2] - m) > 1) continue;
          let h = n ? Math.hypot(n[0] - o, n[1] - s) : A8();
          if ((h < a && ((a = h), (i = [o, m, s])), !n)) break;
        }
        return (i && p.push([i[0], i[2], t]), i);
      },
      h = new Build(),
      g = (this.group = new THREE.Group());
    ((g.name = `site`), e.add(g));
    const plan = (this.plan = r ? planWest(s) : planOld(s, i.a)), gy = (e, t) => { const a = []; for (const [i, o] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) a.push(u(e + i, t + o) ?? groundAt(e + i, t + o)); return a.sort((e, t) => e - t)[2]; };
    let _ = i.a,
      v = (e, n, r = 0) => {
        let i = new THREE.Mesh(e.geo(), t.mat2);
        return (i.position.set(...n), (i.rotation.y = r), (i.userData.still = !0), g.add(i), i);
      };
    s.forEach((e, t) => {
      for (let n = 0; n < e.length; n++) {
        let i = e[n],
          a = e[(n + 1) % e.length],
          o = Math.hypot(a[0] - i[0], a[1] - i[1]),
          s = Math.max(1, Math.round(o / 6)),
          c = u(i[0], i[1], 14);
        for (let e = 0; e < s; e++) {
          let n = e / s,
            o = (e + 1) / s,
            l = i[0] + (a[0] - i[0]) * n,
            d = i[1] + (a[1] - i[1]) * n,
            f = i[0] + (a[0] - i[0]) * o,
            p = i[1] + (a[1] - i[1]) * o,
            m = u(f, p, 14) ?? c;
          c === null
            ? (c = m)
            : m !== null &&
              (h.quad([l, c - 0.6, d], [f, m - 0.6, p], [f, m + 2.5, p], [l, c + 2.5, d], S8, 20, [
                  [0, 0],
                  [6, 0],
                  [6, 3],
                  [0, 3],
                ]),
              h.tube([l, c, d], [l, c + 2.7, d], 0.06, 0.06, C8, 0, 4),
              e % 4 == 1 && (h.tube([l, c + 2.5, d], [l, c + 3.3, d], 0.03, 0.03, C8, 0, 4), h.ball(l, c + 3.35, d, 0.13, [1, 0.45, 0.08], 5, 3)),
              (c = m));
        }
      }
    });
    for (const S of plan.P) for (const [fx, fz, fa] of S.frames) {
      // the house going up: floors and columns of clean concrete, safety nets round it, glass already in the lowest floors
      const t = gy(fx, fz), ca = Math.cos(fa), sa = Math.sin(fa), at = (a, b) => [fx + ca * a + sa * b, fz - sa * a + ca * b], F = r ? 7 + 2 * (S.k % 3) : 6, FH = 4.1, HW = 10.5, HL = 15; M8(h, fx, t - 0.6, fz, fa, 23, 0.85, 32, T8, 19, T8, 19); const y0 = t + 0.25;
      for (let e = 0; e < F; e++) {
        const top = e === F - 1, l = top ? 16 : 30, o = at(0, top ? -7 : 0); M8(h, o[0], y0 + e * FH + 3.82, o[1], fa, 21.4, 0.3, l + 0.4, T8, 19, T8, 19);
        for (let n = 0; n < 4; n++) for (let q = 0; q < (top ? 3 : 5); q++) { const a = at(-9.6 + n * 6.4, -14 + q * 7); M8(h, a[0], y0 + e * FH, a[1], fa, 0.75, 3.85, 0.75, T8, 19); if (top || (e === F - 2 && q > 2)) for (const [i, j] of [[0.22, 0.22], [-0.22, 0.22], [0.22, -0.22], [-0.22, -0.22]]) h.tube([a[0] + i, y0 + e * FH + 4.1, a[1] + j], [a[0] + i, y0 + e * FH + 5.3, a[1] + j], 0.035, 0.035, w8, 0, 3); }
        { const c = at(0, -3); M8(h, c[0], y0 + e * FH, c[1], fa, 5.5, 4.1, 7, [0.23, 0.225, 0.21], 19); }      // the core with the lifts
        const y1 = y0 + e * FH, side = (p, q, len) => { const w = [[p[0], y1, p[1]], [q[0], y1, q[1]], [q[0], y1 + 4.05, q[1]], [p[0], y1 + 4.05, p[1]]]; if (e < F - 5) h.quad(...w, [0.05, 0.08, 0.09], 21, [[0, e * 4.05], [len, e * 4.05], [len, e * 4.05 + 4.05], [0, e * 4.05 + 4.05]]); else if (e < F - 1) h.quad(...w, [0.010, 0.090, 0.060], 17, [[0, 0], [len, 0], [len, 4.05], [0, 4.05]]); };
        const P = [at(-HW - 0.25, -HL - 0.25), at(HW + 0.25, -HL - 0.25), at(HW + 0.25, HL + 0.25), at(-HW - 0.25, HL + 0.25)]; side(P[0], P[1], 21.5); side(P[1], P[2], 30.5); side(P[2], P[3], 21.5); side(P[3], P[0], 30.5);
        if (e < F - 1) for (let n = 0; n < 3; n++) { const q = at((n - 1) * 6, -10 + n * 9); h.tube([q[0], y1 + 3.68, q[1]], [q[0], y1 + 3.78, q[1]], 0.35, 0.35, k8, 5, 6); }
      }
      { const y = y0 + (F - 1) * FH + 4.1, P = [at(-10.4, 1), at(10.4, 1), at(10.4, 14.8), at(-10.4, 14.8)]; for (let n = 0; n < 4; n++) { const p = P[n], q = P[(n + 1) % 4]; for (const d of [0.55, 1.1]) h.tube([p[0], y - 4.1 + d + 0.02, p[1]], [q[0], y - 4.1 + d + 0.02, q[1]], 0.03, 0.03, y8, 0, 4); } }      // rails round the open deck
      { const q = at(HW + 1.6, 6); M8(h, q[0], t, q[1], fa, 1.7, (F - 1) * FH + 3, 1.7, y8, 11); }      // the hoist
    }
    this.blocks = []; for (const S of plan.P) for (const [fx, fz, fa] of S.frames) this.blocks.push([fx, fz, fa, 11, 15.5, gy(fx, fz) + (r ? 7 + 2 * (S.k % 3) : 6) * 4.1]);
    // the foundations: columns begun in rows, and the walls of a core
    for (const S of plan.P) for (const R of S.rafts) for (let a = 5; a < R.w - 3; a += 7.5) for (let b = 5; b < R.h - 14; b += 7.5) { const [x, z] = R.at(a, b), y = gy(x, z), up = a > R.w * 0.62, hh = up ? 3.4 : 0.5; M8(h, x, y - 0.3, z, S.ang, 0.8, hh + 0.3, 0.8, T8, 19); for (const [i, j] of [[0.22, 0.22], [-0.22, 0.22], [0.22, -0.22], [-0.22, -0.22]]) h.tube([x + i, y + hh, z + j], [x + i, y + hh + 1.3, z + j], 0.035, 0.035, w8, 0, 3); }
    this.cranes = [];
    for (const S of plan.P) for (let [cx0, cz0, r, a] of S.cranes) {
      const o = this.cranes.length % 2 ? x8 : y8;
      let [s, c, l] = [cx0, gy(cx0, cz0), cz0];
      (M8(h, s, c, l, 0, 5, 1, 5, T8), j8(h, [s, c + 1, l], [s, c + r, l], 1.9, o));
      let u = new Build();
      (j8(u, [0, 0, 0], [0, 7.5, 0], 1.5, o),
        j8(u, [0, 1.4, 1], [0, 1.4, a], 1.25, o),
        j8(u, [0, 1.4, -1], [0, 1.4, -13], 1.25, o),
        M8(u, 0, -0.6, -11.6, 0, 1.6, 2.4, 2.6, T8),
        M8(u, 1.5, -0.6, 1.4, 0, 1.3, 2, 1.7, S8, 14));
      for (let e of [a * 0.4, a * 0.85, -11]) u.tube([0, 7.4, 0], [0, 2, e], 0.035, 0.035, E8, 0, 3);
      (u.ball(0, 7.8, 0, 0.28, [1, 0.06, 0.03], 5, 4), u.ball(0, 2.2, a, 0.24, [1, 0.06, 0.03], 5, 4));
      for (let e = 1; e < 6; e++) u.ball(0.6, 0.7, (e * a) / 6, 0.15, k8, 5, 3);
      let d = v(u, [s, c + r, l]),
        f = new Build(),
        p = r - 9;
      if (
        (f.tube([0.1, 0, 0], [0.1, -p, 0], 0.025, 0.025, E8, 0, 3),
        f.tube([-0.1, 0, 0], [-0.1, -p, 0], 0.025, 0.025, E8, 0, 3),
        M8(f, 0, -0.4, 0, 0, 1.3, 0.7, 1.6, E8),
        M8(f, 0, -p - 0.6, 0, 0, 0.5, 0.8, 0.5, y8),
        this.cranes.length % 2 == 0)
      )
        for (let e = 0; e < 5; e++) f.tube([-0.5 + e * 0.25, -p - 2.6, -5.5], [-0.5 + e * 0.25, -p - 2.6, 5.5], 0.09, 0.09, w8, 0, 4);
      else M8(f, 0, -p - 3.2, 0, 0, 2, 1.7, 1.7, b8, 12);
      for (let e of [-4, 4]) f.tube([0, -p - 0.5, 0], [0, -p - 2.5, e * (this.cranes.length % 2 ? 0.18 : 1)], 0.02, 0.02, E8, 0, 3);
      let g = new THREE.Mesh(f.geo(), t.mat2);
      ((g.userData.still = !0), d.add(g), this.cranes.push({ m: d, hk: g, J: a, a: A8() * 6, s: 0.05 + A8() * 0.03 }));
    }
    let y = (e, t, n, r, i, a, o = 0) => {
        for (let s = 0; s + 1 < t.length; s++) {
          let [c, l, u, d] = [t[s], t[s + 1], n[s], n[s + 1]],
            f = (t, n) => e(t, n[1], n[0]);
          (h.quad(f(i, c), f(i, u), f(i, d), f(i, l), a, o),
            h.quad(f(r, u), f(r, c), f(r, l), f(r, d), a, o),
            h.quad(f(r, c), f(i, c), f(i, l), f(r, l), a, o),
            h.quad(f(i, u), f(r, u), f(r, d), f(i, d), a, o));
        }
        let s = t.length - 1,
          c = (s, c) => {
            let l = e(r, t[s][1], t[s][0]),
              u = e(i, t[s][1], t[s][0]),
              d = e(i, n[s][1], n[s][0]),
              f = e(r, n[s][1], n[s][0]);
            c ? h.quad(l, u, d, f, a, o) : h.quad(u, l, f, d, a, o);
          };
        (c(0, !0), c(s, !1));
      },
      b = (e, t, n, r, turn) => {
        let [a, o, s] = [t[0], gy(t[0], t[1]), t[1]],
          c = turn,
          l = Math.cos(c),
          u = Math.sin(c),
          d = (e, t, n) => [a + l * e + u * n, o + t, s - u * e + l * n],
          f = n.map((e) => e * 0.55);
        for (let e of [1, -1]) {
          let t = [],
            n = 0.44,
            r = 1.62;
          for (let e = 0; e <= 8; e++) {
            let r = Math.PI / 2 + (e / 8) * Math.PI;
            t.push([-1.62 + Math.cos(r) * n, 0.47 + Math.sin(r) * n]);
          }
          for (let e = 0; e <= 8; e++) {
            let i = -Math.PI / 2 + (e / 8) * Math.PI;
            t.push([r + Math.cos(i) * n, 0.47 + Math.sin(i) * n]);
          }
          t.push(t[0]);
          let i = e * 1.15 - 0.3,
            a = e * 1.15 + 0.3;
          for (let e = 0; e + 1 < t.length; e++)
            h.quad(d(a, t[e][1], t[e][0]), d(i, t[e][1], t[e][0]), d(i, t[e + 1][1], t[e + 1][0]), d(a, t[e + 1][1], t[e + 1][0]), [0.05, 0.048, 0.045]);
          for (let t of [0.93, 0.03])
            for (let n = 0; n < 14; n++) {
              let i = d(e * 1.15, 0, -1.62 + ((n + 0.5) * r) / 7);
              M8(h, i[0], o + t - 0.02, i[2], c, 0.64, 0.05, 0.07, [0.09, 0.085, 0.08]);
            }
          for (let e of [i, a])
            for (let [t, n] of [
              [-1.62, 0.36],
              [r, 0.36],
              [-0.95, 0.2],
              [-0.48, 0.2],
              [0, 0.2],
              [0.48, 0.2],
              [0.95, 0.2],
            ])
              h.tube(d(e - 0.02, n === 0.36 ? 0.47 : 0.25, t), d(e + 0.02, n === 0.36 ? 0.47 : 0.25, t), n, n, n === 0.36 ? f : [0.12, 0.115, 0.11], 0, 12);
          let s = d(e * 1.15, 0, 0);
          (M8(h, s[0], o + 0.36, s[2], c, 0.42, 0.36, 2.7, f), M8(h, s[0], o + 0.1, s[2], c, 0.5, 0.74, 3.3, [0.035, 0.033, 0.03]));
        }
        {
          let e = d(0, 0, 0);
          (M8(h, e[0], o + 0.42, e[2], c, 1.9, 0.4, 1.7, f),
            h.lathe(
              a,
              o,
              s,
              [
                [0.8, 0.78],
                [1.06, 0.78],
              ],
              [0.1, 0.1, 0.1],
              0,
              18,
            ));
        }
        ((h.spin = [a, s, 0.23 + A8() * 0.12, -1]),
          y(
            d,
            [
              [-2.95, 1.12],
              [-2.72, 1.05],
              [-1.2, 1.05],
              [1.45, 1.05],
            ],
            [
              [-2.95, 1.92],
              [-2.62, 2.22],
              [-1.2, 2.34],
              [0.15, 2.3],
            ],
            -1.3,
            1.3,
            n,
          ),
          y(
            d,
            [
              [-3.12, 1.2],
              [-2.95, 1.02],
              [-2.5, 1.02],
            ],
            [
              [-3.12, 1.95],
              [-2.95, 2.12],
              [-2.5, 2.16],
            ],
            -1.34,
            1.34,
            E8,
          ),
          y(
            d,
            [
              [0.1, 1.05],
              [1.62, 1.05],
            ],
            [
              [0.1, 1.95],
              [1.62, 1.55],
            ],
            0.62,
            1.3,
            n,
          ));
        for (let e of [-1.312, 1.312])
          for (let t = 0; t < 6; t++) {
            let n = d(e, 0, -2.2 + t * 0.17);
            M8(h, n[0], o + 1.35, n[2], c, 0.02, 0.6, 0.09, E8);
          }
        {
          let e = d(0, 0, -0.55);
          M8(h, e[0], o + 1.38, e[2], c, 2.64, 0.13, 3.2, [0.05, 0.05, 0.05]);
        }
        for (let e of [-2.2, -1.2, -0.2]) for (let t of [1.24, -1.24]) (t > 0 || e < -1) && h.tube(d(t, 2.25, e), d(t, 3, e), 0.022, 0.022, C8, 0, 4);
        (h.tube(d(1.24, 3, -2.2), d(1.24, 3, -0.2), 0.022, 0.022, C8, 0, 4),
          h.tube(d(0.75, 2.3, -1.9), d(0.75, 3.05, -1.95), 0.07, 0.06, [0.1, 0.1, 0.1], 0, 8),
          h.ball(...d(-0.75, 3.22, 0.1), 0.1, [1, 0.45, 0.06], 5, 5));
        {
          let e = [0.028, 0.042, 0.05],
            t = -1.28,
            r = -0.36;
          (y(
            d,
            [
              [-0.15, 1.08],
              [1.55, 1.08],
            ],
            [
              [-0.15, 1.72],
              [1.62, 1.55],
            ],
            t,
            r,
            n,
          ),
            y(
              d,
              [
                [-0.13, 1.72],
                [1.6, 1.55],
              ],
              [
                [-0.08, 3.02],
                [1.3, 3.02],
              ],
              -1.25,
              -0.39,
              e,
              14,
            ),
            y(
              d,
              [
                [-0.2, 3],
                [1.42, 3],
              ],
              [
                [-0.12, 3.14],
                [1.34, 3.12],
              ],
              -1.31,
              -0.32999999999999996,
              n,
            ));
          for (let e of [t, r])
            for (let [t, n] of [
              [
                [-0.13, 1.7],
                [-0.08, 3.02],
              ],
              [
                [1.62, 1.54],
                [1.31, 3.02],
              ],
              [
                [0.72, 1.62],
                [0.66, 3.02],
              ],
            ])
              h.tube(d(e, t[1], t[0]), d(e, n[1], n[0]), 0.04, 0.04, [0.05, 0.05, 0.05], 0, 4);
          for (let e of [-1.1300000000000001, -0.51]) h.ball(...d(e, 3.2, 1.3), 0.075, k8, 5, 5);
          h.tube(d(t, 2.5, 1.5), d(-1.56, 2.55, 1.68), 0.018, 0.018, E8, 0, 3);
          {
            let e = d(-1.58, 0, 1.68);
            M8(h, e[0], o + 2.35, e[2], c, 0.2, 0.36, 0.04, E8);
          }
        }
        if (r) {
          (j8(h, d(0.5, 1, 2.2), d(0.5, 21, 2.6), 0.95, n), h.tube(d(0.5, 0.1, 3.2), d(0.5, 17, 3.4), 0.42, 0.42, C8, 0, 12));
          for (let e = 0; e < 11; e++) h.tube(d(0.5, 0.5 + e * 0.62, 3.2), d(0.5, 0.62 + e * 0.62, 3.2), 0.6, 0.6, C8, 0, 12);
          {
            let e = d(0.5, 0, 3.1);
            M8(h, e[0], o + 15.5, e[2], c, 1.3, 1.9, 1.5, n);
          }
          (h.tube(d(0.5, 21, 2.7), d(0.5, 2.2, -1.8), 0.03, 0.03, E8, 0, 3),
            h.tube(d(0.5, 11, 2), d(0.5, 2, 0.2), 0.12, 0.12, C8, 0, 8),
            h.ball(...d(0.5, 21.4, 2.6), 0.2, [1, 0.1, 0.05], 5, 3));
        } else {
          let e = 0.15;
          (y(
            d,
            [
              [0.9, 1.45],
              [1.75, 2.7],
              [2.75, 3.75],
              [4.15, 4.15],
              [4.95, 3.95],
            ],
            [
              [0.6, 1.95],
              [1.25, 3.25],
              [2.45, 4.42],
              [4.15, 4.62],
              [5.05, 4.25],
            ],
            -0.06,
            0.36,
            n,
          ),
            y(
              d,
              [
                [4.35, 4.62],
                [5, 3.55],
                [5.85, 1.45],
              ],
              [
                [4.75, 4.95],
                [5.42, 3.95],
                [6.08, 1.5],
              ],
              -0.020000000000000018,
              0.32,
              n,
            ));
          let t = (e, t, r = 0.085) => {
            let i = [0, 1, 2].map((n) => e[n] + (t[n] - e[n]) * 0.58);
            (h.tube(e, i, r, r, n, 0, 8), h.tube(i, t, r * 0.55, r * 0.55, [0.62, 0.63, 0.64], 0, 7));
          };
          for (let n of [-0.32, 0.32]) t(d(e + n, 1.25, 1.55), d(e + n, 3.35, 2.35));
          (t(d(e, 4.62, 2.9), d(e, 4.92, 4.55)), t(d(e, 4.05, 5.35), d(e, 1.95, 6.25), 0.07));
          for (let t of [-0.09, 0.09])
            (h.tube(d(e + t, 2.05, 0.7), d(e + t, 4.55, 2.5), 0.022, 0.022, E8, 0, 3), h.tube(d(e + t, 4.55, 2.5), d(e + t, 4.72, 4.2), 0.022, 0.022, E8, 0, 3));
          for (let [e, t] of [
            [4.88, 4.1],
            [5.98, 1.5],
            [0.78, 1.7],
          ])
            h.tube(d(-0.12000000000000002, t, e), d(0.42000000000000004, t, e), 0.1, 0.1, E8, 0, 10);
          for (let t of [1, -1])
            y(
              d,
              [
                [1.35, 3],
                [2.4, 4],
              ],
              [
                [1.42, 3.1],
                [2.45, 4.12],
              ],
              e + t * 0.216 - 0.004,
              e + t * 0.216 + 0.004,
              [0.04, 0.04, 0.04],
            );
          y(
            d,
            [
              [6.42, 1.62],
              [6.72, 1.05],
              [6.45, 0.45],
              [5.85, 0.22],
              [5.3, 0.42],
            ],
            [
              [6.34, 1.52],
              [6.6, 1.05],
              [6.36, 0.55],
              [5.85, 0.33],
              [5.32, 0.48],
            ],
            -0.4,
            0.7000000000000001,
            [0.1, 0.095, 0.09],
          );
          for (let t of [-0.55, 0.55])
            y(
              d,
              [
                [6.4, 1.6],
                [6.7, 1.05],
                [6.42, 0.48],
                [5.85, 0.25],
                [5.42, 0.4],
              ],
              [
                [6, 1.45],
                [5.85, 1.1],
                [5.75, 0.85],
                [5.6, 0.7],
                [5.4, 0.46],
              ],
              e + t - 0.02,
              e + t + 0.02,
              [0.12, 0.11, 0.1],
            );
          for (let e = 0; e < 5; e++) h.tube(d(-0.29000000000000004 + e * 0.22, 0.44, 5.36), d(-0.29000000000000004 + e * 0.22, 0.56, 5.06), 0.05, 0.02, C8, 0, 4);
          (h.tube(d(e, 1.55, 6.3), d(e, 1.95, 6.25), 0.06, 0.06, E8, 0, 5),
            y(
              d,
              [
                [5.95, 0.75],
                [6.5, 0.75],
              ],
              [
                [5.95, 0.98],
                [6.5, 1.12],
              ],
              -0.35,
              0.65,
              [0.2, 0.125, 0.07],
              13,
            ));
        }
        h.spin = [0, 0, 0, 0];
      };
    for (const S of plan.P) for (const [x, z, kind, drill, a] of S.diggers) b(S.k, [x, z], kind ? b8 : y8, drill, a);
    for (const S of plan.P) for (const [x, z, a] of S.offices) {      // two floors of cabins, a stair, a sign
      const y = gy(x, z), c = Math.cos(a), q = Math.sin(a), W = (u, w) => [x + c * u + q * w, z - q * u + c * w]; for (let f = 0; f < 2; f++) for (let n = -2; n <= 2; n++) { const p = W(0, n * 2.55); M8(h, p[0], y + 0.15 + f * 2.75, p[1], a, 6, 2.7, 2.45, f ? S8 : [0.52, 0.55, 0.56], 14, [0.42, 0.43, 0.43]); }
      for (let n = 0; n < 9; n++) { const p = W(3.8, -4.6 + n * 0.62); M8(h, p[0], y + 0.15 + n * 0.32, p[1], a, 1.1, 0.06, 0.6, C8); } { const p = W(3.6, 2.6); M8(h, p[0], y + 2.8, p[1], a, 1.2, 0.08, 7.6, C8); for (const w of [-1.1, 6.3]) h.tube([...((e) => [e[0], y, e[1]])(W(4.1, w))], [...((e) => [e[0], y + 3.8, e[1]])(W(4.1, w))], 0.05, 0.05, y8, 0, 5); const e0 = W(4.1, -1.1), e1 = W(4.1, 6.3); h.tube([e0[0], y + 3.8, e0[1]], [e1[0], y + 3.8, e1[1]], 0.04, 0.04, y8, 0, 5); }
    }
    // containers: ribs, posts, doors with their bars, the name of an (invented) line
    const cont = (x, y, z, a, line, no) => {
      const c = Math.cos(a), q = Math.sin(a), W = (u, v, w) => [x + c * u + q * w, y + v, z - q * u + c * w], hw = 1.22, hl = 3.03, H = 2.59, C = LINES[line][1], id = 10 * (line + 8 * (no % 11)), D = C.map((e) => e * 0.8);
      for (const e of [1, -1]) h.quad(W(e * hw, 0, e * hl), W(e * hw, 0, -e * hl), W(e * hw, H, -e * hl), W(e * hw, H, e * hl), C, 12, [[0, id], [6.06, id], [6.06, id + H], [0, id + H]]);
      h.quad(W(-hw, 0, hl), W(hw, 0, hl), W(hw, H, hl), W(-hw, H, hl), C, 15, [[0, id], [2.44, id], [2.44, id + H], [0, id + H]]); h.quad(W(hw, 0, -hl), W(-hw, 0, -hl), W(-hw, H, -hl), W(hw, H, -hl), C, 12, [[20, id], [22.44, id], [22.44, id + H], [20, id + H]]);
      h.quad(W(-hw, H, hl), W(hw, H, hl), W(hw, H, -hl), W(-hw, H, -hl), D, 16, [[0, 0], [2.44, 0], [2.44, 6.06], [0, 6.06]]);
      for (const i of [-1, 1]) for (const j of [-1, 1]) { const p = W(i * (hw - 0.03), 0, j * (hl - 0.03)); M8(h, p[0], y - 0.02, p[2], a, 0.19, H + 0.05, 0.19, D); }
      for (const j of [-1, 1]) for (const v of [0.02, H - 0.13]) { const p = W(0, 0, j * (hl + 0.005)); M8(h, p[0], y + v, p[2], a, 2.3, 0.13, 0.08, D); } for (const i of [-1, 1]) for (const v of [0.02, H - 0.1]) { const p = W(i * (hw + 0.005), 0, 0); M8(h, p[0], y + v, p[2], a, 0.07, 0.11, 5.8, D); }
    };
    for (const S of plan.P) for (const [x, z, a, hi, no] of S.boxes) { const y = gy(x, z) + 0.12; for (let e = 0; e < hi; e++) cont(x, y + e * 2.63, z, a + (e ? 0.012 * ((no % 3) - 1) : 0) + (no % 2 ? Math.PI : 0), (no * 5 + e * 3 + S.k) % 8, no * 3 + e); }
    // bins of concrete blocks with sand, gravel and stone
    for (const S of plan.P) for (const [x, z, a, kind] of S.bins) { const y = gy(x, z), c = Math.cos(a), q = Math.sin(a), W = (u, w) => [x + c * u + q * w, z - q * u + c * w]; for (const e of [-3.7, 3.7]) { const p = W(0, e); M8(h, p[0], y - 0.3, p[1], a, 8, 1.9, 0.6, T8, 19); } { const p = W(-3.8, 0); M8(h, p[0], y - 0.3, p[1], a, 0.6, 1.9, 7.6, T8, 19); } { const p = W(-0.6, 0); h.lathe(p[0], y - 0.1, p[1], [[0, 3.3], [0.7, 2.5], [1.35, 1.35], [1.8, 0.3], [1.85, 0]], [[0.42, 0.33, 0.2], [0.33, 0.32, 0.3], [0.46, 0.44, 0.4]][kind % 3], 13, 16); } }
    { const L = []; for (const S of plan.P) for (const p of S.stacks) L.push(p); var stackL = L; }
    for (let e = 0; e < stackL.length; e++) {
      let [n, a0, o, u0] = stackL[e], r = gy(n, a0) + 0.1, a = a0,
        s = Math.cos(o),
        c = Math.sin(o),
        l = (e, t, i) => [n + s * e + c * i, r + t, a - c * e + s * i],
        u = u0;
      if (u === 0)
        for (let e = 0; e < 14; e++)
          h.tube(l(-0.7 + (e % 7) * 0.23, 0.35 + Math.floor(e / 7) * 0.22, -4.4), l(-0.7 + (e % 7) * 0.23, 0.35 + Math.floor(e / 7) * 0.22, 4.4), 0.075, 0.075, w8, 0, 4);
      else if (u === 1)
        for (let e = 0; e < 3; e++)
          for (let t = 0; t < 4 - e; t++)
            h.tube(
              l(-1.35 + t * 0.92 + e * 0.46, 0.46 + e * 0.8, -3.6),
              l(-1.35 + t * 0.92 + e * 0.46, 0.46 + e * 0.8, 3.6),
              0.45,
              0.45,
              e % 2 ? T8 : [0.3, 0.31, 0.31],
              0,
              10,
            );
      else if (u === 2)
        for (let e = 0; e < 4; e++)
          for (let t = 0; t < 3; t++) {
            let n = l(-0.9 + t * 0.9, 0, 0);
            M8(h, n[0], r + 0.15 + e * 0.42, n[2], o, 0.32, 0.36, 8.5, [0.19, 0.036, 0.022]);
          }
      else
        for (let e = 0; e < 5; e++) {
          let t = l(0, 0, 0);
          M8(h, t[0], r + 0.1 + e * 0.24, t[2], o + (e % 2) * 0.03, 1.3, 0.2, 2.5, [0.42, 0.28, 0.13]);
        }
    }
    for (const S of plan.P) for (const [sx, sz] of S.silos) {
      const n = [sx, gy(sx, sz), sz];
      {
        for (let e of [-1.7, 1.7]) {
          h.lathe(
            n[0] + e,
            n[1],
            n[2],
            [
              [2.6, 0.3],
              [4.2, 1.4],
              [10.5, 1.4],
              [11.2, 0.4],
            ],
            S8,
            0,
            14,
          );
          for (let t = 0; t < 4; t++)
            h.tube(
              [n[0] + e + Math.cos(t * 1.57) * 1.2, n[1], n[2] + Math.sin(t * 1.57) * 1.2],
              [n[0] + e + Math.cos(t * 1.57) * 1.2, n[1] + 4.6, n[2] + Math.sin(t * 1.57) * 1.2],
              0.1,
              0.1,
              C8,
              0,
              4,
            );
        }
      }
    }
    for (const S of plan.P) for (const [x, z, a, e] of S.loos) M8(h, x, gy(x, z), z, a, 1.1, 2.2, 1.1, e % 2 ? [0.03, 0.16, 0.32] : [0.03, 0.22, 0.15], 0, S8);
    this.pools = [];
    for (const S of plan.P) for (const [n, a, e] of S.lights) {
      const r = gy(n, a);
      (M8(h, n, r, a, e, 1.4, 1.2, 2.2, y8), j8(h, [n, r + 1.2, a], [n, r + 9.5, a], 0.4, C8));
      for (let [t, i] of [
        [-0.6, 0],
        [0.6, 0],
        [-0.6, 0.6],
        [0.6, 0.6],
      ])
        M8(h, n + Math.cos(e) * t, r + 9.4 + i, a - Math.sin(e) * t, e, 0.5, 0.42, 0.25, k8, 5, k8, 5);
      this.pools.push([n + Math.sin(e) * 7, r, a + Math.cos(e) * 7, 0]);
    }
    n.warm && n.warm.push(...this.pools);
    const crew = plan.P.flatMap((S) => S.crew);
    for (let e = 0; e < crew.length; e++) {
      let [n, a] = crew[e],
        r = gy(n, a),
        o = A8() * 6.28,
        s = Math.cos(o),
        c = Math.sin(o),
        l = (e, t, i) => [n + s * e + c * i, r + t, a - c * e + s * i],
        u = A8() < 0.5 ? 0.22 : 0.05,
        d = e % 5 == 0 ? b8 : D8,
        f = A8() < 0.25 ? 0.35 : 0;
      for (let e of [1, -1])
        (h.tube(l(e * 0.1, 0.03, e * u), l(e * 0.09, 0.88, 0), 0.075, 0.095, [0.03, 0.04, 0.09], 0, 5),
          h.tube(l(e * 0.22, 1.36 - f * 0.3, f), l(e * 0.25, 0.98 - f, 0.18 + f + (e > 0 ? 0.1 : 0)), 0.052, 0.045, d, 0, 5));
      (h.tube(l(0, 0.86, 0), l(0, 1.42 - f * 0.3, f), 0.17, 0.19, d, 0, 7),
        h.tube(l(0, 1.1 - f * 0.12, f * 0.45), l(0, 1.17 - f * 0.15, f * 0.55), 0.195, 0.195, [0.75, 0.75, 0.72], 0, 7),
        h.ball(...l(0, 1.58 - f * 0.35, 0.02 + f * 1.2), 0.105, O8, 0, 5),
        h.ball(...l(0, 1.665 - f * 0.35, f * 1.25), 0.135, [S8, [0.6, 0.42, 0.03], [0.03, 0.12, 0.4], x8][e % 4], 0, 5));
    }
    ((this.mesh = new THREE.Mesh(h.geo(), t.mat)),
      (this.mesh.userData.still = !0),
      (this.mesh.frustumCulled = !0),
      g.add(this.mesh),
      (this.t = 0),
      (this.tris = h.I.length / 3));
  }
  update(e, t) {
    if (!this.group) return;
    let n = Math.hypot(e.x - this.cfg.at[0], e.z - this.cfg.at[1]);
    if (((this.group.visible = n < (this.cfg.polys ? 2300 : 3200) && !(n > 480 && outOfSight(this.cfg.at[0], 12, this.cfg.at[1], this.cfg.polys ? 380 : 190, 85))), n > 1500 || !this.group.visible)) return;
    let r = (this.t += t);
    for (let e of this.cranes)
      ((e.m.rotation.y = e.a + 1.5 * Math.sin(r * e.s) + 0.4 * Math.sin(r * e.s * 2.7 + e.a)),
        e.hk.position.set(0, 0.9, e.J * (0.55 + 0.3 * Math.sin(r * 0.07 + e.a))),
        (e.hk.scale.y = 0.62 + 0.36 * Math.sin(r * 0.09 + e.a * 2)));
  }
};
