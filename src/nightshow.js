// Light show on the towers.
import * as THREE from 'three';
import { shared, SURFACE } from './citylight.js';
import { fetchBlob } from './teximg.js';
import { NOISE_TEX, ATMOS } from './glsl.js';

const END = `#include <tonemapping_fragment>
#include <colorspace_fragment>`;
const Ub = [
  [-420, 424, -668, 1, 1],
  [-184, 331, 4, 1, 0],
  [1046, 390, -88, 2, 1],
  [915, 215, -176, 1, 0],
  [-323, 500, -2670, 2, 0],
];
export const NightShow = class {
  constructor(e, t, { base: n, fast: r = !1, phone: i = !1, renderer: a = null } = {}) {
    ((this.u = { ...shared(t), uRes: { value: new THREE.Vector2(1280, 720) }, tShow: { value: null } }),
      (this.renderer = a),
      (this.group = new THREE.Group()),
      (this.group.name = `nightshow`),
      (this.group.userData.still = !0),
      e.add(this.group),
      (this.phone = i),
      (this.fast = r),
      (this.phone = matchMedia(`(pointer: coarse)`).matches),
      (this.ready = this._load(n).catch((e) => {
        (console.warn(`nightshow`, e), (this.off = !0));
      })));
  }
  async _load(e) {
    let t = (t) => fetchBlob(new URL(e + t, document.baseURI).href, 5),
      [n, r] = await Promise.all([
        t(`show.json`)
          .then((e) => e.text())
          .then(JSON.parse),
        t(`show.webp`).then((e) => createImageBitmap(e, { colorSpaceConversion: `none`, premultiplyAlpha: `none`, ...(this.phone ? { resizeWidth: 1024, resizeHeight: 1024, resizeQuality: `high` } : {}) })),
      ]),
      i = new THREE.Texture(r);
    ((i.flipY = !1),
      (i.generateMipmaps = !0),
      (i.minFilter = THREE.LinearMipmapLinearFilter),
      (i.anisotropy = this.fast ? 4 : 8),
      (i.colorSpace = ``),
      (i.needsUpdate = !0),
      (this.u.tShow.value = i),
      this._lines(n.edges),
      this._screens(n.screens, n.signs),
      this._beams(),
      (this.ok = !0));
  }
  _add(e, t, n = 0) {
    e.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    let r = new THREE.Mesh(e, t);
    return ((r.frustumCulled = !1), (r.userData.still = !0), (r.renderOrder = n), this.group.add(r), r);
  }
  _lines(e) {
    let t = [],
      n = [],
      r = [],
      i = [];
    e.forEach(([e, a, o, s, c, l, u], d) => {
      let f = t.length / 3;
      for (let [i, f] of [
        [0, -1],
        [0, 1],
        [1, 1],
        [1, -1],
      ])
        (t.push(i ? s : e, i ? c : a, i ? l : o), n.push(s - e, c - a, l - o), r.push(i, f, u, d));
      i.push(f, f + 1, f + 2, f, f + 2, f + 3);
    });
    let a = new THREE.BufferGeometry();
    (a.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array(t), 3)),
      a.setAttribute(`aD`, new THREE.BufferAttribute(new Float32Array(n), 3)),
      a.setAttribute(`aA`, new THREE.BufferAttribute(new Float32Array(r), 4)),
      a.setIndex(i),
      (this.lines = this._add(
        a,
        new THREE.ShaderMaterial({
          transparent: !0,
          depthWrite: !1,
          side: 2,
          blending: 2,
          uniforms: this.u,
          vertexShader: `attribute vec3 aD; attribute vec4 aA; uniform vec2 uRes; varying vec4 vA; varying vec3 vW; varying float vF; varying float vL;
      void main() { vec3 V = cameraPosition - position; float d = length(V), px = 2.0 * d / (uRes.y * projectionMatrix[1][1]), w = max(aA.z > 2.5 ? 0.07 : 0.14, px * 0.75); vF = min(1.0, (aA.z > 2.5 ? 0.20 : 0.30) / w + 0.35); vL = length(aD); vec3 s = normalize(cross(aD, V)); vW = position + s * aA.y * w * 2.2 + V / d * min(1.2 + d * 0.0012, d * 0.1); vA = aA; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
          fragmentShader: `uniform float uNight; ${NOISE_TEX}\n${ATMOS}\n${SURFACE}
      varying vec4 vA; varying vec3 vW; varying float vF; varying float vL; void main() { float k = vA.z, t = uTime, S = inShow(), b = beat() * S, x = abs(vA.y), core = smoothstep(0.55, 0.30, x) + 0.28 * pow(1.0 - x, 2.0), y = vA.x; vec3 c;
        if (k < 1.5) { float run = pow(fract((vW.y - 46.0) / 340.0 * 1.5 - t * 0.16), 10.0), tw = k > 0.5 ? 0.45 + 0.55 * smoothstep(0.2, 0.8, 0.5 + 0.5 * sin(t * 0.55 - vW.y * 0.02)) : 1.0; c = mix(vec3(0.80, 0.93, 1.0), huec(t * 0.03 + vW.y * 0.0018), 0.30 + 0.60 * S) * (1.0 * tw + 2.2 * run + 1.4 * b) * (k > 0.5 ? 0.62 : 1.0); }
        else if (k < 2.5) c = mix(vec3(1.0, 0.95, 0.9), vec3(1.0, 0.06, 0.04), step(0.93, y)) * (0.8 + step(0.93, y) * 3.0 * step(0.5, fract(t * 0.5)));
        else { float r = hs1(vec2(vA.w, 4.0)), run = pow(fract(y * 1.2 - t * (0.12 + 0.1 * r) + r), 7.0); c = mix(vec3(1.0, 0.90, 0.72), huec(r * 0.3 + 0.45 + t * 0.02), 0.45 + 0.4 * S) * (0.22 + 2.2 * run + 1.4 * b); }
        gl_FragColor = vec4(c * core * vF * uNight * 1.9 * exp(-pow(length(cameraPosition - vW) * uFogDensity, 1.35)), 1.0);
        ${END}
      }`,
        }),
        6,
      )));
  }
  _screens(e, t) {
    let n = [],
      r = [],
      i = [],
      a = [],
      o = [],
      s = (e, t, s) => {
        let [c, l, u, d, f, p] = e,
          m = Math.cos(d),
          h = Math.sin(d),
          g = t === 2 ? 0.25 : 0.45,
          _ = (e, d) => {
            let g = n.length / 3;
            for (let [o, g, _] of e) {
              let e = (o - 0.5) * (f + (d || t === 2 ? 0 : 0.8)),
                v = (g - 0.5) * (p + (d || t === 2 ? 0 : 0.8));
              (n.push(c + m * e + h * _, u + v, l - h * e + m * _), r.push(o, 1 - g), i.push(t, s, f, p), a.push(h, m, d));
            }
            o.push(g, g + 1, g + 2, g, g + 2, g + 3);
          };
        if (t === 2) {
          _(
            [
              [0, 0, g],
              [1, 0, g],
              [1, 1, g],
              [0, 1, g],
            ],
            1,
          );
          for (let e = 0; e <= 6; e++) {
            let t = e / 6,
              n = 0.12 / f;
            _(
              [
                [t - n, -0.32, 0],
                [t + n, -0.32, 0],
                [t + n, 1.02, 0],
                [t - n, 1.02, 0],
              ],
              0,
            );
          }
          for (let e of [0.02, 0.5, 0.98])
            _(
              [
                [0, e - 0.07 / p, 0],
                [1, e - 0.07 / p, 0],
                [1, e + 0.07 / p, 0],
                [0, e + 0.07 / p, 0],
              ],
              0,
            );
        } else
          (_(
            [
              [0, 0, g + 0.04],
              [1, 0, g + 0.04],
              [1, 1, g + 0.04],
              [0, 1, g + 0.04],
            ],
            1,
          ),
            _(
              [
                [0, 0, g],
                [1, 0, g],
                [1, 1, g],
                [0, 1, g],
              ],
              0,
            ),
            _(
              [
                [0, 0, -1],
                [0, 0, g],
                [0, 1, g],
                [0, 1, -1],
              ],
              0,
            ),
            _(
              [
                [1, 0, g],
                [1, 0, -1],
                [1, 1, -1],
                [1, 1, g],
              ],
              0,
            ),
            _(
              [
                [0, 1, g],
                [1, 1, g],
                [1, 1, -1],
                [0, 1, -1],
              ],
              0,
            ),
            _(
              [
                [0, 0, -1],
                [1, 0, -1],
                [1, 0, g],
                [0, 0, g],
              ],
              0,
            ));
      };
    (e.forEach((e, t) => s(e, e[6], t)), t.forEach((e, t) => s(e, 2, t)));
    let c = new THREE.BufferGeometry();
    for (let [e, t, o] of [
      [`position`, n, 3],
      [`aU`, r, 2],
      [`aA`, i, 4],
      [`aM`, a, 3],
    ])
      c.setAttribute(e, new THREE.BufferAttribute(new Float32Array(t), o));
    (c.setIndex(o),
      (this.faces = this._add(
        c,
        new THREE.ShaderMaterial({
          side: 2,
          uniforms: this.u,
          vertexShader: `attribute vec2 aU; attribute vec4 aA; attribute vec3 aM; varying vec2 vU; varying vec4 vA; varying vec3 vM, vW; void main() { vU = aU; vA = aA; vM = aM; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `uniform float uNight; uniform vec3 uPhotoLight; uniform sampler2D tShow; ${NOISE_TEX}\n${ATMOS}\n${SURFACE}
      varying vec2 vU; varying vec4 vA; varying vec3 vM, vW;
      vec3 ad(float n, vec2 u) { u = clamp(u, 0.006, 0.994); vec2 o = vA.x < 0.5 ? vec2(mod(n, 4.0) * 512.0 + u.x * 512.0, floor(n / 4.0) * 288.0 + u.y * 288.0) : vec2(n * 256.0 + u.x * 256.0, 576.0 + u.y * 576.0); vec2 s = vA.x < 0.5 ? vec2(512.0, 288.0) : vec2(256.0, 576.0); return pow(textureGrad(tShow, o / 2048.0, dFdx(vU) * s / 2048.0, dFdy(vU) * s / 2048.0).rgb, vec3(2.2)); }
      void main() { float dist = length(cameraPosition - vW), sd = hs1(vA.yx + 3.0); vec3 c, day = uPhotoLight * 0.6;
        if (vM.z < 0.5) c = vec3(0.03, 0.032, 0.035) * (day + 0.4 * uNight);
        else if (vA.x > 1.5) { float n = mod(vA.y * 7.0, 16.0), k = pow(textureGrad(tShow, (vec2(mod(n, 2.0) * 1024.0, 1152.0 + floor(n / 2.0) * 112.0) + vec2(4.0) + vU * vec2(1016.0, 104.0)) / 2048.0, dFdx(vU) * vec2(1016.0, 104.0) / 2048.0, dFdy(vU) * vec2(1016.0, 104.0) / 2048.0).r, 1.2); if (k < 0.12) discard;      // letters of light
          float r = hs1(vec2(vA.y, 8.0)), m = mod(uTime + r * 30.0, 16.0), on = r < 0.4 ? smoothstep(0.0, 0.02, m / 4.0 - vU.x) * step(m, 15.4) : r < 0.5 ? step(0.06, fract(uTime * 0.37 + r)) * (0.8 + 0.2 * step(0.1, fract(uTime * 7.3))) : 1.0; vec3 q = r < 0.28 ? vec3(1.0, 0.05, 0.03) : r < 0.5 ? vec3(0.95, 0.95, 1.0) : r < 0.68 ? vec3(0.10, 0.42, 1.0) : r < 0.82 ? vec3(1.0, 0.55, 0.10) : vec3(0.75, 0.12, 1.0); c = mix(vec3(0.75), q, 0.85) * day * 0.7 + q * (0.25 + 3.2 * uNight) * on * k; }
        else { float T = uTime / 9.0 + sd * 40.0, i = floor(T), f = fract(T), e = smoothstep(0.0, 0.07, f), n0 = mod(i * 3.0 + floor(sd * 8.0), 8.0), n1 = mod((i - 1.0) * 3.0 + floor(sd * 8.0), 8.0), z = 1.0 - 0.06 * f; vec2 u = (vU - 0.5) * z + 0.5; vec3 a = ad(n0, u), b = ad(n1, (vU - 0.5) * 0.94 + 0.5); float w = sd < 0.5 ? step(vU.x, e) : step(vU.y + 0.15 * sin(vU.x * 9.0), e * 1.3); c = mix(b, a, e >= 1.0 ? 1.0 : w);
          if (mod(i + floor(sd * 5.0), 4.0) < 0.5) c = picture(vec2((vU.x - 0.5) * 60.0, (1.0 - vU.y) * 34.0), 34.0, sd) * 0.9 * smoothstep(0.0, 0.05, f); float sweep = smoothstep(0.10, 0.0, abs(vU.x + vU.y * 0.3 - fract(uTime * 0.13 + sd) * 2.4)); c += c * sweep * 0.5;
          vec2 q = vU * vA.zw / 0.09, aa = fwidth(q); float px = mix(smoothstep(0.62, 0.30, length(fract(q) - 0.5)) * 1.8, 1.0, smoothstep(0.25, 0.7, max(aa.x, aa.y))); c *= px * (0.55 + 1.25 * uNight); }
        gl_FragColor = vec4(applyHaze(c, vW), 1.0);
        ${END}
      }`,
        }),
      )));
  }
  _beams() {
    let e = [],
      t = [],
      n = [],
      r = 0;
    Ub.forEach(([i, a, o, s, c], l) => {
      for (let u = 0; u < s; u++)
        for (let [s, d] of [
          [0, 1],
          [1, u < 1 ? c : 0],
        ])
          for (let c = 0; c < d; c++) {
            let c = e.length / 4,
              d = (r++ * 0.6180339) % 1;
            for (let [n, r] of [
              [0, -1],
              [0, 1],
              [1, 1],
              [1, -1],
            ])
              (e.push(i + (u - 1) * 6, a, o, d), t.push(n, r, s, l));
            n.push(c, c + 1, c + 2, c, c + 2, c + 3);
          }
    });
    let i = new THREE.BufferGeometry();
    (i.setAttribute(`position`, new THREE.BufferAttribute(new Float32Array(e.length), 4)),
      i.setAttribute(`aA`, new THREE.BufferAttribute(new Float32Array(e), 4)),
      i.setAttribute(`aB`, new THREE.BufferAttribute(new Float32Array(t), 4)),
      i.setIndex(n),
      (this.beams = this._add(
        i,
        new THREE.ShaderMaterial({
          transparent: !0,
          depthWrite: !1,
          side: 2,
          blending: 2,
          uniforms: this.u,
          vertexShader: `attribute vec4 aA, aB; uniform vec2 uRes; uniform float uTime; varying vec4 vB; varying float vS, vD; varying vec3 vW;
      void main() { float r = aA.w, t = uTime * (0.22 + 0.16 * r) + r * 40.0, a = r * 6.2832 + sin(t) * 1.1, el = 0.62 + 0.42 * sin(t * 1.37 + r * 9.0); if (aB.z > 0.5) { a = sin(uTime * 0.9 + r * 20.0) * 0.5 + (r < 0.5 ? 3.14 : 0.0) + r; el = 0.16 + 0.10 * sin(uTime * 1.7 + r * 30.0); } vec3 D = vec3(cos(el) * sin(a), sin(el), cos(el) * cos(a)); float L = aB.z > 0.5 ? 1700.0 : 950.0; vec3 p = aA.xyz + D * L * aB.x, V = cameraPosition - p; float d = length(V), px = 2.0 * d / (uRes.y * projectionMatrix[1][1]), w = max(aB.z > 0.5 ? 0.10 : mix(1.2, 26.0, aB.x), px);
        vS = r; vD = d; vB = aB; vW = p + normalize(cross(D, V)) * aB.y * w; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
          fragmentShader: `uniform float uNight; ${NOISE_TEX}\n${ATMOS}\n${SURFACE}
      varying vec4 vB; varying float vS, vD; varying vec3 vW; void main() { float S = inShow() * uNight, x = 1.0 - abs(vB.y), y = vB.x; vec3 c; if (vB.z > 0.5) c = vec3(0.05, 1.0, 0.22) * step(0.35, fract(uTime * 0.45 + vS * 3.0)) * (1.0 - y) * 0.40; else c = mix(vec3(0.75, 0.86, 1.0), huec(uTime * 0.03 + vS), 0.35) * x * x * pow(1.0 - y, 1.6) * (0.10 + 0.06 * beat()) * smoothstep(0.0, 0.01, y); gl_FragColor = vec4(c * S * smoothstep(2.0, 60.0, vD), 1.0);
        ${END}
      }`,
        }),
        7,
      )));
  }
  update(e) {
    if (!this.ok) {
      this.group.visible = !1;
      return;
    }
    ((this.group.visible = !0), this.renderer && this.renderer.getDrawingBufferSize(this.u.uRes.value));
    let t = this.u.uNight.value;
    ((this.lines.visible = t > 0.05), (this.beams.visible = t > 0.05 && this.u.uTime.value % 240 < 48));
  }
};
