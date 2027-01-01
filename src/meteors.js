// Falling stones over the Canyon of Wonders: now and then a single fireball comes down far away and raises a
// little dust, and once, near the end of the journey, a great one strikes on the horizon. Always far from every
// bird, herd and nest: the sound reaches you long after the light.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS } from './glsl.js';
import { groundAt } from './world.js';

const V3 = THREE.Vector3, sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Meteors {
  // o: { scene, uniforms, sky, thunder, toast, visitors, Strip }
  constructor(o) {
    Object.assign(this, o); this.next = 75; this.f = null; this.done = false; this.plumes = [];
    const fire = 'void main(){ float e = 1.0 - vS.x * vS.x, h = vS.z; gl_FragColor = vec4((vec3(1.0, 0.93, 0.8) * pow(e, 6.0) * h * h * 3.0 + vec3(1.0, 0.45, 0.12) * e * e * h * h * 1.5 + vec3(0.7, 0.16, 0.04) * e * h * 0.5) * uA, 1.0); }';
    this.trail = new o.Strip(o.scene, 26, fire); this.wake = new o.Strip(o.scene, 26, 'void main(){ float e = 1.0 - vS.x * vS.x; gl_FragColor = vec4(vec3(0.78, 0.71, 0.66), e * e * vS.z * uA * 0.34); }'); this.wake.mat.blending = THREE.NormalBlending; this.wake.m.renderOrder = 5;
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), q = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [k, v] of [[0, 'rgba(255,252,240,1)'], [0.12, 'rgba(255,232,180,0.95)'], [0.35, 'rgba(255,150,60,0.32)'], [1, 'rgba(255,90,20,0)']]) q.addColorStop(k, v); x.fillStyle = q; x.fillRect(0, 0, 128, 128); const map = new THREE.CanvasTexture(c);
    const spr = () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); s.visible = false; s.renderOrder = 8; o.scene.add(s); return s; }; this.head = spr(); this.flash = spr();
    for (let k = 0; k < 2; k++) this.plumes.push(this._plume(k));
  }
  // smoke and fire of a strike: a boiling cap on a stem, and dust driven outward along the ground
  _plume(k) {
    const N = 88, a = new Float32Array(N * 4); for (let i = 0; i < N; i++) a.set([i < 34 ? 0 : i < 56 ? 1 : 2, (i * 0.618034) % 1, (i * 0.7548777 + 0.13 * k) % 1, (i * 0.5698403) % 1], i * 4);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = N;
    const mat = new THREE.ShaderMaterial({ uniforms: { ...this.uniforms, uC: { value: new V3() }, uT: { value: -1 }, uS: { value: 1 } }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `attribute vec4 iA; uniform vec3 uC; uniform float uT, uS; varying vec2 vP; varying vec3 vK, vW; varying float vSd;
        void main(){ float t = max(uT, 0.0), th = iA.y * 6.2832, top = 70.0 + 640.0 * (1.0 - exp(-t / 6.5)) + t * 3.0, r, y, z, heat;
          if (iA.x < 0.5) { float ph = iA.z * 6.2832 + t * 0.22, R = 40.0 + 150.0 * (1.0 - exp(-t / 9.0)); r = R + cos(ph) * R * 0.62; y = top + sin(ph) * R * 0.55; z = 55.0 + 105.0 * (1.0 - exp(-t / 8.0)) * (0.7 + 0.6 * iA.w); heat = exp(-t / (5.5 + 4.0 * iA.w)); }
          else if (iA.x < 1.5) { float u = iA.z; r = (34.0 + 40.0 * (1.0 - u) * (1.0 - u)) * iA.w; y = u * top; z = 44.0 + 42.0 * (1.0 - exp(-t / 9.0)); heat = exp(-t / 5.0) * (0.5 + 0.5 * u); }
          else { r = (60.0 + 620.0 * (1.0 - exp(-t / 7.5))) * (0.72 + 0.28 * iA.w); y = 18.0 + 46.0 * iA.z * (1.0 - exp(-t / 5.0)); z = 40.0 + 88.0 * (1.0 - exp(-t / 6.0)) * (0.6 + 0.7 * iA.w); heat = exp(-t / 1.1) * 0.7; }
          vec3 c = uC + vec3(cos(th) * r + t * 5.0 * y / 700.0, y, sin(th) * r) * uS; vec4 mv = viewMatrix * vec4(c, 1.0); mv.xy += position.xy * z * uS * smoothstep(0.0, 0.7, t + 0.12); vP = position.xy; vK = vec3(heat, iA.x, smoothstep(0.0, 0.35, uT) * (1.0 - smoothstep(34.0, 62.0, t))); vW = c; vSd = iA.w * 30.0 + iA.y * 7.0; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        uniform float uT; varying vec2 vP; varying vec3 vK, vW; varying float vSd;
        void main(){ float r = length(vP); if (r > 1.0 || uT < 0.0) discard; vec2 q = vP * 1.7 + vSd; float n = vnoise(q + uTime * 0.05) * 0.5 + vnoise(q * 2.3 - uTime * 0.08) * 0.3 + vnoise(q * 5.1) * 0.2, a = smoothstep(1.0, 0.42, r + (n - 0.5) * 0.95) * vK.z * (vK.y > 1.5 ? 0.62 : 0.9); if (a < 0.01) discard;
          vec3 f = normalize(vec3(vP + (n - 0.5) * 0.9, sqrt(max(0.05, 1.0 - r * r)))), L = (viewMatrix * vec4(uSunDir, 0.0)).xyz; float w = clamp(dot(f, L) * 0.6 + 0.4, 0.0, 1.0); vec3 dust = mix(vec3(0.115, 0.095, 0.08), vec3(0.25, 0.195, 0.145), step(1.5, vK.y)) * (0.3 + 1.35 * n);
          vec3 c = dust * (uSkyColor * 1.5 + uHaze * 0.5 + uSunColor * w * 0.75); float h = vK.x * (0.35 + 1.3 * n); c += vec3(3.2, 1.15, 0.24) * h * h * 2.4 + vec3(1.2, 0.16, 0.02) * h * 0.9; float d = length(vW - cameraPosition); c = mix(c, uHaze + uGold * 0.35, (1.0 - exp(-d / 17000.0)) * (1.0 - 0.8 * vK.x)); gl_FragColor = vec4(c, a); }` });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.visible = false; m.renderOrder = 5; this.scene.add(m); return { m, mat, t: -1 };
  }
  // one falls: far off, somewhere ahead of you
  drop(A, big = false) {
    if (this.f) return; let bb = 0, DD = 0;
    { let best = 1e9; const y0 = A.pos.y + 20; for (let k = -9; k <= 9; k++) { const b = A.heading + k * 0.075, sx = Math.sin(b), cz = -Math.cos(b); for (const D of big ? [4200, 4900] : [3300, 4300]) { let hor = -9; for (let d = 150; d < D; d += 60) hor = Math.max(hor, (groundAt(A.pos.x + sx * d, A.pos.z + cz * d) - y0) / d); for (const f of this.feats || []) { const dx = f.x - A.pos.x, dz = f.z - A.pos.z, along = dx * sx + dz * cz; if (f.kind !== 'float' && along > 100 && along < D && Math.abs(dx * -cz + dz * sx) < f.R * 0.8 + 60) hor = Math.max(hor, (f.top - y0) / along); } const sc = hor + (big ? Math.abs(k) * 0.006 : Math.random() * 0.05); if (sc < best) { best = sc; bb = b; DD = D; } } } }
    const s = big ? (Math.random() < 0.5 ? -1 : 1) : Math.random() < 0.5 ? -1 : 1, b = bb, D = DD, x = A.pos.x + Math.sin(b) * D, z = A.pos.z - Math.cos(b) * D, to = new V3(x, Math.min(groundAt(x, z), A.pos.y - 40), z);
    const c = b + Math.PI / 2 * s * -1, from = new V3(x + Math.sin(c) * (big ? 4200 : 2300) + Math.sin(b) * 900, to.y + (big ? 4300 : 2400), z - Math.cos(c) * (big ? 4200 : 2300) - Math.cos(b) * 900);
    this.f = { t: 0, T: big ? 5.2 : 2.6 + Math.random(), big, from, to, S: big ? 3.1 : 0.34 + 0.2 * Math.random(), heard: false, dist: D }; if (big) this.toast('Something is falling');
  }
  update(dt, t, A, cam, fly, quiet, nearEnd) {
    for (const p of this.plumes) if (p.t >= 0) { p.t += dt; p.mat.uniforms.uT.value = p.t; if (p.t > 63) { p.t = -1; p.m.visible = false; } }
    this.shake = Math.max(0, (this.shake || 0) - dt * 0.55); const V = this.visitors;
    if (!this.f) { if (!fly) return; if (nearEnd && !this.done && !quiet) { this.done = true; this.drop(A, true); } else { this.next -= dt; if (this.next < 0 && !quiet && !nearEnd) { this.next = 150 + Math.random() * 170; this.drop(A); } } return; }
    const f = this.f; f.t += dt; const u = Math.min(1, f.t / f.T), P = (k) => { const e = Math.max(0, k); return [f.from.x + (f.to.x - f.from.x) * e, f.from.y + (f.to.y - f.from.y) * (0.72 * e + 0.28 * e * e), f.from.z + (f.to.z - f.from.z) * e]; }, w = f.big ? 46 : 12, pts = [], wk = [];
    for (let i = 0; i < 26; i++) { const h = 1 - i / 25; pts.push([...P(u - i * 0.011), w * (0.25 + 0.75 * h), h * sst(0, 0.06, u)]); wk.push([...P(u - i * 0.036), w * (0.5 + 2.2 * (1 - h)), h * sst(0, 0.1, u)]); }
    const gone = f.t > f.T ? f.t - f.T : 0; this.trail.set(pts); this.wake.set(wk); this.trail.m.visible = gone < 0.4; this.trail.mat.uniforms.uA.value = 1 - gone / 0.4; this.wake.m.visible = gone < 9; this.wake.mat.uniforms.uA.value = 1 - gone / 9; this.head.visible = !gone; const H = P(u); this.head.position.set(H[0], H[1], H[2]); this.head.scale.setScalar((f.big ? 620 : 170) * (0.9 + 0.1 * Math.sin(t * 60)) * sst(0, 0.1, u));
    if (f.big && V && !V.cur) { V.hold = gone < 7.4; V.cine = sst(0.2, 1.4, f.t) * (1 - sst(5.2, 7.2, gone)); V.focus.set(H[0], gone ? f.to.y + 1050 * sst(0, 3, gone) : H[1], H[2]); if (!V.hold) V.cine = 0; }
    if (gone && !f.hit) { f.hit = true; const p = this.plumes[f.big ? 1 : 0]; p.t = 0; p.m.visible = true; p.mat.uniforms.uC.value.copy(f.to); p.mat.uniforms.uS.value = f.S; this.sky.flash = Math.max(this.sky.flash || 0, f.big ? 0.75 : 0.06); this.flash.position.copy(f.to); this.flash.position.y += 60 * f.S; }
    if (gone) { const k = Math.exp(-gone * (f.big ? 0.95 : 2.4)); this.flash.visible = k > 0.02; this.flash.scale.setScalar((f.big ? 3400 : 520) * (0.35 + 0.65 * k)); this.flash.material.opacity = k;
      // the sound comes after the light (a little sooner than it really would)
      if (!f.heard && gone > f.dist / 900) { f.heard = true; this.thunder(f.big ? 1 : 0.3, f.big); if (f.big) { this.shake = 1.9; setTimeout(() => this.thunder(0.7, false), 1300); } }
      if (gone > 9.2) { this.f = null; this.trail.m.visible = this.wake.m.visible = this.flash.visible = this.head.visible = false; } }
  }
  reset() { this.done = false; this.next = 75; }
}
