// The marvels of the Canyon of Wonders: pterodactyl nests on the finger mountains (come too near and a
// parent hunts you until you hide in cloud or canyon), the slipstream behind a giant's wing, lightning
// that leaps between the floating mountains, the light that pours through Heaven's Gate, and the great
// gathering of birds, ships and falling stars when you fly through it. Nobody is ever hurt.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE_TEX as NOISE, ATMOS } from './glsl.js';
import { groundAt } from './world.js';
import { Herds, Glow, Tyrants } from './valley.js';
import { Meteors } from './meteors.js';

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function rng(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- a glowing strip through a list of points, always turned to face you: wingtip vapour and lightning
class Strip {
  constructor(scene, max, frag, uniforms = {}) {
    this.max = max; const g = new THREE.BufferGeometry(), n = max * 2; this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.s = new Float32Array(n * 3); const I = [];
    for (let i = 0; i < max; i++) { this.s[i * 6] = -1; this.s[i * 6 + 3] = 1; if (i < max - 1) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aQ', new THREE.BufferAttribute(this.q, 3)); g.setAttribute('aS', new THREE.BufferAttribute(this.s, 3)); g.setIndex(I);
    this.mat = new THREE.ShaderMaterial({ uniforms: { uA: { value: 0 }, uTime: { value: 0 }, ...uniforms }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 aQ, aS; varying vec3 vS; varying float vF; void main(){ vec3 x = normalize(cross(aQ, cameraPosition - position) + vec3(1e-5)); vec3 w = position + x * aS.x * aS.y; vS = aS; vF = exp(-length(position - cameraPosition) / 5200.0); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }', fragmentShader: `uniform float uA, uTime; varying vec3 vS; varying float vF; ${frag}` });
    this.m = new THREE.Mesh(g, this.mat); this.m.frustumCulled = false; this.m.renderOrder = 7; this.m.visible = false; scene.add(this.m);
  }
  // pts: [x, y, z, half breadth, strength]
  set(pts) {
    const n = Math.min(pts.length, this.max); for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], q = pts[i]; for (let k = 0; k < 2; k++) { const o = (i * 2 + k) * 3; this.p.set([q[0], q[1], q[2]], o); this.q.set([b[0] - a[0], b[1] - a[1], b[2] - a[2]], o); this.s[o + 1] = q[3]; this.s[o + 2] = q[4]; } }
    const g = this.m.geometry; for (const k of ['position', 'aQ', 'aS']) g.attributes[k].needsUpdate = true; g.setDrawRange(0, Math.max(0, n - 1) * 6);
  }
}

export class Marvels {
  // o: { scene, uniforms, wonders, visitors, base, sky, toast, thunder, audio, lakes }
  constructor(o) {
    Object.assign(this, o); const r = this.r = rng(909); this.slip = 0; this.t = 0; this.charge = 0; this.chase = null;
    this.herds = new Herds(o.scene, o.uniforms, o.base, o.lakes); this.glow = new Glow(o.scene, o.uniforms, o.lakes, o.wonders);
    this.rex = new Tyrants(o.scene, o.uniforms, o.base, o.wonders.glades); this.fall = new Meteors({ ...o, Strip, feats: o.wonders.feats.filter((f) => f.kind !== 'float') });
    this._nests(r); this._storm(); this._gate();
    this.vap = [0, 1].map(() => { const s = new Strip(o.scene, 44, 'void main(){ float e = 1.0 - vS.x * vS.x; gl_FragColor = vec4(vec3(0.75, 0.88, 1.0) * e * e * vS.z * uA * vF * 0.5, 1.0); }'); s.h = []; return s; });
  }

  // ------------------------------------------------------------------ nests
  _nests(r) {
    const F = this.wonders.feats.filter((f) => f.kind === 'pillar' && f.sh), parts = []; this.nests = [];
    for (const [x, z] of [[-1336, -3877], [-1968, -3859], [-2881, -3571], [-3447, -2280], [-3719, -1658], [-4044, -714], [-3366, 1382], [2838, -2991]]) {
      const f = F.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a), F[0]); if (!f) continue; let best = null;
      for (let k = 0; k < 40; k++) { const a = k * 2.4, d = f.R1 * 0.6 * Math.sqrt(k / 40), px = f.x + Math.cos(a) * d, pz = f.z + Math.sin(a) * d, H = []; for (let q = 0; q < 6; q++) { const v = this.wonders.shapeSpan(f, px + Math.cos(q * 1.047) * 24, pz + Math.sin(q * 1.047) * 24); H.push(v ? v[0] : -1e4); } const lo = Math.min(...H), hi = Math.max(...H), sc = lo - (hi - lo) * 1.5; if (!best || sc > best.sc) best = { sc, x: px, z: pz, y: hi > lo + 60 ? hi : (lo + hi) / 2 + 2 }; }
      const n = { x: best.x, y: best.y, z: best.z }; this.nests.push(n);
      const stick = (a, R, y, L, w, tilt) => { const g = new THREE.CylinderGeometry(w * 0.55, w, L, 5, 1); g.rotateZ(Math.PI / 2 + tilt); g.rotateY(-a + Math.PI / 2 + (r() - 0.5) * 0.9); g.translate(n.x + Math.cos(a) * R, n.y + y, n.z + Math.sin(a) * R); const c = 0.55 + r() * 0.7; this._col(g, [0.2 * c, 0.145 * c, 0.095 * c], 0); parts.push(g); };
      for (let k = 0; k < 170; k++) { const t = r(); stick(r() * 6.283, 26 + t * 9 + (r() - 0.5) * 4, -7 + t * 12 + r() * 4, 13 + r() * 22, 0.45 + r() * 0.75, (r() - 0.5) * 0.7); }
      for (let k = 0; k < 40; k++) stick(r() * 6.283, r() * 22, -1 + r() * 2, 10 + r() * 14, 0.4 + r() * 0.4, (r() - 0.5) * 0.25);
      for (let k = 0; k < 4; k++) { const g = new THREE.SphereGeometry(4.6, 14, 10); g.scale(1, 1.36, 1); g.rotateZ(1.1 + r() * 0.5); g.rotateY(r() * 6.28); g.translate(n.x + Math.cos(k * 1.7 + 0.4) * 9, n.y + 4.4, n.z + Math.sin(k * 1.7 + 0.4) * 9); this._col(g, [0.62, 0.58, 0.47], 1); parts.push(g); }
    }
    const g = mergeGeometries(parts.map((q) => { q.deleteAttribute('uv'); return q.toNonIndexed(); }));
    this.nestMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...this.uniforms }, vertexShader: 'attribute vec4 aC; varying vec3 vW, vN; varying vec4 vC; void main(){ vW = position; vN = normal; vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        varying vec3 vW, vN; varying vec4 vC;
        void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float m = vnoise(vW.xz * 1.7 + vW.y); vec3 a = vC.rgb * (vC.a > 0.5 ? mix(1.05, 0.35, smoothstep(0.62, 0.72, vnoise(vW.xy * 1.1 + vW.z * 0.9))) : 0.6 + 0.8 * m); vec3 c = a * (uSkyColor * (1.2 + 0.5 * n.y) + uHaze * 0.25 + uSunColor * (0.85 * max(dot(n, uSunDir), 0.0) + 0.05)); c += uSunColor * vC.a * 0.12 * pow(max(dot(reflect(-uSunDir, n), v), 0.0), 24.0); gl_FragColor = vec4(applyHaze(c, vW), 1.0); }` })); this.nestMesh.frustumCulled = false; this.scene.add(this.nestMesh);
    this.cool = 0; this.home = null;
  }
  _col(g, c, k) { const n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([c[0], c[1], c[2], k], i * 4); g.setAttribute('aC', new THREE.BufferAttribute(a, 4)); }
  // hidden: inside a cloud, or down between canyon walls
  _hidden(p) {
    for (const m of this.wonders.mist) { const S = m[3]; if (Math.abs(p.x - m[0]) < S * 1.3 && Math.abs(p.z - m[2]) < S * 1.3 && Math.abs(p.y - m[1]) < S * 0.65 && S > 24) return 'cloud'; }
    let walls = 0; for (let a = 0; a < 8; a++) { const c = Math.cos(a * 0.785), s = Math.sin(a * 0.785); if (Math.max(groundAt(p.x + c * 130, p.z + s * 130), groundAt(p.x + c * 230, p.z + s * 230), groundAt(p.x + c * 340, p.z + s * 340)) > p.y + 25) walls++; } return walls >= 5 ? 'canyon' : null;
  }
  _parents(dt, t, A, cam, fly) {
    let near = null, nd = 1e9; for (const n of this.nests) { const d = Math.hypot(n.x - A.pos.x, n.z - A.pos.z); if (d < nd) { nd = d; near = n; } } this.nestMesh.visible = nd < 5200;
    if (!this.chase && near !== this.home && nd < 2600) { this.home = near; this.reset = true; } if (!this.home || (!this.chase && nd > 3000)) { if (this.old) this.old.inst.visible = false; return; }
    if (!this.old) { this.old = this.visitors.flyerSet('pterosaurs', 2); this.scene.add(this.old.inst); } const O = this.old, n = this.home, p = O.st[0], m = O.st[1]; O.inst.visible = true;
    if (this.reset) { this.reset = false; p.p = new V3(n.x + 260, n.y + 110, n.z); p.yaw = 0; }
    // the mate sits on the eggs, wings folded, turning its head after you
    m.p = m.p || new V3(); m.p.set(n.x, n.y + 13 + 0.5 * Math.sin(t * 0.8), n.z); m.yaw = 0.7; m.pitch = 0.26; m.bank = 0; m.sit = 1;
    this.cool -= dt; const C = this.chase, d3 = Math.hypot(A.pos.x - n.x, A.pos.y - n.y, A.pos.z - n.z), tgt = _a; let v = 46;
    if (!C) {
      const a = Math.atan2(p.p.z - n.z, p.p.x - n.x) + 0.5; tgt.set(n.x + Math.cos(a) * 270, n.y + 105 + 24 * Math.sin(t * 0.3), n.z + Math.sin(a) * 270);
      if (fly && this.cool < 0 && d3 < 360 && !this.visitors.cur) { this.chase = { t: 0, hid: 0, state: 'come', near: 0, passes: 0 }; this.toast('Too close to the nest! Hide in cloud or canyon'); this._roar(p, 0, cam); }
    } else {
      C.t += dt; const hx = Math.sin(A.heading), hz = -Math.cos(A.heading), d = p.p.distanceTo(A.pos);
      if (C.state === 'come') { tgt.copy(A.pos).addScaledVector(_b.set(hx, 0, hz), Math.min(d * 0.5, 160)); tgt.y += 62; v = 58 + Math.min(90, d * 0.22); if (d < 98 || C.near > 26) { C.state = 'over'; C.st = 0; C.passes++; if (C.passes === 1) this._roar(p, 1, cam); this.shake = 1.6; A.vy -= 7; } }
      else if (C.state === 'over') { C.st += dt; tgt.set(A.pos.x + hx * 420, A.pos.y + 95, A.pos.z + hz * 420); v = 84; if (C.st > 4.2) { C.state = 'back'; C.st = 0; } }
      else { C.st += dt; const side = C.passes % 2 ? 1 : -1; tgt.set(A.pos.x - hx * 260 - hz * 170 * side, A.pos.y + 90, A.pos.z - hz * 260 + hx * 170 * side); v = 52 + Math.min(40, d * 0.08); if (C.st > 6.5) { C.state = 'come'; C.near = 0; } }
      C.near += dt; C.roar = (C.roar ?? 14) - dt; if (C.roar < 0) { C.roar = 15 + this.r() * 8; this._roar(p, 1 + Math.floor(this.r() * 2), cam); }
      const h = this._hidden(A.pos); C.hid = h ? C.hid + dt : Math.max(0, C.hid - dt * 0.7); if (h && !C.told) { C.told = true; this.toast(h === 'cloud' ? 'In the cloud, stay hidden' : 'Down between the walls, stay low'); }
      const far = Math.hypot(A.pos.x - n.x, A.pos.z - n.z) > 2600; if (C.hid > 2.6 || C.t > 55 || far || !fly) { if (fly) this.toast(C.hid > 2.6 ? 'It has lost you' : 'It turns back to the nest'); this.chase = null; this.cool = 300; }
    }
    this._steer(p, tgt, v, dt); for (const [q, R] of [[cam.position, 125], [A.pos, 78]]) { const dx = p.p.x - q.x, dy = p.p.y - q.y, dz = p.p.z - q.z, d = Math.hypot(dx, dy, dz) || 1; if (d < R) { const k = (R - d) * Math.min(1, dt * 5); p.p.x += dx / d * k; p.p.z += dz / d * k; p.p.y += (Math.max(0.5, dy / d)) * k; } } this.visitors.flyerPose(O, 0, dt, t, p); this.visitors.flyerPose(O, 1, dt, t, m); this.visitors.flyerDone(O);
  }
  _roar(s, k, cam) { s.roar = 0; s.len = [3.2, 2.3, 3.7][k]; this.visitors._say(this.audio, cam, ['ptero1', 'ptero2', 'ptero3'][k], s.p, 1.25, 0.96, 420); }
  // fly toward a point the way a big wing does: it turns by leaning, and never sharply
  _steer(s, tgt, v, dt, keep = 70) {
    const dx = tgt.x - s.p.x, dy = tgt.y - s.p.y, dz = tgt.z - s.p.z, dh = Math.hypot(dx, dz) || 1, w = Math.max(-1.05, Math.min(1.05, wrap(Math.atan2(dx, -dz) - s.yaw) * 1.6)); s.w = (s.w || 0) + (w - (s.w || 0)) * Math.min(1, dt * 2.6); s.yaw += s.w * dt; s.sp = (s.sp || v) + (v - (s.sp || v)) * Math.min(1, dt * 1.4);
    const climb = Math.max(-34, Math.min(22, dy * 0.7)); s.vy = (s.vy || 0) + (climb - (s.vy || 0)) * Math.min(1, dt * 1.8); s.p.x += Math.sin(s.yaw) * s.sp * dt; s.p.z -= Math.cos(s.yaw) * s.sp * dt; s.p.y = Math.max(s.p.y + s.vy * dt, groundAt(s.p.x, s.p.z) + keep); this.wonders.pushOut(s.p, 34);
    s.v.set(Math.sin(s.yaw) * s.sp, s.vy, -Math.cos(s.yaw) * s.sp); s.pitch += (Math.atan2(s.vy, s.sp) * 0.7 - s.pitch) * Math.min(1, dt * 3); s.bank += (Math.max(-1.05, Math.min(1.05, -s.w * 0.85)) - s.bank) * Math.min(1, dt * 3); s.turn = s.w;
  }
  threat() { if (!this.chase || !this.old) return null; const p = this.old.st[0].p; return { x: p.x, y: p.y, z: p.z, state: this.chase.state === 'come' ? 'attack' : 'stalk' }; }

  // ------------------------------------------------------------------ the slipstream behind a giant's wing
  _slip(dt, t, A, fly) {
    const c = this.visitors.cur, ok = c && c.type === 'pterosaurs' && c.st[0].p && c.t > 3 && !this.show; let best = 0, who = null;
    if (ok && fly) for (const s of c.st) { if (!s.p) continue; const fx = Math.sin(s.yaw), fz = -Math.cos(s.yaw), dx = A.pos.x - s.p.x, dz = A.pos.z - s.p.z, back = -(dx * fx + dz * fz), side = Math.abs(-dx * fz + dz * fx), k = sst(20, 70, back) * (1 - sst(300, 420, back)) * (1 - sst(80, 150, side)) * (1 - sst(45, 90, Math.abs(A.pos.y - s.p.y))); if (k > best) { best = k; who = s; } }
    this.slip += ((best > 0.25 ? 1 : 0) - this.slip) * Math.min(1, dt * (best > 0.25 ? 1.6 : 0.7)); A.slip = this.slip; if (this.slip > 0.6 && !this.slipOn) { this.slipOn = true; this.toast('Riding the giant’s slipstream'); } if (this.slip < 0.1) this.slipOn = false;
    const L = ok ? (who || c.st[0]) : null; this.vap.forEach((v, i) => { const s = i ? 1 : -1; if (L !== v.of) { v.of = L; v.h.length = 0; } if (L) { const R = 88, cb = Math.cos(L.bank), x = L.p.x + Math.cos(L.yaw) * s * R * cb, z = L.p.z + Math.sin(L.yaw) * s * R * cb, y = L.p.y + Math.sin(L.bank) * s * R + 4; v.acc = (v.acc || 0) + dt; if (v.acc > 0.12) { v.acc = 0; v.h.unshift([x, y, z]); if (v.h.length > 42) v.h.pop(); } v.set([[x, y, z, 0.6, 0.2], ...v.h.map((q, j) => [q[0] + Math.sin(j * 0.5 + t) * j * 0.05, q[1] - j * 0.16, q[2], 0.8 + j * 0.13, (1 - j / 42) * Math.min(1, j / 4)])]); } v.mat.uniforms.uA.value += ((L ? 0.35 + 0.65 * this.slip : 0) - v.mat.uniforms.uA.value) * Math.min(1, dt * 2); v.m.visible = v.h.length > 2 && v.mat.uniforms.uA.value > 0.02; });
  }

  // ------------------------------------------------------------------ lightning between the floating mountains
  _storm() {
    this.floats = this.wonders.feats.filter((f) => f.kind === 'float' && f.R1 > 90); this.cols = this.wonders.feats.filter((f) => f.kind === 'pillar' && f.R1 > 30); this.stormT = 0; this.stormWait = 25; this.next = 0; const frag = 'void main(){ float e = 1.0 - abs(vS.x), core = smoothstep(0.80, 0.94, e), halo = e * e * e; gl_FragColor = vec4((vec3(1.0) * core * 2.6 + vec3(0.32, 0.5, 1.0) * halo * 0.75) * uA * vS.z * vF, 1.0); }';
    this.bolts = [0, 1, 2].map(() => { const b = { main: new Strip(this.scene, 34, frag), arms: [new Strip(this.scene, 12, frag), new Strip(this.scene, 12, frag)], t: 9 }; return b; });
  }
  storm(secs = 38) { this.stormT = secs; this.next = 0.6; this.toast('Lightning among the floating mountains'); }
  _bolt(cam, A) {
    const r = this.r, near = this.floats.map((f) => [Math.hypot(f.x - A.pos.x, f.z - A.pos.z) - 500 * Math.max(0, ((f.x - A.pos.x) * Math.sin(A.heading) - (f.z - A.pos.z) * Math.cos(A.heading)) / (Math.hypot(f.x - A.pos.x, f.z - A.pos.z) + 1)), f]).sort((a, b) => a[0] - b[0]).slice(0, 4).map((q) => q[1]); if (!near.length) return;
    const F = near[Math.floor(r() * near.length)], dn = r(), under = (f, k) => { const a = r() * 6.283, d = f.R1 * 0.5 * r(), x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d, v = this.wonders.shapeSpan(f, x, z); return new V3(x, v ? (k ? v[0] : v[1]) : f.y1, z); }; const a = under(F, 0); let b;
    const T = dn < 0.45 ? this.cols.filter((c) => Math.hypot(c.x - F.x, c.z - F.z) < 900) : dn < 0.75 ? this.floats.filter((c) => c !== F && Math.hypot(c.x - F.x, c.z - F.z) < 2200) : []; if (T.length) b = under(T[Math.floor(r() * T.length)], 1); else { const x = a.x + (r() - 0.5) * 420, z = a.z + (r() - 0.5) * 420; b = new V3(x, groundAt(x, z), z); }
    const B = this.bolts.find((q) => q.t > 0.8) || this.bolts[0], L = a.distanceTo(b), path = (p, q, n, w, s) => { const o = [], d = _c.subVectors(q, p), sg = L * 0.075; let ox = 0, oy = 0, oz = 0; for (let i = 0; i < n; i++) { const u = i / (n - 1), e = Math.sin(u * 3.1416); ox = ox * 0.72 + (r() - 0.5) * sg; oy = oy * 0.72 + (r() - 0.5) * sg * 0.6; oz = oz * 0.72 + (r() - 0.5) * sg; o.push([p.x + d.x * u + ox * e, p.y + d.y * u + oy * e, p.z + d.z * u + oz * e, w * (1 - 0.45 * u), s * (1 - 0.35 * u)]); } return o; };
    const M = path(a, b, 30, 15, 1); B.main.set(M); B.arms.forEach((s, i) => { const q = M[8 + i * 9 + Math.floor(r() * 5)], p = new V3(q[0], q[1], q[2]), e = p.clone().add(new V3((r() - 0.5) * L * 0.5, -L * (0.12 + 0.2 * r()), (r() - 0.5) * L * 0.5)); s.set(path(p, e, 10, 8, 0.6)); });
    B.t = 0; this.uniforms.uBolt.value.set(a.x, a.y, a.z, 1); this.bolt2 = b; const d = Math.min(a.distanceTo(cam.position), b.distanceTo(cam.position)); this.sky.flash = Math.max(this.sky.flash, 0.55 * Math.exp(-d / 2600)); setTimeout(() => this.thunder(Math.max(0.15, 1 - d / 3200), d < 520), Math.min(5000, d / 0.34)); }
  _lightning(dt, t, A, cam, fly) {
    let n = 0; for (const f of this.floats) if (Math.hypot(f.x - A.pos.x, f.z - A.pos.z) < 1150) n++; if (this.stormT <= 0) { this.stormWait -= dt; if (fly && n >= 2 && this.stormWait < 0 && !this.chase && !this.show && this.sky.night > 0.5) this.storm(); } else { this.stormT -= dt; this.next -= dt; if (this.stormT <= 0) this.stormWait = 110; if (this.next < 0) { this._bolt(cam, A); this.next = this.r() < 0.35 ? 0.25 + this.r() * 0.3 : 1.4 + this.r() * 3.2; } }
    this.charge += ((this.stormT > 0 ? 1 : 0) - this.charge) * Math.min(1, dt * 0.55); this.uniforms.uStorm.value = this.charge; const u = this.uniforms.uBolt.value; u.w = Math.max(0, u.w - dt * 2.2);
    for (const b of this.bolts) { b.t += dt; const k = b.t < 0.7 ? Math.exp(-b.t * 5) * (0.55 + 0.45 * Math.sin(b.t * 85)) + (b.t < 0.06 ? 0.6 : 0) : 0; for (const s of [b.main, ...b.arms]) { s.m.visible = k > 0.01; s.mat.uniforms.uA.value = k; } }
  }

  // ------------------------------------------------------------------ the light through Heaven's Gate
  _gate() {
    const G = this.wonders.gate; if (!G) return; const H = G.outline, N = 15, P = [], S = [], I = [], len = 620, dip = -0.17; this.uniforms.uGateG.value.set(G.x, G.g0 + G.HC, G.z, 1);
    // slices of the window's own outline carried out along the light, toward you, widening and fading: together they read as one solid shaft
    for (let k = 0; k < N; k++) { const u = k / (N - 1), q = -G.D * 0.2 - u * len, w = 0.93 + u * 0.42, c = P.length / 3; const put = (s, y, e) => { P.push(G.x + G.ax * s * w + G.fx * q, G.g0 + G.HC + (y - G.HC) * w - q * dip, G.z + G.az * s * w + G.fz * q); S.push(e, u, s / G.HW); }; put(0, G.HC, 0); for (const [s, y] of H) put(s * 0.62, G.HC + (y - G.HC) * 0.62, 0.62); for (const [s, y] of H) put(s, y, 1); const n = H.length; for (let i = 0; i < n; i++) { const a = c + 1 + i, b = c + 1 + (i + 1) % n; I.push(c, a, b, a, a + n, b, b, a + n, b + n); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 3)); g.setIndex(I);
    this.shaft = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...this.uniforms, uAx: { value: new V3(G.fx, 0, G.fz) }, uLit: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 aS; varying vec3 vS, vW; void main(){ vS = aS; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `${NOISE}
        uniform float uTime, uLit; uniform vec3 uAx, uGold; varying vec3 vS, vW;
        void main(){ vec3 v = normalize(cameraPosition - vW); float face = smoothstep(0.08, 0.5, abs(dot(v, uAx))), d = length(cameraPosition - vW), e = smoothstep(1.0, 0.35, vS.x), ray = 0.45 + 0.9 * vnoise(vec2(vS.z * 5.0 + 3.0, vW.y * 0.035)) * (0.6 + 0.6 * vnoise(vec2(vS.z * 13.0, vW.y * 0.09 + uTime * 0.05))), dust = 0.8 + 0.4 * vnoise(vW.xz * 0.03 + uTime * 0.06); float a = e * face * ray * dust * pow(1.0 - vS.y, 1.3) * smoothstep(25.0, 190.0, d) * exp(-d / 5200.0); gl_FragColor = vec4(vec3(1.0, 0.78, 0.46) * a * 0.15 * uLit, 1.0); }` })); this.shaft.frustumCulled = false; this.shaft.renderOrder = 6; this.scene.add(this.shaft);
    // the blaze in the opening itself
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), q = x.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,244,214,1)'); q.addColorStop(0.22, 'rgba(255,214,140,0.62)'); q.addColorStop(0.55, 'rgba(255,160,70,0.16)'); q.addColorStop(1, 'rgba(255,130,50,0)'); x.fillStyle = q; x.fillRect(0, 0, 128, 128);
    this.blaze = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); this.blaze.position.set(G.x + G.fx * G.D * 0.62, G.g0 + G.HC, G.z + G.fz * G.D * 0.62); this.blaze.scale.set(G.HW * 7, (G.HT - G.HB) * 2.7, 1); this.blaze.renderOrder = 3; this.scene.add(this.blaze);
  }
  _shine(t, cam) { const G = this.wonders.gate; if (!G) return; const S = this.uniforms.uSunDir.value, hl = Math.hypot(S.x, S.z) || 1, lit = sst(0.8, 0.97, (S.x * G.fx + S.z * G.fz) / hl) * sst(0.6, 0.35, S.y) * (1 - this.sky.night); this.uniforms.uGateG.value.w = lit; this.shaft.material.uniforms.uLit.value = lit; const q = (cam.position.x - G.x) * G.fx + (cam.position.z - G.z) * G.fz, d = Math.hypot(cam.position.x - G.x, cam.position.z - G.z), k = (q < 0 ? 1 : 0.35) * sst(60, 420, d) * Math.exp(-d / 7000) * (0.92 + 0.08 * Math.sin(t * 0.7)); this.blaze.material.opacity = 0.42 * k * lit; this.blaze.visible = k * lit > 0.01; this.shaft.visible = lit > 0.02 && q < 60 && d < 6000; }

  // ------------------------------------------------------------------ the great gathering
  finale(A) {
    if (this.show) return; const V = this.visitors, G = this.wonders.gate; V._end(); V.hold = true; this.chase = null; this.stormT = 0; const c = { t: 0, x: G ? G.x + G.fx * 760 : A.pos.x, z: G ? G.z + G.fz * 760 : A.pos.z, out: !G, y: Math.max(A.pos.y, G ? G.g0 + G.HC : A.pos.y) }; this.show = c;
    c.birds = [['pterosaurs', 9, 620, 210, 46, 1], ['archaeopteryx', 24, 330, 90, 34, -1]].map(([type, n, R, h, v, dir]) => { const o = V.flyerSet(type, n); this.scene.add(o.inst); o.st.forEach((s, i) => { s.a = i / n * 6.283 + this.r() * 0.4; s.R = R * (0.8 + 0.5 * this.r()); s.h = h * (0.6 + 1.1 * this.r()); s.k = dir; s.vv = v * (0.9 + 0.2 * this.r()); s.p = new V3(c.x + Math.cos(s.a) * s.R * 3.4, c.y - 60 + s.h, c.z + Math.sin(s.a) * s.R * 3.4); s.yaw = s.a + (dir > 0 ? Math.PI : 0); }); return o; });
    c.ships = ['ark', 'cruiser', 'scouts'].map((k) => { const o = V._make(k); o.g.position.set(0, 0, 0); o.g.scale.setScalar(1); this.scene.add(o.g); if (o.flash) { o.flash.visible = o.streak.visible = false; } o.craft.forEach((m) => { m.visible = true; }); return [k, o]; });
    this.sky.metLeft = 60; this.sky.metT = this.sky.metT || 0; this.sky.metAz = Math.atan2(Math.sin(A.heading), -Math.cos(A.heading)); this.toast('They have all come');
  }
  _finale(dt, t, A, cam) {
    const c = this.show; if (!c) return; const G = this.wonders.gate, q = G ? (A.pos.x - G.x) * G.fx + (A.pos.z - G.z) * G.fz : 1e9; if (q > G.D / 2 + 170) c.out = true; c.t += dt * (c.out ? 1 : 0.5); if (c.out) A.pos.y += (c.y - 30 - A.pos.y) * Math.min(1, dt * 0.45); if (c.out) A.vy *= Math.exp(-dt * 2); if (c.t > 6 && this.sky.metLeft < 10) this.sky.metLeft = 40; const V = this.visitors, near = 1 + 2.2 * Math.exp(-c.t / 5);
    for (const o of c.birds) { o.st.forEach((s, i) => { const a = Math.atan2(s.p.z - c.z, s.p.x - c.x) + s.k * 0.55; _a.set(c.x + Math.cos(a) * s.R * near, c.y + s.h - 40 + 22 * Math.sin(t * 0.4 + i), c.z + Math.sin(a) * s.R * near); this._steer(s, _a, s.vv * (near > 1.3 ? 1.7 : 1), dt, 60); V.flyerPose(o, i, dt, t, s); }); V.flyerDone(o); }
    c.cry = (c.cry ?? 2) - dt; if (c.cry < 0) { c.cry = 8 + this.r() * 7; const o = c.birds[this.r() < 0.5 ? 0 : 1], s = o.st[Math.floor(this.r() * o.st.length)], big = o === c.birds[0], k = 1 + Math.floor(this.r() * 3); s.roar = 0; s.len = 2.2; V._say(this.audio, cam, (big ? 'ptero' : 'archaeo') + k, s.p, big ? 0.7 : 0.6, 0.95 + 0.1 * this.r(), 380); }
    for (const [k, o] of c.ships) {
      const e = sst(0, k === 'ark' ? 13 : 8, c.t); if (o.mat) { o.mat.uniforms.uFire.value = 1.1; for (const g of o.glows) g.scale.setScalar(g.userData.s * (0.95 + 0.07 * Math.sin(t * 43 + g.id))); }
      if (k === 'ark') { const m = o.craft[0], a = 0.9 + t * 0.006; m.position.set(c.x + Math.cos(a) * 2300, c.y + 900 + (1 - e) * 2200, c.z + Math.sin(a) * 2300); m.rotation.set(0, -a, 0.02 * Math.sin(t * 0.2), 'YXZ'); }
      else if (k === 'cruiser') { const m = o.craft[0], a = 3.4 - t * 0.02; m.position.set(c.x + Math.cos(a) * 900, c.y + 330 + (1 - e) * 1100, c.z + Math.sin(a) * 900); m.rotation.set(0, -a + Math.PI, -0.08, 'YXZ'); if (o.ring) o.ring.rotation.z += dt * 0.16; }
      else o.craft.forEach((m, i) => { const a = -t * 0.34 + i * 0.16, R = 760 + 700 * (1 - e); m.position.set(c.x + Math.cos(a) * R, c.y + 190 + i * 14 + 60 * Math.sin(a * 2), c.z + Math.sin(a) * R); m.rotation.set(0.12 * Math.cos(a * 2), -a, -0.5, 'YXZ'); });
    }
  }
  end() { const c = this.show; if (!c) return; for (const o of c.birds) { this.scene.remove(o.inst); } for (const [, o] of c.ships) this.scene.remove(o.g); this.show = null; this.visitors.hold = false; }

  // everything that moves and has a body: beasts and ships near the flock (see solid.js)
  movers(A) {
    const L = [], X = A.pos.x, Z = A.pos.z, near = (x, z, r) => Math.abs(x - X) < r && Math.abs(z - Z) < r, post = (x, z, y0, y1, r) => L.push({ x, z, y0, y1, r });
    for (const q of this.rex.L) if (near(q.x, q.z, 460)) { const k = q.size, fx = Math.sin(q.h), fz = -Math.cos(q.h); post(q.x, q.z, q.y - 6, q.y + 27 * k, 9 * k); post(q.x + fx * 22 * k, q.z + fz * 22 * k, q.y + 10 * k, q.y + 35 * k, 8 * k); post(q.x - fx * 24 * k, q.z - fz * 24 * k, q.y + 8 * k, q.y + 25 * k, 5 * k); }
    for (const H of this.herds.herds) if (near(H.c.x, H.c.z, 1100)) for (const q of H.L) if (near(q.x, q.z, 420)) { const k = q.sc, fx = Math.sin(q.h), fz = -Math.cos(q.h); post(q.x, q.z, q.y - 6, q.y + 33 * k, 15 * k); post(q.x + fx * 25 * k, q.z + fz * 25 * k, q.y, q.y + 44 * k, 7 * k); post(q.x + fx * 38 * k, q.z + fz * 38 * k, q.y, q.y + 64 * k, 8 * k); }
    for (const n of this.nests || []) if (near(n.x, n.z, 420)) post(n.x, n.z, n.y - 12, n.y + 12, 34);
    const wing = (s, size) => { if (!s.p || !near(s.p.x, s.p.z, 700)) return; const c = Math.cos(s.yaw), e = Math.sin(s.yaw), p = s.p; L.push({ hit: (x, y, z, m) => { const dx = x - p.x, dz = z - p.z, a = Math.abs(dx * c + dz * e), f = Math.abs(dx * e - dz * c); return Math.abs(y - p.y) < size * 0.16 + m && a < size * 0.85 + m && f < size * 0.28 + m; } }); };
    if (this.old && this.old.inst.visible) for (const s of this.old.st) wing(s, this.old.size);
    const hull = (g, type) => {
      const o = g.position, r = 3000; if (!near(o.x, o.z, r)) return; const c = Math.cos(g.rotation.y), e = Math.sin(g.rotation.y), K = g.scale.x, open = type === 'hangar';
      L.push({ hit: (x, y, z, m0) => {
        const dx = (x - o.x) / K, dz = (z - o.z) / K, ly = (y - o.y) / K, m = m0 / K, lx = Math.abs(dx * c - dz * e), lz = dx * e + dz * c, az = Math.abs(lz);
        if (type === 'scouts') return lx < 13 + m && az < 13 + m && Math.abs(ly) < 5 + m; if (type === 'cruiser') { const q = Math.hypot(lx, ly); return (az < 168 + m && q < 30 + m) || (Math.abs(lz + 28) < 12 + m && q < 82 + m && q > 50 - m); }
        if (az > 646 + m || lx > 440 + m || ly > 200 + m || ly < -125 - m) return false; if (open && az < 73 - m && ly > -35 + m && ly < 41 - m) return false;
        const k = 1 - Math.pow(Math.min(1, az / 646), 2.4); return (lx < 268 * k + 8 + m && ly < 92 * k + 8 + m && ly > -108 * k - 6 - m) || (lx < 140 + m && az < 340 + m && ly > 0 && ly < 190 + m) || (lx > 200 && lx < 430 + m && lz > 150 - m && lz < 410 + m && ly < 12 + m && ly > -52 - m);
      } }); };
    const C = this.visitors.cur; if (C && C.type === 'hangar') for (const g of C.o.craft) if (near(g.position.x, g.position.z, 1300)) A.avoid = 1;      // the flock closes up to go through the hangar
    if (C) { if (C.o.inst) for (const s of C.st) wing(s, C.o.size); else for (const g of C.o.craft) hull(g, C.type); }
    if (this.show) for (const [k, o] of this.show.ships) for (const g of o.craft) hull(g, k);
    return L;
  }

  update(dt, t, A, cam, pt, fly, arrived) {
    this.t += dt; this.shake = Math.max(0, (this.shake || 0) - dt * 1.1); if (this.shake > 0.01) { cam.rotateX(Math.sin(t * 47) * this.shake * 0.006); cam.rotateY(Math.sin(t * 39 + 1) * this.shake * 0.006); }
    const news = this.herds.update(dt, A, cam, this.audio); if (news && fly) this.toast(news); this.glow.update(dt, t, A, cam, pt);
    const roar = this.rex.update(dt, t, A, cam, (n, at, v, rate, ref) => fly && this.visitors._say(this.audio, cam, n, at, v, rate, ref)); if (roar && fly) this.toast(roar); this.fall.update(dt, t, A, cam, fly && !arrived, !!(this.chase || this.visitors.cur || this.show || this.visitors.hold), this.near); this.shake = Math.max(this.shake, this.rex.shake, this.fall.shake);
    this._parents(dt, t, A, cam, fly && !arrived); this._slip(dt, t, A, fly); this._lightning(dt, t, A, cam, fly && !arrived); this._shine(t, cam);
    if (arrived && !this.show) this.finale(A); if (!arrived && this.show) this.end(); this._finale(dt, t, A, cam);
  }
}
