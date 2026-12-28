// Falling snow and rain, drawn over the finished picture at the screen's full sharpness. (Drawn into the smaller picture that is
// smoothed over several frames, thin fast things are averaged away: that is why rain used to vanish on phones.)
//
//   - every flake and drop lives in one of three boxes that travel with the eye (a small near one, a middle and a large far one), so there are
//     close, middling and distant ones in every part of the view, each moving across it at the speed that belongs to its distance
//   - each is drawn as long as its own way across the picture while the shutter is open, and fainter the longer it is: the same light, spread out
//   - what is close is out of focus: larger, softer, thinner
//   - flakes drift down slowly, swing and turn, and are carried in the same gusts as their neighbours
//   - flakes and drops have the light of the air round them: dark against a bright sky, pale against dark land, golden near a lamp
//   - rain and storm differ: rain is fewer, shorter, fainter drops; a storm is all of them, long and slanting
//   - where a drop strikes, water springs up: on the ground, roofs and lakes, and on the birds, whose wings throw it off again. A splash looks up
//     in the picture's own depth what stands there, so it sits on whatever it hits
//   - beyond the last box, veils of distant fall hang in front of the land according to how far away it is
//
// All of it is worked out in the graphics chip; the processor only sends a few numbers a frame.
import * as THREE from 'three';
import { CHAPTER } from './world.js';
import { LAMPS } from './northlight.js';

const NORTH = CHAPTER === 'lapland', TAU = Math.PI * 2, mod = (a, n) => ((a % n) + n) % n;
const KIND = {
  //      boxes (half a side, m)      size (m)      falling (m/s)  shutter (s)
  snow: { box: [7, 24, 80], share: [0.2, 0.36, 0.44], size: 0.05, fall: 1.35, shutter: 1 / 170, carry: 0.82 },
  rain: { box: [8, 26, 85], share: [0.22, 0.36, 0.42], size: 0.012, fall: 10, shutter: 1 / 42, carry: 0.82 },
};
const TONE = /* glsl */`
  uniform float uAgx;
  vec3 screen(vec3 c) { c = clamp(uAgx > 0.5 ? AgXToneMapping(c) : ACESFilmicToneMapping(c), 0.0, 1.0); return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }`;

export class Precip {
  constructor(renderer, uniforms, { phone = false, plus = false } = {}) {
    this.r = renderer; this.u = uniforms; this.phone = phone; this.kinds = {}; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false;
    this.N = { snow: phone ? (plus ? 6500 : 4600) : 11000, rain: phone ? (plus ? 2600 : 1900) : 5200 };
    this.vel = new THREE.Vector3(); this.spin = new THREE.Vector3(); this.last = new THREE.Vector3(1e9, 0, 0); this.lastQ = new THREE.Quaternion(); this.dt = 0; this.t = 0; this.off = { snow: new THREE.Vector3(), rain: new THREE.Vector3() }; this.amt = { snow: 0, rain: 0 }; this.wind = new THREE.Vector3();
    this.light = new THREE.Vector3(1, 1, 1); this.bolt = 0; this.v = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.fwd = new THREE.Vector3();
  }
  // from the sky, each frame: how much of each falls, the storm, and the light in the air
  update(dt, amt, storm, light) {
    this.amt.snow = amt.snow; this.amt.rain = amt.rain; this.light.copy(light); this.dt += dt; this.t += dt; this.storm = storm;
    const t = this.t, gust = 0.75 + 0.45 * Math.sin(t * 0.23) * Math.sin(t * 0.61 + 1.3) + 0.2 * Math.sin(t * 1.7);
    this.wind.set((1.7 + 5 * storm) * gust, 0, (0.8 + 2 * storm) * (0.8 + 0.5 * Math.sin(t * 0.31 + 2)));
    if (amt.snow > 0.02) this._make('snow'); if (amt.rain > 0.02) { this._make('rain'); this._hits(); }
  }
  get on() { return (this.amt.snow > 0.02 && this.kinds.snow?.ready) || (this.amt.rain > 0.02 && this.kinds.rain?.ready); }

  _make(name) {
    if (this.kinds[name]) return; const K = KIND[name], N = this.N[name], snow = name === 'snow', k = this.kinds[name] = { ready: false };
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(N * 4), b = new Float32Array(N * 4); let s = 20261; const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
    for (let i = 0; i < N; i++) {      // (mixed, so that fewer of them is a thinner fall and not an emptier box)
      const q = rnd(), box = q < K.share[0] ? 0 : q < K.share[0] + K.share[1] ? 1 : 2; a[i * 4] = rnd(); a[i * 4 + 1] = rnd(); a[i * 4 + 2] = rnd(); a[i * 4 + 3] = box;
      const z = rnd(); b[i * 4] = snow ? (z < 0.6 ? 0.45 + rnd() * 0.4 : z < 0.92 ? 0.85 + rnd() * 0.55 : 1.5 + rnd() * 0.8) : 0.7 + rnd() * 0.6; b[i * 4 + 1] = rnd(); b[i * 4 + 2] = rnd(); b[i * 4 + 3] = rnd();
    }
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = N;
    const north = NORTH && this.u.tGlow, U = k.U = {
      uOff: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, uBox: { value: new THREE.Vector3(...K.box) }, uMid: { value: new THREE.Vector3() }, uPh: { value: new THREE.Vector3() }, uT: { value: 0 }, uV: { value: new THREE.Matrix3() }, uSpin: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() },
      uGo: { value: new THREE.Vector3() }, uSh: { value: K.shutter }, uTan: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2() }, uPx: { value: 1 }, uSize: { value: K.size }, uFall: { value: K.fall }, uA: { value: 1 }, uL: { value: this.light }, uHard: { value: 1 }, tDepth: { value: null }, uZ: { value: new THREE.Vector3() }, uAgx: { value: 0 },
      uSunDir: this.u.uSunDir, uSunColor: this.u.uSunColor, uNight: this.u.uNight, uFlash: this.u.uFlash, ...(north ? { tGlow: this.u.tGlow, uGlowR: this.u.uGlowR, uGlowY: this.u.uGlowY, uPool: this.u.uPool, uPoolC: this.u.uPoolC } : {}) };
    k.mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: U, defines: { ...(snow ? { SNOW: 1 } : {}), ...(north ? { NORTH: 1 } : {}) },
      vertexShader: /* glsl */`#include <tonemapping_pars_fragment>
        ${TONE}
        #ifdef NORTH
        ${LAMPS}
        #endif
        attribute vec4 aA, aB; uniform vec3 uOff[3], uBox, uMid, uPh, uSpin, uGo, uL, uSunDir, uSunColor, uEye; uniform mat3 uV; uniform float uT, uSh, uPx, uSize, uFall, uA, uNight, uFlash, uHard; uniform vec2 uTan, uRes;
        varying vec4 vQ; varying vec4 vC; varying vec3 vS;
        void main() {
          int l = int(aA.w + 0.5); float B = l == 0 ? uBox.x : l == 1 ? uBox.y : uBox.z; vec3 mid = uMid * B, sd = aA.xyz * 2.0 * B; float sp = 0.72 + 0.56 * aB.y;
          // (heavier ones drop faster, each at its own pace)
          sd.y -= uT * uFall * (sp * mix(0.85, 1.25, clamp(aB.x - 0.4, 0.0, 1.0)) - 1.0);
          vec3 p = mod(sd + uOff[l] - mid, 2.0 * B) - B, go = uGo; go.y -= uFall * (sp - 1.0);
          vec3 e = abs(p) / B; float edge = 1.0 - smoothstep(0.78, 1.0, max(e.x, max(e.y, e.z))); p += mid;
          #ifdef SNOW
            // the air's own stirring, the same for neighbours, then each flake's own swing
            vec3 w = p; float a1 = w.y * 0.19 + w.z * 0.11 + uPh.x + uT * 0.9, a2 = w.x * 0.23 + w.y * 0.13 + uPh.y - uT * 0.7, a3 = w.z * 0.17 + w.x * 0.09 + uPh.z + uT * 0.5;
            p += vec3(sin(a1) + 0.5 * sin(a2 * 1.9), 0.45 * sin(a3 + a1), cos(a2) + 0.5 * sin(a3 * 2.1)) * 0.9; go += vec3(cos(a1) * 0.8, 0.0, sin(a2) * 0.65);
            float f = 1.3 + 2.4 * aB.z, r = 0.10 + 0.22 * aB.w, h = uT * f + aB.y * 40.0; p += vec3(cos(h), 0.25 * sin(h * 2.0), sin(h * 0.83)) * r; go += vec3(-sin(h) * f, 0.5 * cos(h * 2.0) * f, cos(h * 0.83) * f * 0.83) * r;
          #endif
          vec3 a = uV * p, q = a - (uV * go + cross(a, uSpin)) * uSh; vec4 no = vec4(2.0, 2.0, 2.0, 1.0);
          float d = -a.z; if (d < 0.5 || -q.z < 0.3 || uA * edge <= 0.0) { gl_Position = no; return; }
          vec2 s1 = a.xy / d / uTan * uRes * 0.5, s0 = q.xy / -q.z / uTan * uRes * 0.5, way = s1 - s0; float f1 = uRes.y * 0.5 / uTan.y, len = length(way), most = uRes.y * 0.11; if (len > most) { way *= most / len; len = most; }
          float px = uSize * aB.x * f1 / d;                                       // as large as it is
          #ifdef SNOW
            float blur = 17.0 * uPx * max(0.0, 1.0 / d - 0.09), wide = max(length(vec2(px, blur)), 1.35 * uPx), light = pow(px / wide, 1.05) * pow(wide / (wide + len), 0.5);
            float al = clamp(light * 1.7, 0.0, 0.95) * smoothstep(0.7, 2.2, d); wide *= 1.5;
          #else
            float blur = 5.0 * uPx * max(0.0, 1.0 / d - 0.12), wide = clamp(length(vec2(px * 0.55, blur)), 1.15 * uPx, 5.0 * uPx), light = pow(min(1.0, px / wide), 0.45);
            float al = light * mix(0.36, 0.54, uHard) * smoothstep(1.2, 4.0, d), fat = max(wide, 2.2); al *= pow(wide / fat, 0.75); wide = fat; len = max(len, wide);      // (never thinner than the pixels can show, or it breaks up into dots)
          #endif
          if (max(abs(s1.x) - uRes.x * 0.5, abs(s1.y) - uRes.y * 0.5) > len + wide) { gl_Position = no; return; }
          vec2 ax = len > 0.05 ? way / len : vec2(0.0, 1.0), c = (s0 + s1) * 0.5; if (len >= most) c = s1 - way * 0.5; vec2 hs = vec2(len * 0.5 + wide * 0.5 + 1.0, wide * 0.5 + 1.0), o = position.xy * hs;
          gl_Position = vec4((c + ax * o.x + vec2(-ax.y, ax.x) * o.y) / (uRes * 0.5), 0.0, 1.0); vQ = vec4(o, len * 0.5, wide * 0.5);
          // light: what the air has, more when the sun or the moon is behind, and what lamps give
          vec3 dir = normalize(p); float back = pow(max(dot(dir, uSunDir), 0.0), 8.0); vec3 L = uL * (0.9 + 0.2 * aB.w) + uSunColor * back * 0.16 + uFlash * 0.5;
          #ifdef SNOW
            L *= 1.22; L *= 1.0 + 0.22 * sin(h * 1.7) * step(d, 25.0);                      // turning, it catches the light and loses it
          #endif
          #ifdef NORTH
            vec3 W = uEye + p; L += (lampAt(W.xz) * lampH(W.y) + poolAt(W)) * 0.5;
          #endif
          vC = vec4(screen(L), al * edge * uA); vS = vec3(d, aB.w * 6.2832, len / wide);
        }`,
      fragmentShader: /* glsl */`uniform sampler2D tDepth; uniform vec3 uZ; uniform vec2 uRes; varying vec4 vQ; varying vec4 vC; varying vec3 vS;
        void main() {
          vec2 q = vQ.xy; q.x -= clamp(q.x, -vQ.z, vQ.z); float r = length(q) / vQ.w; vec3 col = vC.rgb;
          #ifdef SNOW
            float an = atan(vQ.y, vQ.x) + vS.y; r *= 1.0 + 0.16 * (sin(an * 3.0) + 0.6 * sin(an * 5.0 + vS.y)) * smoothstep(0.8, 0.0, vS.z);      // a clump of crystals is never round
            float a = exp(-r * r * 2.6) * smoothstep(1.35, 0.9, r);
          #else
            float a = exp(-r * r * 2.2) * smoothstep(1.3, 0.9, r) * smoothstep(-1.0, -0.2, vQ.x / (vQ.z + vQ.w)) * smoothstep(1.02, 0.8, abs(vQ.x) / (vQ.z + vQ.w)); col *= 0.82 + 0.42 * exp(-r * r * 7.0);      // a drop is a small lens: bright along its middle, darker at its sides; and brightest toward the falling end
          #endif
          a *= vC.a; if (uZ.x > 0.0 && vS.x > uZ.z) { float z = uZ.x / (uZ.y - texture2D(tDepth, gl_FragCoord.xy / uRes).r); a *= smoothstep(-0.5, 2.0, z - vS.x); }
          if (a < 0.004) discard; gl_FragColor = vec4(min(col, 1.0), a);
        }` });
    k.mesh = new THREE.Mesh(g, k.mat); k.mesh.frustumCulled = false; k.mesh.renderOrder = 1;

    // the veils: fall too far away to see one by one. Laid out by direction, so it hangs still in the world when you look about
    const V = k.V = { tDepth: U.tDepth, uZ: U.uZ, uInv: { value: new THREE.Matrix3() }, uTan: U.uTan, uT: { value: 0 }, uA: { value: 0 }, uL: U.uL, uAgx: U.uAgx, uSunDir: U.uSunDir, uSunColor: U.uSunColor, uFlash: U.uFlash, uNoise: this.u.uNoiseTex, uSl: { value: 0 }, uStep: { value: 1 } };
    k.veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: V, defines: snow ? { SNOW: 1 } : {},
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`#include <tonemapping_pars_fragment>
        ${TONE}
        uniform sampler2D tDepth, uNoise; uniform vec3 uZ, uL, uSunDir, uSunColor; uniform mat3 uInv; uniform vec2 uTan; uniform float uT, uA, uFlash, uSl, uStep; varying vec2 vUv;
        float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float tx(vec2 p){ return texture2D(uNoise, p).r; }
        // one sheet of fall at a distance: its cells are so many to the radian, and it comes down so many cells a second
        float sheet(vec2 a, float n, float v, float k){
          #ifdef SNOW
            vec2 p = a * n; p = mat2(0.94, 0.34, -0.34, 0.94) * p; p += uT * v * vec2(0.15, 0.95); p.x += 0.45 * sin(p.y * 0.31 + k) + 0.3 * sin(p.y * 0.83); float s = 0.0;
            // (each cell's flake may stand anywhere in it, half of the cells have none: no rows to be seen)
            for (int i = 0; i < 2; i++) { vec2 c = floor(p), f = fract(p) - 0.5; float h = h21(c + k), h2 = h21(c + k + 31.7), z = 0.007 + 0.02 * h2 * h2, w = max(z, uStep * n * uStep * n * 0.8); f += (vec2(h21(c + k + 7.3), h2) - 0.5) * 0.74; s += exp(-dot(f, f) / w) * step(0.5, h) * min(1.0, z / w * 1.8) * (0.5 + 0.5 * h2); p = p * 1.31 + 5.7; } return s;
          #else
            vec2 p = vec2(a.x + a.y * uSl, a.y * 0.055) * n; p.y += uT * v; vec2 c = floor(p); float h = h21(vec2(c.x, k)); p.y += h * 9.0; c.y = floor(p.y); float g = h21(c + k), x = fract(p.x) - 0.5 + (g - 0.5) * 0.5, y = fract(p.y), w = max(0.10, uStep * n * 0.75); return exp(-x * x / (w * w)) * smoothstep(0.0, 0.25, y) * smoothstep(1.0, 0.6, y) * step(0.45, g) * min(1.0, 0.16 / w);
          #endif
        }
        void main() {
          vec3 d = normalize(uInv * vec3((vUv * 2.0 - 1.0) * uTan, -1.0)); float z = uZ.x > 0.0 ? uZ.x / (uZ.y - texture2D(tDepth, vUv).r) : 9000.0; vec2 a = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0)));
          float pole = smoothstep(0.985, 0.8, abs(d.y)), s = 0.0;
          vec2 o = d.xz / max(length(d.xz), 0.02);      // (round the horizon as a circle, so that it closes without a seam)
          s += sheet(a, SHEET.x, SHEET.y, 1.0) * smoothstep(70.0, 150.0, z) * 0.6;
          s += sheet(a + 0.37, SHEET.z, SHEET.w, 2.0) * smoothstep(140.0, 320.0, z) * 0.4;
          // and the fall itself, thicker in some places than in others, sweeping over
          
          #ifdef SNOW
            vec2 b = o * 0.022 + vec2(0.013, 0.019) * a.y + uT * vec2(0.0007, 0.0011); float cur = tx(b) * 0.65 + tx(b * 2.3 + 0.4) * 0.35;
          #else
            float cur = tx(o * 0.06 + vec2(0.004, 0.012) * a.y + uT * vec2(0.001, 0.002)) * 0.6 + tx(o * 0.17 + vec2(0.012, 0.018) * a.y - uT * vec2(0.0008, 0.004)) * 0.4;
          #endif
          s = s * (0.45 + 0.9 * cur) + smoothstep(250.0, 2600.0, z) * CURTAIN * smoothstep(0.3, 0.75, cur);
          vec3 L = uL * 0.95 + uSunColor * pow(max(dot(d, uSunDir), 0.0), 8.0) * 0.12 + uFlash * 0.4; gl_FragColor = vec4(screen(L), clamp(s, 0.0, 1.0) * uA * pole);
        }`.replaceAll('SHEET', snow ? 'vec4(58.0, 1.5, 120.0, 1.7)' : 'vec4(120.0, 13.0, 230.0, 12.0)').replaceAll('CURTAIN', snow ? '0.24' : '0.22') }));
    k.veil.frustumCulled = false; k.veil.renderOrder = 0;
    // built beside the game, so that the first flake doesn't stop it
    const sc = new THREE.Scene(); sc.add(k.mesh, k.veil); const done = () => { this.scene.add(k.veil, k.mesh); k.ready = true; }; try { this.r.compileAsync(sc, new THREE.Camera()).then(done, done); } catch (e) { done(); }
  }

  // over the finished picture: src has the depth of what was drawn
  draw(cam, src, flock) {
    const dt = this.dt; this.dt = 0; cam.updateMatrixWorld();
    // how the eye moves and turns; while the game is paused, as it last did
    if (dt > 0.002) {
      const v = this.v.copy(cam.position).sub(this.last).divideScalar(dt), jump = v.length() > 220, k = 1 - Math.exp(-dt * 9); if (!jump) this.vel.lerp(v, k); else this.vel.multiplyScalar(0.5);
      const q = this.q.copy(this.lastQ).invert().multiply(cam.quaternion); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); this.spin.lerp(v.set(q.x, q.y, q.z).multiplyScalar(2 / dt).clampLength(0, 3), jump ? 0 : k); this.last.copy(cam.position); this.lastQ.copy(cam.quaternion);
    }
    const bolt = this.boltMesh && this.bolt > 0.01; if (this.boltMesh) this.boltMesh.visible = bolt; if (!this.on && !bolt) return; const r = this.r, w = r.domElement.width, h = r.domElement.height, T = Math.tan(cam.fov * Math.PI / 360) / cam.zoom, px = r.getPixelRatio() * Math.max(1, Math.min(w, h) / r.getPixelRatio() / 760), D = src && src.depthTexture; cam.getWorldDirection(this.fwd);
    const n = cam.near, f = cam.far, agx = r.toneMapping === THREE.AgXToneMapping ? 1 : 0;
    for (const name in this.kinds) {
      const k = this.kinds[name], K = KIND[name], a = this.amt[name]; if (!k.ready) continue; k.mesh.visible = k.veil.visible = a > 0.02; if (a <= 0.02) continue; const U = k.U, rain = name === 'rain', lean = rain ? 1.6 : 1;
      // the fall goes partly along with you: as fast as you fly, all of it rushing past would hide the land
      const O = this.off[name]; O.x += (this.wind.x * lean + this.vel.x * K.carry) * dt; O.y += (-K.fall + this.vel.y * K.carry) * dt; O.z += (this.wind.z * lean + this.vel.z * K.carry) * dt;
      U.uGo.value.set(this.wind.x * lean - this.vel.x * (1 - K.carry), -K.fall - this.vel.y * (1 - K.carry), this.wind.z * lean - this.vel.z * (1 - K.carry));
      K.box.forEach((B, i) => U.uOff.value[i].set(mod(O.x - cam.position.x, 2 * B), mod(O.y - cam.position.y, 2 * B), mod(O.z - cam.position.z, 2 * B)));
      const c = cam.position; U.uPh.value.set(mod(c.y * 0.19 + c.z * 0.11, TAU), mod(c.x * 0.23 + c.y * 0.13, TAU), mod(c.z * 0.17 + c.x * 0.09, TAU));
      U.uMid.value.copy(this.fwd).multiplyScalar(0.72); U.uT.value = this.t; U.uV.value.setFromMatrix4(cam.matrixWorldInverse); U.uSpin.value.copy(this.spin); U.uEye.value.copy(c); U.uTan.value.set(T * cam.aspect, T); U.uRes.value.set(w, h); U.uPx.value = px; U.uSize.value = K.size * (this.phone && !rain ? 1.3 : 1); U.uAgx.value = agx;
      const hard = rain ? Math.min(1, Math.max(0, (a - 0.45) / 0.65)) : 1; U.uHard.value = hard; U.uSh.value = rain ? 1 / (66 - 24 * hard) : K.shutter;
      U.uA.value = Math.min(1, a * (rain ? 2 : 1.3)); k.mesh.geometry.instanceCount = Math.floor(this.N[name] * Math.min(1, rain ? 0.12 + 0.36 * Math.min(1, a / 0.5) + 0.52 * hard : 0.25 + 0.75 * a)); U.tDepth.value = D || null; U.uZ.value.set(D ? n * f / (f - n) : 0, f / (f - n), n);
      const V = k.V; V.uInv.value.setFromMatrix4(cam.matrixWorld); V.uT.value = this.t % 4000; V.uA.value = Math.min(1, a) * (rain ? 0.55 + 0.45 * hard : 1); V.uSl.value = -0.12 - 0.02 * this.wind.x; V.uStep.value = 2 * T / h * 0.75;
    }
    const E0 = { w, h, T, px, D, n, f, agx, cam }; this._drawHits(E0, flock); if (bolt) this._drawBolt(E0);
    const auto = r.autoClear; r.autoClear = false; r.setRenderTarget(null); r.render(this.scene, cam); r.autoClear = auto;
  }

  // ---------------------------------------------------------------- where the drops strike
  _hits() {
    if (this.hits) return; const N = this.phone ? 420 : 1150, H = this.hits = { ready: false, N }, k = this.phone ? 0.42 : 0.5; let s = 777; const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(N * 4), b = new Float32Array(N); for (let i = 0; i < N; i++) { a.set([rnd(), rnd(), rnd(), rnd()], i * 4); const q = rnd(); b[i] = q < k ? 0 : q < k + 0.32 ? 1 : q < k + 0.38 ? 2 : 3; }      // on the land, on a bird, the mist over its back, what its wings throw off
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(b, 1)); g.instanceCount = N;
    const U = H.U = { tDepth: { value: null }, uZ: { value: new THREE.Vector3() }, uTan: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2() }, uPx: { value: 1 }, uT: { value: 0 }, uA: { value: 0 }, uV: { value: new THREE.Matrix3() }, uIV: { value: new THREE.Matrix3() }, uGo: { value: this.vel }, uL: { value: this.light }, uAgx: { value: 0 }, uFlash: this.u.uFlash, uSunColor: this.u.uSunColor,
      uB: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uBV: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, -1)) }, uBR: { value: Array.from({ length: 8 }, () => new THREE.Vector3(1, 0, 0)) }, uMost: { value: new THREE.Vector3() }, uBN: { value: 0 } };
    const mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: U,
      vertexShader: /* glsl */`#include <tonemapping_pars_fragment>
        ${TONE}
        attribute vec4 aS; attribute float aK; uniform sampler2D tDepth; uniform vec3 uZ, uGo, uL, uSunColor, uBV[8], uBR[8], uMost; uniform vec2 uTan, uRes; uniform float uPx, uT, uA, uBN, uFlash; uniform mat3 uV, uIV; uniform vec4 uB[8];
        varying vec3 vP; varying vec4 vC; varying vec3 vH;
        float zAt(vec2 uv) { return uZ.x / (uZ.y - textureLod(tDepth, uv, 0.0).r); }
        vec4 h4(float n) { return fract(sin(n * vec4(12.9898, 78.233, 39.425, 93.989) + aS.yzwx * 437.585) * 43758.5453); }
        void main() {
          vec4 no = vec4(2.0, 2.0, 2.0, 1.0); gl_Position = no; vP = vec3(0.0); vC = vec4(0.0); vH = vec3(0.0); if (uZ.x <= 0.0) return;
          float T = aK < 0.5 ? 0.20 + 0.10 * aS.x : aK < 1.5 ? 0.15 + 0.08 * aS.x : aK < 2.5 ? 0.35 + 0.2 * aS.x : 0.5 + 0.35 * aS.x;
          float u = uT / T + aS.y * 9.0, ep = mod(floor(u), 997.0), ag = fract(u), tau = ag * T, f1 = uRes.y * 0.5 / uTan.y, wid, hgt, al; vec4 h = h4(ep); vec3 P;      // (P: from the eye, in the world's directions)
          if (aK < 0.5) {
            vec2 nd = h.xy * 2.0 - 1.0, uv = h.xy, e = 1.5 / uRes; float z = zAt(uv); if (z > 110.0 || z < 6.0 || h.z * h.z > z * z / 1600.0) return;
            float z1 = zAt(uv + vec2(e.x, 0.0)), z2 = zAt(uv + vec2(0.0, e.y)); vec3 A = vec3(nd * uTan * z, -z), B = vec3((nd + vec2(e.x * 2.0, 0.0)) * uTan * z1, -z1), C = vec3((nd + vec2(0.0, e.y * 2.0)) * uTan * z2, -z2);
            if (normalize(uIV * cross(B - A, C - A)).y < 0.35) return;                  // only on what faces the sky
            P = uIV * A - uGo * tau; wid = 0.26 * (0.6 + 0.8 * h.w); hgt = wid * 0.95; al = 0.62 * (1.0 - smoothstep(60.0, 110.0, z));
          } else {
            if (uBN < 0.5) return; int j = int(mod(floor(aS.w * 997.0), uBN)); vec4 B = uB[j]; vec3 V = uBV[j], F = normalize(V), R = uBR[j]; if (h.z > (aK < 1.5 ? uMost.x : aK < 2.5 ? uMost.y : uMost.z)) return; float r = B.w, x = (h.x * 2.0 - 1.0); if (length(B.xyz) > 190.0) return;
            if (aK < 2.5) {
              x = sign(x) * pow(abs(x), 1.35) * 0.9; P = B.xyz + R * x * r + F * (h.y - 0.5) * 0.42 * r * (1.0 - 0.55 * abs(x)); vec3 q = uV * P; if (q.z > -2.0) return; vec2 uv = q.xy / -q.z / uTan * 0.5 + 0.5; if (min(uv.x, uv.y) < 0.0 || max(uv.x, uv.y) > 1.0) return;
              float z = zAt(uv); if (abs(z + q.z) > 0.6 * r + 0.8) return; P *= z / -q.z;      // no bird just there: the drop has missed
              if (aK < 1.5) { wid = r * 0.042 * (0.6 + 0.9 * h.w); hgt = wid * 1.05; al = 0.75; } else { wid = r * 0.16; hgt = wid; al = 0.05; P += -V * tau * 0.22 + vec3(0.0, r * 0.12 * ag, 0.0); }
            } else {
              vec3 v = V * 0.6 + R * sign(x) * (0.4 + 2.2 * h.z) + F * (h.y - 0.5) * 2.0 + vec3(0.0, 0.4 + 1.8 * h.w, 0.0);
              P = B.xyz - V * tau + R * x * 0.95 * r + v * tau - vec3(0.0, 4.9 * tau * tau, 0.0); wid = r * 0.008; hgt = wid; al = 0.8;
            }
          }
          vec3 q = uV * P; if (q.z > -2.0) return; float z = -q.z; vec2 s = q.xy / z / uTan * uRes * 0.5, least = vec2(aK > 2.5 ? 1.4 : aK > 1.5 ? 3.0 : 2.4) * uPx, size = vec2(wid, hgt) * f1 / z, big = max(size, least); al *= pow(clamp(size.x / big.x, 0.0, 1.0), 0.8);
          if (aK > 1.5) s.y -= big.y;                                                     // (a round thing hangs by its middle, a splash stands on its foot)
          s += position.xy * big * vec2(1.0, 2.0); gl_Position = vec4(s / (uRes * 0.5), 0.0, 1.0); vP = vec3(position.x, position.y, ag); vH = vec3(aK, h.w * 6.2832, smoothstep(3.0, 16.0, big.x));
          vC = vec4(screen(uL * 1.25 + uSunColor * 0.05 + uFlash * 0.6), al * uA); if (aK > 2.5) { vC.a *= step(z - 1.5, zAt(s / uRes + 0.5)); }
        }`,
      fragmentShader: /* glsl */`varying vec3 vP; varying vec4 vC; varying vec3 vH;
        void main() {
          float a = 0.0, t = vP.z; vec2 p = vec2(vP.x, vP.y * 2.0);
          if (vH.x > 1.5) { p.y -= 1.0; float r2 = dot(p, p); a = vH.x > 2.5 ? exp(-r2 * 3.0) * (1.0 - t * t) : exp(-r2 * 3.0) * sin(t * 3.1416); a *= smoothstep(1.0, 0.6, r2); }
          else {      // a crown: five little drops thrown up and out, and the ring at their foot
            for (int i = 0; i < 5; i++) { float k = (float(i) - 2.0) * 0.42 + 0.16 * sin(vH.y + float(i) * 2.4), e = 1.0 - 0.3 * abs(k); vec2 c = vec2(k * (0.25 + 0.75 * t), 0.15 + e * 6.0 * t * (1.0 - t)); a += exp(-dot(p - c, p - c) * mix(16.0, 150.0, vH.z)); }
            float d = length(vec2(p.x, (p.y - 0.12) * 2.6)) - 0.15 - 0.6 * t; a = min(1.0, a) * (1.0 - t * t * 0.7) + mix(0.5, 0.34, vH.z) * exp(-d * d * mix(40.0, 160.0, vH.z)) * (1.0 - t);
          }
          a *= vC.a; if (a < 0.006) discard; gl_FragColor = vec4(vC.rgb, a);
        }` });
    H.mesh = new THREE.Mesh(g, mat); H.mesh.frustumCulled = false; H.mesh.renderOrder = 2; const sc = new THREE.Scene(); sc.add(H.mesh); const done = () => { this.scene.add(H.mesh); H.ready = true; }; try { this.r.compileAsync(sc, new THREE.Camera()).then(done, done); } catch (e) { done(); }
  }
  _drawHits(E, flock) {
    const H = this.hits; if (!H || !H.ready) return; const a = this.amt.rain; H.mesh.visible = a > 0.05 && !!E.D; if (!H.mesh.visible) return; const U = H.U, c = E.cam.position;
    U.tDepth.value = E.D; U.uZ.value.set(E.n * E.f / (E.f - E.n), E.f / (E.f - E.n), E.n); U.uTan.value.set(E.T * E.cam.aspect, E.T); U.uRes.value.set(E.w, E.h); U.uPx.value = E.px; U.uT.value = this.t % 3000; U.uAgx.value = E.agx; U.uV.value.setFromMatrix4(E.cam.matrixWorldInverse); U.uIV.value.setFromMatrix4(E.cam.matrixWorld);
    U.uA.value = Math.min(1, 0.45 + 0.6 * a); H.mesh.geometry.instanceCount = Math.floor(H.N * Math.min(1, 0.3 + 0.7 * a));
    const L = []; if (flock) for (const b of flock.birds) { const d = b.pos.distanceTo(c); if (d < 190 && !(b.lead && flock.hideLead)) L.push([d, b]); } L.sort((p, q) => p[0] - q[0]); const n = Math.min(8, L.length); U.uBN.value = n; { const q = H.mesh.geometry.instanceCount / Math.max(1, n), s = 0.45 + 0.55 * Math.min(1, a); U.uMost.value.set(26 * s / (q * 0.32), 7 * s / (q * 0.06), 34 * s / (q * (this.phone ? 0.2 : 0.12))); }      // (so many on each bird, however many birds there are)
    for (let i = 0; i < n; i++) { const b = L[i][1]; U.uB.value[i].set(b.pos.x - c.x, b.pos.y + (b.heave || 0) - c.y, b.pos.z - c.z, Math.min(16, flock.halfSpan(b))); U.uBV.value[i].copy(b.vel); if (b.vel.lengthSq() < 1) U.uBV.value[i].set(0, 0, -1); U.uBR.value[i].set(1, 0, 0).applyQuaternion(b._q || this.q0 || (this.q0 = new THREE.Quaternion())); }
  }

  // ---------------------------------------------------------------- lightning: a thin white core in a broad glow, as wide on every screen
  strike(segs, close) {
    if (!this.boltMesh) {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(41 * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(new Float32Array(41 * 4), 4).setUsage(THREE.DynamicDrawUsage));
      this.boltU = { uVP: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2() }, uPx: { value: 1 }, uK: { value: 0 }, tDepth: { value: null }, uZ: { value: new THREE.Vector3() } };
      this.boltMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: this.boltU,
        vertexShader: `attribute vec3 aP; attribute vec4 aQ; uniform mat4 uVP; uniform vec2 uRes; uniform float uPx; varying vec4 vQ; varying vec2 vZ;
          void main() { vec4 a = uVP * vec4(aP, 1.0), b = uVP * vec4(aQ.xyz, 1.0); if (a.w < 5.0 || b.w < 5.0 || aQ.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            vec2 p = a.xy / a.w * uRes * 0.5, q = b.xy / b.w * uRes * 0.5; bool sky = aQ.w > 5.0; if (sky) { q = p + vec2(1.0, 0.0); }
            float w = sky ? uRes.y * 0.55 : 26.0 * uPx * (aQ.w > 1.5 ? 1.5 : 1.0), L = length(q - p); vec2 d = (q - p) / max(L, 0.01), o = position.xy * vec2(L * 0.5 + w, w); gl_Position = vec4(((p + q) * 0.5 + d * o.x + vec2(-d.y, d.x) * o.y) / (uRes * 0.5), 0.0, 1.0); vQ = vec4(o, L * 0.5, w); vZ = vec2(min(a.w, b.w), aQ.w); }`,
        fragmentShader: `uniform float uK, uPx; uniform vec2 uRes; uniform vec3 uZ; uniform sampler2D tDepth; varying vec4 vQ; varying vec2 vZ;
          void main() { vec2 q = vQ.xy; q.x -= clamp(q.x, -vQ.z, vQ.z); float r = length(q), m = uZ.x > 0.0 ? smoothstep(vZ.x * 0.9, vZ.x, uZ.x / (uZ.y - texture2D(tDepth, gl_FragCoord.xy / uRes).r)) : 1.0, a; vec3 c;
            if (vZ.y > 5.0) { float e = r / vQ.w; a = pow(max(0.0, 1.0 - e), 2.4) * 0.40; c = vec3(0.62, 0.70, 1.0); }      // the cloud lit up round it
            else { float k = uPx * (vZ.y > 1.5 ? 1.25 : 0.9) * (vZ.y > 0.7 ? 1.0 : 0.6); a = exp(-r * r / (k * k * 0.9)) + 0.15 * exp(-r / (k * 4.5)) * smoothstep(vQ.w, vQ.w * 0.4, r); c = mix(vec3(0.66, 0.74, 1.0), vec3(1.0), exp(-r / (k * 2.5))); }
            gl_FragColor = vec4(c, a * uK * m); }` })); this.boltMesh.frustumCulled = false; this.boltMesh.renderOrder = 3; this.scene.add(this.boltMesh);
    }
    const g = this.boltMesh.geometry, P = g.attributes.aP, Q = g.attributes.aQ, S = segs.slice(0, 40), z = close ? 2 : 1; S.forEach((s, i) => { P.setXYZ(i, s[0], s[1], s[2]); const side = i && (s[0] !== S[i - 1][3] || s[1] !== S[i - 1][4]); Q.setXYZW(i, s[3], s[4], s[5], side ? 0.5 : z); });
    const m = S[3]; P.setXYZ(S.length, m[0], m[1], m[2]); Q.setXYZW(S.length, m[3], m[4], m[5], 9); g.instanceCount = S.length + 1; P.needsUpdate = Q.needsUpdate = true;
  }
  _drawBolt(E) { const U = this.boltU; U.uVP.value.multiplyMatrices(E.cam.projectionMatrix, E.cam.matrixWorldInverse); U.uRes.value.set(E.w, E.h); U.uPx.value = E.px; U.uK.value = this.bolt; U.tDepth.value = E.D || null; U.uZ.value.set(E.D ? E.n * E.f / (E.f - E.n) : 0, E.f / (E.f - E.n), E.n); }
}
