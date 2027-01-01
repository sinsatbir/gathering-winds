// The carnival and the great wheel.
import * as THREE from 'three';
import { outOfSight } from './horizon.js';
import { NOISE_TEX, ATMOS, SHADOW } from './glsl.js';
import { LIGHT, shared } from './citylight.js';
import { fetchBlob } from './teximg.js';
import { compressorBroken, compressBitmap } from './texcomp.js';

const Ab = Math.PI * 2;
const jb = [0.45, 0.02, 0.03];
const Mb = [0.62, 0.56, 0.44];
const Nb = [0.55, 0.36, 0.06];
const Pb = [0.3, 0.31, 0.32];
const Fb = [0.66, 0.66, 0.64];
const Ib = [0.03, 0.03, 0.035];
const Lb = [0.2, 0.11, 0.05];
export const Build = class {
  constructor() {
    ((this.P = []), (this.N = []), (this.C = []), (this.K = []), (this.S = []), (this.I = []), (this.spin = [0, 0, 0, 0]));
  }
  v(e, t, n, r = 0, i = 0, a = 0) {
    return (this.P.push(...e), this.N.push(...t), this.C.push(...n), this.K.push(r, i, a), this.S.push(...this.spin), this.P.length / 3 - 1);
  }
  quad(e, t, n, r, i, a = 0, o = null, s = null) {
    if (!s) {
      let n = [t[0] - e[0], t[1] - e[1], t[2] - e[2]],
        i = [r[0] - e[0], r[1] - e[1], r[2] - e[2]];
      s = [n[1] * i[2] - n[2] * i[1], n[2] * i[0] - n[0] * i[2], n[0] * i[1] - n[1] * i[0]];
      let a = Math.hypot(...s) || 1;
      s = s.map((e) => e / a);
    }
    let c = [e, t, n, r].map((e, t) => this.v(e, s, i, a, o ? o[t][0] : 0, o ? o[t][1] : 0));
    this.I.push(c[0], c[1], c[2], c[0], c[2], c[3]);
  }
  tri(e, t, n, r, i = 0, a = null) {
    this.quad(e, t, n, n, r, i, null, a);
  }
  tube(e, t, n, r, i, a = 0, o = 6) {
    let s = new THREE.Vector3(...e),
      c = new THREE.Vector3(...t),
      l = c.clone().sub(s).normalize(),
      u = new THREE.Vector3(0, 1, 0);
    (Math.abs(l.y) > 0.9 && u.set(1, 0, 0), u.cross(l).normalize());
    let d = l.clone().cross(u),
      f = this.P.length / 3;
    for (let [e, t] of [
      [s, n],
      [c, r],
    ])
      for (let n = 0; n <= o; n++) {
        let r = (n / o) * Ab,
          s = Math.cos(r),
          c = Math.sin(r),
          l = [u.x * s + d.x * c, u.y * s + d.y * c, u.z * s + d.z * c];
        this.v([e.x + l[0] * t, e.y + l[1] * t, e.z + l[2] * t], l, i, a);
      }
    for (let e = 0; e < o; e++) this.I.push(f + e, f + e + 1, f + e + o + 1, f + e + 1, f + e + o + 2, f + e + o + 1);
  }
  lathe(e, t, n, r, i, a = 0, o = 16, s = !1) {
    let c = this.P.length / 3;
    r.forEach(([s, c], l) => {
      let u = r[Math.max(0, l - 1)],
        d = r[Math.min(r.length - 1, l + 1)],
        f = d[0] - u[0],
        p = d[1] - u[1],
        m = Math.hypot(f, p) || 1;
      for (let r = 0; r <= o; r++) {
        let u = (r / o) * Ab,
          d = Math.cos(u),
          h = Math.sin(u);
        this.v([e + d * c, t + s, n + h * c], [(d * f) / m, -p / m, (h * f) / m], typeof i == `function` ? i(r, l) : i, a, r, s);
      }
    });
    for (let e = 0; e < r.length - 1; e++)
      for (let t = 0; t < o; t++) {
        let n = c + e * (o + 1) + t,
          r = n + o + 1;
        this.I.push(n, r, n + 1, r, r + 1, n + 1);
      }
  }
  ball(e, t, n, r, i, a = 0, o = 6) {
    let s = [];
    for (let e = 0; e <= o; e++) {
      let t = -Math.PI / 2 + (e / o) * Math.PI;
      s.push([Math.sin(t) * r, Math.max(1e-4, Math.cos(t) * r)]);
    }
    this.lathe(e, t, n, s, i, a, o + 2);
  }
  geo() {
    let e = new THREE.BufferGeometry();
    for (let [t, n, r] of [
      [`position`, this.P, 3],
      [`aN`, this.N, 3],
      [`aC`, this.C, 3],
      [`aK`, this.K, 3],
      [`aS`, this.S, 4],
    ])
      e.setAttribute(t, new THREE.BufferAttribute(new Float32Array(n), r));
    return (e.setIndex(this.I), e.computeBoundingSphere(), e);
  }
};
const zb = `
  ${NOISE_TEX}
  ${ATMOS}
  ${SHADOW}
  ${LIGHT}
  uniform sampler2D tFair, tPrint; uniform vec4 uFR; varying vec3 vW, vN, vC, vK, vO;
  vec3 above(vec2 xz) { return texture2D(tFair, (xz - uFR.xy) / uFR.zw).rgb; }
  vec3 rimc(vec2 xz) { return textureLod(tFair, (xz - uFR.xy) / uFR.zw, 2.5).rgb; }
  void main() {
    vec3 n = normalize(vN), V = normalize(cameraPosition - vW), glow = vec3(0.0); if (dot(n, V) < 0.0) n = -n; float k = floor(vK.x + 0.5), coat = 0.0, thin = 0.0; vec3 col = vC;
    if (k == 1.0) { col = lin(above(vO.xz)) * 0.90; thin = 0.35; }
    else if (k == 2.0) { col = lin(rimc(vC.xz)) * 0.9; float f = 0.5 + 0.5 * sin(vK.y * 5.2 + 1.3 * sin(vK.y * 1.7)); col *= 0.78 + 0.22 * f; n = normalize(n + 0.18 * vec3(cos(vK.y * 5.2), 0.0, sin(vK.y * 5.2))); thin = 0.3; }
    else if (k == 3.0) { vec2 q = vec2(vK.y, vK.z) / 0.34, id = floor(q), f = fract(q) - 0.5; float r = hash12(id + 3.0), e = length(f * vec2(1.0, 0.92 + 0.3 * r)); vec3 c = 0.5 + 0.5 * cos(6.2832 * (r * 3.0 + vec3(0.0, 0.33, 0.67))); float ball = smoothstep(0.50, 0.40, e); vec3 plush = mix(c * c, vec3(0.6), 0.25 * step(0.75, r)) * (0.45 + 0.75 * (0.5 - f.y)); col = mix(vec3(0.05, 0.03, 0.03), plush * 0.75, ball); glow += col * vec3(1.0, 0.82, 0.56) * (0.10 + 2.2 * uNight); }
    else if (k == 4.0) { col = lin(textureLod(tFair, (vC.xz - uFR.xy) / uFR.zw, 3.5).rgb) * 0.85; float s = vK.y * 22.0, d = cos(s); col *= 0.86 + 0.14 * smoothstep(-0.4, 0.4, sin(s)); n = normalize(n + 0.35 * d * vec3(-n.z, 0.0, n.x) * (1.0 - smoothstep(0.2, 0.9, fwidth(s)))); col *= 0.75 + 0.25 * smoothstep(0.0, 0.5, vK.z); }
    else if (k == 5.0) glow += vC * (0.35 + 16.0 * uNight * (0.75 + 0.25 * sin(uTime * 3.0 + vK.y)));
    else if (k == 18.0) glow += vC * (0.3 + 1.0 * uNight);
    else if (k == 6.0) { float p = abs(fract(vK.y / 3.0) - 0.5) * 2.0; col = vec3(0.60, 0.60, 0.585) * (0.92 + 0.08 * vnoise(vec2(vK.y * 3.0, vK.z))) * (1.0 - 0.35 * smoothstep(0.965, 0.985, p)); thin = 0.4; glow += vec3(1.0, 0.80, 0.55) * uNight * (0.10 + 0.30 * exp(-abs(vK.z - 2.2) * 0.9) * (0.7 + 0.3 * vnoise(vec2(vK.y * 0.7, 1.0)))); }
    else if (k == 7.0) { coat = 0.5; col *= 1.0 - 0.8 * uNight; float a = atan(vO.y, vO.x), f = fract(a / 6.2832 + 1.0) * 12.0, s = mod(floor(f), 4.0), r = length(vO.xy); vec3 h = s < 0.5 ? vec3(1.0, 0.07, 0.24) : s < 1.5 ? vec3(0.06, 0.42, 1.0) : s < 2.5 ? vec3(1.0, 0.50, 0.07) : vec3(0.48, 0.12, 1.0); h = mix(h, vec3(0.95, 0.97, 1.0), max(0.06, smoothstep(0.10, 0.05, min(fract(f), 1.0 - fract(f))))); glow += h * uNight * (r > 20.0 ? 0.75 : 0.35 + 0.3 * smoothstep(4.0, 20.0, r)); }      // (fields of colour that belong to the wheel: they go round with it)
    else if (k == 9.0) glow += col * vec3(1.0, 0.80, 0.55) * uNight * 0.55;
    else if (k == 11.0) { float a = fract(vK.y), b = vK.z, f = clamp(fwidth(vK.y) * 1.5, 0.0, 1.0), bar = step(b, 0.10) + step(0.90, b) + step(abs(a - b), 0.075) + step(abs(1.0 - a - b), 0.075) + step(a, 0.05); if (bar < 0.5 && f < 0.55) discard; if (bar < 0.5) col *= 0.35; coat = 0.2; }      // lattice
    else if (k == 12.0 || k == 15.0 || k == 16.0) {      // containers: long side, door side, roof
      float id = floor(vK.z / 10.0), v = k == 16.0 ? vK.z : mod(vK.z, 10.0), u = vK.y, row = mod(id, 8.0), no = floor(id / 8.0), L = k == 15.0 ? 2.44 : 6.06, back = step(19.0, u); u -= 20.0 * back; if (back > 0.5) L = 2.44; if (k == 16.0) { float q = u; u = v; v = q; id = 0.0; }
      float fw = fwidth(u) / 0.28, fade = 1.0 - smoothstep(0.35, 1.0, fw), p = fract(u / 0.28), up = smoothstep(0.08, 0.24, p) - smoothstep(0.52, 0.68, p), slope = (step(0.08, p) * step(p, 0.24) - step(0.52, p) * step(p, 0.68)), flat_ = step(k == 16.0 ? 9.0 : 0.14, 9.0) * step(0.16, u) * step(u, L - 0.16) * (k == 16.0 ? step(0.12, v) * step(v, 2.32) : step(0.15, v) * step(v, 2.45)) * (k == 15.0 ? 0.0 : 1.0);
      vec3 tn = k == 16.0 ? vec3(0.0) : normalize(vec3(-n.z, 0.0, n.x) + 1e-5); n = normalize(n + tn * slope * 0.75 * flat_ * fade); col *= mix(1.0, 0.72 + 0.34 * up, flat_ * mix(0.35, 1.0, fade)); col *= 1.0 - 0.45 * (1.0 - flat_) * step(0.5, 1.0 - float(k == 15.0));
      if (k == 12.0 && back < 0.5) { vec2 q = vec2((u - 1.05) / 3.7, 1.0 - (v - 1.05) / 0.75); if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) { float a = texture2D(tPrint, vec2(q.x * 0.75, (row + q.y) / 8.0)).r; col = mix(col, vec3(0.66, 0.66, 0.63) * (0.8 + 0.2 * up), a * 0.92); } q = vec2((u - 4.72) / 1.1, 1.0 - (v - 1.92) / 0.48); if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) col = mix(col, vec3(0.62), texture2D(tPrint, vec2(0.75 + q.x * 0.25, (row + q.y) / 8.0)).r * 0.9); }
      if (k == 15.0) { float m = abs(u - 1.22), seam = 1.0 - smoothstep(0.008, 0.022, m), pan = step(0.10, fract((v - 0.12) / 0.78)) * step(0.14, m) * step(m, 1.02); col *= 0.82 + 0.2 * pan; float bar = min(abs(m - 0.30), abs(m - 0.80)); float b = 1.0 - smoothstep(0.022, 0.034, bar); b *= step(0.08, v) * step(v, 2.5); col = mix(col, vec3(0.42, 0.42, 0.41), b * 0.85); float h = step(abs(v - 1.05), 0.035) * step(0.22, m) * step(m, 0.62); col = mix(col, vec3(0.5), h * 0.8); col *= 1.0 - 0.75 * seam; float g = 1.0 - smoothstep(0.0, 0.03, abs(m - 1.12)); col *= 1.0 - 0.4 * g; vec2 q = vec2((u - 1.38) / 0.85, 1.0 - (v - 1.75) / 0.42); if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) col = mix(col, vec3(0.62), texture2D(tPrint, vec2(0.75 + q.x * 0.25, (row + q.y) / 8.0)).r * 0.9); }
      float st = vnoise(vec2(u * 5.0 + id * 3.7, v * 0.5 + id)), ru = smoothstep(0.62, 0.86, vnoise(vec2(u * 2.3 + id * 11.0, v * 1.7)) * 0.6 + vnoise(vec2(u * 9.0, v * 5.0 + id)) * 0.45) * (k == 16.0 ? 0.7 : 0.55 * smoothstep(1.3, 0.0, v) + 0.18); col *= 0.80 + 0.30 * st; col = mix(col, vec3(0.16, 0.065, 0.025), ru); coat = 0.35 * (1.0 - ru); }
    else if (k == 17.0) { vec2 q = vec2(vK.y, vK.z); float fl = 0.5 + 0.5 * sin(q.x * 2.1 + 0.8 * sin(q.x * 0.7 + q.y)), hem = step(q.y, 0.12) + step(3.9, q.y), tie = step(fract(q.x / 3.0), 0.03); float wv = 0.5 + 0.5 * sin(q.x * 62.0) * sin(q.y * 62.0); col *= (0.70 + 0.45 * fl) * mix(1.0, 0.7 + 0.6 * wv, 1.0 - smoothstep(0.02, 0.10, fwidth(q.x)));  col *= 1.0 - 0.35 * step(fract(q.y / 4.05 + 0.5), 0.02); col *= (0.9) * (0.9 + 0.2 * vnoise(q * 1.2)); col = mix(col, vec3(0.55), clamp(hem * 0.55 + tie * 0.5, 0.0, 1.0)); thin = 0.6; glow += vec3(1.0, 0.85, 0.6) * 0.05 * uNight; }      // safety net
    else if (k == 19.0) { vec2 q = abs(n.y) > 0.5 ? vO.xz : vec2(vO.x + vO.z, vO.y); col *= (0.86 + 0.20 * vnoise(q * 0.9) + 0.10 * vnoise(q * 6.0)) * (1.0 - 0.16 * (1.0 - smoothstep(0.02, 0.05, min(fract(q.x / 1.2), fract(q.y / 1.2)))) * (1.0 - smoothstep(0.1, 0.4, fwidth(q.x)))); }      // cast concrete, the joints of its moulds
    else if (k == 20.0) { float v = vK.z, r = smoothstep(-0.3, 0.3, sin(vK.y * 20.0)); col = vec3(0.36, 0.365, 0.36) * (0.90 + 0.10 * r) * (0.92 + 0.1 * vnoise(vec2(vK.y, v) * 0.8)); col = mix(col, vec3(0.015, 0.17, 0.20), step(0.75, v) * step(v, 1.15)); col = mix(col, vec3(0.62, 0.44, 0.04), step(1.15, v) * step(v, 1.24)); col *= 1.0 - 0.45 * step(2.92, v) - 0.3 * smoothstep(0.55, 0.0, v); }      // the hoarding
    else if (k == 21.0) { vec2 q = vec2(vK.y / 1.5, vK.z / 4.05); float m = step(fract(q.x), 0.05) + step(fract(q.y), 0.16) + step(0.985, fract(q.y)); m = min(m, 1.0); col = mix(vec3(0.035, 0.06, 0.07), vec3(0.34, 0.35, 0.36), m); coat = 1.6 * (1.0 - m); glow += vec3(1.0, 0.9, 0.7) * uNight * (1.0 - m) * step(0.7, hash12(floor(q))) * 0.35; }      // new glass
    else if (k == 13.0) { col *= 0.55 + 0.9 * (vnoise(vO.xz * 1.3) * 0.5 + vnoise(vO.xz * 5.0) * 0.3 + hash12(floor(vO.xz * 14.0)) * 0.2); }      // earth
    else if (k == 14.0) { vec2 q = vK.yz / vec2(1.5, 1.0); float w = smoothstep(0.10, 0.14, fract(q.x)) * smoothstep(0.90, 0.86, fract(q.x)) * step(0.36, fract(vK.z / 2.7)) * step(fract(vK.z / 2.7), 0.76); col = mix(col, vec3(0.03, 0.04, 0.05), w); coat = w; glow += vec3(0.95, 0.96, 1.0) * w * uNight * step(0.35, hash12(vec2(floor(q.x), floor(vK.z / 2.7)))) * 0.9; }      // site offices
    else coat = 0.5;
    float cs = cloudShadow(vW.xz), nl = max(dot(n, uSunDir), 0.0), sh = sunShadow(vW + n * 0.25, 0.0009) * landSun(vW.xz), h = vW.y - vK.z * 0.0; nl = mix(nl, 0.5 + 0.5 * nl, thin * 0.5);
    vec3 light = uPhotoLight * (0.34 + 0.22 * (0.5 + 0.5 * n.y) + 0.72 * nl * sh * (1.0 - 0.6 * cs)); vec3 c = col * light + (col * 0.9 + 0.01) * (street(3.0, n, vW.xz) * 0.6 + vec3(1.0, 0.62, 0.34) * 0.25 * uNight * (1.0 - 0.6 * max(n.y, 0.0)));
    vec3 R = reflect(-V, n); float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0); if (coat > 0.01) c = k == 21.0 || k == 14.0 ? mix(c, envIn(R, 0.0), clamp(coat * (0.06 + 0.62 * fr), 0.0, 0.85)) : shine(c, col, n, V, 0.15, k == 12.0 || k == 15.0 || k == 16.0 ? 0.6 : 0.36, min(coat, 1.0) * 0.8, 1.0); c += uSunColor * coat * 0.5 * pow(max(dot(R, uSunDir), 0.0), 90.0) * sh * (1.0 - cs);
    #ifdef GLASS
    gl_FragColor = vec4(applyHaze(skyIn(R) * (0.4 + fr) + vec3(1.0, 0.80, 0.55) * 0.06 * uNight + uSunColor * pow(max(dot(R, uSunDir), 0.0), 200.0) * sh, vW), clamp(0.13 + fr, 0.0, 0.9));
    #else
    gl_FragColor = vec4(applyHaze(c + glow, vW), 1.0);
    #endif
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const Bb = `
  attribute vec3 aN, aC, aK; attribute vec4 aS; varying vec3 vW, vN, vC, vK, vO; uniform float uTime;      // aS: pivot x, z, speed, how far it swings out
  void main() { vec3 p = position, n = aN; vO = p; vC = aC; if (aK.x == 9.0) { float r = fract(sin(float(gl_InstanceID) * 12.9 + aK.y * 78.2) * 43758.5), q = fract(r * 31.7); if (r < 0.30) p = vec3(0.0, -1.2, 0.0); if (aK.z > 0.5) vC = q < 0.2 ? vec3(0.45, 0.03, 0.04) : q < 0.4 ? vec3(0.03, 0.08, 0.28) : q < 0.55 ? vec3(0.55, 0.54, 0.50) : q < 0.7 ? vec3(0.50, 0.30, 0.03) : q < 0.85 ? vec3(0.03, 0.22, 0.18) : vec3(0.03); } if (aS.z != 0.0) { float a = aS.w < -0.5 ? 1.2 * sin(uTime * aS.z + aS.x) : uTime * aS.z, c = cos(a), s = sin(a); vec2 q = p.xz - aS.xy; p.xz = vec2(c * q.x + s * q.y, c * q.y - s * q.x) + aS.xy; n.xz = vec2(c * n.x + s * n.z, c * n.z - s * n.x); if (aS.w > 0.0) p.y += sin(uTime * 1.9 + aS.w) * 0.22; } vW = p; vN = n; vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
export const Fair = class {
  constructor(e, t, n, { base: r, renderer: i, compress: a, fast: o }) {
    ((this.u = shared(t)), (this.F = n));
    let [s, c, l, u] = n.rect,
      d = new THREE.DataTexture(new Uint8Array([150, 60, 50, 255]), 1, 1);
    ((d.needsUpdate = !0),
      (this.mat = new THREE.ShaderMaterial({
        side: 2,
        uniforms: { ...this.u, tFair: { value: d }, tPrint: (this.print = { value: d }), uFR: { value: new THREE.Vector4(s, c, l, u) } },
        vertexShader: Bb,
        fragmentShader: zb,
      })));
    let f = new Build();
    for (let e of n.items) this._item(f, e);
    ((this.mesh = new THREE.Mesh(f.geo(), this.mat)),
      (this.mesh.userData.still = !0),
      (this.group = new THREE.Group()),
      (this.group.name = `fair`),
      this.group.add(this.mesh),
      e.add(this.group),
      this._wheel(n.wheel),
      fetchBlob(new URL(r + `fair.webp`, document.baseURI).href, 5)
        .then((e) => createImageBitmap(e, { colorSpaceConversion: `none`, premultiplyAlpha: `none` }))
        .then(async (e) => {
          let t;
          (a && !compressorBroken()
            ? (t = await compressBitmap(e))
            : ((t = new THREE.Texture(e)), (t.generateMipmaps = !0), (t.minFilter = THREE.LinearMipmapLinearFilter), (t.needsUpdate = !0)),
            (t.flipY = !1),
            (t.colorSpace = ``),
            (t.anisotropy = o ? 6 : 12),
            (this.mat.uniforms.tFair.value = t));
        })
        .catch((e) => console.warn(`fair`, e)));
  }
  _item(e, t) {
    let n = t.y - 0.05,
      [r, i] = t.a || t.p[0];
    if (((e.spin = [0, 0, 0, 0]), t.b)) {
      let a = Math.hypot(t.b[0] - r, t.b[1] - i),
        o = (t.b[0] - r) / a,
        s = (t.b[1] - i) / a,
        c = t.w / 2,
        l = (e, t, a) => [r + o * e - s * t, n + a, i + s * e + o * t],
        u = (e, t) => {
          let n = l(Math.max(0.35, Math.min(a - 0.35, e)), Math.max(-c + 0.3, Math.min(c - 0.3, t)), 0);
          return [n[0], 0, n[2]];
        },
        d = (e) => [-s * e, 0, o * e],
        f = t.h,
        p = t.r,
        m = (t, n, r, i = 0, f = null) => {
          for (let [p, m, h] of [
            [[0, c - i], [a, c - i], d(1)],
            [[a, -c + i], [0, -c + i], d(-1)],
            [
              [0 + i, -c],
              [0 + i, c],
              [-o, 0, -s],
            ],
            [
              [a - i, c],
              [a - i, -c],
              [o, 0, s],
            ],
          ]) {
            let i = Math.hypot(m[0] - p[0], m[1] - p[1]),
              a = r === 2 || r === 4 ? Math.max(1, Math.ceil(i / 0.5)) : 1;
            for (let o = 0; o < a; o++) {
              let s = o / a,
                c = (o + 1) / a,
                d = [p[0] + (m[0] - p[0]) * s, p[1] + (m[1] - p[1]) * s],
                g = [p[0] + (m[0] - p[0]) * c, p[1] + (m[1] - p[1]) * c],
                _ = f || u(...d),
                v = f || u(...g),
                y = e.P.length / 3;
              (e.v(l(...d, t), h, _, r, s * i, t),
                e.v(l(...g, t), h, v, r, c * i, t),
                e.v(l(...g, n), h, v, r, c * i, n),
                e.v(l(...d, n), h, _, r, s * i, n),
                e.I.push(y, y + 1, y + 2, y, y + 2, y + 3));
            }
          }
        };
      if (t.k === `box`) {
        (m(0.12, f, 4), e.quad(l(0, c, f), l(a, c, f), l(a, -c, f), l(0, -c, f), Fb, 1, null, [0, 1, 0]));
        return;
      }
      if (t.k === `hall`) {
        (m(0, f, 0, 0, Ib), e.quad(l(0, c, f), l(a, c, f), l(a, -c, f), l(0, -c, f), Fb, 1, null, [0, 1, 0]));
        return;
      }
      if (t.k === `slide`) {
        let t = (e) => f + (p - f) * (e / a) ** 1.15 + 0.35 * Math.sin((e / a) * 9);
        for (let n = 0; n < 14; n++) {
          let r = (n / 14) * a,
            i = ((n + 1) / 14) * a;
          e.quad(l(r, c, t(r)), l(i, c, t(i)), l(i, -c, t(i)), l(r, -c, t(r)), Fb, 1);
          for (let n of [1, -1])
            e.quad(
              l(r, n * c, 0),
              l(i, n * c, 0),
              l(i, n * c, t(i) + 0.7),
              l(r, n * c, t(r) + 0.7),
              u(r, n * c),
              2,
              [
                [r, 0],
                [i, 0],
                [i, 1],
                [r, 1],
              ],
              d(n),
            );
        }
        e.quad(
          l(a, c, 0),
          l(a, -c, 0),
          l(a, -c, p + 0.7),
          l(a, c, p + 0.7),
          u(a, 0),
          2,
          [
            [0, 0],
            [2 * c, 0],
            [2 * c, 1],
            [0, 1],
          ],
          [o, 0, s],
        );
        return;
      }
      if (t.k === `puff`) {
        let t = (e, t) =>
          1.1 +
          (f - 1.1) * Math.min(1, 5 * Math.min(e, 1 - e, (t * 2 * c) / a, ((1 - t) * 2 * c) / a)) * 0.35 +
          (p - f) * 0.5 * (Math.sin(e * 19) * Math.sin(t * 13) + 1) +
          (Math.min(e, 1 - e) < 0.08 || Math.min(t, 1 - t) < 0.1 ? f - 1.6 : 0);
        m(0, 1.2, 2);
        for (let n = 0; n < 18; n++)
          for (let r = 0; r < 10; r++) {
            let i = (e, n) => l((e / 18) * a, ((n / 10) * 2 - 1) * c, t(e / 18, n / 10));
            e.quad(i(n, r + 1), i(n + 1, r + 1), i(n + 1, r), i(n, r), Fb, 1);
          }
        for (let [n, r, i, f] of [
          [0, 0, 1, 0],
          [0, 1, 1, 1],
          [0, 0, 0, 1],
          [1, 0, 1, 1],
        ]) {
          let p = n === i ? [o * (n ? 1 : -1), 0, s * (n ? 1 : -1)] : d(r ? 1 : -1),
            m = l(n * a, (r * 2 - 1) * c, 1.1),
            h = l(i * a, (f * 2 - 1) * c, 1.1),
            g = t(n, r) - 1;
          e.quad(
            m,
            h,
            [h[0], h[1] + g, h[2]],
            [m[0], m[1] + g, m[2]],
            u(n * a, (r * 2 - 1) * c),
            2,
            [
              [0, 0],
              [a, 0],
              [a, 1],
              [0, 1],
            ],
            p,
          );
        }
        return;
      }
      let h = 0.12,
        g = Math.min(c * 0.9, a * 0.3),
        _ = l(-0.12, c + h, f),
        v = l(a + h, c + h, f),
        y = l(a + h, -c - h, f),
        b = l(-0.12, -c - h, f),
        x = l(g, 0, p),
        S = l(a - g, 0, p);
      if ((e.quad(_, v, S, x, Fb, 1), e.quad(y, b, x, S, Fb, 1), e.tri(b, _, x, Fb, 1), e.tri(v, y, S, Fb, 1), t.k === `stall`)) {
        m(f - 0.42, f + 0.01, 2, -0.12);
        for (let t of [0.1, a - 0.1]) for (let n of [c - 0.1, -c + 0.1]) e.tube(l(t, n, 0), l(t, n, f), 0.05, 0.05, Fb, 0, 5);
        for (let t = a / 3; t < a - 0.5; t += Math.max(2.6, a / 3)) for (let n of [c - 0.1, -c + 0.1]) e.tube(l(t, n, 0), l(t, n, f), 0.045, 0.045, Fb, 0, 5);
        let t = 0.45;
        for (let [n, r, i] of [
          [[t, c - t], [a - t, c - t], d(1)],
          [[a - t, -c + t], [t, -c + t], d(-1)],
          [
            [t, -c + t],
            [t, c - t],
            [-o, 0, -s],
          ],
          [
            [a - t, c - t],
            [a - t, -c + t],
            [o, 0, s],
          ],
        ])
          (Math.hypot(r[0] - n[0], r[1] - n[1]), e.quad(l(...n, 0), l(...r, 0), l(...r, 0.98), l(...n, 0.98), jb, 0, null, i));
        e.quad(l(t, c - t, 0.98), l(a - t, c - t, 0.98), l(a - t, -c + t, 0.98), l(t, -c + t, 0.98), Mb, 0, null, [0, 1, 0]);
        let n = Math.min(1.35, c * 0.55);
        for (let [t, r, i] of [
          [[n, c - n], [a - n, c - n], d(1)],
          [[a - n, -c + n], [n, -c + n], d(-1)],
          [
            [n, -c + n],
            [n, c - n],
            [-o, 0, -s],
          ],
          [
            [a - n, c - n],
            [a - n, -c + n],
            [o, 0, s],
          ],
        ]) {
          let n = Math.hypot(r[0] - t[0], r[1] - t[1]);
          n > 0.3 &&
            e.quad(
              l(...t, 0.9),
              l(...r, 0.9),
              l(...r, f),
              l(...t, f),
              jb,
              3,
              [
                [0, 0.9],
                [n, 0.9],
                [n, f],
                [0, f],
              ],
              i,
            );
        }
        for (let t = 0; t <= a; t += 0.8) for (let n of [c + h, -c - h]) e.ball(...l(t, n, f - 0.46), 0.045, [1, 0.78, 0.42], 5, 2);
      } else if (f > 3.9) {
        (m(f - 0.5, f, 2, -0.12), m(0, f, 6));
        for (let t = 0; t <= a + 0.1; t += a / Math.max(2, Math.round(a / 5))) for (let n of [c, -c]) e.tube(l(t, n, 0), l(t, n, f), 0.07, 0.07, Pb, 0, 5);
      } else (m(f - 0.35, f, 2, -0.12), m(0, f, 6, 0.05));
      return;
    }
    let a = t.w,
      o = t.h,
      s = t.r,
      c = (t, a = 28) => {
        let o = e.P.length / 3;
        t.forEach(([o, s], c) => {
          let l = t[Math.max(0, c - 1)],
            u = t[Math.min(t.length - 1, c + 1)],
            d = u[0] - l[0],
            f = u[1] - l[1],
            p = Math.hypot(d, f) || 1;
          for (let t = 0; t <= a; t++) {
            let c = (t / a) * Ab;
            e.v([r + Math.cos(c) * s, n + o, i + Math.sin(c) * s], [(Math.cos(c) * d) / p, Math.abs(f) / p, (Math.sin(c) * d) / p], Fb, 1);
          }
        });
        for (let n = 0; n < t.length - 1; n++)
          for (let t = 0; t < a; t++) {
            let r = o + n * (a + 1) + t,
              i = r + a + 1;
            e.I.push(r, i, r + 1, i, i + 1, r + 1);
          }
      },
      l = (t, a, o, s = 28, c = 2, l = 0.93) => {
        let u = e.P.length / 3;
        for (let u = 0; u <= s; u++) {
          let d = (u / s) * Ab,
            f = Math.cos(d),
            p = Math.sin(d),
            m = [r + f * t * l, 0, i + p * t * l];
          (e.v([r + f * t, n + a, i + p * t], [f, 0, p], m, c, d * t, a), e.v([r + f * t, n + o, i + p * t], [f, 0, p], m, c, d * t, o));
        }
        for (let t = 0; t < s; t++) {
          let n = u + t * 2;
          e.I.push(n, n + 2, n + 1, n + 2, n + 3, n + 1);
        }
      },
      u = (t, a, o, s = [1, 0.78, 0.42]) => {
        for (let c = 0; c < o; c++) e.ball(r + Math.cos((c / o) * Ab) * t, n + a, i + Math.sin((c / o) * Ab) * t, 0.055, s, 5, 2);
      };
    if (t.k === `umbrella`)
      (c(
        [
          [o, a],
          [o + (s - o) * 0.42, a * 0.55],
          [s, 0.05],
        ],
        16,
      ),
        l(a, o - 0.38, o, 16),
        e.tube([r, n, i], [r, n + s + 0.25, i], 0.07, 0.05, Fb, 0, 8),
        e.ball(r, n + s + 0.3, i, 0.13, Nb, 0, 5),
        e.lathe(
          r,
          n,
          i,
          [
            [0, a * 0.52],
            [0.95, a * 0.52],
            [1, a * 0.5],
            [1, 0.1],
          ],
          jb,
          0,
          16,
        ),
        e.lathe(
          r,
          n,
          i,
          [
            [1, a * 0.3],
            [o - 0.2, a * 0.22],
          ],
          (e) => (e % 2 ? Mb : jb),
          3,
          12,
        ),
        u(a, o - 0.42, 16));
    else if (t.k === `carousel`) {
      (e.lathe(
        r,
        n,
        i,
        [
          [0, a * 1.5],
          [0.35, a * 1.5],
          [0.4, a * 1.45],
          [0.4, 0],
        ],
        Mb,
        0,
        32,
      ),
        e.lathe(
          r,
          n,
          i,
          [
            [0.4, a * 0.92],
            [0.62, a * 0.92],
            [0.64, 0],
          ],
          Lb,
          0,
          32,
        ),
        c(
          [
            [o, a * 1.02],
            [o + (s - o) * 0.5, a * 0.55],
            [s, 0.08],
          ],
          32,
        ),
        l(a * 1.02, o - 0.55, o, 32),
        u(a * 1.03, o - 0.6, 28),
        u(a * 1.03, o + 0.05, 28, [1, 0.9, 0.7]),
        e.lathe(
          r,
          n,
          i,
          [
            [0.6, a * 0.26],
            [1, a * 0.22],
            [o - 0.6, a * 0.22],
            [o, a * 0.34],
          ],
          (e) => (e % 4 < 2 ? Nb : Mb),
          0,
          24,
        ));
      for (let t = 0; t < 16; t++) {
        let s = (t / 16) * Ab,
          c = a * (t % 2 ? 0.8 : 0.56),
          l = r + Math.cos(s) * c,
          u = i + Math.sin(s) * c,
          d = -Math.sin(s),
          f = Math.cos(s),
          p = n + 1.35,
          m = [Fb, Mb, [0.25, 0.13, 0.06], [0.05, 0.045, 0.05]][t % 4];
        ((e.spin = [r, i, -0.45, t * 2.1 + 0.1]),
          e.tube([l, n + 0.65, u], [l, n + o - 0.1, u], 0.03, 0.03, Nb, 0, 5),
          e.tube([l - d * 0.42, p, u - f * 0.42], [l + d * 0.42, p + 0.05, u + f * 0.42], 0.2, 0.17, m, 0, 8),
          e.tube([l + d * 0.36, p + 0.08, u + f * 0.36], [l + d * 0.66, p + 0.52, u + f * 0.66], 0.13, 0.08, m, 0, 7),
          e.tube([l + d * 0.62, p + 0.55, u + f * 0.62], [l + d * 0.92, p + 0.42, u + f * 0.92], 0.09, 0.05, m, 0, 6));
        for (let [t, n] of [
          [0.34, 0.3],
          [0.3, -0.12],
          [-0.34, -0.55],
          [-0.3, -0.25],
        ])
          e.tube([l + d * t, p - 0.08, u + f * t], [l + d * (t + n), p - 0.62, u + f * (t + n)], 0.05, 0.03, m, 0, 5);
        (e.tube([l - d * 0.42, p + 0.08, u - f * 0.42], [l - d * 0.72, p - 0.28, u - f * 0.72], 0.05, 0.02, Ib, 0, 5),
          e.tube([l - d * 0.13, p + 0.2, u - f * 0.13], [l + d * 0.16, p + 0.21, u + f * 0.16], 0.12, 0.11, jb, 0, 6));
      }
      e.spin = [0, 0, 0, 0];
    } else if (t.k === `dome`)
      (c(
        [
          [o, a],
          [o + (s - o) * 0.55, a * 0.68],
          [o + (s - o) * 0.88, a * 0.34],
          [s, 0.2],
        ],
        32,
      ),
        l(a, 0, o, 32),
        e.lathe(
          r,
          n,
          i,
          [
            [s - 0.1, 0.35],
            [s + 0.9, 0.05],
          ],
          Pb,
          0,
          8,
        ));
    else if (t.k === `circus`) {
      (c(
        [
          [o, a],
          [o + 2.6, a * 0.7],
          [o + 5.4, a * 0.4],
          [o + 6, a * 0.375],
        ],
        48,
      ),
        l(a * 0.375, o + 6, o + 7.2, 48, 2, 0.9),
        c(
          [
            [o + 7.2, a * 0.36],
            [o + 8.4, a * 0.18],
            [s, 0.1],
          ],
          48,
        ),
        l(a, o - 0.7, o, 48),
        l(a * 0.985, 0, o, 48));
      for (let t = 0; t < 16; t++) {
        let s = (t / 16) * Ab,
          c = Math.cos(s),
          l = Math.sin(s);
        (e.tube([r + c * a, n + o, i + l * a], [r + c * (a + 3), n, i + l * (a + 3)], 0.03, 0.03, Fb, 0, 4),
          e.tube([r + c * a, n, i + l * a], [r + c * a, n + o + 1.8, i + l * a], 0.06, 0.05, Fb, 0, 5),
          e.tri([r + c * a, n + o + 1.8, i + l * a], [r + c * a, n + o + 1.2, i + l * a], [r + c * a + 0.9, n + o + 1.5, i + l * a + 0.3], t % 2 ? jb : Nb));
      }
      (u(a, o + 0.05, 64),
        u(a * 0.37, o + 7.2, 32),
        e.tube([r, n + s, i], [r, n + s + 3, i], 0.08, 0.05, Fb, 0, 6),
        e.tri([r, n + s + 3, i], [r, n + s + 1.9, i], [r + 1.9, n + s + 2.4, i + 0.5], jb));
    } else if (t.k === `swing`) {
      let t = a;
      (e.lathe(
        r,
        n,
        i,
        [
          [0, t * 1.25],
          [0.45, t * 1.25],
          [0.5, t * 1.2],
          [0.5, 0],
        ],
        Fb,
        0,
        32,
      ),
        e.lathe(
          r,
          n,
          i,
          [
            [0.5, 1.1],
            [1.6, 0.8],
            [o - 1.4, 0.65],
            [o - 0.6, 1.1],
          ],
          (e) => (e % 4 < 2 ? Mb : jb),
          0,
          24,
        ),
        (e.spin = [r, i, 0.75, 0]),
        e.lathe(
          r,
          n,
          i,
          [
            [o - 0.7, t * 0.7],
            [o + 0.2, t * 0.74],
            [o + 0.3, t * 0.72],
            [o + 1.4, 0.6],
            [o + 2, 0.1],
          ],
          (e) => (e % 4 < 2 ? Fb : [0.05, 0.18, 0.42]),
          0,
          32,
        ));
      for (let a = 0; a < 32; a++) e.ball(r + Math.cos((a / 32) * Ab) * t * 0.745, n + o - 0.2, i + Math.sin((a / 32) * Ab) * t * 0.745, 0.08, [1, 0.8, 0.5], 5, 2);
      for (let a = 0; a < 24; a++) {
        let s = (a / 24) * Ab,
          c = Math.cos(s),
          l = Math.sin(s),
          u = t * (a % 2 ? 0.68 : 0.5),
          d = u + 2.5,
          f = o - 0.7,
          p = [r + c * d, n + 3.2, i + l * d];
        for (let t of [0.22, -0.22]) e.tube([r + c * u - l * t, n + f, i + l * u + c * t], [p[0] - l * t, p[1] + 0.5, p[2] + c * t], 0.012, 0.012, Pb, 0, 3);
        (e.quad(
          [p[0] - l * 0.24 - c * 0.2, p[1], p[2] + c * 0.24 - l * 0.2],
          [p[0] + l * 0.24 - c * 0.2, p[1], p[2] - c * 0.24 - l * 0.2],
          [p[0] + l * 0.24 + c * 0.2, p[1], p[2] - c * 0.24 + l * 0.2],
          [p[0] - l * 0.24 + c * 0.2, p[1], p[2] + c * 0.24 + l * 0.2],
          a % 3 ? jb : Nb,
        ),
          e.quad(
            [p[0] - l * 0.24 + c * 0.2, p[1], p[2] + c * 0.24 + l * 0.2],
            [p[0] + l * 0.24 + c * 0.2, p[1], p[2] - c * 0.24 + l * 0.2],
            [p[0] + l * 0.24 + c * 0.28, p[1] + 0.5, p[2] - c * 0.24 + l * 0.28],
            [p[0] - l * 0.24 + c * 0.28, p[1] + 0.5, p[2] + c * 0.24 + l * 0.28],
            a % 3 ? jb : Nb,
          ));
      }
      e.spin = [0, 0, 0, 0];
    } else if (t.k === `spin`) {
      (e.lathe(
        r,
        n,
        i,
        [
          [0, a * 1.2],
          [0.3, a * 1.2],
          [0.32, 0],
        ],
        Mb,
        0,
        24,
      ),
        e.lathe(
          r,
          n,
          i,
          [
            [0.3, 0.5],
            [o, 0.3],
            [o + 0.5, 0.45],
            [o + 0.9, 0.05],
          ],
          (e) => (e % 2 ? jb : Nb),
          0,
          12,
        ),
        (e.spin = [r, i, 0.6, 0]));
      for (let t = 0; t < 7; t++) {
        let s = (t / 7) * Ab,
          c = Math.cos(s),
          l = Math.sin(s),
          u = [jb, Nb, [0.05, 0.22, 0.45], [0.05, 0.32, 0.12]][t % 4];
        (e.tube([r, n + o * 0.75, i], [r + c * a * 0.85, n + 1.2, i + l * a * 0.85], 0.06, 0.05, Fb, 0, 5),
          e.lathe(
            r + c * a * 0.88,
            n + 0.75,
            i + l * a * 0.88,
            [
              [0, 0.25],
              [0.15, 0.55],
              [0.6, 0.62],
              [0.62, 0.52],
              [0.3, 0.3],
            ],
            u,
            0,
            10,
          ));
      }
      e.spin = [0, 0, 0, 0];
    } else if (t.k === `sail`) {
      let r = t.a,
        i = t.p.map(([e, t], r) => [e, n + (r % 2 ? o + 1.6 : o), t]),
        a = i.length,
        c = [r[0], n + s, r[1]],
        l = (e, t) => {
          let n = t / 6,
            r = i[e % a];
          return [c[0] + (r[0] - c[0]) * n, r[1] + (c[1] - r[1]) * (1 - n) * (1 - n), c[2] + (r[2] - c[2]) * n];
        };
      for (let t = 0; t < a; t++) for (let n = 0; n < 6; n++) e.quad(l(t, n), l(t + 1, n), l(t + 1, n + 1), l(t, n + 1), Fb, 1);
      for (let t = 0; t < a; t += 2) e.tube([i[t][0], n, i[t][2]], i[t], 0.08, 0.06, Pb, 0, 6);
      e.tube([r[0], n, r[1]], [r[0], n + s + 0.4, r[1]], 0.14, 0.09, Pb, 0, 8);
    } else if (t.k === `coaster`) {
      let r = t.p.map(([e, t, r]) => new THREE.Vector3(e, n + r, t)),
        i = new THREE.CatmullRomCurve3(r, !0, `centripetal`),
        a = Math.round(i.getLength() / 0.8),
        o = i.getSpacedPoints(a);
      for (let r = 0; r < a; r++) {
        let i = o[r],
          a = o[r + 1],
          s = a.clone().sub(i).normalize(),
          c = new THREE.Vector3(s.z, 0, -s.x).normalize().multiplyScalar(0.45),
          l = [t.c[0], t.c[1], t.c[2]];
        for (let t of [1, -1]) e.tube([i.x + c.x * t, i.y, i.z + c.z * t], [a.x + c.x * t, a.y, a.z + c.z * t], 0.055, 0.055, l, 0, 5);
        (e.tube([i.x - c.x, i.y, i.z - c.z], [i.x + c.x, i.y, i.z + c.z], 0.03, 0.03, l, 0, 4),
          e.tube([i.x, i.y - 0.32, i.z], [a.x, a.y - 0.32, a.z], 0.08, 0.08, l, 0, 5),
          r % 5 == 0 &&
            (e.tube([i.x, n, i.z], [i.x, i.y - 0.3, i.z], 0.09, 0.07, Pb, 0, 6),
            i.y - n > 4 && e.tube([i.x + c.x * 4, n, i.z + c.z * 4], [i.x, i.y - 0.6, i.z], 0.06, 0.05, Pb, 0, 5)),
          r % 3 == 0 && e.ball(i.x + c.x * 1.1, i.y, i.z + c.z * 1.1, 0.05, [1, 0.5, 0.8], 5, 2));
      }
      ((this.rides = this.rides || []), this.rides.push({ C: i, L: i.getLength(), s: Math.random() * 50, lo: Math.min(...r.map((e) => e.y)), c: t.c }));
    }
  }
  _wheel(e) {
    let t = [
        [1, 0.05, 0.2],
        [0.05, 0.4, 1],
        [1, 0.46, 0.05],
        [0.45, 0.08, 1],
      ],
      n = e.R,
      r = e.y,
      i = r + e.top - n,
      [a, o] = e.dir,
      s = new Build(),
      c = new Build(),
      l = new Build(),
      u = (e, t, n) => [Math.cos(e) * t, Math.sin(e) * t, n];
    for (let e = 0; e < 84; e++) {
      let r = (e / 84) * Ab,
        i = ((e + 1) / 84) * Ab;
      for (let e of [0.9, -0.9])
        (s.tube(u(r, n, e), u(i, n, e), 0.13, 0.13, Fb, 7, 6),
          s.tube(u(r, n - 1.5, e * 0.75), u(i, n - 1.5, e * 0.75), 0.09, 0.09, Fb, 7, 5),
          s.tube(u(r, n, e), u(i, n - 1.5, e * 0.75), 0.045, 0.045, Fb, 7, 4));
      (s.tube(u(r, n, 0.9), u(r, n, -0.9), 0.06, 0.06, Fb, 0, 4),
        s.v([0, 0, 0], [0, 1, 0], Fb),
        s.quad(u(r, n - 1.62, 0.5), u(i, n - 1.62, 0.5), u(i, n - 1.62, -0.5), u(r, n - 1.62, -0.5), t[Math.floor(e / 7) % 4], 18));
      for (let i of [1.02, -1.02]) s.ball(...u(r, n + 0.02, i), 0.17, t[Math.floor(e / 7) % 4], 18, 3);
    }
    for (let e = 0; e < 42; e++) {
      let r = (e / 42) * Ab;
      for (let t of [1, -1]) s.tube(u(r, 0.9, t * 1.6), u(r, n - 1.5, t * 0.68), e % 7 ? 0.03 : 0.15, e % 7 ? 0.03 : 0.12, Fb, 7, e % 7 ? 4 : 6);
      for (let e = 3; e < n - 2; e += 1.6) {
        let n = Math.floor((((((r / Ab) * 6 + e * 0.055) % 1) + 1) % 1) * 4);
        for (let i of [1, -1]) s.ball(...u(r, e, i * (1.55 - e * 0.03)), n === 0 ? 0.13 : 0.05, t[Math.floor((r / Ab) * 6 + e * 0.055) % 4], 18, 2);
      }
    }
    (s.tube([0, 0, -2.6], [0, 0, 2.6], 1, 1, Fb, 0, 18),
      s.tube([0, 0, -2.75], [0, 0, -2.6], 0.6, 1, Pb, 0, 18),
      s.tube([0, 0, 2.6], [0, 0, 2.75], 1, 0.6, Pb, 0, 18),
      c.lathe(
        0,
        -2.35,
        0,
        [
          [0, 0.35],
          [0.06, 0.85],
          [0.75, 1.02],
        ],
        Fb,
        0,
        14,
      ));
    for (let e = 0; e < 7; e++) {
      let t = (e / 7) * Ab;
      c.tube([Math.cos(t) * 1.01, -1.62, Math.sin(t) * 1.01], [Math.cos(t) * 0.97, -0.6, Math.sin(t) * 0.97], 0.028, 0.028, Fb, 0, 4);
    }
    (c.lathe(
      0,
      -2.35,
      0,
      [
        [0.1, 0.8],
        [0.11, 0.02],
      ],
      [0.1, 0.1, 0.11],
      0,
      12,
    ),
      c.lathe(
        0,
        -2.35,
        0,
        [
          [0.1, 0.62],
          [0.52, 0.62],
          [0.54, 0.98],
        ],
        [0.02, 0.05, 0.13],
        0,
        12,
      ),
      c.lathe(
        0,
        -2.35,
        0,
        [
          [1.93, 0.45],
          [1.94, 0.02],
        ],
        [1, 0.82, 0.58],
        5,
        8,
      ));
    for (let e = 0; e < 7; e++) {
      let t = ((e + 0.5) / 7) * Ab,
        n = Math.cos(t) * 0.72,
        r = Math.sin(t) * 0.72,
        i = -Math.cos(t),
        a = -Math.sin(t),
        o = [0.4, 0.25, 0.17];
      if (e === 6) continue;
      c.tube([n, -1.83, r], [n + i * 0.02, -1.33, r + a * 0.02], 0.17, 0.15, Fb, 9, 7);
      for (let t = c.K.length - 48; t < c.K.length; t += 3) ((c.K[t + 1] = e), (c.K[t + 2] = 1));
      let s = c.K.length;
      (c.ball(n + i * 0.04, -1.19, r + a * 0.04, 0.105, o, 9, 6), c.ball(n, -1.15, r, 0.112, [0.012, 0.01, 0.009], 9, 5));
      for (let e of [1, -1])
        (c.tube([n - a * e * 0.09, -1.77, r + i * e * 0.09], [n + i * 0.4 - a * e * 0.09, -1.78, r + a * 0.4 + i * e * 0.09], 0.075, 0.06, [0.03, 0.035, 0.06], 9, 5),
          c.tube(
            [n + i * 0.4 - a * e * 0.09, -1.78, r + a * 0.4 + i * e * 0.09],
            [n + i * 0.42 - a * e * 0.09, -2.21, r + a * 0.42 + i * e * 0.09],
            0.055,
            0.045,
            [0.03, 0.035, 0.06],
            9,
            5,
          ),
          c.tube(
            [n - a * e * 0.19, -1.4100000000000001, r + i * e * 0.19],
            [n + i * 0.26 - a * e * 0.12, -1.6700000000000002, r + a * 0.26 + i * e * 0.12],
            0.045,
            0.04,
            o,
            9,
            4,
          ));
      for (let t = s; t < c.K.length; t += 3) ((c.K[t + 1] = e), (c.K[t + 2] = 0));
    }
    (c.lathe(
      0,
      -2.35,
      0,
      [
        [1.75, 0.98],
        [2, 0.8],
        [2.1, 0.1],
      ],
      Fb,
      0,
      14,
    ),
      c.tube([0, -0.3, 0], [0, 0.05, 0], 0.12, 0.1, Pb, 0, 6));
    let d = new Build();
    d.lathe(
      0,
      -2.35,
      0,
      [
        [0.74, 1],
        [1.76, 0.96],
      ],
      Fb,
      0,
      16,
    );
    for (let e of [1, -1])
      for (let t of [1, -1])
        (l.tube([t * 12.5, r - i, e * 6], [t * 0.4, 0, e * 2.7], 0.62, 0.38, Fb, 0, 12),
          l.tube([t * 7.2, (r - i) * 0.55, e * 4.4], [-t * 0.1, (r - i) * 0.55, e * 4.4], 0.12, 0.12, Fb, 0, 6));
    l.quad([-15, r - i + 1.1, 7], [15, r - i + 1.1, 7], [15, r - i + 1.1, -7], [-15, r - i + 1.1, -7], Mb, 0, null, [0, 1, 0]);
    for (let [e, t, n] of [
      [
        [-15, 7],
        [15, 7],
        [0, 0, 1],
      ],
      [
        [15, -7],
        [-15, -7],
        [0, 0, -1],
      ],
      [
        [-15, -7],
        [-15, 7],
        [-1, 0, 0],
      ],
      [
        [15, 7],
        [15, -7],
        [1, 0, 0],
      ],
    ])
      l.quad([e[0], r - i - 1, e[1]], [t[0], r - i - 1, t[1]], [t[0], r - i + 1.1, t[1]], [e[0], r - i + 1.1, e[1]], Fb, 0, null, n);
    let f = this.mat.clone();
    f.uniforms = this.mat.uniforms;
    let p = (e) =>
      e.replace(`vW = p;`, `vW = (WM * vec4(p, 1.0)).xyz;`).replace(`vN = n;`, `vN = mat3(WM) * n;`).replace(`viewMatrix * vec4(p, 1.0)`, `viewMatrix * vec4(vW, 1.0)`);
    f.vertexShader = p(Bb).replaceAll(`WM`, `modelMatrix`);
    let m = f.clone();
    ((m.uniforms = this.mat.uniforms),
      (m.vertexShader = p(Bb).replaceAll(`WM`, `(modelMatrix * instanceMatrix)`)),
      (this.mat2 = f),
      (this.wheel = new THREE.Group()),
      this.wheel.position.set(e.at[0], i, e.at[1]),
      (this.wheel.rotation.y = Math.atan2(-o, a)),
      (this.rim = new THREE.Mesh(s.geo(), f)),
      (this.cabs = new THREE.InstancedMesh(c.geo(), m, 42)),
      (this.cabs.frustumCulled = !1));
    let h = m.clone();
    ((h.uniforms = this.mat.uniforms),
      (h.defines = { GLASS: `` }),
      (h.transparent = !0),
      (h.depthWrite = !1),
      (h.side = 0),
      (this.panes = new THREE.InstancedMesh(d.geo(), h, 42)),
      (this.panes.instanceMatrix = this.cabs.instanceMatrix),
      (this.panes.frustumCulled = !1),
      (this.panes.renderOrder = 4),
      this.wheel.add(this.rim, this.cabs, this.panes, new THREE.Mesh(l.geo(), f)),
      this.group.add(this.wheel));
    for (let e of this.wheel.children) e.userData.still = !0;
    ((this.wR = n), (this.wa = 0), this._cab());
    let g = new Build();
    g.lathe(0, 0, 0, [[0, 0.1]], jb);
    for (let e = 0; e < 1; e++) {
      (g.tube([0, 0.25, -0.75], [0, 0.32, 0.75], 0.5, 0.42, jb, 0, 10), g.tube([0, 0.34, 0.75], [0, 0.3, 1], 0.42, 0.1, Nb, 0, 10));
      for (let [e, t] of [
        [0.22, 0.25],
        [-0.22, 0.25],
        [0.22, -0.4],
        [-0.22, -0.4],
      ])
        (g.tube(
          [e, 0.5, t],
          [e, 1, t],
          0.15,
          0.12,
          [
            [0.05, 0.18, 0.42],
            [0.5, 0.36, 0.06],
            [0.4, 0.4, 0.4],
            [0.3, 0.05, 0.1],
          ][(e > 0) * 2 + (t > 0)],
          0,
          6,
        ),
          g.ball(e, 1.16, t, 0.12, [0.45, 0.28, 0.18], 0, 5));
    }
    this.rides &&
      ((this.train = new THREE.InstancedMesh(g.geo(), m, this.rides.length * 4)),
      (this.train.frustumCulled = !1),
      (this.train.userData.still = !0),
      this.group.add(this.train));
  }
  _cab() {
    let e = new THREE.Matrix4();
    for (let t = 0; t < 42; t++) {
      let n = this.wa + ((t + 0.5) / 42) * Ab;
      (e.makeTranslation(Math.cos(n) * (this.wR + 0.05), Math.sin(n) * (this.wR + 0.05), 0), this.cabs.setMatrixAt(t, e));
    }
    ((this.cabs.instanceMatrix.needsUpdate = !0), (this.rim.rotation.z = this.wa));
  }
  update(e, t) {
    let n = Math.hypot(e.x + 60, e.z + 520);
    if (((this.group.visible = n < 4500 && !(n > 420 && outOfSight(50, 12, -430, 260, 66))), !(n > 1500) && ((this.wa += t * 0.16), this._cab(), this.rides))) {
      let e = (this.o ||= new THREE.Object3D()),
        n = new THREE.Vector3(),
        r = 0;
      for (let i of this.rides) {
        (i.C.getPointAt((i.s / i.L) % 1, n), (i.s += t * Math.sqrt(Math.max(9, 100 - 19.6 * 0.42 * (n.y - i.lo)))));
        for (let t = 0; t < 4; t++) {
          let a = ((((i.s - t * 2.15) / i.L) % 1) + 1) % 1;
          (i.C.getPointAt(a, e.position), i.C.getPointAt((a + 0.004) % 1, n), e.lookAt(n), e.updateMatrix(), this.train.setMatrixAt(r++, e.matrix));
        }
      }
      this.train.instanceMatrix.needsUpdate = !0;
    }
  }
};
