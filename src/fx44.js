// Stage 5 of the Normandy map: the battle's fire and smoke, after the reference footage.
//   Explosions: a flash, an orange fireball that boils up and cools into a black mushroom of smoke,
//   spikes of earth thrown high, sparks and burning debris on arcs, a ground-hugging dust ring,
//   a fresh crater left behind and, often, a fire that keeps burning for a minute or two.
//   Sources: the fleet's salvos (flash and cordite cloud at the ships), artillery barrages walking
//   across the German side (west of Saint-Come, round Bloody Gulch, south-west of Carentan, in the
//   flooded marsh as water geysers), B-26 bomb sticks falling in lines, German shells among the
//   landing craft. Carentan, Saint-Come and La Madeleine burn; wrecks burn; the fields are pocked
//   with old craters. Nothing ever lands within ~450 m of the flock.
// Draw calls: soft smoke, additive glow, craters (instanced decals).
import * as THREE from 'three';
import { billboards, bombGeo } from './air44.js';
import { merge, kitMaterial } from './kit.js';
import { NOISE_TEX as NOISE, ATMOS } from './glsl.js';

const WIND = [4.4, 1.4];      // m/s near the ground the smoke drifts (toward the east-south-east); it blows harder higher up
const windAt = (y) => 1 + Math.min(220, Math.max(0, y)) / 45;
const rnd = Math.random;
const SAFE = 450;             // no impact nearer the camera than this
// target areas on the German side (game coords): [x0, x1, z0, z1, weight]
const ZONES = [[-5300, -3900, -1200, 2300, 3], [-5300, -3300, 3000, 5900, 4], [-3600, -2200, 5000, 5900, 2], [-4200, -3300, 1700, 3200, 2]];

// the smoke shader: soft noisy billows (smoke stands out of the haze a little)
const SMOKE_FRAG = /* glsl */ `uniform vec3 uPhotoLight; void main() { float r = length(vUv); if (r > 1.0) discard;
      float seed = fract(vD.x), heat = floor(vD.x) / 10.0;
      float n = vnoise(vUv * 2.2 + seed * 9.0) * 0.55 + vnoise(vUv * 4.7 - seed * 5.0) * 0.45;
      float a = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.75) * vD.y;
      a *= smoothstep(0.15, 0.7, length(vW - cameraPosition) / max(vSz, 1.0));   // inside it, the screen veil (below) takes over
      vec3 black = vec3(0.022, 0.02, 0.019), lit = vec3(0.065, 0.05, 0.035) * clamp(uPhotoLight.g / 1.4, 0.3, 1.0), pale = uHaze * 0.55 + lit * 0.9, earth = lit + uHaze * 0.12, spray = uSkyColor * 1.3 + uSunColor * 0.12;
      vec3 c = vD.z < 1.0 ? mix(black, pale, vD.z) : vD.z < 2.5 ? mix(pale, earth, clamp(vD.z - 1.0, 0.0, 1.0)) : spray;
      c *= 0.75 + 0.5 * n * (0.5 + 0.5 * vUv.y);                    // billows lit from above, darker beneath
      // a fireball's glowing core: hottest in the middle and in the dense folds, cooling to smoke
      float core = heat * smoothstep(0.85, 0.0, r + (0.5 - n) * 0.6);
      vec3 fire = mix(vec3(0.9, 0.18, 0.02), vec3(1.0, 0.75, 0.3), smoothstep(0.3, 0.9, core)) * (2.0 + 4.0 * core);
      c = mix(c, fire, smoothstep(0.02, 0.35, core));
      gl_FragColor = vec4(heat > 0.05 ? c : mix(c, applyHaze(c, vW), 0.55), a); }`;

export class Fx44 {
  constructor(scene, uniforms, groundAt, { sceneUrl, seaLevel, sound, waterMask, waterLevelAt }) {
    Object.assign(this, { groundAt, seaLevel, sound, waterMask, waterLevelAt });
    this.group = new THREE.Group(); this.group.name = 'fx44'; scene.add(this.group);
    // smoke: aD.x = seed (fraction) + 10 x heat (integer part, 0..10); aD.y alpha; aD.z tone:
    // 0 black oily smoke .. 1 pale cordite/funnel haze, 2 earth, 3 white spray. Heat glows orange
    this.smoke = billboards(uniforms, 5000, SMOKE_FRAG);
    this.hz = billboards(uniforms, 140, SMOKE_FRAG); this.hp = [];   // haze banks: their own pool, so busy fires never recycle them
    // glow: flashes, flames and sparks, additive; aD = (seed, intensity, hue 0 fire .. 1 white flash, 0)
    this.glow = billboards(uniforms, 900, /* glsl */ `void main() { float r = length(vUv); if (r > 1.0) discard;
      float n = vnoise(vUv * 3.0 + vD.x * 11.0 + uTime * 3.0);
      float a = pow(max(0.0, 1.0 - r), 1.6) * (0.7 + 0.6 * n) * vD.y;
      vec3 c = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.9, 0.7), vD.z) * 3.2;
      gl_FragColor = vec4(c * a, a); }`, true);
    this.group.add(this.smoke.mesh, this.hz.mesh, this.glow.mesh);
    for (const s of [this.smoke, this.glow, this.hz]) for (let i = 0; i < s.n; i++) s.P.setXYZW(i, 0, -1e5, 0, 0);
    // craters: flat decals on the ground (dark wet centre, a rim of thrown earth, a scorched ring)
    const cg = new THREE.PlaneGeometry(2, 2); cg.rotateX(-Math.PI / 2);
    this.craterMat = new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: 'varying vec2 vUv; varying vec3 vW; varying float vS; void main() { vUv = position.xz; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vS = length(instanceMatrix[0].xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${NOISE}\n${ATMOS}\nuniform vec3 uPhotoLight; varying vec2 vUv; varying vec3 vW; varying float vS;
        void main() { float n = vnoise(vUv * 3.0 + vW.xz * 0.05) * 0.5 + vnoise(vUv * 7.0) * 0.5; float r = length(vUv) + (n - 0.5) * 0.25; if (r > 1.0) discard;
          vec3 mud = vec3(0.045, 0.038, 0.03), rim = vec3(0.09, 0.075, 0.055), pool = uSkyColor * 0.55 + uHaze * 0.15;
          vec3 c = mix(mud, rim, smoothstep(0.3, 0.55, r));
          float wet = smoothstep(0.32, 0.18, r) * step(4.0, vS);             // bigger craters hold rainwater
          c = mix(c, pool, wet * 0.8);
          float a = smoothstep(1.0, 0.6, r) * 0.92;
          gl_FragColor = vec4(applyHaze(c * (uPhotoLight.g / 2.05) * 1.6, vW), a); }`,
    });
    this.craters = new THREE.InstancedMesh(cg, this.craterMat, 900); this.craters.count = 0; this.craters.frustumCulled = false; this.craters.renderOrder = 1;
    this.group.add(this.craters); this.ci = 0;
    // bombs falling, nose dipping as they go, and exploding where they hit the ground
    this.bombMesh = new THREE.InstancedMesh(merge(bombGeo()), kitMaterial(uniforms), 120); this.bombMesh.count = 0; this.bombMesh.frustumCulled = false;
    this.group.add(this.bombMesh);
    // the air over a battlefield: drifting banks of smoke haze
    this.hazeT = 0;
    // inside a cloud of smoke: a veil over the whole view, thick where the cloud is thick, swirling
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { uTime: uniforms.uTime, uNoiseTex: uniforms.uNoiseTex, uA: { value: 0 }, uTone: { value: 0.2 }, uHaze: uniforms.uHaze, uSkyColor: uniforms.uSkyColor },
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `${NOISE}\nuniform float uTime, uA, uTone; uniform vec3 uHaze, uSkyColor; varying vec2 vUv;
        void main() { vec2 p = vUv * vec2(1.6, 1.0); float n = vnoise(p * 2.0 + vec2(uTime * 0.35, uTime * 0.1)) * 0.6 + vnoise(p * 5.0 - vec2(uTime * 0.6, 0.0)) * 0.4;
          vec3 c = mix(vec3(0.03, 0.028, 0.026), uHaze * 0.55 + vec3(0.05, 0.045, 0.035), clamp(uTone, 0.0, 1.0)) * (0.8 + 0.4 * n);
          float a = uA * (0.7 + 0.5 * n) * (0.85 + 0.15 * length(vUv));
          gl_FragColor = vec4(c, clamp(a, 0.0, 0.93));
          #include <colorspace_fragment>
        }`,
    }));
    this.veil.frustumCulled = false; this.veil.renderOrder = 9990; this.veil.visible = false; this.group.add(this.veil);
    this.dens = 0; this.densTone = 0.2;
    this.sp = []; this.gp = []; this.sources = []; this.guns = []; this.pending = []; this.bombs = []; this.barrages = [];
    this.cam = new THREE.Vector3(); this.o = new THREE.Object3D();
    fetch(sceneUrl).then((r) => r.json()).then((d) => this._setup(d)).catch(() => {});
  }
  _crater(x, z, r) {
    const y = this.groundAt(x, z);
    if (this.waterMask && this.waterMask(x, z)) return;
    const o = this.o; o.position.set(x, y + 0.12, z); o.rotation.set(0, rnd() * 6.28, 0); o.scale.set(r, 1, r * (0.85 + rnd() * 0.3)); o.updateMatrix();
    const i = this.ci; this.ci = (this.ci + 1) % 900; this.craters.setMatrixAt(i, o.matrix);
    this.craters.count = Math.max(this.craters.count, i + 1); this.craters.instanceMatrix.needsUpdate = true;
  }
  addFire(x, y, z, size = 3) { this._fire(x, y, z, size, Infinity); }
  // the rest of the fleet (from WW2): destroyers and the cruiser join the gun line, the rocket craft
  // fire their salvos, and the steam ships trail thin smoke
  addShips(list) {
    this.rocketShips = this.rocketShips || [];
    for (const [kind, x, z, rot] of list) {
      if (kind === 'destroyer' || kind === 'cruiser') this.guns.push({ x, z, rot, every: kind === 'cruiser' ? 9 : 6, n: kind === 'cruiser' ? 3 : 2, big: kind === 'cruiser' ? 1.0 : 0.6, next: 2 + rnd() * 8 });
      if (kind === 'lctr') this.rocketShips.push({ x, z, rot, next: 8 + rnd() * 30 });
      if (['destroyer', 'cruiser', 'apa', 'lst', 'pc'].includes(kind) && rnd() < 0.6) this.sources.push({ x, y: this.seaLevel + (kind === 'pc' ? 9 : 16), z, rate: 0.5, size: 3, tone: 0.75, fire: 0, t: rnd(), thin: 1, life: Infinity, age: 0 });
    }
  }
  // a small burst (a rocket among many): flash, a spurt of earth, a puff of smoke, a scorch
  _pop(x, z) {
    const y = this.groundAt(x, z);
    this._glow(x, y + 3, z, 14, 0.18, 0.9);
    for (let j = 0; j < 4; j++) { const a = rnd() * 6.28; this._smoke(x, y + 1, z, { vx: Math.cos(a) * 8, vy: 18 + rnd() * 20, vz: Math.sin(a) * 8, g: 18, drag: 0.2, s0: 3, s1: 8, life: 3, a: 0.9, tone: 2 }); }
    this._smoke(x, y + 4, z, { vx: WIND[0] * 0.5, vy: 4, vz: WIND[1] * 0.5, drag: 0.3, s0: 8, s1: 30, life: 16, a: 0.7, tone: 0.3 });
    this._crater(x, z, 2.5 + rnd() * 1.5);
    if (this.onImpact) this.onImpact(x, z, 0.2);
    if (this.sound && rnd() < 0.3) this.sound.boom(x, y, z, 0.3, false);
  }
  // an LCT(R) salvo: a ripple of rockets arcing onto the dunes behind the beach, then a carpet of bursts
  _salvo(S, t) {
    let tx = S.x - 700 - rnd() * 700, tz = S.z + (rnd() - 0.5) * 300;
    for (let k = 0; k < 8; k++) { if (this.groundAt(tx, tz) > this.seaLevel + 0.5) break; tx -= 120; }
    this.rockets = this.rockets || [];
    for (let i = 0; i < 26; i++) {
      const x0 = S.x + (rnd() - 0.5) * 6, z0 = S.z + (rnd() - 0.5) * 20, y0 = this.seaLevel + 3, x1 = tx + (rnd() - 0.5) * 220, z1 = tz + (rnd() - 0.5) * 140, y1 = this.groundAt(x1, z1);
      const T = 5 + rnd() * 1.2, vx = (x1 - x0) / T, vz = (z1 - z0) / T, vy = (y1 - y0) / T + 0.5 * 9.8 * T;
      this.rockets.push({ x: x0, y: y0, z: z0, vx, vy, vz, delay: i * 0.11, puff: 0 });
    }
    this._glow(S.x, this.seaLevel + 5, S.z, 30, 3.0, 0.3, { flick: 1 });
    if (this.sound) { this.sound.burst(S.x, this.seaLevel + 4, S.z, 20, 9); this.sound.cannon(S.x, this.seaLevel + 4, S.z, 0.5); }
  }
  // a building or a military piece destroyed: it comes down in a cloud of dust and burns; ammunition
  // and fuel go up in a chain of secondary explosions
  destroyed(T) {
    const y = T.y, t = this.tNow || 0;
    for (let j = 0; j < 10; j++) { const a = rnd() * 6.28; this._smoke(T.x + Math.cos(a) * T.r * 0.5, y + 2, T.z + Math.sin(a) * T.r * 0.5, { vx: Math.cos(a) * 9, vy: 4 + rnd() * 6, vz: Math.sin(a) * 9, drag: 0.9, s0: 6, s1: 26 + T.r, life: 12 + rnd() * 6, a: 0.75, tone: 1.3 }); }
    this._fire(T.x + (rnd() - 0.5) * T.r * 0.4, y + 1.5, T.z + (rnd() - 0.5) * T.r * 0.4, T.kind === 'house' ? 3 + Math.min(3, T.r / 5) : 3.5, 150 + rnd() * 120, T.kind === 'drums' ? 0.0 : 0.05);
    if (T.ammo) {
      const n = 2 + Math.floor(rnd() * 4 * T.ammo);
      for (let k = 0; k < n; k++) this.pending.push({ at: t + 0.6 + k * (0.4 + rnd() * 0.9), x: T.x + (rnd() - 0.5) * 16, z: T.z + (rnd() - 0.5) * 16, big: 0.45 + rnd() * 0.5 });
      for (let j = 0; j < 30; j++) { const a = rnd() * 6.28, s = rnd(); this._glow(T.x, y + 2, T.z, 1 + rnd() * 1.5, 2 + rnd() * 2.5, 0.25, { vx: Math.cos(a) * 50 * s, vy: 30 + rnd() * 60, vz: Math.sin(a) * 50 * s, g: 9.8 }); }
    }
  }
  _fire(x, y, z, size, life, tone = 0.05) { this.sources.push({ x, y, z, rate: 0.9 + rnd() * 0.6, size, tone, fire: size / 3, t: rnd(), life, age: 0 }); }
  _setup(d) {
    const ga = this.groundAt;
    // burning wrecks
    for (const [, x, z, , wreck] of d.vehicles) if (wreck) this._fire(x, ga(x, z) + 1.2, z, 3, Infinity);
    // burning houses: Carentan, Saint-Come, La Madeleine (shelled ruins) and a few roofed houses alight
    const want = { Car: 16, Sai: 5, La : 4 };
    for (const b of d.buildings) {
      const k = b.k === 'La ' ? 'La ' : b.k; if (!want[k] || (!b.r && rnd() > 0.02) || rnd() > 0.35) continue;
      want[k]--; let cx = 0, cz = 0; for (const [x, z] of b.p) { cx += x / b.p.length; cz += z / b.p.length; }
      this._fire(cx, ga(cx, cz) + 2 + rnd() * 3, cz, 5 + rnd() * 3, Infinity, 0.03);
    }
    // funnel smoke over the warships, and the guns
    for (const [kind, x, z, rot] of d.ships) {
      if (kind !== 'liberty') this.sources.push({ x, y: this.seaLevel + 18, z, rate: 2.2, size: 4, tone: 0.75, fire: 0, t: rnd(), thin: 1, life: Infinity, age: 0 });
      if (kind === 'liberty') continue;
      const every = kind === 'battleship' ? 12 : kind === 'cruiser' ? 9 : 6, n = kind === 'battleship' ? 3 : kind === 'cruiser' ? 3 : 2, big = kind === 'battleship' ? 1.4 : kind === 'cruiser' ? 1.0 : 0.6;
      this.guns.push({ x, z, rot, every, n, big, next: 2 + rnd() * every });
    }
    this.landingCraft = d.craft.map((c) => [c[3], c[4]]);
    // the battlefield as it already is: old craters over the German side, along the causeway and the beach exits
    for (let i = 0; i < 520; i++) { const [x, z] = this._target(true); this._crater(x, z, 2 + rnd() * 5); }
    for (const p of d.causeway) for (const [x, z] of p) if (rnd() < 0.25) this._crater(x + (rnd() - 0.5) * 60, z + (rnd() - 0.5) * 60, 2 + rnd() * 3);
  }
  // around the flock: ahead of it and to both sides, never within SAFE of the camera
  _near(F, minD = 650) {
    const sx = -F.tz, sz = F.tx;
    for (let k = 0; k < 20; k++) {
      const u = -300 + rnd() * 2100, v = (rnd() < 0.5 ? -1 : 1) * (350 + rnd() * 1300);
      const x = F.x + F.tx * u + sx * v, z = F.z + F.tz * u + sz * v;
      if (Math.hypot(x - this.cam.x, z - this.cam.z) > Math.max(SAFE, minD)) return [x, z];
    }
    return null;
  }
  opening(F) {
    this.F = F;
    // the shore ahead is under fire as the flock sets off: barrages either side of the beach exit
    for (const sgn of [-1, 1]) { const x = F.x + F.tx * 500 - F.tz * sgn * 700, z = F.z + F.tz * 500 + F.tx * sgn * 700; this.barrages.push({ x, z, dx: -F.tz * sgn * 6, dz: F.tx * sgn * 6, left: 30, next: rnd() * 1.5 }); }
    for (const g of this.guns) g.next = Math.min(g.next, (this.tNow || 0) + 1 + rnd() * 5);
  }
  _target(any = false) {
    if (!any && this.F && this.pickTarget && rnd() < 0.45) { const T = this.pickTarget(this.F, this.cam, SAFE + 30); if (T) return [T.x + (rnd() - 0.5) * 10, T.z + (rnd() - 0.5) * 10]; }
    if (!any && this.F && rnd() < 0.8) { const p = this._near(this.F); if (p) return p; }
    let tot = 0; for (const Z of ZONES) tot += Z[4];
    for (let k = 0; k < 30; k++) {
      let r = rnd() * tot, Z = ZONES[0]; for (const zz of ZONES) { r -= zz[4]; if (r <= 0) { Z = zz; break; } }
      const x = Z[0] + rnd() * (Z[1] - Z[0]), z = Z[2] + rnd() * (Z[3] - Z[2]);
      if (any || Math.hypot(x - this.cam.x, z - this.cam.z) > SAFE) return [x, z];
    }
    return null;
  }
  // calm (0..1): the guns fall silent and the wind clears the smoke away (when the flight is over, ending.js)
  _smoke(x, y, z, o) {
    if (this.calm > 0 && rnd() < this.calm * (o.haze ? 1.1 : 0.96)) return;
    // take a free slot near the cursor (or the one nearest its end), so long-lived clouds are not cut short
    const S = o.haze ? this.hz : this.smoke, list = o.haze ? this.hp : this.sp;
    let i = -1, best = 1e9;
    for (let k = 1; k <= 64; k++) { const j = (S.i + k) % S.n, q = list[j]; if (!q) { i = j; break; } const left = q.life - q.t; if (left < best) { best = left; i = j; } }
    S.i = i;
    list[i] = { x, y, z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, g: o.g || 0, drag: o.drag ?? 0.3, s0: o.s0, s1: o.s1, life: o.life, a: o.a ?? 0.8, tone: o.tone ?? 0, heat: o.heat || 0, cool: o.cool || 1, t: 0, seed: rnd() * 0.999, bomb: o.bomb };
  }
  _glow(x, y, z, size, life, hue, o = {}) {
    if (this.calm > 0 && rnd() < this.calm * 1.1) return;
    const G = this.glow, i = G.i = (G.i + 1) % G.n;
    this.gp[i] = { x, y, z, size, life, hue, flick: o.flick || 0, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, g: o.g || 0, t: 0, seed: rnd() };
  }
  // an explosion on land (or a geyser in water); big ~1 = a 14-inch shell or a 500 lb bomb
  _impact(x, z, big, water) {
    if (water === undefined) water = !!(this.waterMask && this.waterMask(x, z));
    const y = water ? this.waterLevelAt(x, z) : this.groundAt(x, z);
    const yy = water ? Math.max(y, this.groundAt(x, z)) : y;
    this._glow(x, yy + 5, z, 34 * big, 0.3, 1);
    this._glow(x, yy + 3, z, 60 * big, 0.12, 1);
    if (water) {
      for (let j = 0; j < 12; j++) this._smoke(x + (rnd() - 0.5) * 8, yy + 1, z + (rnd() - 0.5) * 8, { vx: (rnd() - 0.5) * 8, vy: 30 + rnd() * 30 * big, vz: (rnd() - 0.5) * 8, g: 14, drag: 0.35, s0: 3, s1: 12 * big, life: 3.6, a: 0.9, tone: 3 });
      for (let j = 0; j < 4; j++) this._smoke(x, yy + 4, z, { vx: WIND[0] + (rnd() - 0.5) * 3, vy: 3, vz: WIND[1], s0: 10 * big, s1: 30 * big, life: 9, a: 0.5, tone: 3 });
    } else {
      // the fireball: hot billows boiling up and cooling to black
      for (let j = 0; j < 11; j++) { const a = rnd() * 6.28, s = rnd();
        this._smoke(x + Math.cos(a) * 6 * s, yy + 4 + rnd() * 8, z + Math.sin(a) * 6 * s, { vx: Math.cos(a) * 14 * s, vy: 16 + rnd() * 20, vz: Math.sin(a) * 14 * s, drag: 1.3, s0: 14 * big, s1: 50 * big, life: 9 + rnd() * 5, a: 0.97, tone: 0.02, heat: 1, cool: 0.7 + rnd() * 0.6 }); }
      // the black mushroom that rises out of it and drifts off
      for (let j = 0; j < 8; j++) this._smoke(x + (rnd() - 0.5) * 16, yy + 10 + j * 9, z + (rnd() - 0.5) * 16, { vx: WIND[0] * 0.5, vy: 13 + rnd() * 12, vz: WIND[1] * 0.5, drag: 0.3, s0: 20 * big, s1: (95 + rnd() * 60) * big, life: 38 + rnd() * 16, a: 0.9, tone: 0.02 + rnd() * 0.1 });
      // spikes of earth thrown high, falling back
      for (let j = 0; j < 14; j++) { const a = rnd() * 6.28, s = 0.15 + rnd() * 0.4;
        this._smoke(x, yy + 1, z, { vx: Math.cos(a) * 40 * s, vy: (35 + rnd() * 45) * Math.sqrt(big), vz: Math.sin(a) * 40 * s, g: 18, drag: 0.2, s0: 4, s1: 13 * big, life: 4.5, a: 0.97, tone: 2 }); }
      // the dust ring rolling out along the ground
      for (let j = 0; j < 10; j++) { const a = j / 10 * 6.28; this._smoke(x, yy + 2, z, { vx: Math.cos(a) * 28 * big, vy: 0.5, vz: Math.sin(a) * 28 * big, drag: 1.2, s0: 6, s1: 22 * big, life: 6, a: 0.55, tone: 1.4 }); }
      // sparks and burning debris on arcs
      for (let j = 0; j < 12; j++) { const a = rnd() * 6.28, s = rnd();
        this._glow(x, yy + 2, z, 1.2 + rnd() * 1.5, 1.5 + rnd() * 2, 0.2, { vx: Math.cos(a) * 45 * s, vy: 25 + rnd() * 45, vz: Math.sin(a) * 45 * s, g: 9.8 }); }
      this._crater(x, z, 4 + 6 * big * (0.7 + rnd() * 0.6));
      if (this.onImpact) this.onImpact(x, z, big);
      if (rnd() < 0.4) this._fire(x + (rnd() - 0.5) * 8, yy + 0.8, z + (rnd() - 0.5) * 8, 2.5 + rnd() * 2, 60 + rnd() * 80);
    }
    if (this.sound) this.sound.boom(x, yy, z, big, water);
  }
  // a B-26 bomb stick: six bombs falling from the aircraft's position and speed
  flash(x, y, z, size = 4) { this._glow(x, y, z, size, 0.09, 0.7); this._smoke(x, y, z, { vy: 0.5, s0: size * 0.4, s1: size * 2, life: 4, a: 0.4, tone: 0.8 }); }
  jetTrail(x, y, z) { this._smoke(x, y, z, { vy: 0.2, drag: 0.6, s0: 1.2, s1: 7, life: 5, a: 0.22, tone: 0.6 }); }
  muzzle(x, y, z) { this._glow(x, y, z, 1.6, 0.07, 0.6); if (rnd() < 0.5) this._smoke(x, y, z, { vx: WIND[0] * 0.3, vy: 0.3, s0: 0.6, s1: 3, life: 3, a: 0.35, tone: 0.8 }); }
  dropBombs(p, v, n = 6) {
    for (let k = 0; k < n; k++) this.bombs.push({ x: p.x, y: p.y - 2, z: p.z, vx: v.x, vy: v.y, vz: v.z, delay: k * 0.35, t: 0 });
  }
  update(t, dt, cam, F) {
    if (dt <= 0 || dt > 0.25) dt = 0.016;
    this.cam.copy(cam); this.tNow = t; if (F) this.F = F;
    // ---- the fleet's guns: flash, cordite cloud, the salvo lands on the German side
    for (const g of this.calm > 0.15 ? [] : this.guns) {
      if (t < g.next) continue;
      g.next = t + g.every * (0.6 + rnd() * 0.8);
      const tg = this._target(); if (!tg) continue;
      this.fireGun(g, tg[0], tg[1], t);
    }
    this._update2(t, dt, cam);
  }
  // a ship's turret fires a salvo at (tx, tz): flash and cordite cloud at the ship, shells land after their flight
  fireGun(g, tx, tz, t, spread = 160) {
    {
      const dx = tx - g.x, dz = tz - g.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
      for (let k = 0; k < g.n; k++) {
        const gx = g.x + Math.sin(g.rot) * (k - 1) * 20 + ux * 12, gz = g.z + Math.cos(g.rot) * (k - 1) * 20 + uz * 12, gy = this.seaLevel + 9;
        this._glow(gx + ux * 20, gy, gz + uz * 20, 42 * g.big, 0.2, 1);
        this._glow(gx + ux * 8, gy, gz + uz * 8, 20 * g.big, 0.35, 0.3);
        this._smoke(gx + ux * 15, gy, gz + uz * 15, { vx: ux * 26 + WIND[0], vy: 1.5, vz: uz * 26 + WIND[1], drag: 0.6, s0: 12 * g.big, s1: 70 * g.big, life: 14, a: 0.6, tone: 0.85 });
        this.pending.push({ at: t + L / 700 + k * 0.35, x: tx + (rnd() - 0.5) * spread, z: tz + (rnd() - 0.5) * spread, big: g.big });
      }
      if (this.sound) this.sound.cannon(g.x, this.seaLevel + 9, g.z, g.big);
    }
  }
  _update2(t, dt, cam) {
    // ---- artillery barrages walking across a German area: a burst every second or so for 15-30 s
    if (this.calm > 0.15) { this.barrages.length = 0; this.pending.length = 0; this.bombs.length = 0; if (this.rockets) this.rockets.length = 0; for (const S of this.rocketShips || []) S.next = t + 20; }
    else if (rnd() < dt / 3.5 && this.barrages.length < 5) { const tg = this._target(); if (tg) { const a = rnd() * 6.28; this.barrages.push({ x: tg[0], z: tg[1], dx: Math.cos(a) * 18, dz: Math.sin(a) * 18, left: 15 + rnd() * 15, next: 0 }); } }
    for (const b of this.barrages) {
      b.left -= dt; b.x += b.dx * dt; b.z += b.dz * dt; b.next -= dt;
      if (b.next <= 0) { b.next = 0.5 + rnd() * 1.2; const x = b.x + (rnd() - 0.5) * 180, z = b.z + (rnd() - 0.5) * 180; if (Math.hypot(x - cam.x, z - cam.z) > SAFE) this._impact(x, z, 0.45 + rnd() * 0.3); }
    }
    this.barrages = this.barrages.filter((b) => b.left > 0);
    // ---- German guns firing at the beach: spray among the landing craft
    if (this.landingCraft && !(this.calm > 0.15) && rnd() < dt / 6) {
      const [bx, bz] = this.landingCraft[Math.floor(rnd() * this.landingCraft.length)];
      const x = bx + 150 + rnd() * 900, z = bz + (rnd() - 0.5) * 600;
      if (Math.hypot(x - cam.x, z - cam.z) > SAFE) this._impact(x, z, 0.55, true);
    }
    this.pending = this.pending.filter((p) => { if (t < p.at) return true; if (Math.hypot(p.x - cam.x, p.z - cam.z) > SAFE) { this._impact(p.x, p.z, p.big); if (p.then) p.then(); } return false; });
    // ---- falling bombs
    for (const b of this.bombs) {
      if ((b.delay -= dt) > 0) continue;
      b.vy -= 9.8 * dt; b.vx *= 1 - 0.05 * dt; b.vz *= 1 - 0.05 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.y <= this.groundAt(b.x, b.z)) { b.done = true; if (Math.hypot(b.x - cam.x, b.z - cam.z) > SAFE) this._impact(b.x, b.z, 1.1); }
    }
    this.bombs = this.bombs.filter((b) => !b.done);
    { const o = this.o; let n = 0;
      for (const b of this.bombs) { if (b.delay > 0 || n >= 120) continue;
        o.position.set(b.x, b.y, b.z); o.scale.set(1.3, 1.3, 1.3); o.lookAt(b.x + b.vx, b.y + b.vy, b.z + b.vz); o.updateMatrix(); this.bombMesh.setMatrixAt(n++, o.matrix); }
      o.scale.set(1, 1, 1); this.bombMesh.count = n; this.bombMesh.visible = n > 0; this.bombMesh.instanceMatrix.needsUpdate = true; }
    // ---- rocket craft: a salvo now and then from one within sight
    for (const S of this.rocketShips || []) if (t > S.next) { S.next = t + 25 + rnd() * 30; if (Math.hypot(S.x - cam.x, S.z - cam.z) < 6000) this._salvo(S, t); }
    for (const r of this.rockets || []) {
      if ((r.delay -= dt) > 0) continue;
      r.vy -= 9.8 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
      this._glow(r.x, r.y, r.z, 3.2, dt * 1.6, 0.4);
      if ((r.puff -= dt) <= 0) { r.puff = 0.07; this._smoke(r.x, r.y, r.z, { vy: 0.3, drag: 0.6, s0: 1.2, s1: 5, life: 2.6, a: 0.45, tone: 0.85 }); }
      if (r.y <= this.groundAt(r.x, r.z)) { r.done = true; if (Math.hypot(r.x - cam.x, r.z - cam.z) > SAFE) { if (rnd() < 0.35) this._impact(r.x, r.z, 0.25 + rnd() * 0.1); else this._pop(r.x, r.z); } }
    }
    if (this.rockets) this.rockets = this.rockets.filter((r) => !r.done);
    this._air(t, dt, cam);
    // ---- fires and smoke columns
    for (const s of this.sources) {
      s.age += dt; if (s.age > s.life) { s.dead = true; continue; }
      const fade = s.life === Infinity ? 1 : Math.min(1, (s.life - s.age) / 20);
      s.t += dt * s.rate * fade;
      while (s.t > 1) {
        s.t -= 1;
        const thin = s.thin ? 0.5 : 1;
        this._smoke(s.x + (rnd() - 0.5) * 2, s.y, s.z + (rnd() - 0.5) * 2, { vx: WIND[0] * 0.6, vy: 3.2 + rnd() * 1.6, vz: WIND[1] * 0.6, drag: 0.05, s0: s.size * 1.4, s1: s.size * 15 * thin, life: 26 + rnd() * 12, a: s.thin ? 0.35 : 0.9, tone: s.tone + rnd() * 0.1, heat: s.fire && !s.thin ? 0.5 : 0, cool: 3 });
      }
      if (s.fire && rnd() < dt * 9) this._glow(s.x + (rnd() - 0.5) * s.size * 0.6, s.y + rnd() * s.size * 0.4, s.z + (rnd() - 0.5) * s.size * 0.6, s.size * (0.8 + rnd() * 0.9) * fade, 0.55, 0, { flick: 1, vy: 2 });
    }
    this.sources = this.sources.filter((s) => !s.dead);
    this._advance(dt);
  }
  // smoke-haze banks drifting across the battlefield round the flock, and ash in the air
  _air(t, dt, cam) {
    this.hazeT -= dt;
    while (this.hazeT < 0) {
      this.hazeT += 0.8;
      const a = rnd() * 6.28, d = 220 + rnd() * 1500, x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d, g = this.groundAt(x, z);
      const y = Math.max(g, this.seaLevel) + 10 + rnd() * rnd() * 160, big = 0.7 + rnd() * 0.8;
      this._smoke(x, y, z, { vx: WIND[0], vy: 0.15, vz: WIND[1], drag: 0.05, s0: 70 * big, s1: 190 * big, life: 70 + rnd() * 30, a: 0.3 + rnd() * 0.15, tone: 0.18 + rnd() * 0.25, haze: 1 });
    }
  }
  _advance(dt) {
    this._d = 0; this._dt = 0;
    this._advSmoke(this.smoke, this.sp, dt); this._advSmoke(this.hz, this.hp, dt);
    const target = Math.min(0.8, this._d), tone = this._d > 0.001 ? this._dt / this._d : this.densTone;
    this.dens += (target - this.dens) * Math.min(1, dt * 5); this.densTone += (tone - this.densTone) * Math.min(1, dt * 3);
    const U = this.veil.material.uniforms; U.uA.value = this.dens; U.uTone.value = this.densTone; this.veil.visible = this.dens > 0.01;
    const G = this.glow;
    for (let i = 0; i < G.n; i++) {
      const q = this.gp[i];
      if (!q || q.t > q.life) { if (q) { this.gp[i] = null; G.P.setXYZW(i, 0, -1e5, 0, 0); } continue; }
      q.t += dt; const k = q.t / q.life;
      if (q.g || q.vx || q.vy) { q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.g && q.y < this.groundAt(q.x, q.z)) q.t = q.life + 1; }
      G.P.setXYZW(i, q.x, q.y, q.z, q.size * (q.flick ? 1 - k * 0.5 : q.g ? 1 : 0.6 + k * 0.8));
      G.D.setXYZW(i, q.seed, q.flick ? (1 - k) * 0.6 : q.g ? (1 - k) * 0.9 : (1 - k) * (1 - k), q.hue, 0);
    }
    G.P.needsUpdate = G.D.needsUpdate = true;
  }
  _advSmoke(S, list, dt) {
    const cx = this.cam.x, cy = this.cam.y, cz = this.cam.z; const old = dt * (1 + 9 * (this.calm || 0));
    for (let i = 0; i < S.n; i++) {
      const q = list[i];
      if (!q || q.t > q.life) { if (q) { list[i] = null; S.P.setXYZW(i, 0, -1e5, 0, 0); } continue; }
      q.t += old; const k = Math.min(1, q.t / q.life);
      // smoke is carried off by the wind (harder with height) and spreads as it goes; thrown earth is not
      const kw = q.g ? q.drag * 0.5 : Math.max(0.45, q.drag * 0.5), wf = windAt(q.y);
      q.vx += (WIND[0] * wf - q.vx) * kw * dt; q.vz += (WIND[1] * wf - q.vz) * kw * dt; q.vy -= q.g * dt; q.vy *= 1 - (q.g ? q.drag * 0.3 : Math.max(q.drag * 0.3, 0.1)) * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.g && q.y < this.groundAt(q.x, q.z)) q.t = q.life + 1;
      const heat = Math.max(0, q.heat * (1 - q.t * q.cool / 2.2));
      const sz = q.s0 + (q.s1 - q.s0) * Math.sqrt(k), al = q.a * Math.min(1, k * 10) * (1 - k) * (1 - k * 0.3);
      S.P.setXYZW(i, q.x, q.y, q.z, sz);
      S.D.setXYZW(i, q.seed + Math.round(heat * 10), al, q.tone, 0);
      // how deep in smoke the camera is (for the veil): only smoke, not thrown earth or spray
      if (!q.g && q.tone < 1.6) { const dx = q.x - cx, dy = q.y - cy, dz = q.z - cz, d2 = dx * dx + dy * dy + dz * dz, r = sz * 0.85;
        if (d2 < r * r) { const u = 1 - Math.sqrt(d2) / r, w = al * u * u * 1.25; this._d += w; this._dt += w * Math.min(1, q.tone); } }
    }
    S.P.needsUpdate = S.D.needsUpdate = true;
  }
}
