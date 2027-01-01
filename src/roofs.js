// Machinery on the roofs.
import * as THREE from 'three';
import { shared, LIGHT } from './citylight.js';
import { NOISE_TEX, ATMOS, SHADOW } from './glsl.js';

const rng = (e) => () => {
  e = (e + 0x6d2b79f5) | 0;
  let t = Math.imul(e ^ (e >>> 15), 1 | e);
  return ((t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t), ((t ^ (t >>> 14)) >>> 0) / 4294967296);
};
const inside = (e, t, n) => {
  let r = !1;
  for (let i = 0, a = e.length - 1; i < e.length; a = i++)
    e[i][1] > n != e[a][1] > n && t < ((e[a][0] - e[i][0]) * (n - e[i][1])) / (e[a][1] - e[i][1]) + e[i][0] && (r = !r);
  return r;
};
const Build = class {
  constructor() {
    ((this.P = []), (this.N = []), (this.K = []), (this.I = []));
  }
  quad(e, t, n, r, i, a, o = 0) {
    let s = this.P.length / 3;
    for (let [s, c, l] of [
      [e, 0, 0],
      [t, 1, 0],
      [n, 1, 1],
      [r, 0, 1],
    ])
      (this.P.push(...s), this.N.push(...i), this.K.push(a, o, c, l));
    this.I.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  box(e, t, n, r, i, a, o, s = 0, c = 0) {
    let l = e - r / 2,
      u = e + r / 2,
      d = n - a / 2,
      f = n + a / 2,
      p = t + i;
    return (
      this.quad([l, p, f], [u, p, f], [u, p, d], [l, p, d], [0, 1, 0], o, c),
      this.quad([l, t, f], [u, t, f], [u, p, f], [l, p, f], [0, 0, 1], o, s),
      this.quad([u, t, d], [l, t, d], [l, p, d], [u, p, d], [0, 0, -1], o, s),
      this.quad([u, t, f], [u, t, d], [u, p, d], [u, p, f], [1, 0, 0], o, s),
      this.quad([l, t, d], [l, t, f], [l, p, f], [l, p, d], [-1, 0, 0], o, s),
      this
    );
  }
  tube(e, t, n, r, i = 7, a = n, o = !1) {
    let s = new THREE.Vector3(...e),
      c = new THREE.Vector3(...t),
      l = c.clone().sub(s).normalize(),
      u = new THREE.Vector3(+(Math.abs(l.y) > 0.9), Math.abs(l.y) > 0.9 ? 0 : 1, 0).cross(l).normalize(),
      d = l.clone().cross(u),
      f = this.P.length / 3;
    for (let [e, t] of [
      [s, n],
      [c, a],
    ])
      for (let n = 0; n <= i; n++) {
        let a = (n / i) * Math.PI * 2,
          o = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(d, Math.sin(a));
        (this.P.push(e.x + o.x * t, e.y + o.y * t, e.z + o.z * t), this.N.push(o.x, o.y, o.z), this.K.push(r, 0, n / i, 0));
      }
    for (let e = 0; e < i; e++) this.I.push(f + e, f + e + 1, f + e + i + 1, f + e + 1, f + e + i + 2, f + e + i + 1);
    if (o) {
      let e = this.P.length / 3;
      (this.P.push(c.x, c.y, c.z), this.N.push(l.x, l.y, l.z), this.K.push(r, 0, 0, 0));
      for (let e = 0; e <= i; e++) {
        let t = (e / i) * Math.PI * 2,
          n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(d, Math.sin(t));
        (this.P.push(c.x + n.x * a, c.y + n.y * a, c.z + n.z * a), this.N.push(l.x, l.y, l.z), this.K.push(r, 0, 0, 0));
      }
      for (let t = 0; t < i; t++) this.I.push(e, e + 1 + t, e + 2 + t);
    }
    return this;
  }
};
const KINDS = {
  lift: () =>
    new Build()
      .box(0, 0, 0, 4.2, 3.4, 5.4, 0.46)
      .box(0, 3.4, 0, 4.6, 0.22, 5.8, 0.56)
      .box(0.4, 3.62, -0.8, 2.6, 1.5, 2.8, 0.44)
      .box(-1.1, 0, 2.72, 1, 2.1, 0.06, 0.16)
      .box(1, 1.7, 2.72, 1.1, 0.8, 0.06, 0.1, 2),
  tank: () =>
    new Build()
      .tube([0, 0.5, 0], [0, 3, 0], 1.35, 0.62, 16, 1.35)
      .tube([0, 3, 0], [0, 3.25, 0], 1.35, 0.66, 16, 0.3, !0)
      .box(0, 0, 0, 2.2, 0.5, 2.2, 0.34)
      .tube([1.36, 0.3, 0.3], [1.36, 3.1, 0.3], 0.05, 0.25, 5)
      .tube([0.9, 0.7, 1.05], [2.2, 0.7, 1.05], 0.06, 0.3, 5),
  cool: () => {
    let e = new Build()
      .box(0, 0.35, 0, 2.6, 2.1, 2.6, 0.58, 2, 1)
      .box(0, 0, 0, 2.3, 0.35, 2.3, 0.25)
      .box(2.9, 0.35, 0, 2.6, 2.1, 2.6, 0.6, 2, 1)
      .box(2.9, 0, 0, 2.3, 0.35, 2.3, 0.25);
    for (let t of [0, 2.9]) e.tube([t, 2.45, 0], [t, 2.85, 0], 1, 0.4, 14, 1.06);
    return e.tube([1.45, 0.6, -1.5], [1.45, 0.6, 3], 0.13, 0.36, 6);
  },
  units: () => {
    let e = new Build();
    for (let t = 0; t < 4; t++) e.box(t * 1.15 - 1.7, 0.18, 0, 0.95, 0.82, 0.42, 0.66, 2).box(t * 1.15 - 1.7, 0, 0, 0.9, 0.18, 0.1, 0.2);
    return e.tube([-2.2, 0.1, -0.35], [2.2, 0.1, -0.35], 0.05, 0.5, 5);
  },
  pipes: () => {
    let e = new Build();
    for (let [t, n, r] of [
      [0, 0.16, 0.55],
      [0.42, 0.11, 0.38],
      [0.74, 0.08, 0.62],
    ])
      e.tube([-4, 0.38, t], [4, 0.38, t], n, r, 7).tube([4, 0.38, t], [4, 0, t], n, r, 7).tube([-4, 0.38, t], [-4, 0, t], n, r, 7);
    for (let t = -3.4; t < 4; t += 1.7) e.box(t, 0, 0.35, 0.12, 0.24, 1.2, 0.3);
    return e;
  },
  mast: () => {
    let e = new Build().tube([0, 0, 0], [0, 6.5, 0], 0.07, 0.5, 6, 0.035);
    for (let [t, n] of [
      [4.4, 0.9],
      [5, 0.75],
      [5.6, 0.6],
    ])
      e.tube([-n, t, 0], [n, t, 0], 0.02, 0.5, 4);
    for (let t = 0; t < 3; t++) {
      let n = t * 2.09;
      e.tube([Math.cos(n) * 1.8, 0, Math.sin(n) * 1.8], [0, 4.2, 0], 0.012, 0.4, 3);
    }
    return (e.box(0, 6.5, 0, 0.16, 0.18, 0.16, 0.5, 4, 4), e);
  },
  dish: () => {
    let e = new Build(),
      t = [
        [0, 0.02],
        [0.1, 0.5],
        [0.32, 0.9],
      ],
      n = (e, t, n) => {
        let r = 1.15 + Math.sin(e) * t * 0.8 + n * 0.6,
          i = n * 0.8 - Math.sin(e) * t * 0.6;
        return [Math.cos(e) * t, r, i];
      };
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 14; i++) {
        let a = (i / 14) * 6.2832,
          o = ((i + 1) / 14) * 6.2832;
        e.quad(n(a, t[r][1], t[r][0]), n(o, t[r][1], t[r][0]), n(o, t[r + 1][1], t[r + 1][0]), n(a, t[r + 1][1], t[r + 1][0]), [0, 0.6, 0.8], 0.7);
      }
    return e.tube([0, 0, 0], [0, 1.1, 0], 0.07, 0.4, 6).tube([0, 1.15, 0], [0, 1.7, 0.75], 0.02, 0.3, 4);
  },
  shack: () =>
    new Build()
      .box(0, 0, 0, 3.4, 2.3, 4.6, 0.5, 3)
      .box(0, 2.3, 0, 3.9, 0.08, 5.1, 0.52, 0, 3)
      .box(0.6, 0, 2.32, 0.8, 1.9, 0.05, 0.15)
      .box(-0.9, 1, 2.32, 0.9, 0.7, 0.05, 0.1),
};
const NAMES = Object.keys(KINDS);
export const Roofs = class {
  constructor(e, t, n, { fast: r = !1, phone: i = !1 } = {}) {
    this.R = i ? 120 : r ? 300 : 600;
    let a = (this.cell = new Map()),
      o = 0;
    for (let [e, t, r, i] of n) {
      let n = r & 15;
      if (n > 1 || i.length < 3) continue;
      let s = 1e9,
        c = -1e9,
        l = 1e9,
        u = -1e9,
        d = 0;
      if (
        (i.forEach(([e, t], n) => {
          ((s = Math.min(s, e)), (c = Math.max(c, e)), (l = Math.min(l, t)), (u = Math.max(u, t)));
          let r = i[(n + 1) % i.length];
          d += e * r[1] - r[0] * t;
        }),
        (d = Math.abs(d) / 2),
        d < 45)
      )
        continue;
      let f = rng(Math.round(i[0][0] * 7 + i[0][1] * 131 + t * 3)),
        p = t - e < 32,
        m = Math.min(p ? 7 : 12, 1 + Math.round(d / (n ? 190 : 75))),
        h = 0,
        g = 0;
      i.forEach((e, t) => {
        let n = i[(t + 1) % i.length],
          r = Math.hypot(n[0] - e[0], n[1] - e[1]);
        r > h && ((h = r), (g = Math.atan2(-(n[1] - e[1]), n[0] - e[0])));
      });
      let _ = [];
      for (let e = 0, n = 0; e < m && n < m * 6; n++) {
        let n = f(),
          r =
            e === 0 && d > 90
              ? `lift`
              : p
                ? n < 0.22
                  ? `shack`
                  : n < 0.42
                    ? `tank`
                    : n < 0.66
                      ? `units`
                      : n < 0.8
                        ? `mast`
                        : n < 0.9
                          ? `dish`
                          : `pipes`
                : n < 0.3
                  ? `cool`
                  : n < 0.46
                    ? `tank`
                    : n < 0.64
                      ? `units`
                      : n < 0.82
                        ? `pipes`
                        : n < 0.92
                          ? `mast`
                          : `dish`,
          m = { lift: 3.6, tank: 1.6, cool: 3.4, units: 2.4, pipes: 4.2, mast: 1, dish: 1.1, shack: 3 }[r],
          h = s + f() * (c - s),
          v = l + f() * (u - l),
          y = inside(i, h, v);
        for (let e = 0; e < 8 && y; e++) y = inside(i, h + Math.cos(e * 0.785) * (m + 0.4), v + Math.sin(e * 0.785) * (m + 0.4));
        if (y) {
          for (let e of _)
            if (Math.hypot(e[0] - h, e[1] - v) < e[2] + m) {
              y = !1;
              break;
            }
        }
        if (!y) continue;
        (e++, o++, _.push([h, v, m]));
        let b = Math.floor(h / 100) + `,` + Math.floor(v / 100);
        (a.get(b) || a.set(b, []).get(b)).push([NAMES.indexOf(r), h, t, v, g + (f() < 0.5 ? 0 : Math.PI / 2), 0.85 + 0.3 * f(), f()]);
      }
    }
    this.count = o;
    let s = shared(t),
      c = new THREE.ShaderMaterial({
        side: 2,
        uniforms: s,
        vertexShader: `attribute vec3 aN; attribute vec4 aK, iA; attribute vec2 iB; varying vec3 vW, vN, vL; varying vec4 vK; flat varying vec2 vS; void main() { float c = cos(iA.w), s = sin(iA.w); vec3 p = position * iB.x; vL = p; vW = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x) + iA.xyz; vN = vec3(c * aN.x + s * aN.z, aN.y, c * aN.z - s * aN.x); vK = aK; vS = iB; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
        fragmentShader: `${NOISE_TEX}\n${ATMOS}\n${SHADOW}\n${LIGHT}\nvarying vec3 vW, vN, vL; varying vec4 vK; flat varying vec2 vS;
      void main() { vec3 n = normalize(vN), V = normalize(cameraPosition - vW); if (dot(n, V) < 0.0) n = -n; float k = floor(vK.y + 0.5), r = vS.y; vec3 c = vec3(vK.x * vK.x) * (k == 3.0 ? (r < 0.35 ? vec3(0.45, 0.75, 1.25) : r < 0.6 ? vec3(0.6, 1.1, 0.8) : vec3(1.15, 1.0, 0.85)) : mix(vec3(1.05, 1.0, 0.92), vec3(0.94, 1.0, 1.04), r)); vec2 f = vK.zw; vec3 glow = vec3(0.0);
        c *= 0.62 + 0.55 * vnoise(vec2(dot(vL, vec3(1.0, 0.0, 1.3)) * 1.7 + r * 40.0, vL.y * 0.6)); float w = fwidth(f.y) * 14.0;
        if (k == 2.0) c *= mix(0.45 + 0.75 * smoothstep(0.25, 0.75, abs(fract(f.y * 14.0) - 0.5) * 2.0), 0.8, clamp(w, 0.0, 1.0));
        else if (k == 3.0) c *= mix(0.72 + 0.35 * sin(f.x * 95.0), 0.8, clamp(fwidth(f.x) * 20.0, 0.0, 1.0));
        else if (k == 1.0) { vec2 q = f * 2.0 - 1.0; float d = length(q), a = atan(q.y, q.x) - uTime * 5.0 * (0.6 + r); c = mix(c, vec3(0.018) + 0.05 * smoothstep(0.2, 0.9, sin(a * 5.0)), smoothstep(0.80, 0.76, d)); c = mix(c, vec3(0.16), smoothstep(0.16, 0.13, d)); }
        else if (k == 4.0) glow = vec3(1.0, 0.04, 0.02) * (0.1 + 9.0 * uNight * step(0.5, fract(uTime * 0.5 + r)));
        float sh = sunShadow(vW + n * 0.3, 0.001) * landSun(vW.xz), ao = mix(0.55, 1.0, smoothstep(0.0, 0.8, vL.y)); vec3 l = uPhotoLight * ((0.36 + 0.26 * (0.5 + 0.5 * n.y)) * ao + 0.85 * max(dot(n, uSunDir), 0.0) * sh * (1.0 - 0.6 * cloudShadow(vW.xz))) + vec3(0.10, 0.08, 0.06) * uNight; gl_FragColor = vec4(cityHaze(shine(c * l, c, n, V, k == 2.0 || k == 0.0 ? 0.30 : 0.0, 0.55, 0.0, ao) + glow, vW), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
      });
    ((this.sets = NAMES.map((t) => {
      let n = KINDS[t](),
        r = new THREE.InstancedBufferGeometry(),
        i = { iA: new THREE.InstancedBufferAttribute(new Float32Array(1040), 4), iB: new THREE.InstancedBufferAttribute(new Float32Array(520), 2) };
      (r.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array(n.P), 3)),
        r.setAttribute(`aN`, new THREE.BufferAttribute(new Float32Array(n.N), 3)),
        r.setAttribute(`aK`, new THREE.BufferAttribute(new Float32Array(n.K), 4)),
        r.setIndex(n.I));
      for (let e in i) (i[e].setUsage(THREE.DynamicDrawUsage), r.setAttribute(e, i[e]));
      r.instanceCount = 0;
      let a = new THREE.Mesh(r, c);
      return ((a.frustumCulled = !1), (a.userData.still = !0), (a.visible = !1), e.add(a), { m: a, g: r, D: i, cap: 260, n: 0 });
    })),
      (this.at = [1e9, 0, 0]));
  }
  update(e) {
    if (Math.hypot(e.x - this.at[0], e.y - this.at[1], e.z - this.at[2]) < 8) return;
    this.at = [e.x, e.y, e.z];
    let t = this.R,
      n = [];
    for (let e of this.sets) e.n = 0;
    for (let r = Math.floor((e.x - t) / 100); r <= Math.floor((e.x + t) / 100); r++)
      for (let i = Math.floor((e.z - t) / 100); i <= Math.floor((e.z + t) / 100); i++)
        for (let a of this.cell.get(r + `,` + i) || []) {
          let r = Math.hypot(a[1] - e.x, a[2] - e.y, a[3] - e.z);
          r < t && e.y > a[2] - 25 && n.push([r, a]);
        }
    n.sort((e, t) => e[0] - t[0]);
    for (let [, e] of n) {
      let t = this.sets[e[0]];
      t.n >= t.cap || (t.D.iA.array.set([e[1], e[2], e[3], e[4]], t.n * 4), t.D.iB.array.set([e[5], e[6]], t.n * 2), t.n++);
    }
    for (let e of this.sets) ((e.g.instanceCount = e.n), (e.m.visible = e.n > 0), (e.D.iA.needsUpdate = e.D.iB.needsUpdate = !0));
  }
};
