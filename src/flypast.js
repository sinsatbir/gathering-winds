// The flypast: seven jets in an arrow come down the harbour with coloured smoke while the last of the fireworks go up, and part like a fan over the middle of it.
// The smoke is worked out on the graphics chip: every puff knows when and where it was let out, and drifts, grows and thins by itself.
import * as THREE from 'three';
import { shared } from './citylight.js';
import { NOISE_TEX, ATMOS } from './glsl.js';
import { solidAt } from './world.js';
import { setCone } from './jetfx.js';
const V3 = THREE.Vector3, SPEED = 125, LONG = 3400, FAN = 0.56, LIFE = 15;
// along which line: [middle x, z, heading]; down the harbour from the east, and for the end of the way from the west
const WAYS = [[60, -1260, -1.32], [820, -1560, 1.78]];
const ARROW = [[0, 0], [-1, 1], [1, 1], [-2, 2], [2, 2], [-3, 3], [3, 3]], COL = [[1.0, 0.72, 0.16], [0.95, 0.10, 0.08], [0.95, 0.10, 0.08], [0.95, 0.95, 0.95], [0.95, 0.95, 0.95], [0.16, 0.42, 1.0], [0.16, 0.42, 1.0]];
export class Flypast {
  // jet(): one aircraft, nose to -z
  constructor(scene, u, jet, { fast = false, phone = false } = {}) {
    this.n = phone ? 5 : 7; const m = this.m = phone ? 70 : fast ? 130 : 200; this.scene = scene; this.make = jet; this.on = false; this.t = 0; this.group = new THREE.Group(); this.group.name = 'flypast'; this.group.userData.still = true; this.group.visible = false; scene.add(this.group); this.left = 0; this.jets = null;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.A = new THREE.InstancedBufferAttribute(new Float32Array(this.n * m * 4), 4); this.C = new THREE.InstancedBufferAttribute(new Float32Array(this.n * m * 4), 4); g.setAttribute('iA', this.A); g.setAttribute('iC', this.C); this.D = new THREE.InstancedBufferAttribute(new Float32Array(this.n * m * 3), 3); g.setAttribute('iD', this.D); g.instanceCount = this.n * m; g.boundingSphere = new THREE.Sphere(new V3(), 1e9);
    this.u = { ...shared(u), uT: { value: 0 } }; this.smoke = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: `attribute vec4 iA, iC; attribute vec3 iD; uniform float uT, uTime; varying vec2 vU; varying vec3 vC, vW; varying float vA, vR; void main() { float a = uT - iA.w, r = fract(iC.w * 37.7), q = fract(iC.w * 91.3); if (a < 0.02 || a > ${LIFE}.0) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
        float s = 1.1 + 3.4 * pow(a, 0.62); vec3 w = iA.xyz + vec3(1.5 * a, -0.25 * a, 0.6 * a) + (vec3(r, q, fract(iC.w * 11.0)) - 0.5) * 1.1 * sqrt(a); vU = position.xy; vR = iC.w * 6.28; vC = iC.rgb; vA = smoothstep(0.02, 0.25, a) * pow(1.0 - a / ${LIFE}.0, 1.3) * 0.62; float l = length(iD); vec3 cr = iD / l, e = normalize(cameraPosition - w), cu = cross(cr, e); float cl = length(cu); cu /= max(cl, 0.05); vW = w + cr * position.x * (l * 0.95 + s * 0.6) + cu * position.y * s;      // (drawn out along the way it was let out on)
         gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
      fragmentShader: `uniform vec3 uPhotoLight; uniform float uNight, uFlash; varying vec2 vU; varying vec3 vC, vW; varying float vA, vR; ${NOISE_TEX}\n${ATMOS}\nvoid main() { float r = length(vec2(vU.x * vU.x, vU.y)); vec2 q = vU * vec2(1.0 + 0.8 * fract(vR), 1.0) + vR; float n = vnoise(q * 2.3 + vR * 9.0) * 0.65 + vnoise(q * 5.1 + vR * 3.0) * 0.35, a = vA * smoothstep(1.0, 0.25, r + 0.35 * (n - 0.5)); if (a < 0.01) discard;
        float lit = 0.72 + 0.4 * (0.5 + 0.5 * vU.y); vec3 k = vC * (uPhotoLight * 0.55 * lit + uNight * (0.55 + 0.25 * lit) + uFlash * 6.0); gl_FragColor = vec4(applyHaze(k, vW), a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); this.smoke.frustumCulled = false; this.smoke.renderOrder = 6; this.group.add(this.smoke); this.p = new V3(); this.q = new V3();
  }
  ready() { if (this.jets) return; const a = this.make(); this.jets = Array.from({ length: this.n }, (_, i) => { const g = i ? this.make() : a; this.group.add(g); return g; }); }
  // where jet i is, t seconds after the start. Straight and level, then the fan: each climbs away and turns off to its own side
  at(i, t, o) {
    const W = this.W, a = ARROW[i], s = t * SPEED - a[1] * 21 - LONG / 2, side = a[0] * 19, f = Math.max(0, s - (FAN - 0.5) * LONG) / 300, up = 48 * Math.pow(f, 1.9) * (1.1 - 0.10 * Math.abs(a[0])), out = a[0] * 34 * Math.pow(f, 1.75); const r = side + out; o.set(W[0] + W[3] * s + W[4] * r, this.y - a[1] * 2.2 + Math.max(0, this.dip[Math.max(0, Math.min(40, Math.round((s / LONG + 0.5) * 40)))]) + up, W[1] + W[5] * s + W[6] * r); return f;
  }
  start(P) {
    if (this.on) return false; this.ready();
    const w = WAYS[P.x > 860 ? 1 : 0], dx = Math.sin(w[2]), dz = -Math.cos(w[2]); this.W = [w[0], w[1], 0, dx, dz, dz, -dx]; this.W[4] = -dz; this.W[6] = dx; this.y = 148;
    // over anything tall on the way
    const H = Array.from({ length: 41 }, (_, i) => { const s = (i / 40 - 0.5) * LONG; let m = 0; for (let r = -75; r <= 75; r += 25) for (let d = -40; d <= 40; d += 20) m = Math.max(m, solidAt(w[0] + dx * (s + d) - dz * r, w[1] + dz * (s + d) + dx * r)); return Math.max(0, m + 40 - this.y); }); this.dip = H.map((_, i) => { let m = 0; for (let k = 0; k < 41; k++) m = Math.max(m, H[k] * Math.exp(-(((k - i) / 5) ** 2))); return m; });
    const T = LONG / SPEED + 1, m = this.m; let k = 0; for (let i = 0; i < this.n; i++) for (let j = 0; j < m; j++, k++) { const t = T * 0.10 + (j + Math.random() * 0.25) / m * T * 0.9; this.at(i, t, this.p); this.A.setXYZW(k, this.p.x, this.p.y, this.p.z, t + 0.05); const c = COL[i]; this.C.setXYZW(k, c[0], c[1], c[2], Math.random()); this.at(i, t + T * 0.9 / m, this.q); this.q.sub(this.p); this.D.setXYZ(k, this.q.x, this.q.y, this.q.z); } this.D.needsUpdate = true; this.A.needsUpdate = this.C.needsUpdate = true;
    this.on = true; this.t = 0; this.T = T; this.passed = false; this.group.visible = true; return true;
  }
  update(dt, P) {
    if (!this.on) return; this.t += dt; this.u.uT.value = this.t; if (this.t > this.T + LIFE) { this.on = false; this.group.visible = false; return; }
    const fly = this.t < this.T + 3; for (let i = 0; i < this.n; i++) { const g = this.jets[i]; g.visible = fly; if (!fly) continue; this.at(i, this.t, this.p); this.at(i, this.t + 0.12, this.q); const f = this.at(i, this.t + 0.5, this._r || (this._r = new V3())); g.position.copy(this.p); const d = this.q.sub(this.p), h = Math.atan2(d.x, -d.z); g.rotation.set(Math.atan2(d.y, Math.hypot(d.x, d.z)), -h, -ARROW[i][0] * Math.min(0.5, f * 0.42), 'YXZ'); }
    for (let i = 0; i < this.n; i++) { const g = this.jets[i]; if (g.cone) { const s = this.t * SPEED - ARROW[i][1] * 21 - LONG / 2, w = Math.max(0, Math.min(1, (s + 260) / 120)) * Math.max(0, Math.min(1, (620 - s) / 160)); setCone(g.cone, w * (0.62 + 0.38 * Math.sin(this.t * 6.3 + i * 2.1) * Math.sin(this.t * 9.7 + i)), this.t + i); } }
    this.at(0, this.t, this.p); this.dist = this.p.distanceTo(P); this.where = this.p;
  }
}
