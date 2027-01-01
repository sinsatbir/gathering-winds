// Fireworks over the harbour, off the carnival: shells rise from barges, burst, hang in the air and are mirrored in the water. Nothing is moved on the
// computer's side: every shell is a handful of numbers, and where its sparks are at any moment is worked out on the graphics chip.
import * as THREE from 'three';
const WATER = 11.35, TAIL = 8;
// where the barges lie, and how much higher they send theirs (the one in the middle: over the heads of the drones) (before the carnival; and for the end of the way, further east), and what they send up
const PLACES = [[[-430, -1040, 0], [-290, -1130, 0], [40, -1210, 105], [390, -1150, 0], [530, -1080, 0]], [[400, -1330, 0], [500, -1430, 0], [700, -1500, 105], [910, -1420, 0], [1020, -1340, 0]]];
const GOLD = [1, 0.62, 0.22], COL = [[1, 0.16, 0.10], [0.30, 0.55, 1], [0.78, 0.30, 1], [1, 0.42, 0.72], [0.35, 1, 0.55], [1, 0.95, 0.85], [1, 0.45, 0.08], [0.25, 0.92, 1]];
//            kind, radius, seconds it hangs, how fast it slows, pull of the earth
const KINDS = { peony: [0, 62, 2.6, 2.1, 7], willow: [1, 70, 5.2, 1.5, 11], ring: [2, 58, 2.4, 2.4, 6], palm: [3, 66, 3.6, 1.7, 10], heart: [4, 52, 2.8, 2.6, 5], glitter: [5, 60, 3.8, 1.9, 8] };
export class Fireworks {
  constructor(scene, u, { fast = false, phone = false } = {}) {
    this.N = phone ? 6 : fast ? 11 : 16; const S = this.S = phone ? 80 : fast ? 170 : 240, N = this.N, n = N * S * TAIL, id = new Float32Array(n * 4); let k = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) for (let t = 0; t < TAIL; t++) id.set([i, j, t, Math.random()], k++ * 4);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aI', new THREE.BufferAttribute(id, 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    const v4 = () => Array.from({ length: N }, () => new THREE.Vector4(0, 0, 0, -99)); this.u = { uP: { value: v4() }, uK: { value: v4() }, uM: { value: v4() }, uA: { value: Array.from({ length: N }, () => new THREE.Vector3()) }, uB: { value: Array.from({ length: N }, () => new THREE.Vector3()) }, uT: { value: 0 }, uH: { value: 800 }, uFogDensity: u.uFogDensity };
    const vs = (mir) => `#define N ${N}\n#define S ${S}.0\n#define TAIL ${TAIL}.0\nattribute vec4 aI; uniform vec4 uP[N], uK[N], uM[N]; uniform vec3 uA[N], uB[N]; uniform float uT, uH, uFogDensity; varying vec3 vC; varying float vS;
      void main() { int i = int(aI.x + 0.5); vec4 P = uP[i], K = uK[i], M = uM[i]; float rise = M.x, t = uT - P.w, r1 = fract(aI.w * 17.31), r2 = fract(aI.w * 71.7), lag = aI.z * 0.05, j = aI.y; vec3 w = P.xyz, c = vec3(0.0); float a = 0.0, sz = 1.0;
        if (t > 0.0 && t < rise) { if (j < 7.0) { float q = max(0.0, t - (j * TAIL + aI.z) * 0.035) / rise, e = 1.0 - (1.0 - q) * (1.0 - q); w = vec3(P.x + M.y * (e - 1.0), mix(${WATER.toFixed(2)}, P.y, e), P.z + M.z * (e - 1.0)) + (vec3(r1, 0.0, r2) - 0.5) * j * 0.22; c = vec3(1.0, 0.62, 0.28); a = (1.0 - (j * TAIL + aI.z) / 28.0) * 0.8 * step(0.001, q); sz = 0.9; } }
        else if (t >= rise) { float b = t - rise - lag, life = K.z * (0.78 + 0.4 * r1); if (b > 0.0 && b < life) {
          float z = 1.0 - 2.0 * (j + 0.5) / S, th = j * 2.399963, s = sqrt(max(0.0, 1.0 - z * z)); vec3 d = vec3(cos(th) * s, z, sin(th) * s); float R = K.y * (0.90 + 0.20 * r2), kind = K.x;
          if (kind > 1.5 && kind < 2.5) { float q = j / S * 6.28318; d = vec3(cos(q), sin(q) * 0.35, sin(q)); d = vec3(d.x, d.y * cos(M.w) - d.z * sin(M.w), d.y * sin(M.w) + d.z * cos(M.w)); }
          else if (kind > 2.5 && kind < 3.5) { float arm = mod(j, 9.0), q = arm / 9.0 * 6.28318 + M.w; d = normalize(vec3(cos(q), 0.55 + 0.35 * sin(arm * 2.1), sin(q))) + (vec3(r1, r2, fract(aI.w * 9.1)) - 0.5) * 0.10; R *= 0.45 + 0.55 * r2; }
          else if (kind > 3.5 && kind < 4.5) { float q = j / S * 6.28318; vec2 h = vec2(16.0 * pow(sin(q), 3.0), 13.0 * cos(q) - 5.0 * cos(2.0 * q) - 2.0 * cos(3.0 * q) - cos(4.0 * q)) / 15.0; d = vec3(h.x * cos(M.w), h.y, h.x * sin(M.w)); R = K.y; }
          float e = 1.0 - exp(-uM[i].w * 0.0 - ${'(kind < 0.5 ? 2.1 : kind < 1.5 ? 1.5 : kind < 2.5 ? 2.4 : kind < 3.5 ? 1.7 : kind < 4.5 ? 2.6 : 1.9)'} * b); w = P.xyz + d * R * e; w.y -= K.w * 0.5 * b * b * (1.0 - 0.45 * e); w.x += 1.6 * b;
          float x = b / life, core = step(r1, 0.22) * step(kind, 0.5); c = mix(uA[i], uB[i], kind > 4.5 ? step(0.5, r2) : core > 0.5 ? 1.0 : smoothstep(0.35, 0.8, x)); a = smoothstep(1.0, 0.45, x) * pow(1.0 - aI.z / TAIL, 1.3) * (0.95 + 1.9 * exp(-b * 4.0)); if (kind > 0.5 && kind < 1.5) { a *= 0.85; c = mix(c, vec3(1.0, 0.5, 0.16), x); }
          if (kind > 4.5) a *= 0.25 + 2.6 * step(0.72, fract(r1 * 31.0 + uT * (5.0 + 4.0 * r2))) * step(0.25, x); sz = 1.9 - 0.13 * aI.z; }
          if (j < 1.0) { float g = t - rise; a = 0.0; if (aI.z < 1.0) { w = P.xyz - vec3(0.0, K.w * 0.3 * g * g, 0.0); c = mix(uA[i], uB[i], 0.3); a = 0.15 * exp(-g * 1.1) + 1.6 * exp(-g * 14.0); sz = -K.y * 1.7; } } }
        if (a <= 0.003) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); gl_PointSize = 0.0; return; }
        ${mir ? `vec3 m = vec3(w.x, 2.0 * ${WATER.toFixed(2)} - w.y, w.z); float f = (cameraPosition.y - ${WATER.toFixed(2)}) / max(0.1, cameraPosition.y - m.y); float dm = max(1.0, -(viewMatrix * vec4(m, 1.0)).z); w = cameraPosition + (m - cameraPosition) * f; vec2 vd = w.xz - cameraPosition.xz; float vl = max(length(vd), 1.0), gr = (cameraPosition.y - ${WATER.toFixed(2)}) / vl; vd /= vl;
        // the waves draw every spark out towards the eye and tear it to pieces; the water gives back only a part of the light, the less the steeper one looks into it
        float q1 = fract(aI.w * 43.7) - 0.5, wv = sin(w.x * 0.31 + uT * 1.7 + aI.y) * sin(w.z * 0.27 - uT * 1.3); w.xz += vd * (q1 * 0.16 + 0.03 * wv) * vl + vec2(-vd.y, vd.x) * wv * 0.006 * vl; w.y += 0.5; if (sz > 0.0) { a *= (0.18 + 0.40 * pow(1.0 - min(1.0, gr), 4.0)) * smoothstep(-0.15, 0.55, wv + q1 * 0.5); sz *= 1.15; } else { a *= 0.10; sz *= 0.8; }` : ''}
        vec4 v = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * v; float d = ${mir ? 'dm' : 'max(1.0, -v.z)'}, px = projectionMatrix[1][1] * uH * 0.5 / d * abs(sz) * 1.15; vS = sz < 0.0 ? 1.0 : 0.0; gl_PointSize = sz < 0.0 ? min(px, 700.0) : clamp(px, 1.7, 26.0); vC = c * a * min(1.0, 0.6 + px / 4.0) * exp(-pow(d * uFogDensity, 1.35) * 0.5); }`;
    const fs = `varying vec3 vC; varying float vS; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; if (vS > 0.5) { gl_FragColor = vec4(vC * pow(1.0 - r, 2.2), 1.0); } else { float k = smoothstep(0.55, 0.0, r); gl_FragColor = vec4(vC * vC * (1.8 * (1.0 - r) + 2.0 * k) + vC * k * 0.35, 1.0); }\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`;
    this.group = new THREE.Group(); this.group.name = 'fireworks'; this.group.userData.still = true; this.pts = [false, true].map((m) => { const q = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vs(m), fragmentShader: fs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); q.frustumCulled = false; q.renderOrder = m ? 4 : 8; this.group.add(q); return q; }); scene.add(this.group);
    this.i = 0; this.next = 2; this.t = 0; this.light = 0; this.wait = []; this.onBoom = null; this.big = false;
  }
  _shell(place, now, kind) {
    const B = PLACES[place], b = B[Math.floor(Math.random() * B.length)], K = KINDS[kind], i = this.i = (this.i + 1) % this.N, U = this.u, rise = 1.7 + Math.random() * 0.7, h = 112 + b[2] + Math.random() * 80, x = b[0] + (Math.random() - 0.5) * 70, z = b[1] + (Math.random() - 0.5) * 40, s = 0.8 + Math.random() * 0.45;
    U.uP.value[i].set(x, WATER + h, z, now); U.uK.value[i].set(K[0], K[1] * s, K[2], K[4]); U.uM.value[i].set(rise, x - b[0], z - b[1], kind === 'heart' ? (place ? 1.3 : 0) : Math.random() * 6.28);
    const c = kind === 'willow' || kind === 'palm' ? GOLD : kind === 'heart' ? [1, 0.12, 0.25] : COL[Math.floor(Math.random() * COL.length)], d = kind === 'willow' ? GOLD : kind === 'palm' ? COL[Math.floor(Math.random() * 4)] : COL[Math.floor(Math.random() * COL.length)]; U.uA.value[i].set(...c); U.uB.value[i].set(...d);
    this.wait.push([now + rise, x, WATER + h, z, s, kind]);
  }
  // P: the camera; night 0..1; H: height of the picture in dots
  update(P, dt, night, H) {
    const place = P.x > 860 ? 1 : 0, d = Math.min(...PLACES[place].map((b) => Math.hypot(P.x - b[0], P.z - b[1]))), on = night > 0.45 && d < 2800; this.group.visible = on; this.light = Math.max(0, this.light - dt * 2.6); if (!on) { this.wait.length = 0; return; }
    const now = this.u.uT.value += Math.min(dt, 0.1); this.u.uH.value = H; this.pts[1].visible = d < 2000 && P.y < 260; this.t += dt;
    // a minute of fireworks, ending with a great many at once, then a rest
    const c = this.t % 74; this.c = c; this.round = Math.floor(this.t / 74); this.next -= dt; if (this.next <= 0 && c < 54) { const end = c > 46, r = Math.random(); this._shell(place, now, end ? (r < 0.5 ? 'willow' : r < 0.75 ? 'glitter' : 'palm') : r < 0.36 ? 'peony' : r < 0.52 ? 'willow' : r < 0.66 ? 'ring' : r < 0.80 ? 'palm' : r < 0.88 ? 'heart' : 'glitter'); this.next = end ? 0.32 : 0.55 + Math.random() * 1.1; }
    for (let i = this.wait.length - 1; i >= 0; i--) { const w = this.wait[i]; if (now < w[0]) continue; this.wait.splice(i, 1); const q = Math.hypot(P.x - w[1], P.y - w[2], P.z - w[3]); this.light = Math.max(this.light, Math.min(1, 420 / q)); if (this.onBoom) this.onBoom(q, w[4], w[5], w[1], w[2], w[3]); }
  }
}
