// Reindeer, huskies and people of the Lapland map (our own sculptures, tools/creatures/nordic.py): each in a fine and a light
// version, their legs worked in the shader, and for the nearest animals a real coat of fur, drawn as shells of single hairs.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS, SHADOW } from './glsl.js';
import { AUR, LAMPS } from './northlight.js';
import { stamped } from './teximg.js';
import { K } from './xmas-build.js';

async function unpack(J) {      // see pack() in tools/creatures/trex.py
  const raw = Uint8Array.from(atob(J.d), (c) => c.charCodeAt(0)), B = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const n = J.v, m = J.f * 3, pos = new Float32Array(n * 3), aN = new Float32Array(n * 3); let o = 0;
  for (let i = 0; i < 3; i++) { let v = 0; for (let k = 0; k < n; k++) { const z = B[o + k] | (B[o + n + k] << 8); v += z & 1 ? -((z + 1) >> 1) : z >> 1; pos[k * 3 + i] = J.o[i] + v * J.s; } o += n * 2; }
  for (let i = 0; i < 3; i++) { for (let k = 0; k < n; k++) aN[k * 3 + i] = i < 2 ? B[o + k] / 255 : B[o + k]; o += n; }
  const I = new Uint32Array(m); let hw = 0; for (let k = 0; k < m; k++) { const c = B[o + k] | (B[o + m + k] << 8); I[k] = c ? hw - c : hw++; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aN', new THREE.BufferAttribute(aN, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeVertexNormals(); return g;
}
export const SCULPT = {}, unpackAll = (J) => Promise.all(J.map(unpack));
export async function loadSculpts(base) { await Promise.all(['reindeer', 'husky', 'folk', 'skier', 'boarder', 'musher', 'santa', 'rider'].map(async (n) => { try { SCULPT[n] = await Promise.all((await (await fetch(stamped(`${base}${n}.json`))).json()).map(unpack)); } catch (e) { SCULPT[n] = null; } })); }

// put a sculpted person into something being built; col: { 0: coat, 2: hat and scarf, 3: trousers and boots, 5: gloves } ; head height for the face
const WHAT = { 0: K.canvas, 1: K.skin, 2: K.wool, 3: K.satin, 5: K.satin, 6: K.fur, 7: K.steel };
export function sit(b, name, x, y, z, ry, s, col, lod = 0) {
  const G = SCULPT[name]; if (!G) return; const g = G[Math.min(lod, G.length - 1)], P = g.attributes.position, N = g.attributes.normal, A = g.attributes.aN, o = b.P.length / 3, hy = name === 'santa' ? 15.1 : name === 'rider' ? 15.05 : 15.6; b.push(x, y, z, ry, s);
  for (let i = 0; i < P.count; i++) { const k = A.getZ(i), q = 0.45 + 0.55 * A.getY(i), c = k === 1 ? [0.46, 0.265, 0.18] : k === 6 ? [0.74, 0.72, 0.68] : k === 7 ? [0.78, 0.50, 0.17] : col[k] || [0.02, 0.02, 0.022]; b.v([P.getX(i), P.getY(i), P.getZ(i)], [N.getX(i), N.getY(i), N.getZ(i)], c.map((v) => v * q), WHAT[k] ?? K.canvas, P.getX(i), k === 1 ? P.getY(i) - hy : P.getY(i)); }
  const I = g.index.array; for (let i = 0; i < I.length; i++) b.I.push(I[i] + o); b.pop();
}
// eyes, brows, lips and cold cheeks on a face; p is measured from the middle of the head
export const FACE = /* glsl */ `vec3 face(vec3 a, vec2 p, float front){ if (front < 0.0) return a; vec2 q = vec2(abs(p.x), p.y); a = mix(a, vec3(0.52, 0.17, 0.13), 0.45 * smoothstep(0.34, 0.05, length((q - vec2(0.44, -0.20)) * vec2(1.0, 1.1)))); a = mix(a, vec3(0.42, 0.12, 0.11), smoothstep(0.075, 0.045, abs(p.y + 0.52 + 0.10 * q.x * q.x)) * smoothstep(0.26, 0.20, q.x)); float e = length((q - vec2(0.315, 0.12)) * vec2(1.0, 1.9)); a = mix(a, vec3(0.16, 0.085, 0.06), smoothstep(0.165, 0.13, e)); a = mix(a, vec3(0.62, 0.60, 0.58), smoothstep(0.12, 0.10, e)); a = mix(a, vec3(0.035, 0.04, 0.05), smoothstep(0.075, 0.06, length(q - vec2(0.315, 0.12)))); a = mix(a, vec3(0.10, 0.055, 0.035), smoothstep(0.05, 0.03, abs(q.y - 0.335 - 0.10 * (q.x - 0.3))) * smoothstep(0.22, 0.17, abs(q.x - 0.32))); return a; }`;

const LAY = 9;      // shells of hair
const MOVE = /* glsl */ `
  void rx(inout vec3 p, inout vec3 n, vec2 o, float a, float w){ a *= w; float c = cos(a), s = sin(a); vec2 d = p.yz - o; p.yz = vec2(d.x * c - d.y * s, d.x * s + d.y * c) + o; n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); }
  void pose(inout vec3 p, inout vec3 n, vec3 p0, float w){
    float ph = iQ.y, go = iQ.z, sd = iQ.w;
    #if KIND < 2
    #if KIND == 0
    const vec2 hF = vec2(9.0, -4.6), hH = vec2(9.4, 4.8), mF = vec2(4.75, -4.4), mH = vec2(4.6, 5.9), lF = vec2(1.6, -4.38), lH = vec2(1.6, 5.3); const float neck = -5.4, ny = 10.6; const vec4 fx = vec4(1.30, 0.85, -1.05, 0.95);
    #else
    const vec2 hF = vec2(6.2, -2.8), hH = vec2(6.2, 2.9), mF = vec2(4.5, -2.3), mH = vec2(2.95, 3.6), lF = vec2(1.9, -2.55), lH = vec2(0.85, 3.15); const float neck = -3.5, ny = 7.0; const vec4 fx = vec4(0.75, 1.15, -1.05, 0.7);
    #endif
    bool fore = p0.z < 0.0; float gal = step(0.62, go), side = p0.x > 0.0 ? 1.0 : 0.0, off = mix((fore ? 1.0 - side : side) * 3.14159, (fore ? 0.0 : 3.0) + side * 0.75, gal), a = sin(ph + off), lift = max(0.0, cos(ph + off));
    if (w > 0.001) { vec2 m = fore ? mF : mH, l = fore ? lF : lH; rx(p, n, l, (fore ? fx.y : fx.w) * lift * go, w * smoothstep(l.x + 0.35, l.x - 0.35, p0.y)); rx(p, n, m, (fore ? fx.x : fx.z) * lift * go, w * smoothstep(m.x + 0.6, m.x - 0.6, p0.y)); rx(p, n, fore ? hF : hH, (a * mix(0.55, 0.78, gal) + 0.06 * gal) * go, w); }
    float bob = sin(ph + 1.2) * gal; rx(p, n, vec2(8.0, 0.0), bob * 0.085 * go, 1.0); p.y += (0.5 + 0.5 * sin(ph * (2.0 - gal) + 2.4)) * go * mix(0.35, KIND == 0 ? 1.7 : 1.0, gal);
    float nk = aN.z > 1.5 && aN.z < 5.5 ? 1.0 : smoothstep(neck + 1.6, neck - 2.8, p0.z); rx(p, n, vec2(ny, neck), iR.y - bob * 0.16 * go + 0.03 * sin(uTime * 0.8 + sd * 40.0), nk);
    #if KIND == 1
    { float tl = smoothstep(4.2, 6.0, p0.z) * smoothstep(7.4, 9.0, p0.y); p.x += tl * 0.55 * sin(uTime * (3.0 + 5.0 * go) + sd * 30.0); }
    #endif
    #elif KIND == 3
    { float c = cos(iR.y), s = sin(iR.y); p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c); n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c); p.y += abs(s) * 1.2; }
    #else
    if (w > 0.2 && w < 0.45) rx(p, n, vec2(7.2, 0.0), sign(p0.x) * sin(ph) * 0.60 * go, smoothstep(7.4, 5.8, p0.y));      // legs
    else if (w > 0.45) { float k = 1.0, sg = sign(p0.x); if (iR.y < 0.2) rx(p, n, vec2(12.8, 0.0), -sg * sin(ph) * 0.5 * go, k); if (iR.y > 0.01) { float a = k * sg * iR.y * (2.45 + 0.35 * sin(uTime * (5.0 + 3.0 * sd) + sd * 40.0 + sg)), c = cos(a), s = sin(a); vec2 o = vec2(sg * 1.45, 12.7), d = p.xy - o; p.xy = o + vec2(d.x * c - d.y * s, d.x * s + d.y * c); n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c); } }
    float sw = sin(uTime * (1.2 + sd) + sd * 50.0); p.x += p.y * 0.012 * sw * (1.0 + 2.0 * go); p.y += abs(sin(ph)) * 0.5 * go; rx(p, n, vec2(0.0), -0.10 * go, 1.0);
    #endif
    float cp = cos(iR.x), sp = sin(iR.x); p.yz = vec2(p.y * cp - p.z * sp, p.y * sp + p.z * cp); n.yz = vec2(n.y * cp - n.z * sp, n.y * sp + n.z * cp); }
  vec3 turn(vec3 p){ float c = cos(iQ.x), s = sin(iQ.x); return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c); }`;
// how long the hair is, and which way it lies, in the animal's own space
const COAT = /* glsl */ `
  // woven harness: how far inside a strap (x: 0..1), its cross direction (y) and its length (z)
  vec3 strap(vec3 o, float w, float kind){ if (kind > 0.5 || w > 0.35) return vec3(0.0);
    #if KIND == 0
    #if HARNESS
    float g1 = abs(o.z + 3.1 + 0.05 * (o.y - 9.0)) / 0.36, g2 = abs(o.z + 6.1 - 0.62 * (o.y - 10.0)) / 0.44; if (o.y < 7.6) g2 = 9.0; float g = min(g1, g2); return vec3(step(g, 1.0), g, o.y * (g1 < g2 ? 1.0 : 1.2) + abs(o.x));
    #else
    return vec3(0.0);
    #endif
    #else
    float g1 = abs(o.z + 1.5 - 0.10 * (o.y - 6.0)) / 0.23, g2 = abs(o.z + 4.35 - 0.55 * (o.y - 7.4)) / 0.27, g3 = o.z > -3.0 && o.z < 3.6 && o.y > 6.8 && o.y < 8.8 ? abs(o.x) / 0.15 : 9.0; if (o.y > 8.6) g2 = 9.0; float g = min(g1, min(g2, g3)); return vec3(step(g, 1.0), g, g3 <= g ? o.z : o.y + abs(o.x));
    #endif
  }
  float hair(vec3 o, float w, float kind){ if (kind > 0.5) return 0.0;
    #if KIND == 0
    float m = smoothstep(-4.6, -6.6, o.z) * smoothstep(12.6, 10.4, o.y) * smoothstep(-10.0, -8.8, o.z), hd = smoothstep(-9.0, -10.4, o.z) * step(11.9, o.y); float b = mix(0.42, 1.25, m); b = mix(b, 0.035, hd); return mix(b, 0.10 + 0.22 * smoothstep(5.0, 8.0, o.y) + 0.16 * smoothstep(2.0, 1.2, o.y) * step(0.95, o.y), w) * smoothstep(0.85, 1.15, o.y);
    #else
    float ru = smoothstep(-3.2, -4.4, o.z) * smoothstep(-6.4, -5.2, o.z), tl = smoothstep(4.4, 5.2, o.z) * step(6.4, o.y) + step(8.4, o.y) * step(2.4, o.z), hd = smoothstep(-5.6, -6.6, o.z) * step(7.2, o.y); float b = mix(0.32, 0.55, max(ru, min(tl, 1.0))); b = mix(b, 0.03, hd); b = mix(b, 0.05, step(9.95, o.y) * step(o.z, -4.4)); return mix(b, 0.05 + 0.17 * smoothstep(3.0, 5.5, o.y), w) * smoothstep(0.8, 2.2, o.y);
    #endif
  }
  vec3 comb(vec3 o, float w){ vec3 d = vec3(0.0, -0.45, 0.9);
    #if KIND == 0
    d = mix(d, vec3(0.0, -1.0, 0.25), smoothstep(-5.0, -7.0, o.z) * smoothstep(12.8, 11.0, o.y));
    #else
    d = mix(d, vec3(0.0, 0.7, -0.6), smoothstep(4.6, 5.4, o.z) * step(7.4, o.y));
    #endif
    return mix(d, vec3(0.0, -1.0, 0.1), w); }`;
const PAINT = /* glsl */ `
  // the coat; f: fine streaks along the lie of the hair, 0..1
  vec3 coatOf(vec3 o, float w, float kind, float sd, float f, vec3 no, inout float gl){ vec3 a; float big = vnoise(o.zy * 0.55 + sd * 9.0), mid = vnoise(o.zy * 1.6 + o.x + sd * 5.0);
    #if KIND == 0
    float ax = abs(o.x), mane = smoothstep(-4.4, -6.4, o.z) * smoothstep(13.8, 11.8, o.y + 0.5 * (mid - 0.5)), belly = smoothstep(8.0, 6.5, o.y + 0.7 * (mid - 0.5)) * (1.0 - w), rump = smoothstep(6.1, 7.3, o.z + 0.4 * (mid - 0.5)), flank = smoothstep(0.42, 0.62, sin((o.y - 8.4) * 1.1 + 0.6)) * (1.0 - w); vec3 dark = mix(vec3(0.150, 0.108, 0.078), vec3(0.265, 0.215, 0.170), smoothstep(0.15, 0.9, sd)), pale = mix(vec3(0.50, 0.44, 0.37), vec3(0.62, 0.575, 0.52), sd);
    a = mix(dark, dark * 1.45 + 0.03, 0.55 * flank + 0.35 * big); a = mix(a, dark * 0.62, smoothstep(11.6, 12.5, o.y) * smoothstep(0.9, 0.3, ax) * smoothstep(-5.0, -3.0, o.z) * 0.7); a = mix(a, pale, clamp(max(mane, max(belly * 0.85, rump)), 0.0, 1.0));
    float hd = smoothstep(-8.6, -9.8, o.z) * step(11.8, o.y); a = mix(a, dark * 0.85, hd * 0.85); a = mix(a, dark * 0.45, hd * smoothstep(-11.0, -13.2, o.z) * 0.9); a = mix(a, vec3(0.50, 0.455, 0.41), smoothstep(-13.9, -14.5, o.z) * 0.85); a = mix(a, pale * 0.8, hd * smoothstep(0.62, 0.40, length((vec3(ax, o.yz) - vec3(1.0, 14.5, -10.75)) * vec3(1.0, 1.3, 1.0))) * 0.55);
    a = mix(a, vec3(0.075, 0.055, 0.043), w * smoothstep(8.0, 5.2, o.y + mid) * 0.9); a = mix(a, vec3(0.56, 0.52, 0.47), w * smoothstep(0.45, 0.10, abs(o.y - 1.35)) * 0.85);
    if (kind > 5.5) { a = vec3(0.028, 0.024, 0.022); gl = 0.25; } else if (kind > 4.5) { a = vec3(0.006); gl = 1.0; } else if (kind > 1.5) { float tip = smoothstep(15.5, 24.5, o.y); a = mix(vec3(0.095, 0.066, 0.045), vec3(0.40, 0.335, 0.25), tip * tip) * (0.72 + 0.5 * vnoise(vec2(o.y * 1.1, o.x * 5.0 + o.z * 5.0))); gl = 0.12; }
    if (kind < 0.5 && o.z < -14.55 && o.y > 12.6 && length(vec2(ax - 0.52, (o.y - 13.18) * 1.1)) < 0.19) a = vec3(0.02);
    #else
    float ax = abs(o.x), tone = sd; vec3 back = tone < 0.30 ? vec3(0.155, 0.155, 0.165) : tone < 0.62 ? vec3(0.030, 0.030, 0.034) : tone < 0.82 ? vec3(0.235, 0.120, 0.060) : vec3(0.36, 0.34, 0.31), white = vec3(0.70, 0.685, 0.66); a = back * (0.75 + 0.6 * mid);
    float und = smoothstep(6.7, 5.5, o.y + 0.7 * (mid - 0.5)) * (1.0 - step(7.4, o.y)), leg = w * smoothstep(5.6, 4.4, o.y + 0.5 * mid), chest = smoothstep(-3.9, -4.7, o.z) * smoothstep(8.2, 7.2, o.y), tail = step(5.0, o.y) * step(2.2, o.z) * step(7.6, o.y) * smoothstep(5.4, 4.2, o.z) * smoothstep(9.2, 10.2, o.y);
    float hz = smoothstep(-5.7, -6.1, o.z) * step(7.2, o.y), blaze = 0.8 * smoothstep(0.20, 0.04, ax + 0.10 * (o.y - 9.4)) * step(o.z, -6.0), cheek = smoothstep(0.42, 0.62, ax) * smoothstep(9.05, 8.7, o.y), muz = smoothstep(-7.2, -7.6, o.z), brow = 0.7 * smoothstep(0.23, 0.08, length((vec2(ax, o.y) - vec2(0.45, 9.78)) * vec2(1.0, 1.5))) * step(o.z, -6.0), mask = hz * clamp(muz * smoothstep(0.02, 0.22, ax + smoothstep(9.0, 8.7, o.y)) + cheek + blaze + brow, 0.0, 1.0);
    a = mix(a, white * (0.85 + 0.2 * mid), clamp(max(max(und, leg), max(chest, max(mask, tail * 0.7))), 0.0, 1.0)); float ear = smoothstep(9.9, 10.3, o.y) * step(o.z, -4.6) * step(-6.6, o.z); if (ear > 0.0 && no.z < -0.35 && ax > 0.62) a = mix(a, vec3(0.42, 0.27, 0.22), 0.75 * ear);
    if (length(vec3(ax, o.yz) - vec3(0.585, 9.31, -6.92)) < 0.205 && kind < 0.5) a = vec3(0.014); if (o.z < -7.3 && abs(o.y - 7.80) < 0.0 && kind < 0.5) a *= 0.15;
    if (kind > 5.5) { a = vec3(0.010); gl = 0.7; } else if (kind > 4.5) { float e = length(o.xy * vec2(sign(o.x), 1.0) - vec2(0.61, 9.31)); a = e < 0.042 ? vec3(0.004) : e < 0.092 ? (sd > 0.45 ? vec3(0.16, 0.30, 0.46) : vec3(0.16, 0.075, 0.025)) : vec3(0.012); gl = 1.0; } else if (kind > 3.5) { a = vec3(0.52, 0.15, 0.15); gl = 0.35; }
    #endif
    { vec3 st = strap(o, w, kind); if (st.x > 0.5) { vec3 r = sd < 0.5 || KIND == 0 ? vec3(0.33, 0.014, 0.018) : vec3(0.022, 0.075, 0.23), t = KIND == 0 ? vec3(0.60, 0.38, 0.10) : vec3(0.62, 0.60, 0.56); float e = abs(fract(st.z * (KIND == 0 ? 1.3 : 2.6)) - 0.5) * 2.0; r = mix(r, t, step(e + st.y * 0.9, 0.62)); r = mix(r, t, step(0.84, st.y)); gl = 0.06; return r * (0.85 + 0.3 * f); } }
    return a * (0.70 + 0.60 * f); }`;

// a crowd of one kind of creature: placed each frame. KIND 0 reindeer, 1 husky, 2 people, 3 skiers and boarders
export class Troop {
  constructor(L, n, kind, opt = {}) {
    this.L = L; this.opt = opt; this.air = opt.air ?? 1e9; this.n = n; this.kind = kind; this.P = new Float32Array(n * 4); this.Q = new Float32Array(n * 4); this.R = new Float32Array(n * 2); this.near = opt.near || (kind < 2 ? 75 : 60); this.max0 = Math.min(n, opt.max || (kind < 2 ? 14 : 40)); this.sets = [];
    const beast = kind < 2, V = (fur) => /* glsl */ `attribute vec3 aN; attribute vec4 iP, iQ; attribute vec2 iR; uniform float uTime; varying vec3 vW, vN, vO, vNo; varying vec4 vK;${fur ? ' varying float vH;' : ''}
      ${MOVE}
      ${beast ? COAT : ''}
      void main(){ vec3 p = position, n = normal; vO = p; vNo = n; vK = vec4(aN.yz, iQ.w, aN.x);
        ${fur ? `float h = (float(gl_InstanceID % ${LAY}) + 1.0) / ${LAY}.0, far = length(iP.xyz - cameraPosition), l = hair(p, aN.x, aN.z) * smoothstep(46.0, 26.0, far); vH = l > 0.012 ? h : -1.0; vec3 cb = comb(p, aN.x); cb -= n * dot(cb, n) * 0.85; p += n * l * h * 0.62 + cb * l * h * h * 0.95;` : ''}
        pose(p, n, position, aN.x); vW = iP.xyz + turn(p) * iP.w; vN = turn(n); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`;
    const Fs = (fur) => /* glsl */ `varying vec3 vW, vN, vO, vNo; varying vec4 vK;${fur ? ' varying float vH;' : ''}
      ${NOISE}
      ${ATMOS}
      ${SHADOW}
      ${AUR}
      ${LAMPS}
      ${beast ? COAT + PAINT : FACE}
      float h31(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      void main(){
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW), no = normalize(vNo); if (dot(n, v) < 0.0) { n = -n; } float sd = vK.z, dist = length(cameraPosition - vW), nr = 1.0 - smoothstep(18.0, 80.0, dist), gl = 0.0, ao = 0.40 + 0.60 * vK.x, sheen = 1.0; vec3 a;
        ${fur ? `if (vH < 0.0 || strap(vO, vK.w, vK.y).x > 0.5) discard; { vec3 c = vO * ${kind ? '13.0' : '9.0'}, id = floor(c), f = fract(c) - 0.5; float r = h31(id), r2 = h31(id + 7.0), r3 = fract(r * 7.0 + r2), soft = smoothstep(8.0, 34.0, dist); f -= (vec3(r, r2, r3) - 0.5) * 0.7; f -= no * dot(f, no); float tuft = vnoise(vO.zy * 1.7 + vO.x * 1.3); if (length(f) > mix(0.58, 0.80, soft) * (0.75 + 0.5 * r3) * (1.04 - vH * (0.72 + 0.5 * r - 0.35 * tuft))) discard; }` : ''}
        ${beast ? `float w = vK.w, leg = clamp(w * 1.4, 0.0, 1.0); vec2 s1 = mix(vec2(vO.z * 0.9 + vO.y * 0.5, (vO.y - vO.z * 0.35) * 5.5), vec2(vO.y * 0.9, (vO.z + vO.x) * 6.0), leg), s2 = s1 * vec2(2.2, 2.7) + 9.0; float f1 = vnoise(s1), f2 = vnoise(s2), f3 = vnoise(s2 * vec2(2.0, 2.4) + 3.0), f = mix(0.5, f1 * 0.40 + f2 * 0.35 + f3 * 0.25, 0.35 + 0.65 * nr); f = clamp((f - 0.5) * 1.5 + 0.5, 0.0, 1.0);
        a = coatOf(vO, w, vK.y, sd, f, no, gl); if (vK.y < 1.0) n = normalize(n + (vec3(f1, f2, f3) - 0.5) * 0.55 * nr);
        ${fur ? `a *= mix(mix(0.55, 0.85, smoothstep(8.0, 34.0, dist)), 1.18, vH); ao = mix(ao * 0.85, 1.0, vH * 0.6);` : `if (vK.y < 0.5 && dist < 46.0) a *= mix(1.0, 0.72, smoothstep(0.05, 0.3, hair(vO, w, 0.0)) * smoothstep(26.0, 8.0, dist));`}
        ${kind === 0 ? 'if (vK.y < 1.0) a = mix(a, vec3(0.80, 0.85, 0.92), 0.55 * smoothstep(0.80, 1.0, n.y) * smoothstep(0.55, 0.75, vnoise(vO.xz * 2.2 + sd * 20.0)));' : ''}`
      : `float h = fract(sd * 7.31), h2 = fract(sd * 13.7), h3 = fract(sd * 29.1); vec3 coat = h < 0.20 ? vec3(0.30, 0.018, 0.022) : h < 0.34 ? vec3(0.022, 0.085, 0.050) : h < 0.50 ? vec3(0.025, 0.050, 0.135) : h < 0.62 ? vec3(0.33, 0.20, 0.055) : h < 0.76 ? vec3(0.055, 0.052, 0.056) : h < 0.88 ? vec3(0.32, 0.30, 0.27) : vec3(0.16, 0.085, 0.045), hat = h2 < 0.40 ? vec3(0.34, 0.02, 0.025) : h2 < 0.62 ? vec3(0.55, 0.52, 0.46) : h2 < 0.82 ? vec3(0.03, 0.10, 0.065) : vec3(0.04, 0.07, 0.17); float k = vK.y, g = vnoise(vO.xy * 1.9 + vO.z), fi = 1.0 - smoothstep(10.0, 34.0, dist);
        if (k < 0.5) { a = coat * (0.80 + 0.35 * g); float we = sin(vO.x * 24.0 + vO.z * 24.0) * sin(vO.y * 28.0); a *= 1.0 + 0.10 * we * fi; gl = h < 0.62 ? 0.06 : 0.02;
          #if KIND == 3
          if (h3 > 0.45) a = mix(a, coat.zxy * 0.9 + 0.05, smoothstep(0.1, -0.1, vO.y - 10.6 + abs(vO.x) * 0.4));
          #endif
        } else if (k < 1.5) { a = mix(vec3(0.46, 0.265, 0.18), vec3(0.30, 0.15, 0.09), step(0.82, h3));
          #if KIND == 2
          a = face(a, vec2(vO.x, vO.y - 15.6), -vNo.z - 0.1);
          #endif
          gl = 0.05; sheen = 0.35;
        } else if (k < 2.5) { float r = floor(vO.y * 2.6), st = mod(r, 3.0); a = hat; if (h2 < 0.62) a = mix(a, h2 < 0.40 ? vec3(0.62, 0.59, 0.53) : vec3(0.36, 0.02, 0.03), step(1.5, st) * step(0.35, fract((atan(vO.z, vO.x) * 2.55 + r * 0.5) * 2.0)) * step(0.15, h3)); vec2 q = vec2(atan(vO.z, vO.x) * 16.0, vO.y * 7.0); float w = abs(fract(q.x + 0.3 * abs(fract(q.y) - 0.5)) - 0.5); a *= mix(1.0, 0.62 + 1.1 * w, fi) * (0.85 + 0.3 * g); }
        else if (k < 3.5) { a = vO.y < 2.9 ? vec3(0.030, 0.021, 0.016) : (h3 < 0.5 ? vec3(0.030, 0.034, 0.048) : vec3(0.050, 0.042, 0.036)); a *= 0.8 + 0.4 * g; gl = vO.y < 2.9 ? 0.15 : 0.02; }
        else if (k < 4.5) { float s = vO.z * 0.7; a = h2 < 0.5 ? vec3(0.50, 0.035, 0.03) : vec3(0.03, 0.12, 0.34); a = mix(a, vec3(0.72, 0.70, 0.66), step(0.55, fract(s * 0.35 + 0.3 * sign(sin(vO.x * 2.0))))); if (abs(vNo.y) < 0.5) a = vec3(0.35); gl = 0.7; }
        else if (k < 5.5) a = h3 < 0.5 ? vec3(0.035, 0.028, 0.024) : hat * 0.8; else a = mix(vec3(0.60, 0.57, 0.52), vec3(0.16, 0.11, 0.08), step(0.6, h3)) * (0.7 + 0.6 * vnoise(vO.xy * 7.0 + vO.z * 7.0)); n = normalize(n + (vec3(g, vnoise(vO.yz * 2.3), vnoise(vO.zx * 2.1)) - 0.5) * 0.35 * nr);`}
        float sh = sunShadow(vW + n * 0.9, 0.0010), nl = dot(n, uSunDir), wr = clamp((nl + 0.18) / 1.18, 0.0, 1.0), nv = clamp(dot(n, v), 0.0, 1.0), rim = pow(1.0 - nv, 3.0), up = 0.5 + 0.5 * n.y; vec3 lamp = (lampAt(vW.xz + n.xz * 2.0) * lampH(vW.y) + poolAt(vW + n)) * 0.8, bounce = vec3(0.80, 0.86, 0.95) * (uSkyColor * 0.62 + uHaze * 0.26 + uSunColor * (0.05 + max(uSunDir.y, 0.0) * 0.45) * sh);
        vec3 amb = mix(bounce, uSkyColor * 1.2 + uHaze * 0.1, up) + uAur * up + vec3(0.020, 0.026, 0.040), c = a * (amb * ao + uSunColor * sh * wr * mix(0.6, 1.0, ao) + lamp * (0.6 + 0.4 * max(0.0, 0.5 - n.y)));
        ${beast ? `{ vec3 T = normalize(mix(vec3(0.0, -0.4, 0.9), vec3(0.0, -1.0, 0.0), leg)); T = normalize(T - n * dot(T, n)); vec3 H = normalize(uSunDir + v); float th = dot(T, H), sp = pow(max(0.0, 1.0 - th * th), 24.0) * step(-0.1, nl); c += uSunColor * sh * wr * sp * (0.05 + a * 0.25) * step(vK.y, 0.5); }` : ''}
        c += (uSkyColor * 0.6 + uAur + uSunColor * sh * 0.30 * smoothstep(-0.2, 0.5, dot(uSunDir, -v) + 0.2) + lamp * 0.10) * rim * ao * sheen * (0.10 + a * 0.9);
        if (gl > 0.0) { vec3 r = reflect(-v, n); float F = 0.04 + 0.96 * pow(1.0 - nv, 5.0); c += gl * (F * mix(uHaze * 0.7, uSkyColor * 1.1, smoothstep(-0.1, 0.4, r.y)) + uSunColor * sh * pow(max(dot(r, uSunDir), 0.0), 60.0) * 0.8 + lamp * F); }
        gl_FragColor = vec4(applyHaze(c, vW), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;
    const mk = (fur) => new THREE.ShaderMaterial({ uniforms: { ...L.u }, defines: { KIND: kind, HARNESS: opt.harness ? 1 : 0 }, side: THREE.DoubleSide, vertexShader: V(fur), fragmentShader: Fs(fur) });
    this.mat = mk(false); if (beast && opt.fur !== false && L.fur !== false) this.fmat = mk(true);
  }
  _set(g0, n, mat, per = 1) { const g = new THREE.InstancedBufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setIndex(g0.index); const A = [4, 4, 2].map((s) => new THREE.InstancedBufferAttribute(new Float32Array(n * s), s, false, per)); g.setAttribute('iP', A[0]); g.setAttribute('iQ', A[1]); g.setAttribute('iR', A[2]); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.visible = false; this.L.scene.add(m); return { m, g, A, n, per, k: 0 }; }
  // the soft dark patch each one has on the snow under it, and the long faint one away from a low sun
  _shade() { const k = this.kind, w = k === 0 ? [2.6, 8.5] : k === 1 ? [1.9, 5.6] : [2.3, 2.3], g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); g.setAttribute('aN', new THREE.BufferAttribute(new Float32Array(12), 3)); const m = new THREE.ShaderMaterial({ uniforms: { ...this.L.u }, defines: { KIND: k }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -120,
      vertexShader: `attribute vec4 iP, iQ; attribute vec2 iR; varying vec2 vP; varying vec3 vW; void main(){ vP = position.xz; vec3 p = vec3(position.x * ${(w[0] + 1.6).toFixed(1)}, 0.0, position.z * ${(w[1] + 1.6).toFixed(1)}); float cp = cos(iR.x), sp = sin(iR.x), c = cos(iQ.x), s = sin(iQ.x); p.yz = vec2(p.y * cp - p.z * sp, p.y * sp + p.z * cp); p = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c) * iP.w; vW = iP.xyz + p + vec3(0.0, 0.30, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
      fragmentShader: `varying vec2 vP; varying vec3 vW; ${NOISE}
        ${ATMOS}
        void main(){ float d = length(vP); gl_FragColor = vec4(uSkyColor * 0.12, 0.90 * smoothstep(1.0, 0.12, d) * hazeAt(vW).a); }` }); const S = this._set(g, this.n, m); S.m.renderOrder = 2; return S; }
  geo(lods) { if (!lods) return; if (this.opt.shade !== false) this.sh = this._shade(); this.hi = lods.length > 1 ? this._set(lods[0], this.max0, this.mat) : null; this.lo = this._set(lods.at(-1), this.n, this.mat); if (this.fmat) this.fu = this._set(lods[0], 7, this.fmat, LAY); this.ready = true; }
  set(i, x, y, z, s, h, ph, go, sd, pit = 0, nod = 0) { const P = this.P, Q = this.Q, a = i * 4; P[a] = x; P[a + 1] = y; P[a + 2] = z; P[a + 3] = s; Q[a] = h; Q[a + 1] = ph; Q[a + 2] = go; Q[a + 3] = sd; this.R[i * 2] = pit; this.R[i * 2 + 1] = nod; }
  hide(i) { this.P[i * 4 + 3] = 0; }
  begin() {}
  // the nearest are drawn fine, the very nearest get their fur
  flush(vis) {
    if (!this.ready) return; const S = [this.hi, this.lo, this.fu, this.sh], C = this.L.eye || { x: 0, y: 0, z: 0 }; for (const s of S) if (s) { s.k = 0; } if (vis) { const P = this.P, D = []; for (let i = 0; i < this.n; i++) if (P[i * 4 + 3] > 0) { const a = i * 4, d = Math.hypot(P[a] - C.x, P[a + 1] - C.y, P[a + 2] - C.z); D.push([d, i]); if (this.sh && d < 420 && i < this.air) this._put(this.sh, i); }
      const N = []; for (const e of D) if (this.hi && e[0] < this.near) N.push(e); else this._put(this.lo, e[1]); N.sort((a, b) => a[0] - b[0]); N.forEach((e, j) => { this._put(j < this.max0 ? this.hi : this.lo, e[1]); if (this.fu && j < this.fu.n && e[0] < 46) this._put(this.fu, e[1]); }); }
    for (const s of S) if (s) { s.m.visible = s.k > 0; s.g.instanceCount = s.k * s.per; if (s.k) for (const a of s.A) { a.clearUpdateRanges(); a.addUpdateRange(0, s.k * a.itemSize); a.needsUpdate = true; } } }
  _put(s, i) { const k = s.k++; for (let q = 0; q < 4; q++) { s.A[0].array[k * 4 + q] = this.P[i * 4 + q]; s.A[1].array[k * 4 + q] = this.Q[i * 4 + q]; } s.A[2].array[k * 2] = this.R[i * 2]; s.A[2].array[k * 2 + 1] = this.R[i * 2 + 1]; }
}
