// One material and a small kit for things built by hand in Hong Kong: the Peak tram, the harbour cable car, the flower market, the lanterns over the streets, the dragon.
import * as THREE from 'three';
import { NOISE_TEX, ATMOS, SHADOW } from './glsl.js';
import { LIGHT, shared } from './citylight.js';
import { Build } from './fair.js';
export const TAU = Math.PI * 2;
export const KIND = { paint: 0, glow: 5, track: 6, glass: 8, cloth: 9, scale: 10, lattice: 11, flower: 12, paper: 13, text: 14, stone: 15 };
export class Kit extends Build {
  // a box; yaw turns it about its own middle
  box(x0, x1, y0, y1, z0, z1, col, k = 0, top = col, yaw = 0, kt = 0) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, c = Math.cos(yaw), s = Math.sin(yaw), P = (x, y, z) => [cx + (x - cx) * c + (z - cz) * s, y, cz - (x - cx) * s + (z - cz) * c], w = x1 - x0, h = y1 - y0, l = z1 - z0, uv = (a, b) => [[0, 0], [a, 0], [a, b], [0, b]];
    this.quad(P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), col, k, uv(l, h)); this.quad(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), col, k, uv(l, h));
    this.quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), col, k, uv(w, h)); this.quad(P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), col, k, uv(w, h));
    this.quad(P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), top, kt, uv(w, l)); this.quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), col, 0, uv(w, l)); return this;
  }
  // a standing figure, arms up if it carries something; 120 points at most
  person(x, y, z, yaw, col, up = false, trousers = [0.03, 0.035, 0.06]) {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (a, h, b) => [x + a * c + b * s, y + h, z - a * s + b * c]; for (const e of [-1, 1]) { this.tube(at(e * 0.1, 0, 0.02 * e), at(e * 0.09, 0.84, 0), 0.07, 0.09, trousers, 0, 4); up ? this.tube(at(e * 0.2, 1.38, 0), at(e * 0.07, 1.78, 0.18), 0.05, 0.04, col, 0, 4) : this.tube(at(e * 0.22, 1.38, 0), at(e * 0.25, 0.82, 0.07), 0.05, 0.04, col, 0, 4); }
    this.tube(at(0, 0.82, 0), at(0, 1.45, 0), 0.15, 0.19, col, 0, 6); this.ball(...at(0, 1.62, 0), 0.115, [0.38, 0.24, 0.16], 0, 4); this.ball(...at(0, 1.665, -0.02), 0.118, [0.02, 0.016, 0.014], 0, 3); return this;
  }
}
const FRAG = `
  ${NOISE_TEX}
  ${ATMOS}
  ${SHADOW}
  ${LIGHT}
  uniform sampler2D tText; uniform float uDayGlow; varying vec3 vW, vN, vC, vK, vO;
  void main() {
    vec3 n = normalize(vN), V = normalize(cameraPosition - vW), glow = vec3(0.0), col = vC; if (dot(n, V) < 0.0) n = -n; float k = floor(vK.x + 0.5), coat = 0.0, thin = 0.0, fw = fwidth(vK.y) + fwidth(vK.z);
    if (k == 5.0) glow += vC * (0.25 + 5.5 * uNight);
    else if (k == 6.0) {      // railway: stone ballast, sleepers, two rails; vK.y along, vK.z across (-1..1), 4.4 m wide
      float x = vK.z * 2.2, sl = smoothstep(0.30, 0.36, abs(fract(vK.y / 0.75) - 0.5)) * step(abs(x), 1.35), rail = smoothstep(0.075, 0.045, abs(abs(x) - 0.76)), cable = smoothstep(0.05, 0.02, abs(x)) * 0.6, near = 1.0 - smoothstep(0.1, 0.5, fw); col = vec3(0.17, 0.165, 0.155) * (0.7 + 0.6 * mix(0.5, vnoise(vW.xz * 7.0), near)); col = mix(col, vec3(0.10, 0.075, 0.055), sl * mix(0.5, 1.0, near)); col = mix(col, vec3(0.42, 0.42, 0.43), rail); col = mix(col, vec3(0.06), cable); coat = rail * 1.2; }
    else if (k == 8.0) { coat = 1.3; col = vec3(0.015, 0.02, 0.024); float in_ = 0.55 + 0.45 * vnoise(vO.xz * 2.1 + vO.y); glow += vC * in_ * (0.05 + 0.95 * uNight); }
    else if (k == 9.0) { thin = 0.8; glow += col * vec3(1.0, 0.78, 0.5) * uNight * 0.55; }
    else if (k == 10.0) { vec2 q = vK.yz; q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = fract(q) - vec2(0.5, 0.0); float e = length(f * vec2(1.0, 0.9)), near = 1.0 - smoothstep(0.25, 0.9, fw); col = mix(col, mix(col * 1.5 + 0.03, vec3(0.95, 0.62, 0.10), smoothstep(0.40, 0.52, e)) * (0.55 + 0.6 * smoothstep(0.0, 0.6, f.y)), near); coat = 0.9; glow += col * uNight * 0.16; }      // scales edged with gold, lit from inside
    else if (k == 11.0) { float a = fract(vK.y), b = vK.z, f = clamp(fw * 1.2, 0.0, 1.0), bar = step(b, 0.09) + step(0.91, b) + step(abs(a - b), 0.07) + step(abs(1.0 - a - b), 0.07) + step(a, 0.06); if (bar < 0.5 && f < 0.6) discard; if (bar < 0.5) col *= 0.4; coat = 0.2; }
    else if (k == 12.0) {      // a bank of flowers: blossoms in many sizes over dark leaves
      vec3 leaf = vec3(0.025, 0.075, 0.018); vec2 q = (abs(n.y) > 0.5 ? vO.xz : vec2(vO.x + vO.z, vO.y)) * 6.5; col = leaf * (0.6 + 0.8 * vnoise(q * 1.7)); for (int i = 0; i < 3; i++) { vec2 g = q * (1.0 + 0.37 * float(i)) + float(i) * 7.3, id = floor(g); vec2 f = fract(g) - 0.5 - 0.25 * (vec2(hash12(id + 1.0), hash12(id + 5.0)) - 0.5); float r = hash12(id + 9.0), a = atan(f.y, f.x), d = length(f) * (1.0 + 0.16 * cos(a * 5.0 + r * 6.0)); vec3 c = mix(vC, vC * vec3(1.1, 0.75, 0.75) + vec3(0.06, 0.04, 0.0), r); c *= 0.65 + 0.8 * smoothstep(0.1, 0.4, d); c = mix(vec3(0.8, 0.55, 0.06), c, smoothstep(0.05, 0.10, d)); col = mix(col, c, smoothstep(0.42, 0.36, d) * step(0.25, r)); }
      float far = smoothstep(0.4, 1.4, fwidth(q.x) + fwidth(q.y)); col = mix(col, mix(leaf, vC, 0.72), far); thin = 0.5; glow += col * vec3(1.0, 0.86, 0.66) * uNight * 0.85; }
    else if (k == 13.0) { float rib = 0.5 + 0.5 * cos(vK.y * 75.4), h = vK.z; col *= 0.72 + 0.35 * rib; thin = 0.9; coat = 0.15; glow += col * (uNight * (1.0 + 2.2 * exp(-pow((h - 0.45) * 2.6, 2.0))) + 0.06); }      // a paper lantern
    else if (k == 14.0) { vec4 t = texture2D(tText, vK.yz); col = lin(t.rgb); glow += col * (0.05 + 1.1 * uNight); }
    else if (k == 15.0) col *= 0.82 + 0.3 * vnoise(vW.xz * 0.7 + vW.y) + 0.12 * vnoise(vW.zx * 5.0);
    else coat = 0.55;
    float cs = cloudShadow(vW.xz), nl = max(dot(n, uSunDir), 0.0), sh = sunShadow(vW + n * 0.25, 0.0009) * landSun(vW.xz); nl = mix(nl, 0.55 + 0.45 * nl, thin * 0.5);
    vec3 light = uPhotoLight * (0.34 + 0.22 * (0.5 + 0.5 * n.y) + 0.72 * nl * sh * (1.0 - 0.6 * cs)) + vec3(1.0, 0.9, 0.9) * uFlash, c = col * light + (col * 0.9 + 0.01) * (k == 6.0 || k == 15.0 ? 0.14 : 1.0) * (street(3.0, n, vW.xz) * 0.38 + vec3(1.0, 0.70, 0.45) * 0.15 * uNight * (1.0 - 0.5 * n.y));
    vec3 R = reflect(-V, n); float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0); if (coat > 0.01) { if (k == 8.0) c = mix(c, envIn(R, 0.0), clamp(0.10 + 0.90 * fr, 0.0, 0.92)); else c = shine(c, col, n, V, k == 0.0 && min(col.r, min(col.g, col.b)) > 0.12 && max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b)) < 0.06 ? 0.45 : 0.0, 0.36, min(coat, 1.0) * 0.75, 1.0); } c += uSunColor * coat * 0.5 * pow(max(dot(R, uSunDir), 0.0), 90.0) * sh * (1.0 - cs);
    gl_FragColor = vec4(applyHaze(c + glow, vW), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
// `move`: GLSL that may move p and turn n before the place of the thing in the world is worked out
export function stuff(u, { text = null, head = '', move = '', uniforms = {} } = {}) {
  let none = stuff.none; if (!none) { none = stuff.none = new THREE.DataTexture(new Uint8Array([200, 30, 20, 255]), 1, 1); none.needsUpdate = true; }
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared(u), tText: { value: text || none }, uDayGlow: { value: 0 }, ...uniforms }, fragmentShader: FRAG, vertexShader: `
    attribute vec3 aN, aC, aK; varying vec3 vW, vN, vC, vK, vO; uniform float uTime; ${head}
    void main() { vec3 p = position, n = aN; vO = position; vC = aC; vK = aK; ${move}
      #ifdef USE_INSTANCING
        #ifdef USE_INSTANCING_COLOR
          if (aC.x > 0.999 && aC.z > 0.999 && aK.x < 0.5) vC *= instanceColor;
        #endif
        p = (instanceMatrix * vec4(p, 1.0)).xyz; n = mat3(instanceMatrix) * n;
      #endif
      vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * n; gl_Position = projectionMatrix * viewMatrix * w; }` });
}
export const mesh = (kit, mat, n = 0) => { const m = n ? new THREE.InstancedMesh(kit.geo(), mat, n) : new THREE.Mesh(kit.geo(), mat); m.userData.still = true; if (n) m.frustumCulled = false; return m; };
