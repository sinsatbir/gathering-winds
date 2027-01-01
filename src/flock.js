import * as THREE from 'three';
import {
  LINE, windAt, thermalLift, flightFloor, groundAt, height, headingOf,
  LONE_SPOTS, THERMALS, isWater, START, boundsPush, CEIL, CITY, CITY as HK, solidAt, postAt, buildingH, DRAFTS, draftAt, solidFor, shipPush, underAt, ROCKS, rockCollide, CHAPTER } from './world.js';
import { smooth, makeRng } from './noise.js';
import { SPECIES, KITE as RED_KITE, BLACK_KITE, DEFAULT_SPECIES, buildBirdGeometry, makeBirdMaterial, makeBirdShadowMaterial, halfSpanOf, wingPoseJS, wingStyleOf } from './birds.js';
import { outOfSight } from './horizon.js';
import { cityFly, followLead, freeAt } from './cityflight.js';
import { spiritGeometry, spiritMaterial, threadAt } from './spirit.js';
import { BIRD_MODELS, birdModelGeometry, makeBirdLights, makeBirdModelMaterial, makeRiggedModelMaterial } from './bird-models.js';

// one slot per bird in the chapter: the lead, every lone bird and three raptors per thermal
const KITE = CITY ? BLACK_KITE : RED_KITE;
const MAX_BIRDS = 1 + LONE_SPOTS.length + THERMALS.length * 3 + 4;
const TRAIL_PTS = 18;
// over a city the flock may drop into the street canyons (the photo is sharp enough there: 0.3 m)
// open water ahead: under the bird, and along its way for the next six seconds or so, a little to either side
const SKIM = ['kander', 'school', 'crater'].includes(CHAPTER);
function openWater(x, z, h, v) {
  if (!isWater(x, z)) return false; const k = Math.max(0.7, v / 42);
  for (const [d, a] of [[60, 0], [130, -0.35], [130, 0.35], [200, 0], [270, -0.2], [270, 0.2]]) if (!isWater(x + Math.sin(h + a) * d * k, z - Math.cos(h + a) * d * k)) return false;
  return true;
}
export const FLOOR_AGL = CITY ? 5 : 55, CEIL_AGL = 2200;   // high enough to climb through the clouds and out above them
const TRAIL_DT = 0.05;
const MAX_TRAIL_BIRDS = LONE_SPOTS.length + 1;

const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

// CPU mirror of the vertex-shader wing pose, for wingtip trail emitters.
function wingTipLocal(spec, b, side, out, t = 0) {
  const H = halfSpanOf(spec);
  if (spec.spirit) return threadAt(H, t, b.slot || 0, side, out);
  if (spec.rigTip !== undefined) { wingPoseJS(spec, H, b.wing, b.wing2, side, 1, 0, out); out.z += spec.rigTip; return out; }      // (a modelled bird: where its own wingtip lies)
  return wingPoseJS(spec, H, b.wing, b.wing2, side, 1, spec.wing.tipsZ[0] * H, out);
}
// One wingbeat, phase f in [0,1): +1 with the wings at the top (start of the downstroke),
// -1 at the bottom. The downstroke takes the share `down` of the beat.
const stroke = (f, down) => { f = ((f % 1) + 1) % 1; return f < down ? Math.cos(Math.PI * f / down) : -Math.cos(Math.PI * (f - down) / (1 - down)); };
const upBell = (f, down) => { f = ((f % 1) + 1) % 1; return f < down ? 0 : Math.sin(Math.PI * (f - down) / (1 - down)); };
const downBell = (f, down) => { f = ((f % 1) + 1) % 1; return f < down ? Math.sin(Math.PI * f / down) : 0; };

const loneY = (s) => (s.y !== undefined ? s.y : flightFloor(s.x, s.z) + 75);      // (over the streets they wait right on the way)

// over Hong Kong the kites ride the air that rises along the towers: two or three to a tower, all the way along the route, a little above it
function kiteHome(t, i) {
  if (i >= 42) { t.home = null; return; } const n = LINE.length, k = Math.floor(i / 3), q = LINE[Math.min(n - 1, 60 + Math.floor(k / 14 * (n - 90)))]; let b = null, h = 0; for (let a = 0; a < 24; a++) for (const r of [60, 100, 150, 200]) { const x = q[0] + Math.cos(a * 0.262) * r, z = q[1] + Math.sin(a * 0.262) * r, v = buildingH(x, z); if (v > h) { h = v; b = [x, z]; } }
  if (!b) return; if (h < 30) b = [q[0], q[1]]; const y = q[2] + 32 + (i % 3) * 17; t.home = { x: b[0], z: b[1], y: Math.max(y, groundAt(b[0], b[1]) + Math.min(h * 0.75, 150)), r: 52 + (i % 3) * 16 + (i * 7 % 11), w: 0.17 + (i % 5) * 0.012, p: i * 1.7 }; if (!t.homed) { t.homed = true; t.pos.set(t.home.x + Math.cos(t.ang) * t.home.r, t.home.y, t.home.z + Math.sin(t.ang) * t.home.r); }
}
export const Flock = class e {
  constructor(e, t, n = DEFAULT_SPECIES, r = 3) {
    ((this.scene = e),
      (this.uniforms = t),
      (this.rngSeed = r),
      (this.speciesName = SPECIES[n] ? n : DEFAULT_SPECIES),
      (this.spec = SPECIES[this.speciesName]),
      this._buildMeshes(),
      this.reset());
  }
  _makeBirdMesh(e, t) {
    let n = () => {
        if (t) {
          let e = t;
          ((t = null), e());
        }
      },
      r = e.spirit ? spiritGeometry(halfSpanOf(e)) : buildBirdGeometry(e),
      i = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BIRDS * 4), 4).setUsage(THREE.DynamicDrawUsage),
      a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BIRDS * 4), 4).setUsage(THREE.DynamicDrawUsage),
      o = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BIRDS * 2), 2).setUsage(THREE.DynamicDrawUsage),
      s = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BIRDS * 4), 4).setUsage(THREE.DynamicDrawUsage),
      c = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BIRDS), 1).setUsage(THREE.DynamicDrawUsage);
    (r.setAttribute(`aWing`, i), r.setAttribute(`aWing2`, a));
    let l = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BIRDS * 4), 4).setUsage(THREE.DynamicDrawUsage),
      u = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BIRDS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    (r.setAttribute(`aTint`, o), r.setAttribute(`aGround`, s), r.setAttribute(`aShadowA`, c));
    let d = new THREE.InstancedMesh(r, e.spirit ? spiritMaterial(this.uniforms) : makeBirdMaterial(this.uniforms, e), MAX_BIRDS);
    (d.instanceMatrix.setUsage(THREE.DynamicDrawUsage),
      (d.frustumCulled = !1),
      (d.renderOrder = e.spirit ? 5 : 3),
      (d.count = 0),
      (d.userData.still = !0),
      this.scene.add(d));
    let f = new THREE.InstancedMesh(r, e.spirit ? new THREE.MeshBasicMaterial({ visible: !1 }) : makeBirdShadowMaterial(this.uniforms, e), MAX_BIRDS);
    ((f.instanceMatrix = d.instanceMatrix), (f.frustumCulled = !1), (f.renderOrder = 2), (f.count = 0), (f.userData.still = !0), this.scene.add(f));
    let p = { mesh: d, shadow: f, aWing: i, aWing2: a, aWing3: l, aWing4: u, aTint: o, aGround: s, aShadowA: c, spec: e, style: wingStyleOf(e) },
      m = e.model || Object.keys(SPECIES).find((t) => SPECIES[t] === e);
    if (m && BIRD_MODELS[m]) {
      ((this.birdLights ||= makeBirdLights(this.scene)), (d.visible = !1), (f.visible = !1), (p.waiting = !0));
      let t = setTimeout(() => {
        p.waiting && !p.disposed && ((p.waiting = !1), (d.visible = f.visible = !p.retired), n());
      }, 8e3);
      birdModelGeometry(m, halfSpanOf(e))
        .then((r) => {
          if ((clearTimeout(t), p.disposed || ((p.waiting = !1), (f.visible = !p.retired), n(), p.disposed))) return;
          if (!r) {
            d.visible = !p.retired;
            return;
          }
          r.rig &&
            ((e.rigTip = r.tipZ),
            r.geometry.setAttribute(`aWing`, i),
            r.geometry.setAttribute(`aWing2`, a),
            r.geometry.setAttribute(`aWing3`, l),
            r.geometry.setAttribute(`aWing4`, u));
          let o = r.rig ? makeRiggedModelMaterial(e, r, halfSpanOf(e), this.uniforms) : makeBirdModelMaterial(halfSpanOf(e)),
            s = new THREE.InstancedMesh(r.geometry, o, MAX_BIRDS);
          ((s.instanceMatrix = d.instanceMatrix),
            (s.frustumCulled = !1),
            (s.renderOrder = 3),
            (s.count = d.count),
            (s.userData.still = !0),
            (s.visible = !p.retired),
            this.scene.add(s),
            (d.visible = !1),
            (p.model = { mesh: s, frames: r.frames, glide: r.glide, dummy: { morphTargetInfluences: Array(r.frames).fill(0) } }));
        })
        .catch((e) => {
          (clearTimeout(t), p.disposed || ((p.waiting = !1), (d.visible = f.visible = !p.retired)), n(), console.warn(`bird model`, e));
        });
    } else n();
    return p;
  }
  halfSpan(e) {
    return halfSpanOf(this._specOf(e)) * e.scale;
  }
  _specOf(e) {
    return e.kind === `raptor` ? KITE : e.kind === `hunter` ? this.hunterSpec : this.spec;
  }
  _meshOf(e) {
    return e.kind === `raptor` ? this.R : e.kind === `hunter` ? this.H : this.P;
  }
  setHunter(e) {
    this.hunterSpec !== e && (this.H && this._disposeMesh(this.H), (this.hunterSpec = e), (this.H = e ? this._makeBirdMesh(e) : null));
  }
  addHunter() {
    let e = this._mk(`hunter`, { scale: 1, lead: !1 });
    return ((e.freq = this.hunterSpec.flight.freq * (0.9 + this.rng() * 0.2)), e);
  }
  snapshot() {
    let e = this.anchor,
      t = (e) => +e.toFixed(1),
      n = this.birds.filter((e) => e.n !== void 0),
      r = new Set(n.filter((e) => e.kind !== `caught`).map((e) => e.n)),
      i = 0;
    for (let e of n) i = Math.max(i, e.n + 1);
    return (
      (i = Math.max(i, LONE_SPOTS.length)),
      {
        at: [t(e.pos.x), t(e.pos.y), t(e.pos.z), +e.heading.toFixed(4)],
        total: this.total,
        flock: n
          .filter((e) => e.kind === `flock`)
          .sort((e, t) => e.slot - t.slot)
          .map((e) => e.n),
        moved: n
          .filter((e) => e.kind === `scatter` || (e.kind === `lone` && e.spot !== LONE_SPOTS[e.n]))
          .map((e) => {
            let n = e.kind === `lone` ? e.spot : e.pos;
            return [e.n, t(n.x), t(n.z)];
          }),
        gone: Array.from({ length: i }, (e, t) => t).filter((e) => !r.has(e)),
        lost: this.lost || 0,
        thermals: this.thermalsRidden,
      }
    );
  }
  restore(e) {
    let [t, n, r, i] = e.at,
      a = this.anchor,
      o = Math.sin(i),
      s = -Math.cos(i),
      c = new Map(this.birds.filter((e) => e.n !== void 0).map((e) => [e.n, e]));
    (a.pos.set(t, Math.max(n, flightFloor(t, r) + 45), r), a.vel.set(o * 28, 0, s * 28), (a.heading = i));
    let l = (e, t) => {
      let n = Math.ceil(t / 2),
        r = t % 2 ? 1 : -1;
      (e.pos.set(a.pos.x - o * n * 9 - s * r * n * 8, a.pos.y + (this.rng() - 0.5) * 5, a.pos.z - s * n * 9 + o * r * n * 8),
        e.vel.copy(a.vel),
        (e.heading = i),
        this._resetTrail(e));
    };
    l(this.birds[0], 0);
    for (let t of e.flock) {
      let e = c.get(t);
      e && e.kind === `lone` && ((e.kind = `flock`), (e.slot = this.flockCount++), this.gathered++, l(e, e.slot));
    }
    for (let [t, n, r] of e.moved || []) {
      let e = c.get(t);
      e && e.kind === `lone` && (this.makeLone(e, { x: n, z: r }), this._resetTrail(e));
    }
    for (let t of e.gone || []) {
      let e = c.get(t);
      e && e.kind === `lone` && this.removeBird(e);
    }
    ((this.lost = e.lost || 0), (this.thermalsRidden = e.thermals || 0));
  }
  removeBird(e) {
    let t = this.birds.indexOf(e);
    t >= 0 && this.birds.splice(t, 1);
  }
  dropFromFlock(e, t) {
    if (e.kind !== `flock` || e.lead) return !1;
    ((e.kind = t), (e.trail = null), this.gathered--);
    let n = this.birds.filter((e) => e.kind === `flock` && !e.lead).sort((e, t) => e.slot - t.slot);
    return (
      n.forEach((e, t) => {
        e.slot = t + 1;
      }),
      (this.flockCount = n.length + 1),
      !0
    );
  }
  makeLone(e, t) {
    ((e.kind = `lone`), (e.spot = t), (e.ang = this.rng() * 6.28), (e.rad = 28 + this.rng() * 14), t.r && (e.rad = t.r), e.pos.set(t.x, loneY(t), t.z), e.vel.set(0, 0, 0));
  }
  stall(e, t = 1) {
    if (
      e &&
      e.kind === `flock` &&
      (e.vel.multiplyScalar(0.45),
      (e.burst = Math.max(e.burst, 1.6 + 1.2 * t)),
      (e.flapping = !0),
      (e.flapLeft = Math.max(e.flapLeft || 0, 1.5 + t)),
      (e.bank += (this.rng() - 0.5) * 0.8 * t),
      e.lead)
    ) {
      let n = this.anchor;
      ((n.speed *= 0.55), (n.stall = 1.4 + t));
      for (let n of this.birds) n.kind === `flock` && n !== e && (n.burst = Math.max(n.burst, 0.9 + 0.6 * t));
    }
  }
  jolt(e0) {
    let e;      // (so close to the camera as in the city, a big knock looks like a fault)
    for (let t of this.birds)
      t.kind === `flock` &&
        ((e = e0 * (CITY ? (t.slot === 0 ? 0.12 : 0.45) : 1)),
        (t.vel.x += (this.rng() - 0.5) * 30 * e),
        (t.vel.y += (this.rng() - 0.5) * 22 * e),
        (t.vel.z += (this.rng() - 0.5) * 30 * e),
        (t.bank += (this.rng() - 0.5) * 1.2 * e));
  }
  _disposeMesh(e) {
    ((e.disposed = !0),
      this.scene.remove(e.mesh),
      this.scene.remove(e.shadow),
      e.mesh.geometry.dispose(),
      e.mesh.material.dispose(),
      e.shadow.material.dispose(),
      e &&
        e.model &&
        (this.scene.remove(e.model.mesh), e.model.mesh.geometry.dispose(), e.model.mesh.material.dispose(), e.model.mesh.dispose && e.model.mesh.dispose()));
  }
  setSpecies(e) {
    if (!SPECIES[e] || e === this.speciesName) return;
    ((this.speciesName = e), (this.spec = SPECIES[e]));
    let t = this.P;
    ((t.retired = !0), t.waiting && ((t.mesh.visible = !1), (t.shadow.visible = !1)), (this._retiring ||= []).push(t));
    let n = null,
      r = () => {
        if (n && this.P === n) {
          for (let e of this._retiring) e.disposed || this._disposeMesh(e);
          this._retiring = [];
        }
      };
    ((n = this._makeBirdMesh(this.spec, r)),
      (n.mesh.instanceMatrix = t.mesh.instanceMatrix),
      (n.shadow.instanceMatrix = t.mesh.instanceMatrix),
      (this.P = n),
      n.waiting || r(),
      (this.mesh = this.P.mesh));
    let i = this.spec.flight;
    for (let e of this.birds) e.kind !== `raptor` && (e.freq = i.freq * (0.9 + this.rng() * 0.2));
  }
  rebuildMeshes() {
    for (let e of [`P`, `R`]) (this._disposeMesh(this[e]), (this[e] = this._makeBirdMesh(e === `P` ? this.spec : KITE)));
    ((this.H &&= (this._disposeMesh(this.H), this._makeBirdMesh(this.hunterSpec))), (this.mesh = this.P.mesh));
  }
  _buildMeshes() {
    ((this.P = this._makeBirdMesh(this.spec)), (this.R = this._makeBirdMesh(KITE)), (this.mesh = this.P.mesh));
    let e = MAX_TRAIL_BIRDS * 2 * 17;
    ((this.trailPos = new Float32Array(e * 2 * 3)), (this.trailAlpha = new Float32Array(e * 2)), (this.trailWarm = new Float32Array(e * 2)));
    let t = new THREE.BufferGeometry();
    (t.setAttribute(`position`, new THREE.BufferAttribute(this.trailPos, 3).setUsage(THREE.DynamicDrawUsage)),
      t.setAttribute(`aAlpha`, new THREE.BufferAttribute(this.trailAlpha, 1).setUsage(THREE.DynamicDrawUsage)),
      t.setAttribute(`aWarm`, new THREE.BufferAttribute(this.trailWarm, 1).setUsage(THREE.DynamicDrawUsage)));
    let n = new THREE.ShaderMaterial({
      transparent: !0,
      depthWrite: !1,
      blending: 2,
      vertexShader: `attribute float aAlpha; attribute float aWarm; varying float vA; varying float vW; void main(){ vA = aAlpha; vW = aWarm; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying float vA; varying float vW; void main(){ vec3 c = mix(vec3(0.85, 0.9, 0.95), vec3(1.0, 0.9, 0.72) * 1.15, vW); gl_FragColor = vec4(c * vA, vA); }`,
    });
    ((this.trails = new THREE.LineSegments(t, n)), (this.trails.frustumCulled = !1), (this.trails.renderOrder = 4), this.scene.add(this.trails));
  }
  reset() {
    let e = makeRng(this.rngSeed);
    ((this.rng = e), (this.time = 0), (this.gathered = 0), (this.carried = 0), (this.thermalsRidden = 0), (this._inThermal = !1));
    let t = START.x,
      n = START.z,
      r = Math.sin(START.heading),
      i = -Math.cos(START.heading);
    ((this.anchor = {
      pos: new THREE.Vector3(t, LINE ? LINE[0][2] : flightFloor(t, n) + 90, n),
      vel: new THREE.Vector3(r * 28, 0, i * 28),
      heading: headingOf(r, i),
      turnRate: 0,
      vy: 0,
      lift: 0,
      lane: 0,
      speed: 28,
      calling: !1,
    }),
      (this.birds = []),
      (this.lost = 0));
    let a = (this._mk = (t, n) => {
        let r = Object.assign(
          {
            kind: t,
            pos: new THREE.Vector3(),
            vel: new THREE.Vector3(),
            heading: 0,
            bank: 0,
            pitch: 0,
            phase: e() * 6.28,
            freq: (t === `raptor` ? KITE : t === `hunter` ? this.hunterSpec : this.spec).flight.freq * (0.9 + e() * 0.2),
            lagRate: 1 / (0.15 + e() * 0.25),
            flapTimer: 2 + e() * 8,
            flapping: !1,
            flapLeft: 0,
            burst: 0,
            wing: [0.1, 0, 0, 0],
            wing2: [0, 0, 0, 0],
            wing3: [0, 0, 0, 0],
            wing4: [0, 0, 0, 0],
            flapSince: 0,
            pose: 0,
            heave: 0,
            amp: 0,
            j1: e() * 2 - 1,
            j2: e() * 2 - 1,
            j3: e() * 2 - 1,
            ph1: e() * 6.28,
            ph2: e() * 6.28,
            trail: null,
            trailT: 0,
            scale: 0.92 + e() * 0.16,
            slot: 0,
          },
          n,
        );
        return (this.birds.push(r), r);
      }),
      o = a(`flock`, { slot: 0, lead: !0, scale: 1.12 });
    (o.pos.copy(this.anchor.pos),
      o.vel.copy(this.anchor.vel),
      (this.flockCount = 1),
      LONE_SPOTS.forEach((t, n) => {
        a(`lone`, { n, spot: t, ang: e() * 6.28, rad: t.r || 28 + e() * 14 }).pos.set(t.x, loneY(t), t.z);
      }));
    for (let t of THERMALS)
      for (let n = 0; n < 3; n++) a(`raptor`, { th: t, ang: e() * 6.28, rad: 40 + e() * 35, climb: e() * 260, scale: 1 }).pos.set(t.x, groundAt(t.x, t.z) + 300, t.z);
    for (let e of this.birds) this._resetTrail(e);
    this.trailAlpha.fill(0);
  }
  // A bird is as wide as its wings: whatever stands within their reach pushes it off sideways, and it goes on along the wall; one that has come to be inside is out at once
  _clear(b, dt, R, v) {
    const p = b.pos, y = p.y, solid = (x, z) => solidFor(x, z, y) + 0.5 > y || postAt(x, z, y, 0.35);
    if (solid(p.x, p.z)) {
      if (buildingH(p.x, p.z) < 0.5 && !postAt(p.x, p.z, y, 0.35)) return 0;
      for (let r = 2; r <= 44; r += 2) for (let i = 0; i < 16; i++) { const a = i * 0.3927 + r, c = Math.cos(a), s = Math.sin(a); if (solid(p.x + c * r, p.z + s * r) || solid(p.x + c * (r + 2), p.z + s * (r + 2))) continue; const m = Math.min(r + 1, 60 * dt); p.x += c * m; p.z += s * m; return 2; }
      return 0;
    }
    let X = 0, Z = 0; for (let i = 0; i < 8; i++) { const c = Math.cos(i * 0.7854), s = Math.sin(i * 0.7854); if (solid(p.x + c * R * 0.5, p.z + s * R * 0.5)) { X -= c; Z -= s; } else if (solid(p.x + c * R, p.z + s * R)) { X -= c * 0.4; Z -= s * 0.4; } }
    const l = Math.hypot(X, Z); if (l < 0.25) return 0; X /= l; Z /= l; const m = Math.min(R * 0.5, v * dt * Math.min(1.4, l)), x = p.x + X * m, z = p.z + Z * m; if (!solid(x, z)) { p.x = x; p.z = z; }
    const vn = b.vel.x * X + b.vel.z * Z; if (vn < 0) { const k = Math.min(1, dt * 9); b.vel.x -= X * vn * k; b.vel.z -= Z * vn * k; } this._wn = [X, Z]; return 1;
  }
  // a bird that passes close by the eye would fill the picture with one wing, spread like a fan: it is drawn a little farther off, along the same line of sight
  _offLens(o, p) {
    const q = this.camera; if (!q) return; const c = q.position, x = o.x - c.x, y = o.y - c.y, z = o.z - c.z, d = Math.hypot(x, y, z), h = halfSpanOf(this._specOf(p)) * p.scale, R = 9 + 3.2 * h, m = 5.5 + 2.4 * h; if (d >= R || d < 1e-3) return;
    const k = (m + d * (1 - m / R)) / d; o.set(c.x + x * k, Math.max(c.y + y * k, groundAt(o.x, o.z) + 0.5), c.z + z * k);
  }
  // no bird of the flock flies right before the eye: one that comes too near is carried on ahead, towards the others
  _beforeEye(b, dt, A) {
    const q = this.camera; if (!q) return; const x = b.pos.x - q.position.x, y = b.pos.y - q.position.y, z = b.pos.z - q.position.z, d = Math.hypot(x, y, z), R = 10.5 + 1.5 * halfSpanOf(this._specOf(b)) * b.scale; if (d > R || d < 0.01) return;
    const ax = A.pos.x - q.position.x, ay = A.pos.y - q.position.y, az = A.pos.z - q.position.z, l = Math.hypot(ax, ay, az) || 1, m = Math.min(R - d, (R - d) * 2.4 * dt + 3 * dt), X = b.pos.x + (x / d * 0.5 + ax / l * 0.7) * m, Y = b.pos.y + (y / d * 0.5 + ay / l * 0.7) * m, Z = b.pos.z + (z / d * 0.5 + az / l * 0.7) * m;
    if (CITY ? solidFor(X, Z, Y) + 1 > Y : this.solids && this.solids.hit(X, Y, Z, 4)) return; b.pos.set(X, Y, Z);
  }
  _keepOutOfBuildings(e, t) {
    if (!e.draft && !e.handsOff) { const w = this._clear(e, t, halfSpanOf(this.spec) * 1.12 + 1.3, 7); if (w === 1) { const [X, Z] = this._wn, hx = Math.sin(e.heading), hz = -Math.cos(e.heading), n = hx * X + hz * Z; if (n < 0) { const a = Math.atan2(hx - X * n * 1.3, -(hz - Z * n * 1.3)); e.heading += Math.max(-2.6 * t, Math.min(2.6 * t, Math.atan2(Math.sin(a - e.heading), Math.cos(a - e.heading)))); } } }
    let n = groundAt(e.pos.x, e.pos.z),
      r = buildingH(e.pos.x, e.pos.z);
    if (r <= 0 || e.pos.y > n + r + 4 || e.pos.y < underAt(e.pos.x, e.pos.z) - 1.1) return;
    let i = null;
    for (let t = 6; t <= 48 && !i; t += 6)
      for (let n = 0; n < 12; n++) {
        let r = e.heading + Math.PI + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * (Math.PI / 6),
          a = e.pos.x + Math.sin(r) * t,
          o = e.pos.z - Math.cos(r) * t;
        if (solidFor(a, o, e.pos.y) + 4 < e.pos.y) {
          i = [a, o];
          break;
        }
      }
    if (i) {
      let n = i[0] - e.pos.x,
        r = i[1] - e.pos.z,
        a = Math.hypot(n, r) || 1,
        o = Math.min(a, 18 * t);
      ((e.pos.x += (n / a) * o), (e.pos.z += (r / a) * o));
    } else e.pos.y += Math.min(n + r + 6 - e.pos.y, 9 * t);
    ((e.speed *= 1 - Math.min(0.5, t * 2)), (e.stall = Math.max(e.stall || 0, 0.6)));
  }
  _duck(e, t) {
    if (t.pitch > 0.1) return null;
    let n = Math.sin(e.heading),
      r = -Math.cos(e.heading);
    for (let i of [0, 5, 10, 16, 23, 31, 40]) {
      let a = e.pos.x + n * i,
        o = e.pos.z + r * i,
        s = underAt(a, o),
        c = groundAt(a, o);
      if (s > -1 / 0) {
        if (e.pos.y > s + 5 + (t.pitch < -0.1 ? 6 : 0)) return null;
        let l = s - c;
        for (let e = 3; e < 20; e += 3) {
          let t = a + n * e,
            i = o + r * e,
            s = underAt(t, i);
          s > -1 / 0 && (l = Math.min(l, s - groundAt(t, i)));
        }
        return { y: c + Math.max(1.8, Math.min(l - 1.9, l * 0.5)), d: i, u: Math.min(s, c + l) };
      }
      if (i && solidFor(a, o, e.pos.y) + 1 > e.pos.y) return null;
    }
    return null;
  }
  _moveAgainstWalls(e, t) {
    {
      let n = (e.sP ||= e.pos.clone());
      if (((e.pos.x - n.x) ** 2 + (e.pos.z - n.z) ** 2 > 36 ? (n.copy(e.pos), (e.sT = 0)) : (e.sT = (e.sT || 0) + t), e.sT > 0.9 && !(e.out > 0))) {
        let t = 0,
          n = e.heading,
          r = e.pos.y + 1;
        for (let i = 0; i < 28; i++) {
          let a = e.heading + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.2244,
            o = Math.sin(a),
            s = -Math.cos(a),
            c = 0;
          for (; c < 60 && solidFor(e.pos.x + o * (c + 3), e.pos.z + s * (c + 3), r) + 1 < r;) c += 3;
          ((c -= i * 0.35), c > t && ((t = c), (n = a)));
        }
        ((e.out = t > 9 ? 1.8 : 1), (e.outH = t > 9 ? n : null), (e.sT = 0.2));
      }
      if (e.out > 0) {
        e.out -= t;
        let n = underAt(e.pos.x, e.pos.z),
          r = e.pos.y + (e.outH === null ? 11 : 4) * t;
        if (((n > e.pos.y && r > n - 1.4) || (e.pos.y = r), (e.vy = Math.max(e.vy || 0, 3)), e.outH !== null)) {
          ((e.heading += Math.atan2(Math.sin(e.outH - e.heading), Math.cos(e.outH - e.heading)) * Math.min(1, t * 7)), (e.turnRate = 0));
          let n = e.pos.x + Math.sin(e.outH) * 15 * t,
            r = e.pos.z - Math.cos(e.outH) * 15 * t;
          ((solidFor(n, r, e.pos.y) + 0.6 < e.pos.y || solidFor(e.pos.x, e.pos.z, e.pos.y) > e.pos.y) && ((e.pos.x = n), (e.pos.z = r)),
            (e.vel.x = Math.sin(e.outH) * 15),
            (e.vel.z = -Math.cos(e.outH) * 15));
        }
        return;
      }
    }
    let n = e.pos.x,
      r = e.pos.z,
      i = e.pos.y + e.vel.y * t,
      a = underAt(n, r);
    e.pos.y < a - 1.2 && i > a - 1.4 && ((i = a - 1.4), (e.vel.y = Math.min(0, e.vel.y)), (e.vy = Math.min(0, e.vy)));
    let o = n + e.vel.x * t,
      s = r + e.vel.z * t,
      c = (e, t, n) => solidFor(e, t, n) + (underAt(e, t) > n || buildingH(e, t) < 0.5 ? 1.2 : 3) < n;
    if (((e.pos.y = i), c(o, s, i) || !c(n, r, i))) {
      ((e.pos.x = o), (e.pos.z = s));
      return;
    }
    let l = underAt(n, r) > i || this._dk;
    if (((e.blocked = l ? 0.35 : 0.9), l)) {
      let a = Math.hypot(e.vel.x, e.vel.z) || 1,
        o = e.vel.x / a,
        s = e.vel.z / a,
        l = Math.max(6, a) * t;
      for (let t of [1.5, 3, 4.5, 6, 8])
        for (let a of [1, -1]) {
          let u = n - s * t * a,
            d = r + o * t * a;
          if (c(u, d, i) && c(u + o * 3, d + s * 3, i)) {
            let t = n - s * a * l,
              u = r + o * a * l;
            if (c(t, u, i)) {
              ((e.pos.x = t), (e.pos.z = u));
              return;
            }
          }
        }
    }
    c(o, r, i) ? ((e.pos.x = o), (e.vel.z = 0)) : c(n, s, i) ? ((e.pos.z = s), (e.vel.x = 0)) : ((e.vel.x = 0), (e.vel.z = 0));
  }
  _resetTrail(e) {
    e.trail = e.kind === `flock` ? { L: new Float32Array(54), R: new Float32Array(54), n: 0, head: 0 } : null;
  }
  get total() {
    return LONE_SPOTS.length + (this.carried || 0);
  }
  _river(t, n, r, i) {
    if (i.turn || i.pitch || i.calling) t.sideOK = !0;      // (a street wind is for whoever steered into the street, once)
    let a = t.draft,
      o = e.cruise / 42,
      s = (e) => headingOf(e.tx, e.tz);
    if (!a) {
      if (r || t.draftCool > 0 || !t.handsOff || (CITY && !DRAFTS[0].line && t.pos.y < groundAt(t.pos.x, t.pos.z) + 34) || (t.skim && t.skimT < 16 && !CITY)) return !1;
      for (let e of DRAFTS) {
        if (!e.open || e.len < 200 || (e.side && !t.sideOK)) continue;
        let a = 8100,
          o = -1,
          c = e.pts.length - 7;
        for (let n = 0; n < c; n++) {
          let r = e.pts[n],
            i = (r[0] - t.pos.x) ** 2 + (r[1] - t.pos.z) ** 2;
          i < a && ((a = i), (o = n));
        }
        if (o < 0) continue;
        let l = e.cum[o],
          u = draftAt(e, l),
          d = t.pos.y - u.y;
        if (e.side && (l > e.len - 90 || Math.abs(angDiff(s(u), t.heading)) > 0.95)) continue;
        if (e.line && (e.low[o] ? a > (d > 45 ? 1600 : 200) || d < -14 || d > 430 : a > 3600 || d < -70 || d > 430)) continue;      // (between houses only right on the way, or from straight above it)
        if (!(Math.abs(d) > (e.back ? 420 : 240) || Math.abs(angDiff(s(u), t.heading)) > (e.line ? 0.8 : 1.5)))
          return (
            (t.draft = { D: e, s: l, t: 0, off: Math.max(-e.half, Math.min(e.half, (t.pos.x - u.x) * -u.tz + (t.pos.z - u.z) * u.tx)), dy: d, brk: 0 }),
            this.onDraft && this.onDraft(e.name, !0),
            this._river(t, n, r, i)
          );
      }
      return !1;
    }
    let c = a.D,
      l = (e) => ((t.draft = null), c.line && Math.hypot(t.vel.x, t.vel.z) > 3 && (t.heading = Math.atan2(t.vel.x, -t.vel.z)), (t.vyT = t.vy), c.line && t.hand && (t.keep = t.pos.y), (t.need = undefined), (t.way = null), c.side && (t.sideOK = !1), (t.draftCool = e), this.onDraft && this.onDraft(c.name, !1), !1);
    if (r) return l(3);
    ((t.skim = !1), (t.low = Math.max(0, (t.low || 0) - 0.36 * n)), (a.t += n));
    let u = i.turn || 0;
    if (i.calling) {
      let e = i.tx - t.pos.x,
        n = i.tz - t.pos.z;
      e * e + n * n > 400 && (u = Math.max(-1, Math.min(1, angDiff(Math.atan2(e, -n), t.heading) * 1.4)));
    }
    if (CITY && (Math.abs(u) > 0.12 || (!c.line && Math.abs(i.pitch || 0) > 0.12))) return ((t.turnRate = u * 0.6), l(c.line ? 2.5 : 12));
    const pt = c.line ? i.pitch || 0 : 0; if (c.line) { if (a.up === undefined) { a.up = t.hand ? Math.max(-8, a.dy) : 0; if (t.hand) a.dy = 0; } if (pt) { a.up = Math.max(-14, Math.min(420, a.up + pt * (pt > 0 ? 15 : 18) * n)); t.hand = true; } if (Math.abs(a.up) < 1.5 && !pt) { a.up *= Math.exp(-n); t.hand = !1; } t.up = a.up; t.keep = undefined; }      // up and down by hand: it goes on along the way, and stays as high as you have taken it
    if (((a.brk = Math.abs(u) > 0.45 || Math.abs(c.line ? 0 : i.pitch || 0) > 0.3 ? a.brk + n : Math.max(0, a.brk - n * 2)), a.brk > (i.pitch ? 0.25 : 0.55)))
      return ((t.turnRate = u * 0.6), l(7));
    const li = c.line ? Math.min(c.low.length - 1, Math.max(0, Math.floor((a.s / c.len) * c.low.length))) : 0, low = c.line && (c.low[li] || c.low[Math.min(c.low.length - 1, li + 6)]) ? 1 : 0;
    ((t.speed = damp(t.speed, (c.line ? (low ? 42 : 66) : 52) * o + (i.boost ? 26 * o : 0), 0.9, n)), (a.s += t.speed * n));      // (slower in the streets, where there is most to see)
    let d = draftAt(c, a.s),
      f = draftAt(c, a.s + (c.line ? 16 : 40)),
      hf = low && !(a.up > 30) ? 2.5 : c.half;
    ((a.off = Math.max(-c.half, Math.min(c.half, a.off + u * 22 * n))), u || (a.off *= Math.exp(-n * (c.line ? 0.5 : 0.12))), (a.dy *= Math.exp(-n * (c.line ? 0.9 : 0.35))));
    if (Math.abs(a.off) > hf) a.off += (Math.sign(a.off) * hf - a.off) * Math.min(1, n * 2);
    let p = (this._rv ||= new THREE.Vector3()),
      m = Math.min(1, a.t / 2.5) * 2.2,
      h = d.x - d.tz * a.off,
      g = d.z + d.tx * a.off,
      _ = d.y + a.dy;
    if (c.line) { const vL = t.speed * 0.28, q0 = draftAt(c, a.s - 9), q1 = draftAt(c, a.s + 9), r0 = draftAt(c, a.s + vL - 8), r1 = draftAt(c, a.s + vL + 8), ql = Math.hypot(q1.x - q0.x, q1.z - q0.z) || 1; d.tx = (q1.x - q0.x) / ql; d.tz = (q1.z - q0.z) / ql; d.ty = (r1.y - r0.y) / 16; _ = Math.max((q0.y + 2 * d.y + q1.y) / 4 + a.dy + (a.up || 0), HK && isWater(d.x, d.z) ? groundAt(d.x, d.z) + 13 + Math.min(0, a.up || 0) : -1e9); }      // (rounded, so that it rides in long curves)
    p.set(
      d.tx * t.speed + Math.max(-20, Math.min(20, (h - t.pos.x) * m)),
      Math.max(-26, Math.min(26, (_ - t.pos.y) * 1.4 + d.ty * t.speed)),
      d.tz * t.speed + Math.max(-20, Math.min(20, (g - t.pos.z) * m)),
    );
    if (c.line) this._dodge(t, a, c, d, n, p);
    if (c.line && a.t < 3 && Math.hypot(t.vel.x, t.vel.z) > 3) {      // just taken up: it swings into the wind in a curve
      const w = Math.hypot(p.x, p.z), h0 = Math.atan2(t.vel.x, -t.vel.z), dh = angDiff(Math.atan2(p.x, -p.z), h0), lim = (0.7 + 2.2 * a.t) * n, h1 = h0 + Math.max(-lim, Math.min(lim, dh)), X = Math.sin(h1) * w, Z = -Math.cos(h1) * w, y = t.pos.y;
      if (freeAt(t.pos.x + X * 0.3, t.pos.z + Z * 0.3, y, 1.6) && freeAt(t.pos.x + X * 0.6, t.pos.z + Z * 0.6, y, 1.2)) { p.x = X; p.z = Z; }
    }
    if (c.line) p.y = damp(t.vel.y, p.y, 3.6, n);      // (climbs and sinks begin and end softly)
    let v = t.heading;
    ((t.heading += angDiff(s(f) + u * 0.25 + (c.line ? Math.atan((a.avv || 0) / Math.max(10, t.speed)) : 0), t.heading) * Math.min(1, n * 1.6)),
      (t.turnRate = damp(t.turnRate, angDiff(t.heading, v) / Math.max(n, 0.001), 4, n)),
      t.vel.copy(p),
      this.solids ? this.solids.move(t.pos, t.vel, n, 9) : t.pos.addScaledVector(p, n));
    let y = c.line ? groundAt(t.pos.x, t.pos.z) - 0.8 : flightFloor(t.pos.x, t.pos.z);
    return (
      t.pos.y < y + (c.line ? 2.5 : 32) && (t.pos.y = y + (c.line ? 2.5 : 32)),
      (t.vy = t.vel.y),
      (t.lane = 0.55),
      (t.lift = 0),
      (t.blocked = 0),
      (t.stall = 0),
      (t.agl = t.pos.y - y),
      (t.atCeil = t.atFloor = !1),
      (t.around = null),
      (a.s >= c.len - 2 || Math.hypot(h - t.pos.x, g - t.pos.z) > 120) && l(1),
      !0
    );
  }
  // on the wind along the way: lamp posts in the middle of the road, trees, and, above the way, whatever stands higher. It leans out round them in good time and swings back
  _dodge(t, a, c, d, n, p) {
    a.av = a.av || 0; a.ex = a.ex || 0; a.see = (a.see || 0) - n; const high = Math.abs(a.up || 0) > 1.5;
    if (a.see <= 0) {
      a.see = 0.08; const base = a.off, far = Math.max(26, t.speed * 1.5), P = []; for (let s = 1; s <= far; s += 1.6) { const q = draftAt(c, a.s + s); P.push([q.x, q.z, q.tx, q.tz, q.y + a.dy + (a.up || 0), s]); }
      const bad = (o, e) => { for (const q of P) { const k = Math.min(1, q[5] / 16), w = base + a.av + (o - a.av) * k, x = q[0] - q[3] * w, z = q[1] + q[2] * w, yy = Math.max(q[4], HK && isWater(x, z) ? groundAt(x, z) + 13 : -1e9) + a.ex + (e - a.ex) * k; if (postAt(x, z, yy, 2.1)) return q[5]; if ((high || Math.abs(o) > 0.5) && !freeAt(x, z, yy, 1.6)) return q[5]; } return 0; };
      let best = null, bc = 1e9; for (const o of [0, 2.4, -2.4, 3.6, -3.6, 5.2, -5.2, 7.5, -7.5]) { const b = bad(o, a.ex > 0.3 && o === 0 ? 0 : a.ex), k = (b ? 60 - b : 0) + Math.abs(o) * 0.8 + Math.abs(o - (a.to || 0)) * 0.5; if (k < bc) { bc = k; best = [o, b]; } if (!b && o === 0) break; }
      a.to = best[0]; if (best[1]) { let e = a.ex; for (; e < 60; e += 3) if (!bad(a.to, e)) break; a.te = e; } else a.te = a.ex > 0.3 && bad(a.to, Math.max(0, a.ex - 4)) ? a.ex : 0;
    }
    a.avv = damp(a.avv || 0, Math.max(-9, Math.min(9, (a.to - a.av) * 2.4)), 6, n); a.av += a.avv * n; a.ex = damp(a.ex, a.te || 0, (a.te || 0) > a.ex ? 2.2 : 0.7, n);
    const m = 2.2 * Math.min(1, a.t / 2.5); p.x += -d.tz * (a.av * m + a.avv); p.z += d.tx * (a.av * m + a.avv); p.y += a.ex * 1.4;
  }
  _draft(t, n, r, i) {
    if (!DRAFTS.length) return !1;
    if (((t.draftCool = Math.max(0, (t.draftCool || 0) - n)), !t.draft || t.draft.D.open)) {
      if (this._river(t, n, r, i)) return !0;
      if (t.draft || DRAFTS[0].open) return !1;
    }
    if (!t.draft) {
      if (r || t.draftCool > 0) return !1;
      for (let e of DRAFTS)
        if (!e.open) {
          for (let n = 0; n <= Math.min(220, e.len * 0.3); n += 10) {
            let r = draftAt(e, n);
            if (Math.hypot(t.pos.x - r.x, t.pos.z - r.z) > 75 || t.pos.y > r.y + 170 || t.pos.y < r.y - 45 || Math.abs(angDiff(headingOf(r.tx, r.tz), t.heading)) > 1.4)
              continue;
            let i = (t.pos.x - r.x) * -r.tz + (t.pos.z - r.z) * r.tx;
            ((t.draft = { D: e, s: n, entry: 0, off: Math.max(-20, Math.min(20, i)), brk: 0 }), this.onDraft && this.onDraft(e.name, !0));
            break;
          }
          if (t.draft) break;
        }
      if (!t.draft) return !1;
    }
    let a = t.draft,
      o = a.D;
    ((a.entry = Math.min(1, a.entry + n / 2.2)), (t.speed = damp(t.speed, (58 * e.cruise) / 42, 1.2, n)), (a.s += t.speed * n));
    let s = draftAt(o, a.s),
      c = i && !r ? Math.max(-1, Math.min(1, i.turn || 0)) : 0,
      l = (i && !r && i.pitch) || 0,
      u = o.half || 24;
    ((a.off = Math.max(-u, Math.min(u, (a.off || 0) + c * 26 * n))), c || (a.off *= 1 - Math.min(1, n * 0.25)));
    let d =
      Math.abs(a.off) > u - 2 ||
      (Math.abs(c) > 0.55 && Math.abs(a.off) > 3 && solidAt(s.x + -s.tz * (a.off + Math.sign(a.off) * 8), s.z + s.tx * (a.off + Math.sign(a.off) * 8)) > s.y - 4);
    if (
      ((a.brk = (Math.abs(c) > 0.55 && d && Math.sign(c) === Math.sign(a.off)) || l > 0.7 ? (a.brk || 0) + n : Math.max(0, (a.brk || 0) - n * 2)),
      a.brk > 0.35 && a.entry >= 1)
    )
      return (
        (t.draft = null),
        (t.draftCool = 5),
        (t.heading += c * 0.35),
        (t.turnRate = c * 0.8),
        l > 0.7 && (t.vy = Math.max(t.vy || 0, 6)),
        this.onDraft && this.onDraft(o.name, !1),
        !1
      );
    let f = -s.tz,
      p = s.tx;
    for (let e = 0; e < 6 && Math.abs(a.off) > 0.5 && !(solidAt(s.x + f * (a.off + Math.sign(a.off) * 6), s.z + p * (a.off + Math.sign(a.off) * 6)) < s.y - 4); e++)
      a.off *= 0.8;
    let m = s.x + f * a.off,
      h = s.z + p * a.off,
      g = t.pos.x,
      _ = t.pos.y,
      v = t.pos.z,
      y = Math.min(1, n * (1.2 + 5 * a.entry));
    ((t.pos.x += (m - t.pos.x) * y), (t.pos.z += (h - t.pos.z) * y));
    let b = a.entry < 1 ? Math.max(s.y, solidAt(t.pos.x, t.pos.z) + 8) : s.y;
    ((t.pos.y += (b - t.pos.y) * Math.min(1, n * (0.8 + 3 * a.entry))),
      (t.heading += angDiff(headingOf(s.tx, s.tz) + c * 0.3, t.heading) * Math.min(1, n * 3)),
      (t.turnRate = c * 0.5));
    let x = 1 / Math.max(n, 0.001);
    return (
      t.vel.set((t.pos.x - g) * x, (t.pos.y - _) * x, (t.pos.z - v) * x),
      (t.vy = t.vel.y),
      (t.lane = 1),
      (t.lift = 0),
      (t.blocked = 0),
      (t.stall = 0),
      (t.agl = t.pos.y - flightFloor(t.pos.x, t.pos.z)),
      a.s >= o.len - 1 && ((t.draft = null), (t.draftCool = 6), this.onDraft && this.onDraft(o.name, !1)),
      !0
    );
  }
  static get cruise() {
    return e._cruise || (CITY ? 17 : 42);
  }
  static set cruise(t) {
    e._cruise = Math.max(12, Math.min(50, t));
  }
  update(t, n, r) {
    this.time += t;
    let i = this.anchor;
    if (this._draft(i, t, r, n)) {
      this._updateBirds(t, n);
      return;
    }
    i.pos.z;
    let a = i.heading,
      o = 0.5,
      [s, c, l] = windAt(i.pos.x, i.pos.z);
    if (r) ((a = Math.atan2(r.x - i.pos.x, -(r.z - i.pos.z))), (o = 0.7));
    else if (n.calling) {
      let e = n.tx - i.pos.x,
        t = n.tz - i.pos.z;
      (e * e + t * t > 400 && (a = Math.atan2(e, -t)), (o = 1.35));
      let r = headingOf(s, c);
      l > 0.25 && Math.abs(angDiff(r, a)) < 1.2 && (a += angDiff(r, a) * 0.35 * l);
    } else
      n.turn
        ? ((a = i.heading + n.turn * 1.2), (o = 1.2))
        : i.wind
          ? ((a = Math.atan2(i.wind.x - i.pos.x, -(i.wind.z - i.pos.z))), (o = 0.55))
          : l > 0.15 && ((a = i.heading + angDiff(headingOf(s, c), i.heading) * Math.min(1, 0.9 * l + 0.2)), (o = 0.9));
    if (!r) {
      let e = boundsPush(i.pos.x, i.pos.z);
      e.k > 0 && ((a += angDiff(e.heading, a) * e.k), (o = Math.max(o, 0.9)));
    }
    if (CITY) {      // between houses there are rules of their own (cityflight.js)
      if (!followLead(i, t)) cityFly(this, i, t, n, r, a, o, e.cruise);
      if (!Number.isFinite(i.pos.x + i.pos.y + i.pos.z)) (i.pos.set(START.x, flightFloor(START.x, START.z) + 90, START.z), i.vel.set(0, 0, 0), (i.vy = i.vyT = 0), (i.heading = START.heading));
      this._updateBirds(t, n);
      return;
    }
    if (((i.blockClimb = 0), !r)) {
      let e = (this._dk = CITY ? this._duck(i, n) : null),
        t = CITY || (ROCKS && !this.solids) ? (t, n) => solidFor(t, n, e && underAt(t, n) > -1 / 0 ? Math.min(i.pos.y, underAt(t, n) - 1.5) : i.pos.y) : groundAt,
        r = (e, n) => t(i.pos.x + Math.sin(e) * n, i.pos.z - Math.cos(e) * n),
        s = (e) => (CITY ? Math.max(r(e, 14), r(e, 30), r(e, 50), r(e, 75)) : Math.max(r(e, 90), r(e, 180))),
        c = s(i.heading),
        l = CITY && (isWater(i.pos.x, i.pos.z) || underAt(i.pos.x, i.pos.z) > -1 / 0),
        u = CITY ? (e ? 1 : l ? 2 : 4) : 35 - 33 * (i.low || 0);
      if (c + u > i.pos.y) {
        let e = s(i.heading - 0.65),
          t = s(i.heading + 0.65);
        if (Math.min(e, t) + u < i.pos.y) {
          let n = e < t ? -0.65 : 0.65;
          ((a = i.heading + angDiff(i.heading + n, i.heading) + angDiff(a, i.heading) * 0.3), (o = Math.max(o, 1.2)));
        } else i.blockClimb = CITY ? (c + 9 - i.pos.y) * 1.2 : (c + 50 - 46 * (i.low || 0) - i.pos.y) * 0.9;
      }
    }
    if (((i.blocked = Math.max(0, (i.blocked || 0) - t)), CITY && i.blocked > 0)) {
      let e = underAt(i.pos.x, i.pos.z) > i.pos.y || !!this._dk,
        t = e ? 5 : 25,
        n = e ? 12 : 50,
        r = e ? 1.2 : 6,
        s = (t, n) => {
          let a = i.pos.x + Math.sin(t) * n,
            o = i.pos.z - Math.cos(t) * n;
          return solidFor(a, o, Math.min(i.pos.y, e && underAt(a, o) > -1 / 0 ? underAt(a, o) - 1.5 : 1e9)) + r < i.pos.y;
        },
        c = null;
      for (let r = +!e; r <= 7 && c === null; r++)
        for (let a of [1, -1]) {
          let o = i.heading + a * r * 0.42;
          if (s(o, t) && s(o, n) && (!e || s(o, 8))) {
            c = o;
            break;
          }
        }
      c === null ? e || (i.blockClimb = Math.max(i.blockClimb, 7)) : ((a = c), (o = 2.4));
    }
    let u = this.solids;
    i.avoid = Math.max(0, (i.avoid || 0) - t * 1.6);
    let d = null;
    if (u) {
      let s = (i.esP ||= i.pos.clone()),
        c = 40 * Math.min(1, e.cruise / 42);
      if (
        ((i.touch = Math.max(0, (i.touch || 0) - t)),
        (i.esT = s.distanceToSquared(i.pos) > c * c ? (s.copy(i.pos), 0) : (i.esT || 0) + t),
        (i.esN = i.touch > 0 || i.avoid > 0.5 ? 1 : Math.max(0, (i.esN || 0) - t)),
        (i.esK = Math.max(0, (i.esK || 0) - t / 14)),
        i.esc)
      )
        ((i.esc.t -= t), i.esc.t <= 0 && ((i.esc = null), (i.esT = 0), s.copy(i.pos), (i.lookT = 0)));
      else if (i.esT > 2 && i.esN > 0) {
        let t = u.out(i.pos, n.turn ? i.heading + Math.sign(n.turn) * 1.6 : n.calling || r ? a : null, Math.floor(i.esK));
        if (t && t.d > 20) {
          let n = Math.max(32, (40 * e.cruise) / 42);
          ((i.esc = { ...t, s: n, t: Math.min(3.2 + 2 * i.esK, t.d / n) }), (i.esK += 1.05));
        } else i.esT = 1.4;
      }
      i.esc && ((a = i.esc.h), (o = 4), (i.avoid = 1), (i.around = null));
    }
    if (u && !i.esc) {
      i.lookT = (i.lookT || 0) - t;
      let e = Math.max(130, Math.min(300, i.speed * 3.4)),
        n = i.heading + Math.max(-0.5, Math.min(0.5, angDiff(a, i.heading)));
      if (i.lookT <= 0) {
        i.lookT = 0.07;
        let t = Math.max(-0.5, Math.min(0.5, i.vy / Math.max(20, i.speed))),
          r = Math.cos(t),
          a = Math.min(
            u.clear(i.pos, Math.sin(i.heading) * r, Math.sin(t), -Math.cos(i.heading) * r, e, 15),
            u.clear(i.pos, Math.sin(n) * r, Math.sin(t), -Math.cos(n) * r, e * 0.8, 15) + e * 0.2,
          );
        ((i.around = a < e ? u.way(i, n, e, 15) : null), i.around && (i.around.near = a / e));
      }
      if (i.around) {
        let e = 1 - i.around.near;
        ((a = i.around.h),
          (o = Math.max(o, 0.8 + 1.7 * e)),
          (i.avoid = Math.max(i.avoid, 0.35 + 0.65 * e)),
          Math.abs(i.around.pt) > 0.05 && (d = Math.max(-26, Math.min(28, Math.tan(i.around.pt) * i.speed))));
      }
    }
    CITY && (i.blockClimb = Math.min(i.blockClimb, 9));
    let f = Math.max(-o, Math.min(o, angDiff(a, i.heading) * 2));
    ((i.turnRate = damp(i.turnRate, f, 3.5, t)), (i.heading += i.turnRate * t));
    let p = thermalLift(i.pos.x, i.pos.z);
    i.lift = p;
    let m = Math.sin(i.heading),
      h = -Math.cos(i.heading),
      g = CITY && (isWater(i.pos.x, i.pos.z) || underAt(i.pos.x, i.pos.z) > -1 / 0),
      _ = g ? groundAt(i.pos.x, i.pos.z) : flightFloor(i.pos.x, i.pos.z);
    SKIM &&
      (n.pitch < -0.1 && i.pos.y < _ + 90 && ((i.skim = !0), (i.skimT = 0)),
      (i.skimT = (i.skimT || 0) + t),
      n.pitch > 0.1 && (i.skim = !1),
      i.skim && !openWater(i.pos.x, i.pos.z, i.heading, i.speed) && (i.skim = !1));
    let v = !!i.skim;
    i.low = Math.max(0, Math.min(1, (i.low || 0) + (v ? 0.55 : -0.36) * t));
    let y = i.low * i.low * (3 - 2 * i.low),
      b = r ? null : this._dk,
      x = b ? 1.8 : g ? 3 : FLOOR_AGL + (4.5 - FLOOR_AGL) * y,
      S = -0.6 + p * 9;
    (n.pitch > 0
      ? (S = (CITY ? 13 : 32) * n.pitch + p * 4)
      : n.pitch < 0
        ? (S = (CITY ? 17 : 42) * n.pitch)
        : y > 0.5 && v
          ? (S = (_ + 6.5 - i.pos.y) * 0.8)
          : i.wind && !r && (S = Math.max(-14, Math.min(14, (i.wind.y - i.pos.y) * 0.12))),
      r && (S = (_ + (CITY ? 45 : 80) - i.pos.y) * 0.3),
      i.blockClimb > 0 && (S = Math.max(S, i.blockClimb)),
      b && i.pos.y > b.u - 1.9
        ? (S = Math.min(S, -Math.min(16, (((i.pos.y - b.y) * Math.max(8, i.speed)) / Math.max(4, b.d - 3)) * 1.3)))
        : b && !n.pitch && (S = (b.y - i.pos.y) * 1.5),
      d !== null && (S = d > 0 ? Math.max(S, d) : Math.min(S, d)),
      i.pos.y < _ + x && !(g && n.pitch < 0) && (S = Math.max(S, (_ + x - i.pos.y) * 1.5)));
    let C = Math.min(CEIL, _ + CEIL_AGL);
    (i.pos.y > C && (S = Math.min(S, Math.max(-22, (C - i.pos.y) * 0.5))),
      (i.atCeil = i.pos.y > C - 15),
      (i.atFloor = i.pos.y < _ + x + 8),
      (i.vy = damp(i.vy, S, (i.blockClimb > 0 || b) && CITY ? 7 : n.pitch ? 4.5 : 2.2, t)),
      (i.agl = i.pos.y - _),
      p > 0.4 && !this._inThermal && ((this._inThermal = !0), this.thermalsRidden++, this.onThermal && this.onThermal()),
      p < 0.2 && (this._inThermal = !1),
      (i.boosting = !!n.boost && !r),
      (i.stamina = 1),
      (i.boostLock = !1));
    let w = (i.boosting ? 34 : 0) + 30 * (i.slip || 0),
      [T, E, D] = windAt(i.pos.x, i.pos.z);
    if (CITY) {
      let e = this._dk || underAt(i.pos.x, i.pos.z) > -1 / 0 ? 0 : Math.max(0, Math.min(1, ((i.agl || 0) - 25) / 40));
      ((T *= e), (E *= e), (D *= e));
    }
    i.stall = Math.max(0, (i.stall || 0) - t);
    let O = CITY && i.blocked > 0.3,
      k = e.cruise / 42;
    ((i.speed = O
      ? damp(i.speed, 7, 3, t)
      : damp(
          i.speed,
          (i.stall > 0 ? 0.6 : 1) * k * Math.max(30, 42 + w + D * 8 + (n.pitch < 0 ? Math.max(0, -i.vy) * 0.6 : 0) - Math.max(0, i.vy) * 0.3),
          i.stall > 0 ? 0.6 : i.boosting ? 2.2 : 1.2,
          t,
        )),
      (i.lane = D));
    let A = -(T * m + E * h),
      j = A > i.speed * 0.34 ? (i.speed * 0.34) / A : 1;
    if ((i.vel.set(m * i.speed + (O ? 0 : T * j), i.vy, h * i.speed + (O ? 0 : E * j)), i.esc)) {
      let e = (i.speed = damp(i.speed, i.esc.s, 3.5, t)),
        n = Math.cos(i.esc.pt);
      (i.vel.set(Math.sin(i.esc.h) * n * e, Math.sin(i.esc.pt) * e, -Math.cos(i.esc.h) * n * e),
        (i.vy = i.vel.y),
        (i.stall = 0),
        u.move(i.pos, i.vel, t, i.esc.m) === 2 && (i.esc.t = 0));
    } else if (CITY) (this._moveAgainstWalls(i, t), shipPush(i.pos, 2.4) && ((i.blocked = Math.max(i.blocked || 0, 0.5)), (i.vy = Math.max(i.vy || 0, 2.5))));
    else if (u) {
      let e = u.move(i.pos, i.vel, t, 9);
      if (e) {
        ((i.touch = 0.5), (i.avoid = 1));
        let n = Math.atan2(i.vel.x, -i.vel.z);
        (e === 1 && Math.hypot(i.vel.x, i.vel.z) > 4 && (i.heading += Math.max(-3.2 * t, Math.min(3.2 * t, angDiff(n, i.heading)))),
          (i.vy += (i.vel.y - i.vy) * Math.min(1, t * 6)),
          e === 2 && ((i.stall = 0.5), (i.speed *= 1 - Math.min(0.9, t * 5)), (i.turnRate += (i.turnRate < 0 ? -1 : 1) * t * 4)));
      }
    } else i.pos.addScaledVector(i.vel, t);
    let M = CITY && (isWater(i.pos.x, i.pos.z) || underAt(i.pos.x, i.pos.z) > -1 / 0),
      ee = M ? groundAt(i.pos.x, i.pos.z) : flightFloor(i.pos.x, i.pos.z),
      te = CITY ? (M || this._dk ? 1.6 : 2.5) : 30 + -27 * y;
    if (
      (i.pos.y < ee + te && !(u && (i.esc || u.hit(i.pos.x, ee + te, i.pos.z, 8))) && ((i.pos.y = ee + te), (i.vy = Math.max(i.vy, 0))),
      CITY && this._keepOutOfBuildings(i, t),
      ROCKS && !u && rockCollide(i.pos),
      (Number.isFinite(i.pos.x) && Number.isFinite(i.pos.z)) || (i.pos.set(START.x, 0, START.z), i.vel.set(0, 0, 0), (i.heading = START.heading)),
      !Number.isFinite(i.pos.y) || i.pos.y > Math.min(CEIL, ee + 2200) + 150)
    ) {
      (console.warn(`[flock] out of the flyable band, put back`, { y: i.pos.y, vy: i.vy, ground: ee, ceil: Math.min(CEIL, ee + CEIL_AGL) }),
        (i.pos.y = Math.min(Math.min(CEIL, ee + CEIL_AGL) - 50, ee + 400)),
        (i.vy = 0),
        (i.vel.y = 0));
      for (let e of this.birds)
        e.kind === `flock` && (e.pos.set(i.pos.x + (e.pos.x - i.pos.x) * 0.1, i.pos.y, i.pos.z + (e.pos.z - i.pos.z) * 0.1), e.vel.copy(i.vel), this._resetTrail(e));
    }
    this._updateBirds(t, n);
  }
  // where the leader has been, every few metres; and how narrow it is there (0 open air, 1 a street or a bridge)
  _track(A, dt) {
    const T = (this._tk ||= []), l = T[0];
    if (!l || (l[0] - A.pos.x) ** 2 + (l[1] - A.pos.y) ** 2 + (l[2] - A.pos.z) ** 2 > 4) { if (l && (l[0] - A.pos.x) ** 2 + (l[2] - A.pos.z) ** 2 > 3600) T.length = 0; T.unshift([A.pos.x, A.pos.y, A.pos.z]); if (T.length > 90) T.pop(); }
    const low = Math.max(0, Math.min(1, (34 - (A.pos.y - groundAt(A.pos.x, A.pos.z))) / 16)), w = Math.max(A.narrow || 0, (A.draft && A.draft.D.low && !isWater(A.pos.x, A.pos.z)) ? low : 0);
    return (this._nk = damp(this._nk || 0, w, w > (this._nk || 0) ? 2.2 : 0.9, dt));
  }
  _stream(b, dt, A, K) {
    const T = this._tk, back = 3 + b.slot * 2.1 + 2 * b.j2, i = Math.min(T.length - 1, back / 2.05), i0 = Math.floor(i), f = i - i0, p = T[i0], q = T[Math.min(T.length - 1, i0 + 1)], h = T[Math.max(0, i0 - 2)]; if (!q) return;
    let tx = h[0] - q[0], tz = h[2] - q[2]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const s = (b.slot % 2 ? 1 : -1) * (1.2 + 1.6 * Math.abs(b.j1)), y = b.j3 * 1.1 + 0.3 * Math.sin(this.time * 0.6 + b.ph1);
    let x = p[0] + (q[0] - p[0]) * f, z = p[2] + (q[2] - p[2]) * f, yy = p[1] + (q[1] - p[1]) * f; if (freeAt(x - tz * s, z + tx * s, yy + y, 0.8)) { x -= tz * s; z += tx * s; yy += y; }
    let vx = (x - b.pos.x) * 1.7, vy = (yy - b.pos.y) * 1.7, vz = (z - b.pos.z) * 1.7; const c = Math.hypot(vx, vy, vz), m = c > 34 ? 34 / c : 1, k = 1 - Math.exp(-dt * 5 * K), v = Math.min(A.speed, l > 0.5 ? 40 : 0);
    b.vel.x += (vx * m + tx * v - b.vel.x) * k; b.vel.y += (vy * m + (h[1] - q[1]) / l * v - b.vel.y) * k; b.vel.z += (vz * m + tz * v - b.vel.z) * k; b.detour = null;
  }
  _slotOffset(e, t, n) {
    return (
      this._slotOffset0(e, t, n),
      this.alarm > 0 && n.multiplyScalar(1 - 0.3 * this.alarm),
      this.anchor && this.anchor.avoid > 0.01 && n.multiplyScalar(1 - 0.5 * Math.min(1, this.anchor.avoid)),
      CITY && this._dk && n.multiplyScalar(0.4),
      this.anchor && this.anchor.draft && !this.anchor.draft.D.open && n.multiplyScalar(0.55),
      n
    );
  }
  _slotOffset0(e, t, n) {
    if (e === 0) return n.set(0, 0, 0);
    Math.max(0.62, Math.min(1.1, 1.18 - t * 0.026));
    let r = Math.ceil(e / 2),
      i = e % 2 ? 1 : -1,
      a = this.birds.find((t) => t.kind === `flock` && t.slot === e),
      o = a ? a.j1 : 0,
      s = a ? a.j2 : 0,
      c = a ? a.j3 : 0,
      l = Math.max(0.6, Math.min(1.3, halfSpanOf(this.spec) / 8.8)),
      u = this.spec.formation || `loose`;
    if (u === `cloud`) {
      let e = (10 + Math.sqrt(t) * 5.5) * l;
      return n.set(o * e * 0.8, c * e * 0.3, e * 0.75 + 6 + s * e * 0.5);
    }
    if (u === `v`) {
      let a = this._fs ? this._fs.vMode : `V`,
        l = i;
      a === `L` ? (l = -1) : a === `R` ? (l = 1) : a === `J` && (l = e < t * 0.35 ? i : 1);
      let u = a === `V` ? r : e,
        d = 2 * halfSpanOf(this.spec),
        f = a === `V` ? 1 : 0.85;
      return n.set(l * u * 0.8 * d * f + o * 0.06 * d, -u * 0.6 + c * 1.2, u * 0.95 * d * f + s * 0.12 * d + Math.sin(this.time * 0.4 + e) * 0.08 * d);
    }
    if (this.spec.pairs && e % 2 == 0) {
      this._slotOffset0(e - 1, t, n);
      let r = n.x >= 0 ? 1 : -1;
      return n.set(n.x + r * 1.15 * 2 * halfSpanOf(this.spec), n.y + (a ? a.j3 : 0) * 0.5, n.z + 0.25 * halfSpanOf(this.spec));
    }
    let d = 2 * halfSpanOf(this.spec),
      f = this._gap() * d,
      p = this.spec.pairs ? Math.ceil(e / 2) : e,
      m = this.spec.pairs ? Math.ceil(t / 2) : t,
      h = f * 0.57,
      g = h * Math.sqrt(p),
      _ = p * 2.39996 + o * 0.35,
      v = h * Math.sqrt(Math.max(1, m)) + f * 0.8;
    return n.set(g * Math.sin(_) * 1.05 + o * 0.15 * f, c * 0.3 * f - Math.min(6, p * 0.15), v + g * Math.cos(_) * 0.9 + s * 0.15 * f);
  }
  _gap() {
    let e = {
        eagle: 4,
        albatross: 6,
        greyalbatross: 6,
        stork: 2.6,
        swallowkite: 3,
        amurfalcon: 2.4,
        peregrine: 4,
        sootyshearwater: 2.6,
        shorttailshearwater: 2.6,
        arctictern: 2.6,
        tropicbird: 5,
        wheatear: 5,
        swift: 2.4,
        beeeater: 2,
        pectoral: 2.2,
        greatsnipe: 4,
        quetzal: 4,
        macaw: 3.2,
        vulture: 4,
        peacock: 3.4,
        toucan: 3.4,
        magpie: 3.2,
        spirit: 3.4,
        starling: 1.35,
        quelea: 1.25,
        dunlin: 1.4,
        redknot: 1.4,
      },
      t = this.spec.formation || `loose`;
    return e[this.speciesName] || (t === `cloud` ? 1.35 : 2.5);
  }
  _flockState(e, t, n) {
    let r = this.birds.filter((e) => e.kind === `flock`),
      i = (this._fs ||= { waveT: 3, wave: null, breath: 0, kettleDir: 1, kettleAng: 0, inThermal: !1, vMode: `V`, vModeT: 30, swapT: 20 }),
      a = this.spec.formation || `loose`,
      o = this.time;
    if (((i.waveT -= e), i.waveT <= 0)) {
      let e = Math.cos(t.heading),
        n = Math.sin(t.heading);
      ((i.wave = {
        t0: o,
        axis: this.rng() < 0.5 ? [n, -e] : [e, n],
        kick: this.rng() < 0.5 ? [e, n] : [-e, -n],
        up: (this.rng() - 0.5) * 0.8,
        speed: 35 + this.rng() * 25,
        amp: a === `cloud` ? 14 + this.rng() * 10 : 6,
      }),
        (i.waveT = a === `cloud` ? 3 + this.rng() * 7 : 10 + this.rng() * 15));
    }
    i.breath = 0.75 + 0.35 * Math.sin(o * 0.21 + 1.3) + 0.15 * Math.sin(o * 0.53);
    let s = t.lift > 0.4 && a !== `cloud` && !!this.spec.soarer;
    if (
      (s && !i.inThermal && (i.kettleDir = this.rng() < 0.5 ? 1 : -1),
      (i.inThermal = s),
      (i.kettleAng += e * 0.35 * i.kettleDir),
      (i.vModeT -= e),
      i.vModeT <= 0 && ((i.vMode = [`V`, `V`, `L`, `R`, `J`][Math.floor(this.rng() * 5)]), (i.vModeT = 25 + this.rng() * 35)),
      (i.swapT -= e),
      i.swapT <= 0 && r.length > 3)
    ) {
      let e = r[1 + Math.floor(this.rng() * (r.length - 1))],
        t = r[1 + Math.floor(this.rng() * (r.length - 1))];
      if (e !== t) {
        let n = e.slot;
        ((e.slot = t.slot), (t.slot = n));
      }
      i.swapT = 12 + this.rng() * 25;
    }
    return ((i.F = r), i);
  }
  _behave(e, t, n, r) {
    let i = this.spec.formation || `loose`,
      a = this._fs;
    if (i === `v` && !a.inThermal) return !1;
    let o = a.F,
      s = this.time,
      c = i === `cloud`,
      l = 2 * halfSpanOf(this.spec),
      u = this._gap() * l,
      d = u * 0.95,
      f = (u * 0.6 * Math.sqrt(r) + u) * a.breath,
      p = Math.cos(n.heading),
      m = Math.sin(n.heading),
      h,
      g,
      _;
    if (a.inThermal) {
      let t = u * (1.3 + Math.abs(e.j1) * 2.8),
        r = a.kettleAng + e.ph1 * 6.283;
      ((h = n.pos.x + Math.cos(r) * t), (_ = n.pos.z + Math.sin(r) * t), (g = n.pos.y + e.j3 * 18));
    } else {
      let e = c ? f * 0.35 + u : f * 0.55 + u * 0.5 + 4;
      ((h = n.pos.x - m * e), (_ = n.pos.z + p * e), (g = n.pos.y - 2));
    }
    let v = h - e.pos.x,
      y = g - e.pos.y,
      b = _ - e.pos.z,
      x = Math.hypot(v, y, b);
    if (x > f * 3 + 60) return !1;
    let S = [];
    for (let t of o) {
      if (t === e) continue;
      let n = t.pos.distanceTo(e.pos);
      S.length < 7 ? (S.push([n, t]), S.sort((e, t) => e[0] - t[0])) : n < S[6][0] && ((S[6] = [n, t]), S.sort((e, t) => e[0] - t[0]));
    }
    let C = 0,
      w = 0,
      T = 0,
      E = 0,
      D = 0,
      O = 0,
      k = 0,
      A = 0,
      j = 0;
    for (let [t, n] of S) {
      if (t < d && t > 0.01) {
        let r = ((d - t) / d + (t < l ? (3 * (l - t)) / l : 0)) / t;
        ((C += (e.pos.x - n.pos.x) * r), (w += (e.pos.y - n.pos.y) * r), (T += (e.pos.z - n.pos.z) * r));
      }
      ((E += n.vel.x), (D += n.vel.y), (O += n.vel.z), (k += n.pos.x), (A += n.pos.y), (j += n.pos.z));
    }
    let M = S.length || 1;
    ((E = E / M - e.vel.x), (D = D / M - e.vel.y), (O = O / M - e.vel.z), (k = k / M - e.pos.x), (A = A / M - e.pos.y), (j = j / M - e.pos.z));
    let ee = (c ? 26 : 18) * Math.max(1, u / 14),
      te = c ? 1.3 : 0.6,
      ne = c ? 0.35 : 0.12,
      re = (a.inThermal ? 0.6 : 0.18) * (1 + (Math.max(0, x - f) / f) * 2.5),
      ie = c ? 5 : 3.5,
      ae = (Math.sin(s * 0.73 + e.ph1 * 5) + Math.sin(s * 0.31 + e.ph2 * 3)) * ie,
      oe = Math.sin(s * 0.51 + e.ph2 * 4) * ie * 0.4,
      se = (Math.sin(s * 0.67 + e.ph2 * 5) + Math.sin(s * 0.29 + e.ph1 * 3)) * ie,
      N = 0,
      P = 0,
      ce = 0;
    if (a.wave) {
      let t = a.wave,
        r = (e.pos.x - n.pos.x) * t.axis[0] + (e.pos.z - n.pos.z) * t.axis[1],
        i = (s - t.t0) * t.speed - f * 1.5,
        o = Math.exp(-((r - i) ** 2) / (2 * (d * 1.5) ** 2));
      ((N = t.kick[0] * t.amp * o), (ce = t.kick[1] * t.amp * o), (P = t.up * t.amp * o));
      let c = t.kick[0] * Math.cos(e.heading) + t.kick[1] * Math.sin(e.heading);
      e.flash = o * Math.sign(c);
    } else e.flash = 0;
    let le = this.birds[0],
      ue = 0,
      de = 0,
      fe = 0;
    if (le && le.lead) {
      let t = e.pos.x - le.pos.x,
        n = e.pos.y - le.pos.y,
        r = e.pos.z - le.pos.z,
        i = Math.hypot(t, n, r),
        a = u * 1.2 + l;
      if (i < a && i > 0.01) {
        let e = (((a - i) / a) * 12) / i;
        ((ue = t * e), (de = n * e * 0.5), (fe = r * e));
      }
      let o = t * m - r * p;
      if (o > -u * 0.5) {
        let e = Math.min(16, (o + u * 0.5) * 0.9);
        ((ue -= m * e), (fe += p * e));
      }
    }
    let pe = C * ee + E * te + k * ne + v * re + ae + N + ue,
      me = (w * ee + D * te + A * ne) * 0.5 + y * re * 1.2 + oe + P + de,
      he = T * ee + O * te + j * ne + b * re + se + ce + fe,
      ge = c ? 26 : 20,
      _e = Math.hypot(pe, me, he);
    _e > ge && ((pe *= ge / _e), (me *= ge / _e), (he *= ge / _e));
    let ve = c ? 3.2 : 1.8;
    return (
      (e.vel.x = damp(e.vel.x, n.vel.x + pe, ve, t)),
      (e.vel.y = damp(e.vel.y, n.vel.y + me, ve, t)),
      (e.vel.z = damp(e.vel.z, n.vel.z + he, ve, t)),
      (e.catchUp = Math.max(0, x - f) * 0.8 + _e * 0.6),
      !0
    );
  }
  _mill(t, n, r, i, a) {
    let o = 2 * halfSpanOf(this.spec),
      s = this._gap() * o,
      c = Math.max(22, s * 2.2 + Math.sqrt(i) * s * 0.6);
    (t.mAng !== void 0 && t.mOn) || ((t.mAng = Math.atan2(t.pos.z - r.pos.z, t.pos.x - r.pos.x)), (t.mOn = !0));
    let l = c * (0.75 + 0.5 * Math.abs(t.j1)),
      u = Math.max(14, 0.62 * e.cruise);
    t.mAng += ((a.millDir * u) / l) * n;
    let d = r.pos.y + 4 + t.j3 * Math.min(10, s),
      f = r.pos.x + Math.cos(t.mAng) * l,
      p = r.pos.z + Math.sin(t.mAng) * l;
    for (let e = 0; e < 4 && solidAt(f, p) + 6 > d; e++) ((l *= 0.65), (f = r.pos.x + Math.cos(t.mAng) * l), (p = r.pos.z + Math.sin(t.mAng) * l));
    let m = -Math.sin(t.mAng) * a.millDir,
      h = Math.cos(t.mAng) * a.millDir,
      g = m * u + (f - t.pos.x) * 1.4,
      _ = (d - t.pos.y) * 1.2,
      v = h * u + (p - t.pos.z) * 1.4,
      y = Math.hypot(g, _, v),
      b = u * 1.8;
    y > b && ((g *= b / y), (_ *= b / y), (v *= b / y));
    let x = a.mill,
      S = 2.5;
    ((t.vel.x = damp(t.vel.x, t.vel.x * (1 - x) + g * x, S, n)),
      (t.vel.y = damp(t.vel.y, t.vel.y * (1 - x) + _ * x, S, n)),
      (t.vel.z = damp(t.vel.z, t.vel.z * (1 - x) + v * x, S, n)),
      x < 0.1 && (t.mOn = !1));
  }
  _updateBirds(e, t) {
    let n = this.anchor,
      r = this.time,
      i = Math.cos(n.heading),
      a = Math.sin(n.heading),
      o = new THREE.Vector3(),
      s = new THREE.Vector3(),
      c = new THREE.Vector3(),
      l = this.flockCount;
    this._flockState(e, n, l);
    let u = this._fs,
      d = !1, sw = 1,
      K = CITY ? this._track(n, e) : 0;
    ((u.mill = damp(u.mill || 0, +!!d, d ? 4 : 1.2, e)),
      d && !u.milling && ((u.milling = !0), (u.millDir = this.rng() < 0.5 ? 1 : -1)),
      !d && u.mill < 0.05 && (u.milling = !1));
    for (let t of this.birds) {
      if (t.kind === `flock` && t.slot > 0 && this._behave(t, e, n, l)) (n.lift, n.lane);
      else if (t.kind === `flock`) {
        (this._slotOffset(t.slot, l, o),
          s.set(n.pos.x + o.x * i - o.z * a, n.pos.y + o.y, n.pos.z + o.x * a + o.z * i),
          (sw = CITY ? (t.slot ? 0.5 : 0.12) * (1 - 0.8 * K) : 1),      // (small birds near houses sway less)
          (s.x += Math.sin(r * 0.7 + t.ph1) * 3.5 * sw),
          (s.y += Math.sin(r * 0.55 + t.ph2) * 3 * sw),
          (s.z += Math.sin(r * 0.43 + t.ph2) * 3 * sw),
          c.subVectors(s, t.pos));
        let u = c.length();
        c.multiplyScalar(0.9);
        let d = 45 + Math.min(115, Math.max(0, u - 40) * 0.5);
        (c.length() > d && c.setLength(d), c.add(n.vel));
        let f = t.slot === 0 ? 8 : t.lagRate;
        ((t.vel.x = damp(t.vel.x, c.x, f, e)), (t.vel.y = damp(t.vel.y, c.y, f, e)), (t.vel.z = damp(t.vel.z, c.z, f, e)), (t.catchUp = u), n.lift, n.lane);
      }
      if (K > 0.01 && t.kind === `flock` && t.slot > 0) this._stream(t, e, n, K);
      if ((t.kind === `flock` && t.slot > 0 && u.mill > 0.02 && this._mill(t, e, n, l, u), t.detour)) {
        let n = t.detour;
        if (((n.t -= e), n.t <= 0)) t.detour = null;
        else if (t.kind === `flock` && t.slot > 0) {
          let e = Math.max(Math.hypot(t.vel.x, t.vel.z), 14),
            r = Math.min(1, n.t);
          ((t.vel.x = t.vel.x * (1 - r) + n.x * e * r), (t.vel.z = t.vel.z * (1 - r) + n.z * e * r), (t.vel.y = Math.max(t.vel.y, 2 * r)));
        }
      }
      if (t.kind !== `flock`) {
        if (t.kind === `lone`) {
          t.ang += e * 0.28;
          let i = t.spot,
            a = t.pos.x - n.pos.x,
            o = t.pos.z - n.pos.z,
            l = t.pos.y - n.pos.y,
            u = loneY(i) + Math.sin(r * 0.3 + t.ph1) * (i.r ? 1 : 8);
          (s.set(i.x + Math.cos(t.ang) * t.rad, u, i.z + Math.sin(t.ang) * t.rad),
            c.subVectors(s, t.pos).multiplyScalar(1.5),
            (t.vel.x = damp(t.vel.x, c.x, 2, e)),
            (t.vel.y = damp(t.vel.y, c.y, 2, e)),
            (t.vel.z = damp(t.vel.z, c.z, 2, e)));
          let d = 170 + 0.3 * Math.min(600, Math.abs(l)),
            f = a * a + o * o < d * d,
            p = this.camera;
          if (!f && p) {
            let e = p.position.x,
              r = p.position.y,
              i = p.position.z,
              s = n.pos.x - e,
              c = n.pos.y - r,
              l = n.pos.z - i,
              u = t.pos.x - e,
              d = t.pos.y - r,
              m = t.pos.z - i,
              h = Math.hypot(s, c, l),
              g = Math.hypot(u, d, m);
            f = (s * u + c * d + l * m) / (h * g || 1) > Math.cos(Math.atan2(90, h)) && g < 2e3 && Math.hypot(a, o) < 500;
          }
          (f &&
            ((t.kind = `flock`), (t.slot = this.flockCount++), (t.burst = 1.6), this.gathered++, this._resetTrail(t), this.onRecruit && this.onRecruit(this.gathered)),
            (t.catchUp = 0));
        } else if (t.kind === `hunter` || t.kind === `caught` || t.kind === `scatter`) ((t.catchUp = 0), t.kind === `hunter` && t.soar);
        else {
          let n = t.th;
          ((t.ang += e * 0.32),
            (t.climb = (t.climb + e * 7) % Math.max(300, (n.top || 380) - 380)),
            (CITY && t.home === undefined && Math.random() < 0.03 && kiteHome(t, this.birds.filter((b) => b.kind === `raptor`).indexOf(t))),
            t.home ? ((t.ang += e * (t.home.w - 0.32)), s.set(t.home.x + Math.cos(t.ang) * t.home.r, t.home.y + 9 * Math.sin(t.ang * 0.37 + t.home.p), t.home.z + Math.sin(t.ang) * t.home.r), (s.y = Math.max(s.y, solidFor(s.x, s.z, s.y) + 9))) :
            s.set(n.x + Math.cos(t.ang) * t.rad, groundAt(n.x, n.z) + 320 + t.climb, n.z + Math.sin(t.ang) * t.rad),
            c.subVectors(s, t.pos).multiplyScalar(1.2),
            (t.vel.x = damp(t.vel.x, c.x, 2, e)),
            (t.vel.y = damp(t.vel.y, c.y, 2, e)),
            (t.vel.z = damp(t.vel.z, c.z, 2, e)),
            (t.catchUp = 0));
        }
      }
      if (CITY && t.kind === `flock` && t.slot === 0) {      // your own bird goes just where the way was found free
        t.pos.addScaledVector(t.vel, e);
        const q = 0.35 + 2.2 * (1 - K), a = t.pos.x - n.pos.x, o = t.pos.y - n.pos.y, l = t.pos.z - n.pos.z, c = Math.hypot(a, o, l);
        if (c > q && c < 200) { const z = 1 - (1 - q / c) * (1 - Math.exp(-8 * e)); t.pos.set(n.pos.x + a * z, n.pos.y + o * z, n.pos.z + l * z); }
      } else if (CITY) {
        let r = t.pos.x,
          i = t.pos.z,
          a = t.pos.y;
        t.pos.addScaledVector(t.vel, e);
        let o = underAt(r, i);
        a < o - 1 && t.pos.y > o - 1.2 && ((t.pos.y = o - 1.2), (t.vel.y = Math.min(0, t.vel.y)));
        let s = (e, n) => solidFor(e, n, t.pos.y) + (underAt(e, n) > t.pos.y || buildingH(e, n) < 0.5 ? 0.9 : 2) < t.pos.y;
        if (!s(t.pos.x, t.pos.z)) {
          if (s(r, i)) {
            let e = Math.max(Math.hypot(t.vel.x, t.vel.z), 14),
              a,
              o;
            if (s(t.pos.x, i)) ((t.pos.z = i), (a = Math.sign(t.vel.x) || 1), (o = 0));
            else if (s(r, t.pos.z)) ((t.pos.x = r), (a = 0), (o = Math.sign(t.vel.z) || 1));
            else {
              ((t.pos.x = r), (t.pos.z = i));
              let e = n.pos.x - r,
                s = n.pos.z - i,
                c = t.vel.x,
                l = t.vel.z,
                u = c * s - l * e > 0 ? 1 : -1,
                d = Math.hypot(c, l) || 1;
              ((a = (-l / d) * u), (o = (c / d) * u));
            }
            ((t.vel.x = a * e), (t.vel.z = o * e), (t.vel.y = Math.max(t.vel.y, 3)), (t.detour = { x: a, z: o, t: 1.2 }));
          } else {
            let n = solidAt(t.pos.x, t.pos.z) + 2.5;
            ((t.pos.y += Math.min(n - t.pos.y, 6 * e)), (t.vel.y = Math.max(t.vel.y, 2)));
          }
        }
        CITY && shipPush(t.pos, 1.3) && (t.vel.y = Math.max(t.vel.y, 2.5));
      } else
        this.solids && t.kind !== `hunter` && t.kind !== `caught` && (t.kind === `flock` || t.pos.distanceToSquared(n.pos) < 14e5)
          ? ((t.held = t.held > 0 ? t.held - e : 0), this.solids.move(t.pos, t.vel, e, t.lead ? 7 : 5.5) === 2 && (t.vel.y += 12))
          : t.pos.addScaledVector(t.vel, e);
      if (n.low > 0 && t.kind === `flock`) {
        let e = groundAt(t.pos.x, t.pos.z) + 1.4 + (t.lead ? 0 : (t.phase || 0) * 0.25);
        t.pos.y < e && ((t.pos.y = e), t.vel.y < 0 && (t.vel.y = 0));
      }
    }
    let f = this.birds.filter((e) => e.kind === `flock`);
    for (let t = 0; t < f.length; t++)
      for (let n = t + 1; n < f.length; n++) {
        let r = f[t].pos,
          i = f[n].pos,
          a = r.x - i.x,
          o = r.y - i.y,
          s = r.z - i.z,
          c = a * a + o * o + s * s;
        if (c < 64 && c > 0.01) {
          let t = Math.sqrt(c),
            n = ((8 - t) * 0.5 * e * 4) / t,
            l = this.solids;
          ((l && l.hit(r.x + a * n, r.y + o * n, r.z + s * n, 4)) || ((r.x += a * n), (r.y += o * n), (r.z += s * n)),
            (l && l.hit(i.x - a * n, i.y - o * n, i.z - s * n, 4)) || ((i.x -= a * n), (i.y -= o * n), (i.z -= s * n)));
        }
      }
    this.fr2 = (this.fr2 | 0) + 1; for (let t of this.birds) if (t.kind === `flock`) { if (CITY && !(t.slot === 0 && n.draft)) if (t.slot === 0 || (t.slot + this.fr2) % 2 === 0) this._clear(t, t.slot === 0 ? e : e * 2, halfSpanOf(this._specOf(t)) * t.scale + 0.9, 9); if (t.slot !== 0) this._beforeEye(t, e, n); }
    let p = this.spec.soarer ? n.lift : 0;
    for (let t of this.birds) this._wings(t, e, t.kind === `flock` ? p : t.kind === `raptor` ? 1 : (t.kind === `hunter` && t.soar) || 0, t.kind === `flock` ? n.lane : 0);
  }
  _wings(e, t, n, r) {
    let i = this.rng,
      a = this.time;
    if (e.kind === `caught`) {
      ((e.heading = Math.atan2(e.vel.x, -e.vel.z)),
        (e.bank = damp(e.bank, 0.4, 2, t)),
        (e.pitch = damp(e.pitch, -0.3, 2, t)),
        (e.amp = 0),
        (e.flapping = !1),
        (e.wing = [-0.45, 0.3, 0.25, 0]),
        (e.wing2 = [0.55, 0.5, 0.2, 0.45]),
        (e.wing3 = [0, 0, -0.3, 0]),
        (e.wing4 = [0, 0, 0, 0]));
      return;
    }
    let o = Math.hypot(e.vel.x, e.vel.z),
      s = o > 0.5 ? Math.atan2(e.vel.x, -e.vel.z) : e.heading;
    this.solids && e.kind === `flock` && (s = e.heading + Math.max(-3.4 * t, Math.min(3.4 * t, angDiff(s, e.heading))));
    let c = angDiff(s, e.heading) / Math.max(t, 0.001);
    e.heading = s;
    let l = this._specOf(e),
      u = 1 - Math.min(1, e.amp / Math.max(0.05, l.flight.amp)),
      d = l.dynSoar ? 0.85 * u * Math.sin(this.time * 0.8 + e.ph1 * 0.3) : 0,
      f = (l.flashRoll || 0) * (e.flash || 0) * 1.1;
    e.bank = damp(e.bank, Math.max(-1.1, Math.min(1.1, c * 0.9 + d + f)), 5, t);
    let p = Math.atan2(e.vel.y, Math.max(o, 1)),
      m = Math.sign(p) * Math.min(0.6, Math.max(0, Math.abs(p) - 0.14) * 1.15);
    ((e.pitch = damp(e.pitch, m, 2.5, t)), (e.flapTimer -= t));
    let h = this._specOf(e).flight,
      g = this.anchor,
      _ = e.kind === `flock` && g && (g.draft || (g.draftCool || 0) > 3);
    _
      ? (e.dGlide || ((e.dGlide = !0), (e.flapping = !1), (e.flapTimer = 4 + i() * 10)),
        !e.flapping && e.flapTimer <= 0 && ((e.flapping = !0), (e.flapLeft = (2 + i()) / Math.max(0.5, e.freq))),
        e.flapping && ((e.flapLeft -= t), e.flapLeft <= 0 && ((e.flapping = !1), (e.flapTimer = 10 + i() * 5))))
      : (e.dGlide && ((e.dGlide = !1), (e.flapTimer = Math.min(e.flapTimer, 1 + i() * 2))),
        !e.flapping && e.flapTimer <= 0 && ((e.flapping = !0), (e.flapLeft = h.flap[0] + i() * (h.flap[1] - h.flap[0]))),
        e.flapping && ((e.flapLeft -= t), e.flapLeft <= 0 && ((e.flapping = !1), (e.flapTimer = h.glide[0] + i() * (h.glide[1] - h.glide[0])))));
    let v = this.spec.formation || `loose`,
      y = this.birds[0];
    if (e.kind === `flock` && e.slot > 0 && y && y !== e && v !== `cloud` && !_) {
      let n = Math.ceil(e.slot / 2),
        r = n * (v === `v` ? 0.14 : 0.3);
      a - y.flapSince > r && (e.flapping = y.flapping);
      let i = v === `v` ? 2.5 : 0.8,
        o = y.phase - n * (v === `v` ? 0.9 : 1.7);
      e.phase += Math.atan2(Math.sin(o - e.phase), Math.cos(o - e.phase)) * Math.min(1, i * t);
    }
    (e.flapping !== e._wasFlapping && ((e.flapSince = a), (e._wasFlapping = e.flapping)), (e.burst = Math.max(0, e.burst - t)));
    let b = e.vel.y < -5,
      x = e.vel.y > 1.8 && n < 0.3,
      S = e.catchUp > 24,
      C = e.kind === `flock` && this.anchor.boosting,
      w = e.flapping || x || S || C || e.burst > 0 ? 1 : 0;
    (n > 0.4 && e.burst <= 0 && (w *= 0.25), b && (w = 0), _ && (w = +!!e.flapping), e.kind === `raptor` && (w = e.flapping && i() < 0.002 ? 1 : 0));
    let T = Math.floor(e.phase / 6.2832 + 0.25);
    T !== e.beatN && ((e.beatN = T), (e.beatK = 0.84 + 0.32 * i()), (e.beatF = 0.93 + 0.14 * i()));
    let E = (a - (e.flapSince || 0)) * e.freq,
      D = e.flapping && w >= 1 && !x && !S && !C && e.burst <= 0 ? e.flapLeft * e.freq : 9,
      O = w * h.amp * (e.burst > 0 || C ? 1.25 : 1) * (e.beatK || 1) * (1 + 0.18 * Math.exp(-E * 0.8)) * (0.45 + 0.55 * Math.min(1, D / 1.6));
    e.amp = damp(e.amp, O, 4, t);
    let k = e.freq * (1 + 0.05 * Math.sin(a * 0.63 + e.ph1) + 0.03 * Math.sin(a * 1.71 + e.ph2)) * (e.beatF || 1) * (e.burst > 0 || C ? 1.45 : 1) * (n > 0.4 ? 0.7 : 1);
    e.amp > 0.02 && (e.phase += t * k * 6.2832);
    let A = this._specOf(e),
      j = this._meshOf(e).style,
      M = e.phase / 6.2832,
      ee = e.amp,
      te = Math.min(1.3, ee / Math.max(0.05, h.amp)),
      ne = stroke(M, j.down),
      re = stroke(M - j.lag * 0.8, j.down),
      ie = stroke(M - j.lag * 1.9, j.down),
      ae = upBell(M, j.down) * te,
      oe = downBell(M, j.down) * te,
      se = b ? 0.8 : n > 0.4 ? -0.6 : 0;
    (j.bound && !e.flapping && !x && !S && !C && e.burst <= 0 && !b && (se = 1.15 * j.bound),
      _ && !e.flapping && (se = e.vel.y > 3 ? -0.7 : e.vel.y < -5 ? 0.45 : 0.3),
      (e.pose = damp(e.pose, se, _ ? 3 : 6, t)));
    let N = Math.max(0, e.pose),
      P = Math.max(0, -e.pose),
      ce = Math.max(0, 1 - te),
      le = (0.05 + 0.035 * Math.sin(a * 0.9 + e.ph1)) * (n > 0.4 ? 0.6 : 1) * ce,
      ue = e.wing,
      de = e.wing2,
      fe = Math.sin(a * 2.9 + e.ph1 * 3.1) * Math.sin(a * 0.83 + e.ph2),
      pe = Math.sin(a * 4.3 + e.ph2 * 2.3) * Math.sin(a * 1.07 + e.ph1);
    ((ue[0] = (j.dihedral + P * 0.08) * ce + le + 0.022 * fe * ce + ee * 0.78 * (0.12 + ne) - N * 0.12),
      (ue[1] = ee * (0.92 * (0.12 + re) - 0.78 * (0.12 + ne)) + ae * j.fold * 0.25),
      (ue[2] =
        j.hand * ce +
        ee * (1.05 * (0.12 + ie) - 0.92 * (0.12 + re)) -
        ae * j.fold * 0.48 +
        0.035 * pe * ce +
        P * 0.05 +
        (_ ? 0.06 : 0.12) * r * Math.sin(a * 13 + e.ph2) +
        0.04 * Math.sin(a * 2.3 + e.ph1) -
        N * 0.1),
      (ue[3] = e.bank / 0.6 + 0.16 * pe * (0.4 + 0.6 * ce)),
      (de[0] = ae * j.fold * 0.68 + 0.02 * fe * ce + N * 0.55 + j.sweep * 0.3 * ce - P * 0.03),
      (de[1] = ae * j.fold * 1.25 + 0.05 * pe * ce + N * 1.05 + j.sweep * ce - P * 0.1),
      (de[2] = j.twist * (1.15 * oe - 1.6 * ae) + 0.03 * fe * ce),
      (de[3] = -0.1 * oe - N * 0.05),
      (e.heave = -0.055 * halfSpanOf(A) * e.scale * ee * stroke(M - 0.15, j.down)),
      (e.flapPitch = 0.04 * ee * stroke(M - 0.3, j.down)));
    let me = Math.min(1, Math.abs(e.bank) / 0.6),
      he = e.wing3,
      ge = e.wing4,
      _e = Math.max(-0.35, Math.min(1.2, 0.9 * P + 0.55 * me + (x ? 0.45 : 0) + (S || C ? -0.25 : 0) - 0.4 * N + 0.1 * ce + 0.06 * Math.sin(a * 0.7 + e.ph1)));
    ((he[0] = damp(he[0], _e, 3, t)),
      (he[1] = damp(he[1], -0.45 * e.bank, 4, t)),
      (he[2] = 0.06 * ee * stroke(M - 0.35, j.down) - 0.12 * P + 0.08 * N + 0.03 * Math.sin(a * 1.3 + e.ph2)),
      (he[3] = -e.flapPitch - 0.5 * e.pitch),
      (ge[0] = (-(e.heave || 0) / Math.max(0.1, e.scale)) * 0.85),
      (ge[1] = (A.wing.tipsU && A.wing.tipsU.length > 1 ? 1 : 0.25) * Math.max(-0.1, Math.min(0.6, 0.3 * ce + 0.45 * P + 0.25 * me - 0.6 * N - 0.35 * ae))),
      (ge[2] = 0.42 * ee * oe - 0.2 * ee * ae + 0.05 * ce * (1 + 0.6 * fe)));
    let ve = Math.hypot(e.vel.x, e.vel.y, e.vel.z) / 42;
    ge[3] = damp(
      ge[3],
      Math.min(1.6, 0.16 + 0.55 * Math.max(0, ve - 0.9) + 0.75 * N + (b ? 0.35 : 0) + (C ? 0.35 : 0) + 0.5 * Math.min(1, r) + 0.12 * Math.abs(fe)),
      3,
      t,
    );
  }
  sync(e) {
    let t = new THREE.Matrix4(),
      n = new THREE.Quaternion(),
      r = new THREE.Euler(0, 0, 0, `YXZ`),
      i = new THREE.Vector3(),
      a = new THREE.Vector3(),
      o = new THREE.Vector3(),
      s = this.time,
      c = 0,
      l = 0,
      u = 0,
      d = 0,
      f = 0;
    for (let p of this.birds) {
      if (CITY && p.kind === `lone`) { const q = this.camera ? this.camera.position : this.anchor.pos, w = Math.hypot(p.pos.x - q.x, p.pos.z - q.z); if (w > 900 || (w > 90 && outOfSight(p.pos.x, p.pos.y - 3, p.pos.z, 3, 6))) continue; }      // (nobody sees those behind the houses; their marks show anyway)
      (r.set(p.pitch + (p.flapPitch || 0), -p.heading, -p.bank),
        n.setFromEuler(r),
        (p._q ||= new THREE.Quaternion()).copy(n),
        i.setScalar(p.lead && this.hideLead ? 1e-4 : p.scale),
        o.copy(p.pos),
        (o.y += p.heave || 0),
        CITY && !p.lead && this._offLens(o, p),
        t.compose(o, n, i));
      let m = this._meshOf(p),
        h = p.kind === `raptor` ? d++ : p.kind === `hunter` ? f++ : u++;
      if (
        (m.mesh.setMatrixAt(h, t),
        m.aWing.setXYZW(h, p.wing[0], p.wing[1], p.wing[2], p.wing[3]),
        m.aWing2.setXYZW(h, p.wing2[0], p.wing2[1], p.wing2[2], p.wing2[3]),
        m.aWing3.setXYZW(h, p.wing3[0], p.wing3[1], p.wing3[2], p.wing3[3]),
        m.aWing4.setXYZW(h, p.wing4[0], p.wing4[1], p.wing4[2], p.wing4[3]),
        m.model && m.model.frames)
      ) {
        let e = m.model,
          t = e.dummy.morphTargetInfluences,
          n = e.frames;
        t.fill(0);
        let r = Math.max(0, Math.min(1, p.amp / Math.max(0.05, m.spec.flight.amp))),
          i = ((((p.phase / 6.2832) % 1) + 1) % 1) * n,
          a = Math.floor(i) % n,
          o = (a + 1) % n,
          s = i - Math.floor(i);
        ((t[e.glide] += 1 - r), (t[a] += r * (1 - s)), (t[o] += r * s), e.mesh.setMorphAt(h, e.dummy));
      }
      let g = smooth(430, 560, height(p.pos.x, p.pos.z)),
        _ = +!!isWater(p.pos.x, p.pos.z);
      p.lead
        ? m.aTint.setXY(h, 1, 0.5)
        : p.kind === `raptor` || p.kind === `hunter`
          ? m.aTint.setXY(h, 1, 0.2)
          : p.kind === `lone`
            ? m.aTint.setXY(h, 1, 0.5 + 0.4 * Math.sin(s * 3 + p.ph1))
            : m.aTint.setXY(h, 1 - 0.15 * g, (1 - g) * (1 - _ * 0.5) * 0.6);
      let v = groundAt(p.pos.x, p.pos.z),
        y = p.pos.x - (e.x * (p.pos.y - v)) / e.y,
        b = p.pos.z - (e.z * (p.pos.y - v)) / e.y,
        x = height(y, b);
      ((y = p.pos.x - (e.x * (p.pos.y - x)) / e.y), (b = p.pos.z - (e.z * (p.pos.y - x)) / e.y));
      let S = height(y, b),
        C = p.pos.y - S,
        w = (height(y + 6, b) - height(y - 6, b)) / 12,
        T = (height(y, b + 6) - height(y, b - 6)) / 12,
        E = Math.hypot(w, 1, T),
        D = -w / E,
        O = 1 / E,
        k = -T / E;
      if (
        (m.aGround.setXYZW(h, D, O, k, D * y + O * S + k * b),
        m.aShadowA.setX(h, isWater(y, b) || e.y < 0.05 ? 0 : 0.3 * (1 - smooth(120, 620, C)) * smooth(0.05, 0.2, e.y)),
        p.trail && l < MAX_TRAIL_BIRDS * 2 - 1)
      ) {
        let e = p.trail;
        if (e.needSample) {
          ((e.head = (e.head + 1) % TRAIL_PTS), (e.n = Math.min(TRAIL_PTS, e.n + 1)));
          for (let [t, i] of [
            [e.L, -1],
            [e.R, 1],
          ])
            (wingTipLocal(this.spec, p, i, a, s),
              a.multiplyScalar(p.scale).applyQuaternion(n.setFromEuler(r)).add(p.pos),
              (t[e.head * 3] = a.x),
              (t[e.head * 3 + 1] = a.y),
              (t[e.head * 3 + 2] = a.z));
          e.needSample = !1;
        }
        for (let [t, i] of [
          [e.L, -1],
          [e.R, 1],
        ])
          (wingTipLocal(this.spec, p, i, a, s),
            a.multiplyScalar(p.scale).applyQuaternion(n.setFromEuler(r)).add(p.pos),
            (t[e.head * 3] = a.x),
            (t[e.head * 3 + 1] = a.y),
            (t[e.head * 3 + 2] = a.z));
        let t = Math.hypot(p.vel.x - this.anchor.vel.x, p.vel.y - this.anchor.vel.y, p.vel.z - this.anchor.vel.z),
          i = Math.min(1, (e.n - 1) / 4) * (1 - smooth(14, 30, t));
        for (let t of [e.L, e.R]) {
          for (let n = 0; n < 17; n++) {
            let r = (l * 17 + n) * 2,
              a = (e.head - n + TRAIL_PTS) % TRAIL_PTS,
              o = (e.head - n - 1 + TRAIL_PTS) % TRAIL_PTS,
              s = n + 1 < e.n;
            for (let e = 0; e < 3; e++) ((this.trailPos[r * 3 + e] = t[a * 3 + e]), (this.trailPos[r * 3 + 3 + e] = t[o * 3 + e]));
            let c = Math.hypot(t[a * 3] - t[o * 3], t[a * 3 + 1] - t[o * 3 + 1], t[a * 3 + 2] - t[o * 3 + 2]),
              u = s && c < 9 ? (p.lead ? 0.32 : 0.14) * i * (this.spec.spirit ? 2.6 : 1) : 0;
            ((this.trailWarm[r] = this.trailWarm[r + 1] = +!!p.lead), (this.trailAlpha[r] = u * (1 - n / 17)), (this.trailAlpha[r + 1] = u * (1 - (n + 1) / 17)));
          }
          l++;
        }
      }
      c++;
    }
    for (let e = l * 17 * 2; e < this.trailAlpha.length; e++) this.trailAlpha[e] = 0;
    ((this.P.mesh.count = Math.min(u, MAX_BIRDS)), (this.R.mesh.count = Math.min(d, MAX_BIRDS)), this.H && (this.H.mesh.count = Math.min(f, 8)));
    for (let e of [this.P, this.R, this.H])
      e && e.model && ((e.model.mesh.count = e.mesh.count), e.model.mesh.morphTexture && (e.model.mesh.morphTexture.needsUpdate = !0));
    this.birdLights && this.birdLights.update(this.uniforms, this.bounce, this.anchor || (this.birds && this.birds[0] && this.birds[0].pos));
    for (let e of [this.P, this.R, this.H])
      e &&
        ((e.shadow.count = e.mesh.count),
        (e.mesh.instanceMatrix.needsUpdate = !0),
        (e.aWing.needsUpdate = !0),
        (e.aWing2.needsUpdate = !0),
        (e.aWing3.needsUpdate = !0),
        (e.aWing4.needsUpdate = !0),
        (e.aTint.needsUpdate = !0),
        (e.aGround.needsUpdate = !0),
        (e.aShadowA.needsUpdate = !0));
    ((this.trails.geometry.attributes.position.needsUpdate = !0),
      (this.trails.geometry.attributes.aAlpha.needsUpdate = !0),
      (this.trails.geometry.attributes.aWarm.needsUpdate = !0));
  }
  tickTrails(e) {
    if (((this._trailAcc = (this._trailAcc || 0) + e), this._trailAcc >= TRAIL_DT)) {
      this._trailAcc %= TRAIL_DT;
      for (let e of this.birds) e.trail && (e.trail.needSample = !0);
    }
  }
};
