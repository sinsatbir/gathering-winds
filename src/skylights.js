import { festival, newYear } from './festival.js';
// Drone show, sky lanterns, candles on the water.
import * as THREE from 'three';
import { shared } from './citylight.js';
import { NOISE_TEX, ATMOS } from './glsl.js';
import { isWater, groundAt } from './world.js';

const END = `#include <tonemapping_fragment>
#include <colorspace_fragment>`;
const L8 = 11.35;
const R8 = [40, 135, -905], STAGES = [[40, 135, -905, -40, -480], [700, 142, -1235, 1500, -960]];      // the drones fly off the carnival, and for the end of the way further east: where, and from where they are looked at
const z8 = (() => {
  let e = 77;
  return () => (e = (e * 16807) % 0x7fffffff) / 0x7fffffff;
})();
const B8 = 13;
function V8(e, t, n, r, i) {
  let a = document.createElement(`canvas`);
  ((a.width = t), (a.height = n));
  let o = a.getContext(`2d`, { willReadFrequently: !0 });
  ((o.fillStyle = `#fff`), (o.strokeStyle = `#fff`), e(o));
  let s = o.getImageData(0, 0, t, n).data,
    c = [];
  for (let e = 0; e < n; e++) for (let r = 0; r < t; r++) s[(e * t + r) * 4 + 3] > 120 && c.push([(r - t / 2) * i, (n / 2 - e) * i]);
  let l = [],
    u = Math.sqrt(c.length / r) * i,
    d = new Set(),
    f = u;
  for (let e = 0; e < 9 && l.length < r; e++) {
    ((l.length = 0), d.clear());
    for (let e of c) {
      let t = Math.round(e[0] / f) * 4096 + Math.round(e[1] / f);
      d.has(t) || (d.add(t), l.push([Math.round(e[0] / f) * f, Math.round(e[1] / f) * f]));
    }
    l.length < r * 0.97 && (f *= 0.94);
  }
  return l;
}
const H8 = (e, t = 1, n = 0.5) => {
  let r = new THREE.Color().setHSL(((e % 1) + 1) % 1, t, n);
  return [r.r, r.g, r.b];
};
// what the drones wish: at New Year, and at Lunar New Year (festival.js)
export const greet = () => festival() === 'newyear', luck = () => festival() === 'lunar';
function hail(n, e) {
  const line = (rows, W, H, k, col) => n((t) => { for (const [x, y] of V8((g) => { g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [s, px, yy, sp] of rows) { g.font = `900 ${px}px Arial, Helvetica, sans-serif`; g.letterSpacing = `${sp || 0}px`; const w = g.measureText(s).width; g.save(); g.translate(W / 2, yy); if (w > W - 16) g.scale((W - 16) / w, 1); g.fillText(s, 0, 0); g.restore(); } }, W, H, e, k)) t.push([x, y + 6, 0, ...col(x, y), 0]); });
  line([['HAPPY', 112, 66, 6], ['NEW YEAR', 112, 184, 4]], 620, 250, 0.44, (x, y) => (y > 0 ? [1, 0.66, 0.16] : H8(0.93 + x / 1500, 0.95, 0.60)));
  line([[String(newYear()), 230, 124, 8]], 640, 240, 0.44, (x, y) => H8(0.045 + (y + 50) / 1500, 1, 0.57));
}
function fatchoy(n, e) {
  const F = '"Microsoft JhengHei","PingFang HK","Noto Sans CJK TC","Noto Sans TC","WenQuanYi Zen Hei",sans-serif', line = (rows, W, H, k, col) => n((t) => { for (const [x, y] of V8((g) => { g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [s, px, yy, f] of rows) { g.font = `900 ${px}px ${f ? F : 'Arial, Helvetica, sans-serif'}`; const w = g.measureText(s).width; g.save(); g.translate(W / 2, yy); if (w > W - 16) g.scale((W - 16) / w, 1); g.fillText(s, 0, 0); g.restore(); } }, W, H, e, k)) t.push([x, y + 6, 0, ...col(x, y), 0]); });
  line([['恭喜發財', 168, 128, 1]], 740, 250, 0.42, (x, y) => H8(0.0 + (y + 50) / 1100, 1, 0.55)); line([['HAPPY LUNAR', 96, 62], ['NEW YEAR', 112, 178]], 660, 250, 0.44, (x, y) => (y > 0 ? [1, 0.66, 0.16] : H8(0.99, 0.95, 0.56)));
}
function shapes(e) {
  let t = [],
    n = (n) => {
      let r = [];
      for (n(r); r.length < e;) {
        let e = r[Math.floor(z8() * r.length)];
        r.push([e[0], e[1], e[2], e[3], e[4], e[5], e[6]]);
      }
      for (let e = r.length - 1; e > 0; e--) {
        let t = Math.floor(z8() * (e + 1));
        [r[e], r[t]] = [r[t], r[e]];
      }
      ((r.length = e), r.sort((e, t) => e[0] - t[0]), t.push(r));
    },
    r = (t, r, i, a = 640, o = 150) =>
      n((n) => {
        for (let [s, c] of V8(
          (e) => {
            ((e.font = `900 ${r}px Arial, Helvetica, sans-serif`), (e.textAlign = `center`), (e.textBaseline = `middle`));
            let n = e.measureText(t).width;
            (n > a - 20 && (e.translate(a / 2, o / 2), e.scale((a - 20) / n, 1), e.translate(-a / 2, -o / 2)), e.fillText(t, a / 2, o / 2 + 4));
          },
          a,
          o,
          e,
          0.4,
        ))
          n.push([s, c, 0, ...i(s, c), 0]);
      });
  (n((t) => {
    let n = Math.ceil(Math.sqrt(e * 3));
    for (let r = 0; r < e; r++) t.push([((r % n) - n / 2) * 4.4, -84 + (r % 2), (Math.floor(r / n) - n / 6) * 5.5, 0.3, 0.44, 0.62, 5]);
  }),
    greet() && hail(n, e), luck() && fatchoy(n, e),
    r(`HONG KONG`, 118, (e) => H8(0.92 + e / 900)),
    n((t) => {
      let n = (n) => {
        for (let r = 0; r < e * 0.36; r++) {
          let e = Math.sqrt(z8()),
            r = z8(),
            i = 10 + e * 88,
            a = (1 - e * 0.62) * 52;
          t.push([n * i, 16 * Math.sin(e * 2.2) - r * a + 16, 0, ...(e > 0.8 || r > 0.84 ? [1, 0.25, 0.12] : [0.85, 0.94, 1]), 1]);
        }
      };
      (n(1), n(-1));
      for (let n = 0; n < e * 0.2; n++) {
        let e = z8(),
          n = z8() * 6.283,
          r = 7.5 * Math.sin(Math.PI * Math.min(1, e * 1.05)) * Math.sqrt(z8());
        t.push([Math.cos(n) * r, 34 - e * 70, Math.sin(n) * r, 1, 0.93, 0.8, 0]);
      }
      for (let n = 0; n < e * 0.08; n++) {
        let e = z8();
        t.push([5 * Math.sin(e * 3), 34 + e * 26, 4 * Math.sin(e * 5), ...(e > 0.85 ? [1, 0.1, 0.05] : [1, 0.95, 0.88]), 0]);
      }
    }),
    n((t) => {
      for (let [n, r] of V8(
        (e) => {
          (e.beginPath(),
            e.moveTo(40, 226),
            e.quadraticCurveTo(60, 262, 110, 268),
            e.lineTo(300, 268),
            e.quadraticCurveTo(350, 258, 372, 214),
            e.quadraticCurveTo(300, 238, 200, 236),
            e.quadraticCurveTo(100, 238, 40, 226),
            e.fill());
          for (let [t, n, r, i] of [
            [196, 224, 118, 200],
            [84, 218, 62, 140],
            [312, 210, 56, 120],
          ])
            for (let a = 0; a < 6; a++) {
              let o = a / 6,
                s = (a + 0.78) / 6;
              (e.beginPath(),
                e.moveTo(t - r * 0.42 * (1 - o * 0.2), n - i * o),
                e.lineTo(t + r * 0.58 * (1 - o * 0.25), n - i * o - 8 * o),
                e.lineTo(t + r * 0.58 * (1 - s * 0.25), n - i * s - 12 * s),
                e.lineTo(t - r * 0.42 * (1 - s * 0.2), n - i * s),
                e.fill());
            }
        },
        400,
        290,
        e * 0.84,
        0.52,
      ))
        t.push([n, r, 0, ...(r < -40 ? [1, 0.62, 0.18] : [1, 0.1, 0.05]), 4]);
      for (let n = 0; n < e * 0.16; n++) {
        let r = (n / (e * 0.16) - 0.5) * 250;
        t.push([r, -76 + 4 * Math.sin(r * 0.12) - (n % 3) * 5, 0, 0.1, 0.55, 1, 4]);
      }
    }),
    n((t) => {
      for (let n = 0; n < e * 0.88; n++) {
        let e = n % 5,
          r = Math.sqrt(z8()),
          i = (z8() - 0.5) * 2,
          a = (e / 5) * 6.2832 + 1.5708 + i * 0.52 * Math.sin(Math.min(1, r * 1.02) * Math.PI) ** 0.7,
          o = 8 + 62 * r,
          s = Math.abs(i) < 0.1;
        t.push([Math.cos(a) * o, Math.sin(a) * o, 10 * Math.sin(r * 3) + Math.abs(i) * 6, ...(s ? [1, 0.85, 0.95] : H8(0.86 + 0.05 * r, 0.95, 0.46 + 0.18 * r)), 6]);
      }
      for (let n = 0; n < e * 0.12; n++) {
        let e = n * 2.4,
          r = 12 * Math.sqrt(z8());
        t.push([Math.cos(e) * r, Math.sin(e) * r, 16, 1, 0.82, 0.25, 6]);
      }
    }),
    n((t) => {
      for (let n = 0; n < e * 0.8; n++) {
        let r = n / (e * 0.8),
          i = z8() * 6.283,
          a = 7.5 * Math.sin(Math.PI * Math.min(1, 0.1 + r * 0.92)) ** 0.6,
          o = z8() < 0.16;
        t.push([
          -108 + r * 184,
          o ? a + 4.5 : Math.sin(i) * a,
          o ? 0 : Math.cos(i) * a,
          ...(o ? [1, 0.75, 0.12] : Math.floor(r * 60) % 3 ? [1, 0.22, 0.04] : [1, 0.62, 0.08]),
          2,
        ]);
      }
      for (let n = 0; n < e * 0.13; n++) {
        let e = z8() * 6.283,
          n = Math.acos(2 * z8() - 1),
          r = [13, 9, 9];
        t.push([
          86 + Math.cos(e) * Math.sin(n) * r[0],
          Math.cos(n) * r[1] + (z8() < 0.25 ? 11 : 0),
          Math.sin(e) * Math.sin(n) * r[2],
          ...(z8() < 0.3 ? [1, 0.9, 0.4] : [1, 0.3, 0.05]),
          2,
        ]);
      }
      for (let n = 0; n < e * 0.07; n++) {
        let e = z8() * 6.283,
          n = Math.acos(2 * z8() - 1);
        t.push([120 + Math.cos(e) * Math.sin(n) * 6.5, Math.cos(n) * 6.5, Math.sin(e) * Math.sin(n) * 6.5, 0.85, 0.96, 1, 2]);
      }
    }),
    n((t) => {
      for (let n = 0; n < e * 0.84; n++) {
        let r = 1 - (2 * (n + 0.5)) / (e * 0.84),
          i = n * 2.39996,
          a = Math.sqrt(1 - r * r),
          o = Math.cos(i) * a,
          s = Math.sin(i) * a,
          c = Math.sin(o * 3.1 + 1) * Math.cos(s * 2.7) + Math.sin(r * 4.2 + o * 2) * 0.7 > 0.35;
        t.push([o * 56, r * 56, s * 56, ...(c ? [0.95, 0.78, 0.22] : [0.08, 0.42, 1]), 3]);
      }
      for (let n = 0; n < e * 0.16; n++) {
        let r = (n / (e * 0.16)) * 6.2832;
        t.push([Math.cos(r) * 88, Math.sin(r) * 16, Math.sin(r) * 82, 0.9, 0.96, 1, 3]);
      }
    }));
  {
    let e = new Date(),
      t = e.getMonth() === 11 ? e.getFullYear() + 1 : e.getFullYear();
    if (greet()) hail(n, e); else if (luck()) fatchoy(n, e); else r(String(t), 150, (e, t) => H8(0.02 + (t + 30) / 420, 1, 0.55), 440, 160);
  }
  return t;
}
export const SkyLights = class {
  constructor(e, t, { fast: n = !1, phone: r = !1, renderer: i } = {}) {
    ((this.u = { ...shared(t), uRes: { value: new THREE.Vector2(1280, 720) } }),
      (this.renderer = i),
      (this.fast = n),
      (this.phone = r),
      (this.group = new THREE.Group()),
      (this.group.name = `skylights`),
      (this.group.userData.still = !0),
      e.add(this.group),
      this._drones(r ? 420 : n ? 1e3 : 1500),
      this._lanterns(r ? 16 : n ? 32 : 40, r ? 24 : n ? 44 : 60),
      (this.ok = !0));
  }
  _mesh(e, t, n) {
    e.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    let r = new THREE.Mesh(e, t);
    return ((r.frustumCulled = !1), (r.userData.still = !0), (r.renderOrder = n), this.group.add(r), r);
  }
  _drones(e) {
    let t = shapes(e),
      n = t.length,
      r = new Float32Array(e * n * 4),
      i = new Float32Array(e * n * 4);
    t.forEach((t, n) =>
      t.forEach((t, a) => {
        let o = (n * e + a) * 4;
        (r.set([t[0], t[1], t[2], t[6]], o), i.set([t[3], t[4], t[5], 1], o));
      }),
    );
    let a = (t) => {
        let r = new THREE.DataTexture(t, e, n, THREE.RGBAFormat, THREE.FloatType);
        return ((r.magFilter = r.minFilter = THREE.NearestFilter), (r.needsUpdate = !0), r);
      },
      o = new THREE.InstancedBufferGeometry();
    (o.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)),
      o.setIndex([0, 1, 2, 0, 2, 3]),
      (o.instanceCount = e));
    let s = { ...this.u, tP: { value: a(r) }, tC: { value: a(i) }, uAt: { value: new THREE.Vector3(...R8) }, uFrom: { value: new THREE.Vector2(-40, -480) }, uShow: { value: 1 } },
      c = (e) => `uniform highp sampler2D tP, tC; uniform vec3 uAt; uniform vec2 uFrom; uniform vec2 uRes; uniform float uTime; varying vec2 vU; varying vec3 vC; varying float vD;
      vec3 place(int f, int i, float t) { vec4 q = texelFetch(tP, ivec2(i, f), 0); vec3 p = q.xyz; float m = q.w; if (m > 0.5 && m < 1.5) { float x = abs(p.x), b = sin(t * 1.9) * 0.42 - 0.06; p.y += x * b * (0.35 + x * 0.005); p.x *= cos(b * 0.6); p.y -= sin(t * 1.9) * 7.0; } else if (m > 1.5 && m < 2.5) { float s = p.x * 0.052 - t * 1.15; p.y += sin(s) * 19.0; p.z += cos(s * 0.8 + 0.6) * 24.0; p.x += 10.0 * sin(t * 0.3); } else if (m > 2.5 && m < 3.5) { float a = t * 0.32, c = cos(a), s = sin(a); p.xz = mat2(c, -s, s, c) * p.xz; } else if (m > 3.5 && m < 4.5) { float a = sin(t * 0.8) * 0.055; p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy; p.y += 3.0 * sin(t * 1.1 + p.x * 0.02); } else if (m > 5.5) { float a = t * 0.22, c = cos(a), s = sin(a); p.xy = mat2(c, s, -s, c) * p.xy; } return p; }
      void main() { const int K = ${n}; float r = fract(float(gl_InstanceID) * 0.61803), T = uTime / ${(19).toFixed(1)}, fi = floor(T); int a = int(mod(fi, float(K))), b = int(mod(fi + 1.0, float(K))); float x = fract(T) * ${(19).toFixed(1)} - ${B8.toFixed(1)}, e = smoothstep(0.0, 1.0, clamp((x - r * 1.6) / ${(4.4).toFixed(1)}, 0.0, 1.0)); int i = gl_InstanceID;
        vec3 A = place(a, i, uTime), B = place(b, i, uTime), p = mix(A, B, e); p.z += sin(e * 3.1416) * (r - 0.5) * 46.0; p += 0.35 * vec3(sin(uTime * 1.3 + r * 40.0), cos(uTime * 1.1 + r * 70.0), sin(uTime * 0.9 + r * 90.0)); vec4 ca = texelFetch(tC, ivec2(i, a), 0), cb = texelFetch(tC, ivec2(i, b), 0); vC = pow(mix(ca.rgb, cb.rgb, e), vec3(1.6)); if (texelFetch(tP, ivec2(i, a), 0).w == 5.0 && e < 0.5) vC *= 0.45 + 0.55 * step(0.5, fract(uTime * 0.7 + r)); vC *= 1.0 - 0.35 * sin(e * 3.1416);
        { vec2 d = normalize(vec2(uAt.x + 60.0, uAt.z) - uFrom); if (dot(cameraPosition.xz - uAt.xz, d) > 0.0) d = -d; p = vec3(p.x * -d.y + p.z * -d.x, p.y, p.x * d.x + p.z * -d.y); }      // (it faces whoever looks at it, from the carnival or from the water)
        vec3 w = uAt + p; ${e ? `vec3 M = vec3(w.x, 2.0 * ${L8} - w.y, w.z); float t = (cameraPosition.y - ${L8}) / max(0.1, cameraPosition.y - M.y); float dm = max(1.0, -(viewMatrix * vec4(M, 1.0)).z); w = cameraPosition + (M - cameraPosition) * t; w.y += 0.6; { vec2 e = w.xz - cameraPosition.xz; float l = max(length(e), 1.0), wv = sin(w.x * 0.31 + uTime * 1.6 + r * 9.0) * sin(w.z * 0.27 - uTime * 1.2); w.xz += e * ((r - 0.5) * 0.05 + 0.02 * wv); vC *= (0.07 + 0.16 * pow(1.0 - min(1.0, (cameraPosition.y - ${L8}) / l), 4.0)) * smoothstep(-0.3, 0.5, wv + 0.2); }` : ``}
        vec4 v = viewMatrix * vec4(w, 1.0); float d = max(1.0, -v.z), px = d * 2.0 / (projectionMatrix[1][1] * uRes.y); vD = d; float s = ${e ? `max(1.6, px * 1.8)` : `max(1.25, px * 2.9)`}; vC *= min(1.0, 1.5 / s + 0.45); vec2 q = position.xy; ${e ? `q *= vec2(1.0, 0.0); vec3 fw = normalize(vec3(w.x - cameraPosition.x, 0.0, w.z - cameraPosition.z)); w += fw * position.y * (3.0 + d * 0.03) + vec3(-fw.z, 0.0, fw.x) * position.x * s; v = viewMatrix * vec4(w, 1.0);` : `v.xy += q * s;`} vU = position.xy; gl_Position = projectionMatrix * v; }`,
      l = (e) =>
        new THREE.ShaderMaterial({
          transparent: !0,
          depthWrite: !1,
          side: 2,
          blending: 2,
          uniforms: s,
          vertexShader: c(e),
          fragmentShader: `uniform float uNight, uShow; varying vec2 vU; varying vec3 vC; varying float vD; ${NOISE_TEX}\n${ATMOS}\nvoid main() { float r = length(vU); if (r > 1.0) discard; float core = smoothstep(0.34, 0.12, r), g = pow(1.0 - r, 2.4); vec3 c = ${e ? `vC * g * 1.6` : `(vC + 0.22) * core * 3.4 + vC * g * 2.1`}; gl_FragColor = vec4(c * uNight * uShow * exp(-pow(vD * uFogDensity, 1.35) * 0.6), 1.0);\n${END}\n}`,
        });
    this.su = s; this.stage = 0; this.show = [this._mesh(o, l(!1), 8), this._mesh(o, l(!0), 4)];
  }
  _lanterns(e, t) {
    let n = [],
      r = [],
      i = [],
      a = [
        [0, 0.36],
        [0.1, 0.4],
        [0.75, 0.52],
        [1.02, 0.44],
        [1.16, 0.1],
      ];
    a.forEach(([e, t], i) => {
      for (let i = 0; i <= 10; i++) {
        let a = (i / 10) * 6.2832;
        (n.push(Math.cos(a) * t, e, Math.sin(a) * t), r.push(e / 1.16, 0));
      }
    });
    for (let e = 0; e < a.length - 1; e++)
      for (let t = 0; t < 10; t++) {
        let n = e * 11 + t;
        i.push(n, n + 1, n + 10 + 1, n + 1, n + 10 + 2, n + 10 + 1);
      }
    for (let e of [0, 1.57]) {
      let t = n.length / 3;
      for (let [t, i] of [
        [-0.1, -0.02],
        [0.1, -0.02],
        [0.05, 0.2],
        [-0.05, 0.2],
      ])
        (n.push(Math.cos(e) * t, i, Math.sin(e) * t), r.push(0, 1));
      i.push(t, t + 1, t + 2, t, t + 2, t + 3);
    }
    let o = new THREE.InstancedBufferGeometry();
    (o.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array(n), 3)),
      o.setAttribute(`aK`, new THREE.BufferAttribute(new Float32Array(r), 2)),
      o.setIndex(i));
    let s = new Float32Array(e * 4);
    for (let t = 0; t < e; t++) {
      let e,
        n,
        r = 0;
      const G = [[-260, 430, -700, 210], [-930, 420, -2330, 190], [1130, 420, -520, 150]][t % 2 ? 0 : t % 4 ? 1 : 2];
      do ((e = G[0] + z8() * G[1]), (n = G[2] + z8() * G[3]), r++);
      while (r < 90 && isWater(e, n));
      s.set([e, groundAt(e, n) + 1.5, n, z8()], t * 4);
    }
    (o.setAttribute(`iA`, new THREE.InstancedBufferAttribute(s, 4)), (o.instanceCount = e));
    let c = `uniform float uTime; float LIFE = 150.0; vec3 fly(vec4 a, out float k) { float t = mod(uTime + a.w * 150.0, LIFE), r = fract(a.w * 57.3), q = fract(a.w * 131.7); k = smoothstep(0.0, 4.0, t) * smoothstep(LIFE, LIFE - 14.0, t); return a.xyz + vec3((0.55 + 0.9 * r) * t + 7.0 * sin(t * 0.06 + q * 6.28) , (1.05 + 0.75 * q) * t * (0.85 + 0.15 * sin(t * 0.09 + r * 9.0)), -(1.1 + 0.9 * q) * t + 5.0 * cos(t * 0.05 + r * 6.28)); }`;
    this.paper = this._mesh(
      o,
      new THREE.ShaderMaterial({
        side: 2,
        uniforms: this.u,
        vertexShader: `attribute vec4 iA; attribute vec2 aK; ${c} varying vec2 vK; varying vec3 vW, vP; varying float vR, vF; void main() { float k; vec3 o = fly(iA, k), p = position * 1.35 * k; float s = sin(uTime * 0.7 + iA.w * 90.0) * 0.12, a = uTime * 0.2 + iA.w * 40.0; p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz; p.x += p.y * s; vK = aK; vP = position; vR = fract(iA.w * 17.7); vF = 0.82 + 0.18 * sin(uTime * (9.0 + 5.0 * vR) + vR * 60.0) * sin(uTime * 4.3 + vR * 20.0); vW = o + p; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
        fragmentShader: `uniform float uNight; varying vec2 vK; varying vec3 vW, vP; varying float vR, vF; ${NOISE_TEX}\n${ATMOS}\nvoid main() { vec3 c = vR < 0.62 ? vec3(1.0, 0.40, 0.10) : vR < 0.82 ? vec3(1.0, 0.17, 0.07) : vec3(1.0, 0.66, 0.28); float a = atan(vP.z, vP.x) / 0.62832, rib = smoothstep(0.10, 0.02, abs(fract(a) - 0.5) * 0.5) * 0.0 + smoothstep(0.06, 0.0, min(fract(a), 1.0 - fract(a))); vec3 e = vK.y > 0.5 ? vec3(6.0, 3.6, 1.2) : c * (0.35 + 2.3 * exp(-vK.x * 2.3)) * (1.0 - 0.35 * rib) * (0.9 + 0.2 * vnoise(vP.xy * 9.0)); if (vK.y < 0.5 && vK.x < 0.05) e *= 0.35; gl_FragColor = vec4(applyHaze(e * vF * (0.15 + 0.85 * uNight), vW), 1.0);\n${END}\n}`,
      }),
      3,
    );
    let l = (e, t, n, r, i) => {
      let a = new THREE.InstancedBufferGeometry();
      return (
        a.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)),
        a.setIndex([0, 1, 2, 0, 2, 3]),
        a.setAttribute(`iA`, e),
        (a.instanceCount = t),
        this._mesh(
          a,
          new THREE.ShaderMaterial({
            transparent: !0,
            depthWrite: !1,
            blending: 2,
            uniforms: this.u,
            vertexShader: `attribute vec4 iA; uniform vec2 uRes; ${n} varying vec2 vU; varying float vA, vD; void main() { float k; vec3 o = fly(iA, k); vec4 v = viewMatrix * vec4(o + vec3(0.0, ${i[1]}, 0.0), 1.0); float d = max(1.0, -v.z), px = d * 2.0 / (projectionMatrix[1][1] * uRes.y), s = max(${i[0]}, px * 2.2); v.xy += position.xy * s; v.z += 0.6; vU = position.xy; vD = d; vA = k * (0.8 + 0.2 * sin(uTime * 7.0 + iA.w * 80.0)) * min(1.0, ${i[0]} / s + 0.5); gl_Position = projectionMatrix * v; }`,
            fragmentShader: `uniform float uNight; varying vec2 vU; varying float vA, vD; ${NOISE_TEX}\n${ATMOS}\nvoid main() { float r = length(vU), g = pow(max(0.0, 1.0 - r), 2.8), core = smoothstep(0.30, 0.05, r) * smoothstep(60.0, 260.0, vD); gl_FragColor = vec4(${r} * (g * 0.34 + core * 1.5) * vA * uNight * exp(-pow(vD * uFogDensity, 1.35) * 0.7), 1.0);\n${END}\n}`,
          }),
          8,
        )
      );
    };
    this.glow = l(o.getAttribute(`iA`), e, c, `vec3(1.0, 0.45, 0.13)`, [`2.6`, `0.6`]);
    let u = [],
      d = [],
      f = [];
    for (let e = 0; e < 2; e++)
      for (let t = 0; t < 8; t++) {
        let n = ((t + e * 0.5) / 8) * 6.2832,
          r = 0.1,
          i = e ? 0.34 : 0.5,
          a = e ? 0.3 : 0.16,
          o = u.length / 3;
        for (let [e, t, o] of [
          [n - 0.34, r, 0.03],
          [n + 0.34, r, 0.03],
          [n + 0.3, i * 0.75, a * 0.6],
          [n, i, a],
          [n - 0.3, i * 0.75, a * 0.6],
        ])
          (u.push(Math.cos(e) * t, o, Math.sin(e) * t), d.push(t / 0.5, 0));
        f.push(o, o + 1, o + 2, o, o + 2, o + 3, o, o + 3, o + 4);
      }
    for (let e of [0, 1.57]) {
      let t = u.length / 3;
      for (let [t, n] of [
        [-0.05, 0.1],
        [0.05, 0.1],
        [0.02, 0.3],
        [-0.02, 0.3],
      ])
        (u.push(Math.cos(e) * t, n, Math.sin(e) * t), d.push(0, 1));
      f.push(t, t + 1, t + 2, t, t + 2, t + 3);
    }
    let p = new THREE.InstancedBufferGeometry();
    (p.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array(u), 3)),
      p.setAttribute(`aK`, new THREE.BufferAttribute(new Float32Array(d), 2)),
      p.setIndex(f));
    let m = new Float32Array(t * 4),
      h = 0;
    for (let e = 0; e < 9e3 && h < t; e++) {
      let e = -330 + z8() * 640,
        t = -960 + z8() * 460;
      if (!isWater(e, t)) continue;
      let n = 0;
      for (let r of [14, 34, 62]) for (let i = 0; i < 8 && !n; i++) isWater(e + Math.cos(i * 0.785) * r, t + Math.sin(i * 0.785) * r) || (n = r);
      if (!n || (n === 62 && z8() < 0.6)) continue;
      let r = !1;
      for (let n of [3, 6]) for (let i = 0; i < 6; i++) isWater(e + Math.cos(i) * n, t + Math.sin(i) * n) || (r = !0);
      r || m.set([e, L8, t, z8()], h++ * 4);
    }
    (p.setAttribute(`iA`, new THREE.InstancedBufferAttribute(m, 4)), (p.instanceCount = h));
    let g = `uniform float uTime; vec3 fly(vec4 a, out float k) { k = 1.0; return a.xyz + vec3(3.0 * sin(uTime * 0.05 + a.w * 50.0), 0.30 + 0.25 * sin(uTime * 1.1 + a.w * 70.0), 3.0 * cos(uTime * 0.04 + a.w * 30.0)); }`;
    ((this.lotus = this._mesh(
      p,
      new THREE.ShaderMaterial({
        side: 2,
        uniforms: this.u,
        vertexShader: `attribute vec4 iA; attribute vec2 aK; ${g} varying vec2 vK; varying vec3 vW; varying float vR; void main() { float k; vec3 o = fly(iA, k); vR = fract(iA.w * 17.7); vK = aK; vec3 p = position * 2.1; float a = iA.w * 40.0 + 0.1 * sin(uTime * 0.6 + iA.w * 9.0); p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz; vW = o + p; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
        fragmentShader: `uniform float uNight; uniform vec3 uPhotoLight; varying vec2 vK; varying vec3 vW; varying float vR; ${NOISE_TEX}\n${ATMOS}\nvoid main() { vec3 a = vR < 0.45 ? vec3(0.9, 0.25, 0.34) : vR < 0.7 ? vec3(0.9, 0.80, 0.70) : vec3(0.92, 0.50, 0.12); float f = 0.85 + 0.15 * sin(uTime * (8.0 + vR * 5.0) + vR * 40.0); vec3 c = vK.y > 0.5 ? vec3(6.0, 3.8, 1.4) * f : a * (uPhotoLight * 0.6 + vec3(1.9, 1.05, 0.45) * exp(-vK.x * 1.5) * f * uNight); gl_FragColor = vec4(applyHaze(c, vW), 1.0);\n${END}\n}`,
      }),
      3,
    )),
      (this.lglow = l(p.getAttribute(`iA`), h, g, `vec3(1.0, 0.55, 0.20)`, [`1.9`, `0.4`])),
      (this.count = [e, h]));
  }
  update(e) {
    let t = this.u.uNight.value,
      n = Math.min(Math.hypot(e.x - R8[0], e.z - R8[2]), Math.hypot(e.x - 700, e.z + 1235)),
      r = t > 0.05 && n < 4200;
    if (this.su) {
      const w = e.x > 860 ? 1 : e.x < 520 ? 0 : this.stage, U = this.su; if (w !== this.stage) { U.uShow.value -= 0.02; if (U.uShow.value <= 0) { this.stage = w; const q = STAGES[w]; U.uAt.value.set(q[0], q[1], q[2]); U.uFrom.value.set(q[3], q[4]); } } else U.uShow.value = Math.min(1, Math.max(0, U.uShow.value) + 0.02);
    }
    ((this.group.visible = r),
      r &&
        (this.renderer && this.renderer.getDrawingBufferSize(this.u.uRes.value),
        (this.lotus.visible = n < 1300),
        (this.paper.visible = this.glow.visible = !0),
        (this.lglow.visible = n < 1900),
        (this.show[1].visible = n < 2200)));
  }
};
