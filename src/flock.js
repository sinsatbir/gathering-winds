import * as THREE from 'three';
import {
  windAt, thermalLift, flightFloor, groundAt, height, headingOf,
  LONE_SPOTS, THERMALS, isWater, START, boundsPush, CEIL, CITY, solidAt, buildingH, DRAFTS, draftAt, solidFor, underAt, ROCKS, rockCollide, CHAPTER } from './world.js';
import { smooth, makeRng } from './noise.js';
import { SPECIES, KITE, DEFAULT_SPECIES, buildBirdGeometry, makeBirdMaterial, makeBirdShadowMaterial, halfSpanOf, wingPoseJS, wingStyleOf } from './birds.js';
import { spiritGeometry, spiritMaterial, threadAt } from './spirit.js';
import { BIRD_MODELS, birdModelGeometry, makeBirdLights, makeBirdModelMaterial, makeRiggedModelMaterial } from './bird-models.js';

// one slot per bird in the chapter: the lead, every lone bird and three raptors per thermal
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
export const FLOOR_AGL = CITY ? 24 : 55, CEIL_AGL = 2200;   // high enough to climb through the clouds and out above them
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

export class Flock {
  constructor(scene, uniforms, species = DEFAULT_SPECIES, rngSeed = 3) {
    this.scene = scene;
    this.uniforms = uniforms;
    this.rngSeed = rngSeed;
    this.speciesName = SPECIES[species] ? species : DEFAULT_SPECIES;
    this.spec = SPECIES[this.speciesName];
    this._buildMeshes();
    this.reset();
  }

  // one instanced mesh per species: the player's (flock + lone birds) and the kites
  _makeBirdMesh(spec, onReady) {
    const ready = () => { if (onReady) { const f = onReady; onReady = null; f(); } };
    const geo = spec.spirit ? spiritGeometry(halfSpanOf(spec)) : buildBirdGeometry(spec);
    const aWing = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BIRDS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const aWing2 = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BIRDS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const aTint = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BIRDS * 2), 2).setUsage(THREE.DynamicDrawUsage);
    const aGround = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BIRDS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const aShadowA = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BIRDS), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aWing', aWing);
    geo.setAttribute('aWing2', aWing2);
    // tail (fan, twist, raise) + head pitch, and head lift + primaries (spread, bend)
    const aWing3 = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BIRDS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const aWing4 = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BIRDS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aTint', aTint);
    geo.setAttribute('aGround', aGround);
    geo.setAttribute('aShadowA', aShadowA);
    const mesh = new THREE.InstancedMesh(geo, spec.spirit ? spiritMaterial(this.uniforms) : makeBirdMaterial(this.uniforms, spec), MAX_BIRDS);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = spec.spirit ? 5 : 3;
    mesh.count = 0; mesh.userData.still = true;      // (movers.js hears about birds from the flock itself)
    this.scene.add(mesh);
    // its shadow: same geometry and per-bird matrices, drawn flattened on the ground
    const shadow = new THREE.InstancedMesh(geo, spec.spirit ? new THREE.MeshBasicMaterial({ visible: false }) : makeBirdShadowMaterial(this.uniforms, spec), MAX_BIRDS);   // a light casts none
    shadow.instanceMatrix = mesh.instanceMatrix;
    shadow.frustumCulled = false;
    shadow.renderOrder = 2;
    shadow.count = 0; shadow.userData.still = true;
    this.scene.add(shadow);
    const M = { mesh, shadow, aWing, aWing2, aWing3, aWing4, aTint, aGround, aShadowA, spec, style: wingStyleOf(spec) };
    // a real 3D model for this species, if there is one: it takes over from the procedural
    // bird once loaded (sharing its per-bird matrices; the procedural one keeps the shadow)
    const key = spec.model || Object.keys(SPECIES).find((k) => SPECIES[k] === spec);
    if (key && BIRD_MODELS[key]) {
      if (!this.birdLights) this.birdLights = makeBirdLights(this.scene);
      // until the textured model is ready the birds stay hidden (rather than showing a plain
      // stand-in for a moment); if it can't load at all, the procedural bird is shown after a while
      mesh.visible = false; shadow.visible = false; M.waiting = true;
      const fallback = setTimeout(() => { if (M.waiting && !M.disposed) { M.waiting = false; mesh.visible = shadow.visible = !M.retired; ready(); } }, 8000);
      birdModelGeometry(key, halfSpanOf(spec)).then((res) => {
        clearTimeout(fallback);
        if (M.disposed) return;
        M.waiting = false; shadow.visible = !M.retired; ready();
        if (M.disposed) return;
        if (!res) { mesh.visible = !M.retired; return; }
        if (res.rig) { spec.rigTip = res.tipZ; res.geometry.setAttribute('aWing', aWing); res.geometry.setAttribute('aWing2', aWing2); res.geometry.setAttribute('aWing3', aWing3); res.geometry.setAttribute('aWing4', aWing4); }
        const mat = res.rig ? makeRiggedModelMaterial(spec, res, halfSpanOf(spec), this.uniforms) : makeBirdModelMaterial(halfSpanOf(spec));
        const inst = new THREE.InstancedMesh(res.geometry, mat, MAX_BIRDS);
        inst.instanceMatrix = mesh.instanceMatrix;
        inst.frustumCulled = false; inst.renderOrder = 3; inst.count = mesh.count; inst.userData.still = true;
        inst.visible = !M.retired;          // replaced again before it loaded: kept hidden, about to go
        this.scene.add(inst);
        mesh.visible = false;
        M.model = { mesh: inst, frames: res.frames, glide: res.glide, dummy: { morphTargetInfluences: new Array(res.frames).fill(0) } };
      }).catch((e) => { clearTimeout(fallback); if (!M.disposed) { M.waiting = false; mesh.visible = shadow.visible = !M.retired; } ready(); console.warn('bird model', e); });
    } else ready();
    return M;
  }

  halfSpan(b) { return halfSpanOf(this._specOf(b)) * b.scale; }
  _specOf(b) { return b.kind === 'raptor' ? KITE : b.kind === 'hunter' ? this.hunterSpec : this.spec; }
  _meshOf(b) { return b.kind === 'raptor' ? this.R : b.kind === 'hunter' ? this.H : this.P; }

  // the predator for this flock: its own bird mesh (made on first use)
  setHunter(spec) {
    if (this.hunterSpec === spec) return;
    if (this.H) this._disposeMesh(this.H);
    this.hunterSpec = spec; this.H = spec ? this._makeBirdMesh(spec) : null;
  }
  addHunter() {
    const b = this._mk('hunter', { scale: 1.0, lead: false });
    b.freq = this.hunterSpec.flight.freq * (0.9 + this.rng() * 0.2);
    return b;
  }
  // ---- a flight to be taken up again later (progress.js): where the flock is, who is in it (in their order), who was scattered and
  // waits somewhere new, and who is gone
  snapshot() {
    const A = this.anchor, r = (v) => +v.toFixed(1), own = this.birds.filter((b) => b.n !== undefined), here = new Set(own.filter((b) => b.kind !== 'caught').map((b) => b.n)); let n = 0; for (const b of own) n = Math.max(n, b.n + 1); n = Math.max(n, LONE_SPOTS.length);
    return { at: [r(A.pos.x), r(A.pos.y), r(A.pos.z), +A.heading.toFixed(4)], total: this.total, flock: own.filter((b) => b.kind === 'flock').sort((a, b) => a.slot - b.slot).map((b) => b.n),
      moved: own.filter((b) => b.kind === 'scatter' || (b.kind === 'lone' && b.spot !== LONE_SPOTS[b.n])).map((b) => { const p = b.kind === 'lone' ? b.spot : b.pos; return [b.n, r(p.x), r(p.z)]; }), gone: Array.from({ length: n }, (_, i) => i).filter((i) => !here.has(i)), lost: this.lost || 0, thermals: this.thermalsRidden };
  }
  // (right after reset)
  restore(s) {
    const [x, y, z, h] = s.at, A = this.anchor, vx = Math.sin(h), vz = -Math.cos(h), by = new Map(this.birds.filter((b) => b.n !== undefined).map((b) => [b.n, b]));
    A.pos.set(x, Math.max(y, flightFloor(x, z) + 45), z); A.vel.set(vx * 28, 0, vz * 28); A.heading = h;
    const put = (b, k) => { const row = Math.ceil(k / 2), side = k % 2 ? 1 : -1; b.pos.set(A.pos.x - vx * row * 9 - vz * side * row * 8, A.pos.y + (this.rng() - 0.5) * 5, A.pos.z - vz * row * 9 + vx * side * row * 8); b.vel.copy(A.vel); b.heading = h; this._resetTrail(b); };
    put(this.birds[0], 0);
    for (const n of s.flock) { const b = by.get(n); if (!b || b.kind !== 'lone') continue; b.kind = 'flock'; b.slot = this.flockCount++; this.gathered++; put(b, b.slot); }
    for (const [n, mx, mz] of s.moved || []) { const b = by.get(n); if (b && b.kind === 'lone') { this.makeLone(b, { x: mx, z: mz }); this._resetTrail(b); } }
    for (const n of s.gone || []) { const b = by.get(n); if (b && b.kind === 'lone') this.removeBird(b); }
    this.lost = s.lost || 0; this.thermalsRidden = s.thermals || 0;
  }
  removeBird(b) { const i = this.birds.indexOf(b); if (i >= 0) this.birds.splice(i, 1); }
  // a bird leaves the flock (caught or scattered): the others close up the gaps
  dropFromFlock(b, newKind) {
    if (b.kind !== 'flock' || b.lead) return false;
    b.kind = newKind; b.trail = null; this.gathered--;
    const fl = this.birds.filter((x) => x.kind === 'flock' && !x.lead).sort((a, c) => a.slot - c.slot);
    fl.forEach((x, i) => { x.slot = i + 1; });
    this.flockCount = fl.length + 1;
    return true;
  }
  // a scattered bird turns up again further along, waiting to be gathered
  makeLone(b, spot) {
    b.kind = 'lone'; b.spot = spot; b.ang = this.rng() * 6.28; b.rad = 28 + this.rng() * 14;
    b.pos.set(spot.x, flightFloor(spot.x, spot.z) + 75, spot.z); b.vel.set(0, 0, 0);
  }
  // a bird runs into something (a balloon's cage, a glider's wing): it loses its way, stalls and
  // has to flap hard to get going again. If it is the lead bird, the whole flock checks with it.
  stall(b, s = 1) {
    if (!b || b.kind !== 'flock') return;
    b.vel.multiplyScalar(0.45); b.burst = Math.max(b.burst, 1.6 + 1.2 * s); b.flapping = true; b.flapLeft = Math.max(b.flapLeft || 0, 1.5 + s);
    b.bank += (this.rng() - 0.5) * 0.8 * s;
    if (b.lead) {
      const A = this.anchor; A.speed *= 0.55; A.stall = 1.4 + s;
      for (const o of this.birds) if (o.kind === 'flock' && o !== b) o.burst = Math.max(o.burst, 0.9 + 0.6 * s);
    }
  }
  // rough air (a jet's wake): every bird is knocked about for a moment
  jolt(s) {
    for (const b of this.birds) if (b.kind === 'flock') { b.vel.x += (this.rng() - 0.5) * 30 * s; b.vel.y += (this.rng() - 0.5) * 22 * s; b.vel.z += (this.rng() - 0.5) * 30 * s; b.bank += (this.rng() - 0.5) * 1.2 * s; }
  }

  _disposeMesh(M) {
    M.disposed = true;
    this.scene.remove(M.mesh); this.scene.remove(M.shadow); M.mesh.geometry.dispose(); M.mesh.material.dispose(); M.shadow.material.dispose();
    if (M && M.model) { this.scene.remove(M.model.mesh); M.model.mesh.geometry.dispose(); M.model.mesh.material.dispose(); M.model.mesh.dispose && M.model.mesh.dispose(); }
  }

  setSpecies(name) {
    if (!SPECIES[name] || name === this.speciesName) return;
    this.speciesName = name; this.spec = SPECIES[name];
    // the old birds stay on screen (following the flock) until the new model is ready to show
    const old = this.P; old.retired = true;
    if (old.waiting) { old.mesh.visible = false; old.shadow.visible = false; }
    (this._retiring || (this._retiring = [])).push(old);
    let P = null;
    const swap = () => {
      if (!P || this.P !== P) return;                   // a newer choice is on its way
      for (const o of this._retiring) if (!o.disposed) this._disposeMesh(o);
      this._retiring = [];
    };
    P = this._makeBirdMesh(this.spec, swap);
    P.mesh.instanceMatrix = old.mesh.instanceMatrix; P.shadow.instanceMatrix = old.mesh.instanceMatrix;
    this.P = P;
    if (!P.waiting) swap();                             // no model to wait for
    this.mesh = this.P.mesh;
    const F = this.spec.flight;
    for (const b of this.birds) if (b.kind !== 'raptor') b.freq = F.freq * (0.9 + this.rng() * 0.2);
  }

  // rebuild both bird meshes (after the bird size changes)
  rebuildMeshes() {
    for (const k of ['P', 'R']) {
      this._disposeMesh(this[k]);
      this[k] = this._makeBirdMesh(k === 'P' ? this.spec : KITE);
    }
    if (this.H) { this._disposeMesh(this.H); this.H = this._makeBirdMesh(this.hunterSpec); }
    this.mesh = this.P.mesh;
  }

  _buildMeshes() {
    this.P = this._makeBirdMesh(this.spec);
    this.R = this._makeBirdMesh(KITE);
    this.mesh = this.P.mesh;
    // Wingtip trails: one LineSegments buffer for every flock bird
    const segs = MAX_TRAIL_BIRDS * 2 * (TRAIL_PTS - 1);
    this.trailPos = new Float32Array(segs * 2 * 3);
    this.trailAlpha = new Float32Array(segs * 2);
    this.trailWarm = new Float32Array(segs * 2);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3).setUsage(THREE.DynamicDrawUsage));
    tg.setAttribute('aAlpha', new THREE.BufferAttribute(this.trailAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    tg.setAttribute('aWarm', new THREE.BufferAttribute(this.trailWarm, 1).setUsage(THREE.DynamicDrawUsage));
    const tmat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute float aAlpha; attribute float aWarm; varying float vA; varying float vW; void main(){ vA = aAlpha; vW = aWarm; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `varying float vA; varying float vW; void main(){ vec3 c = mix(vec3(0.85, 0.9, 0.95), vec3(1.0, 0.9, 0.72) * 1.15, vW); gl_FragColor = vec4(c * vA, vA); }`,
    });
    this.trails = new THREE.LineSegments(tg, tmat);
    this.trails.frustumCulled = false;
    this.trails.renderOrder = 4;
    this.scene.add(this.trails);
  }

  reset() {
    const rng = makeRng(this.rngSeed);
    this.rng = rng;
    this.time = 0;
    this.gathered = 0; this.carried = 0;
    this.thermalsRidden = 0;
    this._inThermal = false;
    const x = START.x, z = START.z;
    const vx = Math.sin(START.heading), vz = -Math.cos(START.heading);
    this.anchor = {
      pos: new THREE.Vector3(x, flightFloor(x, z) + 90, z),
      vel: new THREE.Vector3(vx * 28, 0, vz * 28),
      heading: headingOf(vx, vz), turnRate: 0, vy: 0, lift: 0, lane: 0, speed: 28, calling: false,
    };
    this.birds = [];
    this.lost = 0;
    const mk = this._mk = (kind, extra) => {
      const b = Object.assign({
        kind, pos: new THREE.Vector3(), vel: new THREE.Vector3(), heading: 0, bank: 0, pitch: 0,
        phase: rng() * 6.28, freq: (kind === 'raptor' ? KITE : kind === 'hunter' ? this.hunterSpec : this.spec).flight.freq * (0.9 + rng() * 0.2), lagRate: 1 / (0.15 + rng() * 0.25),
        flapTimer: 2 + rng() * 8, flapping: false, flapLeft: 0, burst: 0,
        wing: [0.1, 0, 0, 0], wing2: [0, 0, 0, 0], wing3: [0, 0, 0, 0], wing4: [0, 0, 0, 0], flapSince: 0, pose: 0, heave: 0, amp: 0, j1: rng() * 2 - 1, j2: rng() * 2 - 1, j3: rng() * 2 - 1,
        ph1: rng() * 6.28, ph2: rng() * 6.28, trail: null, trailT: 0, scale: 0.92 + rng() * 0.16, slot: 0,
      }, extra);
      this.birds.push(b);
      return b;
    };
    // the player's first bird
    const lead = mk('flock', { slot: 0, lead: true, scale: 1.12 });
    lead.pos.copy(this.anchor.pos); lead.vel.copy(this.anchor.vel);
    this.flockCount = 1;
    // lone birds to gather
    LONE_SPOTS.forEach((s, n) => {
      const b = mk('lone', { n, spot: s, ang: rng() * 6.28, rad: 28 + rng() * 14 });
      b.pos.set(s.x, flightFloor(s.x, s.z) + 75, s.z);
    });
    // raptors circling in each thermal (diegetic thermal markers)
    for (const t of THERMALS) {
      for (let k = 0; k < 3; k++) {
        const b = mk('raptor', { th: t, ang: rng() * 6.28, rad: 40 + rng() * 35, climb: rng() * 260, scale: 1.0 });
        b.pos.set(t.x, groundAt(t.x, t.z) + 300, t.z);
      }
    }
    for (const b of this.birds) this._resetTrail(b);
    this.trailAlpha.fill(0);
  }

  // the flock's lead point flew into a building (fast, or boxed in): slide it back out to the
  // nearest open air along the street, losing speed, rather than through the wall
  _keepOutOfBuildings(A, dt) {
    const g = groundAt(A.pos.x, A.pos.z), h = buildingH(A.pos.x, A.pos.z);
    if (h <= 0 || A.pos.y > g + h + 4) return;
    if (A.pos.y < underAt(A.pos.x, A.pos.z) - 2) return;           // under a bridge deck: open air
    let best = null;
    for (let r = 6; r <= 48 && !best; r += 6) {
      for (let k = 0; k < 12; k++) {
        const a = A.heading + Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
        const x = A.pos.x + Math.sin(a) * r, z = A.pos.z - Math.cos(a) * r;
        if (solidFor(x, z, A.pos.y) + 4 < A.pos.y) { best = [x, z]; break; }
      }
    }
    // ease out at flying speed (never a jump): sideways to open air if there is any, else up
    if (best) {
      const dx = best[0] - A.pos.x, dz = best[1] - A.pos.z, d = Math.hypot(dx, dz) || 1, m = Math.min(d, 18 * dt);
      A.pos.x += dx / d * m; A.pos.z += dz / d * m;
    } else A.pos.y += Math.min(g + h + 6 - A.pos.y, 9 * dt);
    A.speed *= 1 - Math.min(0.5, dt * 2); A.stall = Math.max(A.stall || 0, 0.6);
  }

  // move by vel*dt, but a building's wall stops it: slide along the wall (keep the part of the
  // motion parallel to it) or, head-on, stop there; the flock then brakes and turns (blocked)
  _moveAgainstWalls(A, dt) {
    const x0 = A.pos.x, z0 = A.pos.z;
    let y1 = A.pos.y + A.vel.y * dt;
    // under a bridge deck or a flyover: its underside is a ceiling (no climbing up through it)
    const ut = underAt(x0, z0);
    if (A.pos.y < ut - 2 && y1 > ut - 3) { y1 = ut - 3; A.vel.y = Math.min(0, A.vel.y); A.vy = Math.min(0, A.vy); }
    const x1 = x0 + A.vel.x * dt, z1 = z0 + A.vel.z * dt;
    const open = (x, z, y) => solidFor(x, z, y) + 3 < y;         // (under a bridge deck counts as open)
    A.pos.y = y1;
    if (open(x1, z1, y1) || !open(x0, z0, y1)) { A.pos.x = x1; A.pos.z = z1; return; }   // free (or already inside: let it out)
    A.blocked = 0.9;
    if (open(x1, z0, y1)) { A.pos.x = x1; A.vel.z = 0; }
    else if (open(x0, z1, y1)) { A.pos.z = z1; A.vel.x = 0; }
    else { A.vel.x = 0; A.vel.z = 0; }
  }

  _resetTrail(b) {
    if (b.kind !== 'flock') { b.trail = null; return; }
    b.trail = { L: new Float32Array(TRAIL_PTS * 3), R: new Float32Array(TRAIL_PTS * 3), n: 0, head: 0 };
  }

  get total() { return LONE_SPOTS.length + (this.carried || 0); }   // carried: birds that flew on with you from the last map

  // input: { calling, tx, tz, turn (-1..1), pitch (-1 dive .. +1 climb) }
  // canyon drafts: fly into the mouth of one (near its start, heading roughly along it) and it takes
  // the flock: low and fast down the street between the towers, then up and out over the roofs.
  // The draft carries the flock along the street, but steering still works: turning slides the flock
  // across the canyon (side to side between the walls), and holding a turn against the side, or
  // climbing hard, breaks out of the draft.
  // a river of air over open country (currents.js): a flock that is let go near one is taken up by it and carried along,
  // up and down with the land. Steering slides you across it; keep steering, climb or dive, and you are out.
  _river(A, dt, autopilot, input) {
    const dr = A.draft, kS = Flock.cruise / 42, hd = (p) => headingOf(p.tx, p.tz);
    if (!dr) {
      if (autopilot || A.draftCool > 0 || !A.handsOff || (A.skim && A.skimT < 16)) return false;      // (skimming a lake, it stays down a good while before the wind takes it up again)
      for (const D of DRAFTS) {
        if (!D.open || D.len < 200) continue; let bd = 90 * 90, bi = -1; const n = D.pts.length - 7;
        for (let i = 0; i < n; i++) { const q = D.pts[i], e = (q[0] - A.pos.x) ** 2 + (q[1] - A.pos.z) ** 2; if (e < bd) { bd = e; bi = i; } }
        if (bi < 0) continue; const s = D.cum[bi], p = draftAt(D, s), dy = A.pos.y - p.y; if (Math.abs(dy) > (D.back ? 420 : 240) || Math.abs(angDiff(hd(p), A.heading)) > 1.5) continue;
        A.draft = { D, s, t: 0, off: Math.max(-D.half, Math.min(D.half, (A.pos.x - p.x) * -p.tz + (A.pos.z - p.z) * p.tx)), dy, brk: 0 }; this.onDraft && this.onDraft(D.name, true); return this._river(A, dt, autopilot, input);
      }
      return false;
    }
    const D = dr.D, leave = (cool) => { A.draft = null; A.draftCool = cool; this.onDraft && this.onDraft(D.name, false); return false; }; if (autopilot) return leave(3);
    A.skim = false; A.low = Math.max(0, (A.low || 0) - 0.36 * dt); dr.t += dt; let turn = input.turn || 0; if (input.calling) { const dx = input.tx - A.pos.x, dz = input.tz - A.pos.z; if (dx * dx + dz * dz > 400) turn = Math.max(-1, Math.min(1, angDiff(Math.atan2(dx, -dz), A.heading) * 1.4)); }
    // a firm hand for a moment, and the flock is its own again
    dr.brk = Math.abs(turn) > 0.45 || Math.abs(input.pitch || 0) > 0.3 ? dr.brk + dt : Math.max(0, dr.brk - dt * 2); if (dr.brk > (input.pitch ? 0.25 : 0.55)) { A.turnRate = turn * 0.6; return leave(7); }
    A.speed = damp(A.speed, 52 * kS + (input.boost ? 26 * kS : 0), 0.9, dt); dr.s += A.speed * dt; const p = draftAt(D, dr.s), a = draftAt(D, dr.s + 40);
    dr.off = Math.max(-D.half, Math.min(D.half, dr.off + turn * 22 * dt)); if (!turn) dr.off *= Math.exp(-dt * 0.12); dr.dy *= Math.exp(-dt * 0.35);   // eased onto its line, from whatever height they came
    const v = this._rv || (this._rv = new THREE.Vector3()), k = Math.min(1, dr.t / 2.5) * 2.2, x = p.x - p.tz * dr.off, z = p.z + p.tx * dr.off, y = p.y + dr.dy;
    v.set(p.tx * A.speed + Math.max(-20, Math.min(20, (x - A.pos.x) * k)), Math.max(-26, Math.min(26, (y - A.pos.y) * 1.4 + p.ty * A.speed)), p.tz * A.speed + Math.max(-20, Math.min(20, (z - A.pos.z) * k)));
    const h0 = A.heading; A.heading += angDiff(hd(a) + turn * 0.25, A.heading) * Math.min(1, dt * 1.6); A.turnRate = damp(A.turnRate, angDiff(A.heading, h0) / Math.max(dt, 1e-3), 4, dt);
    A.vel.copy(v); if (this.solids) this.solids.move(A.pos, A.vel, dt, 9); else A.pos.addScaledVector(v, dt); const g = flightFloor(A.pos.x, A.pos.z); if (A.pos.y < g + 32) A.pos.y = g + 32;
    A.vy = A.vel.y; A.lane = 0.55; A.lift = 0; A.blocked = 0; A.stall = 0; A.agl = A.pos.y - g; A.atCeil = A.atFloor = false; A.around = null;
    if (dr.s >= D.len - 2 || Math.hypot(x - A.pos.x, z - A.pos.z) > 120) leave(1); return true;
  }
  _draft(A, dt, autopilot, input) {
    if (!DRAFTS.length) return false;
    A.draftCool = Math.max(0, (A.draftCool || 0) - dt);
    if (!A.draft || A.draft.D.open) { if (this._river(A, dt, autopilot, input)) return true; if (A.draft || DRAFTS[0].open) return false; }
    if (!A.draft) {
      if (autopilot || A.draftCool > 0) return false;
      for (const D of DRAFTS) {
        if (D.open) continue;
        for (let s = 0; s <= Math.min(220, D.len * 0.3); s += 10) {
          const p = draftAt(D, s);
          const d = Math.hypot(A.pos.x - p.x, A.pos.z - p.z);
          if (d > 75 || A.pos.y > p.y + 170 || A.pos.y < p.y - 45) continue;
          if (Math.abs(angDiff(headingOf(p.tx, p.tz), A.heading)) > 1.4) continue;
          // join where the flock is across the street, not snapped onto the middle line
          const off = (A.pos.x - p.x) * -p.tz + (A.pos.z - p.z) * p.tx;
          A.draft = { D, s, entry: 0, off: Math.max(-20, Math.min(20, off)), brk: 0 };
          this.onDraft && this.onDraft(D.name, true);
          break;
        }
        if (A.draft) break;
      }
      if (!A.draft) return false;
    }
    const dr = A.draft, D = dr.D;
    dr.entry = Math.min(1, dr.entry + dt / 2.2);
    A.speed = damp(A.speed, 58 * Flock.cruise / 42, 1.2, dt);
    dr.s += A.speed * dt;
    const p = draftAt(D, dr.s);
    // the player's turn moves the flock across the canyon (about 25 m each side of the middle)
    const turn = input && !autopilot ? Math.max(-1, Math.min(1, input.turn || 0)) : 0;
    const pitch = input && !autopilot ? (input.pitch || 0) : 0;
    const half = D.half || 24;
    dr.off = Math.max(-half, Math.min(half, (dr.off || 0) + turn * 26 * dt));
    if (!turn) dr.off *= 1 - Math.min(1, dt * 0.25);                // drifts back to the middle when let go
    // holding a turn against the side, or climbing hard, breaks out of the draft
    const atWall = Math.abs(dr.off) > half - 2 || (Math.abs(turn) > 0.55 && Math.abs(dr.off) > 3 && solidAt(p.x + -p.tz * (dr.off + Math.sign(dr.off) * 8), p.z + p.tx * (dr.off + Math.sign(dr.off) * 8)) > p.y - 4);
    const pushing = (Math.abs(turn) > 0.55 && atWall && Math.sign(turn) === Math.sign(dr.off)) || pitch > 0.7;
    dr.brk = pushing ? (dr.brk || 0) + dt : Math.max(0, (dr.brk || 0) - dt * 2);
    if (dr.brk > 0.35 && dr.entry >= 1) {
      A.draft = null; A.draftCool = 5;
      A.heading += turn * 0.35; A.turnRate = turn * 0.8;
      if (pitch > 0.7) A.vy = Math.max(A.vy || 0, 6);
      this.onDraft && this.onDraft(D.name, false);
      return false;
    }
    const nx = -p.tz, nz = p.tx;
    // the street's walls limit the slide: no closer than ~6 m to a building at the draft's height
    for (let i = 0; i < 6 && Math.abs(dr.off) > 0.5; i++) {
      const sx = p.x + nx * (dr.off + Math.sign(dr.off) * 6), sz = p.z + nz * (dr.off + Math.sign(dr.off) * 6);
      if (solidAt(sx, sz) < p.y - 4) break;
      dr.off *= 0.8;
    }
    const tx = p.x + nx * dr.off, tz = p.z + nz * dr.off;
    const x0 = A.pos.x, y0 = A.pos.y, z0 = A.pos.z;
    const k = Math.min(1, dt * (1.2 + 5 * dr.entry));
    A.pos.x += (tx - A.pos.x) * k; A.pos.z += (tz - A.pos.z) * k;
    // swoop down into the canyon, but never through what is below on the way in
    const yT = dr.entry < 1 ? Math.max(p.y, solidAt(A.pos.x, A.pos.z) + 8) : p.y;
    A.pos.y += (yT - A.pos.y) * Math.min(1, dt * (0.8 + 3 * dr.entry));
    // the bird banks into its slide across the street
    A.heading += angDiff(headingOf(p.tx, p.tz) + turn * 0.3, A.heading) * Math.min(1, dt * 3);
    A.turnRate = turn * 0.5;
    const idt = 1 / Math.max(dt, 1e-3);
    A.vel.set((A.pos.x - x0) * idt, (A.pos.y - y0) * idt, (A.pos.z - z0) * idt);
    A.vy = A.vel.y; A.lane = 1; A.lift = 0; A.blocked = 0; A.stall = 0;
    A.agl = A.pos.y - flightFloor(A.pos.x, A.pos.z);
    if (dr.s >= D.len - 1) {
      A.draft = null; A.draftCool = 6;
      this.onDraft && this.onDraft(D.name, false);
    }
    return true;
  }

  // Settings > World > Flight speed: cruise speed in m/s (default 42; real birds cruise at 8-23 m/s)
  static get cruise() { return Flock._cruise || 42; }
  static set cruise(v) { Flock._cruise = Math.max(12, Math.min(50, v)); }

  update(dt, input, autopilot) {
    this.time += dt;
    const A = this.anchor;
    if (this._draft(A, dt, autopilot, input)) { this._updateBirds(dt, input); return; }
    const z = A.pos.z;

    // ---- desired heading: full 360-degree freedom. Releasing the call keeps the
    // current heading; inside a wind lane the flock eases along the lane.
    let desired = A.heading, maxTurn = 0.5;
    const [lwx, lwz, laneNow] = windAt(A.pos.x, A.pos.z);
    if (autopilot) {
      desired = Math.atan2(autopilot.x - A.pos.x, -(autopilot.z - A.pos.z)); maxTurn = 0.7;
    } else if (input.calling) {
      const dx = input.tx - A.pos.x, dz = input.tz - A.pos.z;
      if (dx * dx + dz * dz > 400) desired = Math.atan2(dx, -dz);
      maxTurn = 1.35;
      // calling roughly along a wind stream: the stream still bends you onto its line
      const laneH = headingOf(lwx, lwz);
      if (laneNow > 0.25 && Math.abs(angDiff(laneH, desired)) < 1.2) desired += angDiff(laneH, desired) * 0.35 * laneNow;
    } else if (input.turn) {
      desired = A.heading + input.turn * 1.2; maxTurn = 1.2;
    } else if (A.wind) {
      // left to the wind: it leans toward the next river of air (currents.js)
      desired = Math.atan2(A.wind.x - A.pos.x, -(A.wind.z - A.pos.z)); maxTurn = 0.55;
    } else if (laneNow > 0.15) {
      // let go inside a wind stream and it carries the flock along its line
      desired = A.heading + angDiff(headingOf(lwx, lwz), A.heading) * Math.min(1, 0.9 * laneNow + 0.2);
      maxTurn = 0.9;
    }
    if (!autopilot) {
      // soft environmental walls: past ~560 m from the valley axis, or behind the
      // start, a gust turns the flock back in. Inside them the player is free.
      const wall = boundsPush(A.pos.x, A.pos.z);
      if (wall.k > 0) { desired = desired + angDiff(wall.heading, desired) * wall.k; maxTurn = Math.max(maxTurn, 0.9); }
    }
    // ridge awareness: if the ground ahead rises above the flock, bank toward the lower
    // side so the flock threads between ridges; if both sides are blocked, climb
    A.blockClimb = 0;
    if (!autopilot) {
      // (in a city the "ground" ahead includes the buildings: towers are threaded like ridges)
      const solid = CITY || (ROCKS && !this.solids) ? (x, z) => solidFor(x, z, A.pos.y) : groundAt;
      const look = (hd, d) => solid(A.pos.x + Math.sin(hd) * d, A.pos.z - Math.cos(hd) * d);
      const far = (hd) => CITY ? Math.max(look(hd, 35), look(hd, 70), look(hd, 110), look(hd, 160)) : Math.max(look(hd, 90), look(hd, 180));
      const gA = far(A.heading);
      // low over the river or under a deck, only real obstacles ahead count (not the water itself)
      const lowHere = CITY && (isWater(A.pos.x, A.pos.z) || underAt(A.pos.x, A.pos.z) > -Infinity);
      const margin = CITY ? (lowHere ? 4 : 18) : 35 - 33 * (A.low || 0);
      if (gA + margin > A.pos.y) {
        const gL = far(A.heading - 0.65);
        const gR = far(A.heading + 0.65);
        const best = Math.min(gL, gR);
        if (best + margin < A.pos.y) {
          const side = gL < gR ? -0.65 : 0.65;
          desired = A.heading + angDiff(A.heading + side, A.heading) + angDiff(desired, A.heading) * 0.3;
          maxTurn = Math.max(maxTurn, 1.2);
        } else {
          A.blockClimb = CITY ? (gA + 30 - A.pos.y) * 1.6 : (gA + 50 - 46 * (A.low || 0) - A.pos.y) * 0.9;
        }
      }
    }
    // up against a wall: turn for the nearest open air (the shorter way round), hard
    A.blocked = Math.max(0, (A.blocked || 0) - dt);
    if (CITY && A.blocked > 0) {
      const free = (hd, d) => solidFor(A.pos.x + Math.sin(hd) * d, A.pos.z - Math.cos(hd) * d, A.pos.y) + 6 < A.pos.y;
      let open = null;
      for (let k = 1; k <= 7 && open === null; k++) for (const sg of [1, -1]) {
        const hd = A.heading + sg * k * 0.42;
        if (free(hd, 25) && free(hd, 50)) { open = hd; break; }
      }
      if (open !== null) { desired = open; maxTurn = 2.4; }
      else A.blockClimb = Math.max(A.blockClimb, 7);   // boxed in: hover and climb out, wings working
    }
    // mountains, trunks, crowns, ships, beasts: seen ahead in good time and flown round, the way nearest to where you are steering
    const S = this.solids; A.avoid = Math.max(0, (A.avoid || 0) - dt * 1.6); let aroundVy = null;
    // not getting anywhere? Two seconds within forty metres of one spot, with rock about: turn round and fly out by the longest open way
    if (S) {
      const e = A.esP || (A.esP = A.pos.clone()), far = 40 * Math.min(1, Flock.cruise / 42); A.touch = Math.max(0, (A.touch || 0) - dt); A.esT = e.distanceToSquared(A.pos) > far * far ? (e.copy(A.pos), 0) : (A.esT || 0) + dt; if (A.touch > 0 || A.avoid > 0.5) A.esN = 1; else A.esN = Math.max(0, (A.esN || 0) - dt);
      A.esK = Math.max(0, (A.esK || 0) - dt / 14); if (A.esc) { A.esc.t -= dt; if (A.esc.t <= 0) { A.esc = null; A.esT = 0; e.copy(A.pos); A.lookT = 0; } }
      else if (A.esT > 2 && A.esN > 0) { const w = S.out(A.pos, input.turn ? A.heading + Math.sign(input.turn) * 1.6 : input.calling || autopilot ? desired : null, Math.floor(A.esK)); if (w && w.d > 20) { const s = Math.max(32, 40 * Flock.cruise / 42); A.esc = { ...w, s, t: Math.min(3.2 + 2 * A.esK, w.d / s) }; A.esK += 1.05; } else A.esT = 1.4; }
      if (A.esc) { desired = A.esc.h; maxTurn = 4; A.avoid = 1; A.around = null; }
    }
    if (S && !A.esc) {
      A.lookT = (A.lookT || 0) - dt; const L = Math.max(130, Math.min(300, A.speed * 3.4)), M = 15, steer = A.heading + Math.max(-0.5, Math.min(0.5, angDiff(desired, A.heading)));
      if (A.lookT <= 0) { A.lookT = 0.07; const sl = Math.max(-0.5, Math.min(0.5, A.vy / Math.max(20, A.speed))), k = Math.cos(sl), d0 = Math.min(S.clear(A.pos, Math.sin(A.heading) * k, Math.sin(sl), -Math.cos(A.heading) * k, L, M), S.clear(A.pos, Math.sin(steer) * k, Math.sin(sl), -Math.cos(steer) * k, L * 0.8, M) + L * 0.2); A.around = d0 < L ? S.way(A, steer, L, M) : null; if (A.around) A.around.near = d0 / L; }
      if (A.around) { const u = 1 - A.around.near; desired = A.around.h; maxTurn = Math.max(maxTurn, 0.8 + 1.7 * u); A.avoid = Math.max(A.avoid, 0.35 + 0.65 * u); if (Math.abs(A.around.pt) > 0.05) aroundVy = Math.max(-26, Math.min(28, Math.tan(A.around.pt) * A.speed)); }
    }
    if (CITY) A.blockClimb = Math.min(A.blockClimb, 14);   // a bird climbs at a bird's rate, never a jump
    const want = Math.max(-maxTurn, Math.min(maxTurn, angDiff(desired, A.heading) * 2.0));
    A.turnRate = damp(A.turnRate, want, 3.5, dt);
    A.heading += A.turnRate * dt;

    // ---- vertical: glide sink, thermal lift, dive/climb, soft floor and ceiling
    const lift = thermalLift(A.pos.x, A.pos.z);
    A.lift = lift;
    const fx = Math.sin(A.heading), fz = -Math.cos(A.heading);
    // altitude is the player's: climb / dive on demand, a gentle glide sink otherwise
    // over the river and under bridges and flyovers the flock may come down low (to fly under them)
    const lowZone = CITY && (isWater(A.pos.x, A.pos.z) || underAt(A.pos.x, A.pos.z) > -Infinity);
    const ground = lowZone ? groundAt(A.pos.x, A.pos.z) : flightFloor(A.pos.x, A.pos.z);
    // over the open water of a lake you may dive right down and skim it; with the shore coming up the wind lifts you in good time
    if (SKIM) { if (input.pitch < -0.1 && A.pos.y < ground + 90) { A.skim = true; A.skimT = 0; } A.skimT = (A.skimT || 0) + dt; if (input.pitch > 0.1) A.skim = false; if (A.skim && !openWater(A.pos.x, A.pos.z, A.heading, A.speed)) A.skim = false; }
    const over = !!A.skim; A.low = Math.max(0, Math.min(1, (A.low || 0) + (over ? 0.55 : -0.36) * dt)); const low = A.low * A.low * (3 - 2 * A.low);
    const floorAgl = lowZone ? 6 : FLOOR_AGL + (4.5 - FLOOR_AGL) * low;
    let vyT = -0.6 + lift * 9;
    if (input.pitch > 0) vyT = 32 * input.pitch + lift * 4;
    else if (input.pitch < 0) vyT = 42 * input.pitch;
    else if (low > 0.5 && over) vyT = (ground + 6.5 - A.pos.y) * 0.8;      // (stays down there by itself until you climb)
    else if (A.wind && !autopilot) vyT = Math.max(-14, Math.min(14, (A.wind.y - A.pos.y) * 0.12));
    if (autopilot) vyT = (ground + 80 - A.pos.y) * 0.3;
    if (A.blockClimb > 0) vyT = Math.max(vyT, A.blockClimb);
    if (aroundVy !== null) vyT = aroundVy > 0 ? Math.max(vyT, aroundVy) : Math.min(vyT, aroundVy);
    // altitude band: no lower than ~55 m over the ground (the aerial photo gets soft below
    // that) and no higher than ~2200 m over the local terrain (room to climb through the clouds)
    if (A.pos.y < ground + floorAgl && !(lowZone && input.pitch < 0)) vyT = Math.max(vyT, (ground + floorAgl - A.pos.y) * 1.5);
    const ceil = Math.min(CEIL, ground + CEIL_AGL);
    if (A.pos.y > ceil) vyT = Math.min(vyT, Math.max(-22, (ceil - A.pos.y) * 0.5));
    A.atCeil = A.pos.y > ceil - 15; A.atFloor = A.pos.y < ground + floorAgl + 8;
    A.vy = damp(A.vy, vyT, A.blockClimb > 0 && CITY ? 7 : input.pitch ? 4.5 : 2.2, dt);
    A.agl = A.pos.y - ground;
    if (lift > 0.4 && !this._inThermal) { this._inThermal = true; this.thermalsRidden++; this.onThermal && this.onThermal(); }
    if (lift < 0.2) this._inThermal = false;

    // ---- speed: glide energy (descending adds speed, climbing bleeds it), minimum-speed floor
    // boost: hard flapping for a burst of speed, limited by stamina that refills while gliding
    // boost lasts as long as it is held (no stamina wait)
    A.boosting = !!input.boost && !autopilot;
    A.stamina = 1; A.boostLock = false;
    const boostV = (A.boosting ? 34 : 0) + 30 * (A.slip || 0);          // slip: carried along behind a giant's wing (marvels.js)
    const [wx, wz, lane] = windAt(A.pos.x, A.pos.z);
    // riding a wind stream: the flock speeds up with it
    A.stall = Math.max(0, (A.stall || 0) - dt);      // checked by a collision: slow, wings working to recover
    const hover = CITY && A.blocked > 0.3;                // braking against a wall: near-hover, flapping
    const kS = Flock.cruise / 42;                          // the player's flight-speed setting
    A.speed = hover ? damp(A.speed, 7, 3, dt) : damp(A.speed, (A.stall > 0 ? 0.6 : 1) * kS * Math.max(30, 42 + boostV + lane * 8 + (input.pitch < 0 ? Math.max(0, -A.vy) * 0.6 : 0) - Math.max(0, A.vy) * 0.3), A.stall > 0 ? 0.6 : A.boosting ? 2.2 : 1.2, dt);
    A.lane = lane;
    // a headwind slows the flock, it never holds it: at least two thirds of the flying speed is left
    const head = -(wx * fx + wz * fz), wk = head > A.speed * 0.34 ? A.speed * 0.34 / head : 1;
    A.vel.set(fx * A.speed + (hover ? 0 : wx * wk), A.vy, fz * A.speed + (hover ? 0 : wz * wk));
    if (A.esc) { const s = A.speed = damp(A.speed, A.esc.s, 3.5, dt), c = Math.cos(A.esc.pt); A.vel.set(Math.sin(A.esc.h) * c * s, Math.sin(A.esc.pt) * s, -Math.cos(A.esc.h) * c * s); A.vy = A.vel.y; A.stall = 0; if (S.move(A.pos, A.vel, dt, A.esc.m) === 2) A.esc.t = 0; }
    else if (CITY) this._moveAgainstWalls(A, dt);
    else if (S) {
      const r = S.move(A.pos, A.vel, dt, 9); if (r) { A.touch = 0.5; A.avoid = 1; const hd = Math.atan2(A.vel.x, -A.vel.z); if (r === 1 && Math.hypot(A.vel.x, A.vel.z) > 4) A.heading += Math.max(-3.2 * dt, Math.min(3.2 * dt, angDiff(hd, A.heading))); A.vy += (A.vel.y - A.vy) * Math.min(1, dt * 6); if (r === 2) { A.stall = 0.5; A.speed *= 1 - Math.min(0.9, dt * 5); A.turnRate += (A.turnRate < 0 ? -1 : 1) * dt * 4; } }
    } else A.pos.addScaledVector(A.vel, dt);
    const low2 = CITY && (isWater(A.pos.x, A.pos.z) || underAt(A.pos.x, A.pos.z) > -Infinity);
    const g2 = low2 ? groundAt(A.pos.x, A.pos.z) : flightFloor(A.pos.x, A.pos.z);
    const hard = CITY ? (low2 ? 3 : 14) : 30 + (3 - 30) * low;
    // (never lifted into rock overhead: under a tree bridge it stays where it is)
    if (A.pos.y < g2 + hard && !(S && (A.esc || S.hit(A.pos.x, g2 + hard, A.pos.z, 8)))) { A.pos.y = g2 + hard; A.vy = Math.max(A.vy, 0); }
    if (CITY) this._keepOutOfBuildings(A, dt);
    if (ROCKS && !S) rockCollide(A.pos);                          // sculpted rock: slide off pillars, under or over the arch and mesas
    // safety net: whatever happened (a bad frame, a glitch after a map change), the flock never
    // leaves the flyable band or the map: put it back just under the ceiling, in level flight
    if (!Number.isFinite(A.pos.x) || !Number.isFinite(A.pos.z)) { A.pos.set(START.x, 0, START.z); A.vel.set(0, 0, 0); A.heading = START.heading; }
    if (!Number.isFinite(A.pos.y) || A.pos.y > Math.min(CEIL, g2 + CEIL_AGL) + 150) {
      console.warn('[flock] out of the flyable band, put back', { y: A.pos.y, vy: A.vy, ground: g2, ceil: Math.min(CEIL, g2 + CEIL_AGL) });
      A.pos.y = Math.min(Math.min(CEIL, g2 + CEIL_AGL) - 50, g2 + 400); A.vy = 0; A.vel.y = 0;
      for (const b of this.birds) if (b.kind === 'flock') { b.pos.set(A.pos.x + (b.pos.x - A.pos.x) * 0.1, A.pos.y, A.pos.z + (b.pos.z - A.pos.z) * 0.1); b.vel.copy(A.vel); this._resetTrail(b); }
    }

    this._updateBirds(dt, input);
  }

  // with a predator about, the flock draws together (alarm 0..1)
  _slotOffset(k, n, out) {
    this._slotOffset0(k, n, out);
    if (this.alarm > 0) out.multiplyScalar(1 - 0.3 * this.alarm);
    if (this.anchor && this.anchor.avoid > 0.01) out.multiplyScalar(1 - 0.5 * Math.min(1, this.anchor.avoid));   // and to pass between trunks
    if (this.anchor && this.anchor.draft && !this.anchor.draft.D.open) out.multiplyScalar(0.55);    // close ranks in a street canyon
    return out;
  }
  _slotOffset0(k, n, out) {
    if (k === 0) return out.set(0, 0, 0);
    const s = Math.max(0.62, Math.min(1.1, 1.18 - n * 0.026));
    const row = Math.ceil(k / 2), side = k % 2 ? 1 : -1;
    const b = this.birds.find((q) => q.kind === 'flock' && q.slot === k);
    const j1 = b ? b.j1 : 0, j2 = b ? b.j2 : 0, j3 = b ? b.j3 : 0;
    const size = Math.max(0.6, Math.min(1.3, halfSpanOf(this.spec) / 8.8)); // spacing follows wingspan
    const form = this.spec.formation || 'loose';
    if (form === 'cloud') {
      // only used to bring far-away recruits in: a spot in the ball behind the leader
      const R = (10 + Math.sqrt(n) * 5.5) * size;
      return out.set(j1 * R * 0.8, j3 * R * 0.3, R * 0.75 + 6 + j2 * R * 0.5);
    }
    if (form === 'v') {
      // V, echelon to either side, or J; the shape shifts every half minute or so
      const mode = this._fs ? this._fs.vMode : 'V';
      let sd = side;
      if (mode === 'L') sd = -1; else if (mode === 'R') sd = 1;
      else if (mode === 'J') sd = k < n * 0.35 ? side : 1;
      const r = mode === 'V' ? row : k;
      const sp = mode === 'V' ? 1 : 0.62;
      const span = 2 * halfSpanOf(this.spec), sv = mode === 'V' ? 1 : 0.85;
      return out.set(sd * r * 0.8 * span * sv + j1 * 0.06 * span, -r * 0.6 + j3 * 1.2, r * 0.95 * span * sv + j2 * 0.12 * span + Math.sin(this.time * 0.4 + k) * 0.08 * span);
    }
    // macaws: bonded pairs fly wing to wing inside the loose group
    if (this.spec.pairs && k % 2 === 0) {
      this._slotOffset0(k - 1, n, out); const sd = out.x >= 0 ? 1 : -1;
      return out.set(out.x + sd * 1.15 * 2 * halfSpanOf(this.spec), out.y + (b ? b.j3 : 0) * 0.5, out.z + 0.25 * halfSpanOf(this.spec));
    }
    // loose flocks: an even, natural cluster behind the leader (sunflower spacing), each bird about
    // its species' own gap from its neighbours, measured in wingspans
    void s; void size;
    const span = 2 * halfSpanOf(this.spec), d = this._gap() * span;
    const kk = this.spec.pairs ? Math.ceil(k / 2) : k, m = this.spec.pairs ? Math.ceil(n / 2) : n;
    const c = d * 0.57, r = c * Math.sqrt(kk), a = kk * 2.39996 + j1 * 0.35;
    const back = c * Math.sqrt(Math.max(1, m)) + d * 0.8;
    return out.set(r * Math.sin(a) * 1.05 + j1 * 0.15 * d, j3 * 0.3 * d - Math.min(6, kk * 0.15), back + r * Math.cos(a) * 0.9 + j2 * 0.15 * d);
  }

  // ---- flocking behaviour (followers). Returns false for V-formation species, which
  // keep using formation slots. Murmuration species ('cloud') and loose flocks steer by
  // their 7 nearest neighbours (separation, alignment, cohesion; starlings are known to
  // track ~7 topological neighbours), a soft pull toward the flock, personal wander and
  // waves of turning that sweep across the flock. In a thermal, loose flocks kettle.
  // how far apart, in wingspans, this species flies from its neighbours (centre to centre),
  // from field observation: murmurations and shorebird flocks about one wingspan and a bit;
  // migrating falcons, swifts, bee-eaters 2-2.5; soaring raptors, seabirds and solitary
  // migrants well spread out; macaws in pairs, the pairs a few spans apart
  _gap() {
    const G = { eagle: 4, albatross: 6, greyalbatross: 6, stork: 2.6, swallowkite: 3, amurfalcon: 2.4, peregrine: 4,
      sootyshearwater: 2.6, shorttailshearwater: 2.6, arctictern: 2.6, tropicbird: 5, wheatear: 5, swift: 2.4, beeeater: 2.0,
      pectoral: 2.2, greatsnipe: 4, quetzal: 4, macaw: 3.2, vulture: 4, peacock: 3.4, toucan: 3.4, magpie: 3.2, spirit: 3.4, starling: 1.35, quelea: 1.25, dunlin: 1.4, redknot: 1.4 };
    const f = this.spec.formation || 'loose';
    return G[this.speciesName] || (f === 'cloud' ? 1.35 : 2.5);
  }
  _flockState(dt, A, n) {
    const F = this.birds.filter((q) => q.kind === 'flock');
    const st = this._fs || (this._fs = { waveT: 3, wave: null, breath: 0, kettleDir: 1, kettleAng: 0, inThermal: false, vMode: 'V', vModeT: 30, swapT: 20 });
    const form = this.spec.formation || 'loose', t = this.time;
    // waves of agitation: a turn that starts on one edge and runs through the flock
    st.waveT -= dt;
    if (st.waveT <= 0) {
      const ch = Math.cos(A.heading), sh = Math.sin(A.heading);
      const axis = this.rng() < 0.5 ? [sh, -ch] : [ch, sh]; // along or across the flock
      const kick = this.rng() < 0.5 ? [ch, sh] : [-ch, -sh];
      const up = (this.rng() - 0.5) * 0.8;
      st.wave = { t0: t, axis, kick, up, speed: 35 + this.rng() * 25, amp: form === 'cloud' ? 14 + this.rng() * 10 : 6 };
      st.waveT = form === 'cloud' ? 3 + this.rng() * 7 : 10 + this.rng() * 15;
    }
    // breathing: the flock swells and tightens, stretches and flattens
    st.breath = 0.75 + 0.35 * Math.sin(t * 0.21 + 1.3) + 0.15 * Math.sin(t * 0.53);
    // thermal kettle: everyone circles the same way, direction chosen per thermal
    const inT = A.lift > 0.4 && form !== 'cloud' && !!this.spec.soarer;   // only true soarers circle in a thermal
    if (inT && !st.inThermal) st.kettleDir = this.rng() < 0.5 ? 1 : -1;
    st.inThermal = inT;
    st.kettleAng += dt * 0.35 * st.kettleDir;
    // V flocks: shape shifts (V, echelon either side, J) and birds trade places
    st.vModeT -= dt;
    if (st.vModeT <= 0) { st.vMode = ['V', 'V', 'L', 'R', 'J'][Math.floor(this.rng() * 5)]; st.vModeT = 25 + this.rng() * 35; }
    st.swapT -= dt;
    if (st.swapT <= 0 && F.length > 3) {
      const a = F[1 + Math.floor(this.rng() * (F.length - 1))], b = F[1 + Math.floor(this.rng() * (F.length - 1))];
      if (a !== b) { const s0 = a.slot; a.slot = b.slot; b.slot = s0; }
      st.swapT = 12 + this.rng() * 25;
    }
    st.F = F;
    return st;
  }

  _behave(b, dt, A, n) {
    const form = this.spec.formation || 'loose';
    const st = this._fs;
    if (form === 'v' && !st.inThermal) return false;
    const F = st.F, t = this.time;
    const cloud = form === 'cloud';
    const span = 2 * halfSpanOf(this.spec), gap = this._gap() * span;
    const ds = gap * 0.95;                                       // personal space: the species' own gap
    const R = (gap * 0.6 * Math.sqrt(n) + gap) * st.breath;      // the flock's size grows with its numbers
    const ch = Math.cos(A.heading), sh = Math.sin(A.heading);
    // home: a point behind the leader (or a place on the kettle circle in a thermal)
    let hx, hy, hz;
    if (st.inThermal) {
      const r = gap * (1.3 + Math.abs(b.j1) * 2.8), a = st.kettleAng + b.ph1 * 6.283;
      hx = A.pos.x + Math.cos(a) * r; hz = A.pos.z + Math.sin(a) * r; hy = A.pos.y + b.j3 * 18;
    } else {
      const back = cloud ? R * 0.35 + gap : R * 0.55 + gap * 0.5 + 4; // the rest trail behind the lead bird, so it is plainly the one in front
      hx = A.pos.x - sh * back; hz = A.pos.z + ch * back; hy = A.pos.y - 2;
    }
    const dxh = hx - b.pos.x, dyh = hy - b.pos.y, dzh = hz - b.pos.z, dHome = Math.hypot(dxh, dyh, dzh);
    // far from the flock (just recruited): fly straight to it, fast
    if (dHome > R * 3 + 60) return false;
    // 7 nearest neighbours
    const nb = [];
    for (const o of F) {
      if (o === b) continue;
      const d = o.pos.distanceTo(b.pos);
      if (nb.length < 7) { nb.push([d, o]); nb.sort((x, y) => x[0] - y[0]); }
      else if (d < nb[6][0]) { nb[6] = [d, o]; nb.sort((x, y) => x[0] - y[0]); }
    }
    let sx = 0, sy = 0, sz = 0, ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0;
    for (const [d, o] of nb) {
      // keep the gap; inside one wingspan, push away hard (wings never overlap)
      if (d < ds && d > 0.01) { const k = ((ds - d) / ds + (d < span ? 3 * (span - d) / span : 0)) / d; sx += (b.pos.x - o.pos.x) * k; sy += (b.pos.y - o.pos.y) * k; sz += (b.pos.z - o.pos.z) * k; }
      ax += o.vel.x; ay += o.vel.y; az += o.vel.z; cx += o.pos.x; cy += o.pos.y; cz += o.pos.z;
    }
    const m = nb.length || 1;
    ax = ax / m - b.vel.x; ay = ay / m - b.vel.y; az = az / m - b.vel.z;
    cx = cx / m - b.pos.x; cy = cy / m - b.pos.y; cz = cz / m - b.pos.z;
    const KS = (cloud ? 26 : 18) * Math.max(1, gap / 14), KA = cloud ? 1.3 : 0.6, KC = cloud ? 0.35 : 0.12;
    const kh = (st.inThermal ? 0.6 : 0.18) * (1 + Math.max(0, dHome - R) / R * 2.5);
    // personal wander: smooth, different for every bird
    const w = cloud ? 5 : 3.5;
    const wx = (Math.sin(t * 0.73 + b.ph1 * 5) + Math.sin(t * 0.31 + b.ph2 * 3)) * w;
    const wy = Math.sin(t * 0.51 + b.ph2 * 4) * w * 0.4;
    const wz = (Math.sin(t * 0.67 + b.ph2 * 5) + Math.sin(t * 0.29 + b.ph1 * 3)) * w;
    // the turning wave: a kick when the front reaches this bird
    let vx = 0, vy = 0, vz = 0;
    if (st.wave) {
      const W = st.wave, along = (b.pos.x - A.pos.x) * W.axis[0] + (b.pos.z - A.pos.z) * W.axis[1];
      const front = (t - W.t0) * W.speed - R * 1.5;
      const k = Math.exp(-((along - front) ** 2) / (2 * (ds * 1.5) ** 2));
      vx = W.kick[0] * W.amp * k; vz = W.kick[1] * W.amp * k; vy = W.up * W.amp * k;
      const side = W.kick[0] * Math.cos(b.heading) + W.kick[1] * Math.sin(b.heading);
      b.flash = k * Math.sign(side);
    } else b.flash = 0;
    // a clear space round the lead bird (the one you fly): the others don't cross in front of
    // it or crowd it, so it stays readable in the middle of the screen
    const L = this.birds[0];
    let px = 0, py = 0, pz = 0;
    if (L && L.lead) {
      const rx = b.pos.x - L.pos.x, ry = b.pos.y - L.pos.y, rz = b.pos.z - L.pos.z, rd = Math.hypot(rx, ry, rz), keep = gap * 1.2 + span;
      if (rd < keep && rd > 0.01) { const k = (keep - rd) / keep * 12 / rd; px = rx * k; py = ry * k * 0.5; pz = rz * k; }
      // ahead of the lead (in front along its heading): drift back
      const ahead = rx * sh - rz * ch;
      if (ahead > -gap * 0.5) { const k = Math.min(16, (ahead + gap * 0.5) * 0.9); px -= sh * k; pz += ch * k; }
    }
    let dx = sx * KS + ax * KA + cx * KC + dxh * kh + wx + vx + px;
    let dy = (sy * KS + ay * KA + cy * KC) * 0.5 + dyh * kh * 1.2 + wy + vy + py;
    let dz = sz * KS + az * KA + cz * KC + dzh * kh + wz + vz + pz;
    const lim = cloud ? 26 : 20, l = Math.hypot(dx, dy, dz);
    if (l > lim) { dx *= lim / l; dy *= lim / l; dz *= lim / l; }
    const rate = cloud ? 3.2 : 1.8;
    b.vel.x = damp(b.vel.x, A.vel.x + dx, rate, dt);
    b.vel.y = damp(b.vel.y, A.vel.y + dy, rate, dt);
    b.vel.z = damp(b.vel.z, A.vel.z + dz, rate, dt);
    b.catchUp = Math.max(0, dHome - R) * 0.8 + l * 0.6;
    return true;
  }

  // circling the held-up lead: a ring per bird, flown at a real cruising speed, kept out of
  // buildings by pulling that bird's ring in towards the lead (which is always in open air)
  _mill(b, dt, A, n, st) {
    const span = 2 * halfSpanOf(this.spec), gap = this._gap() * span;
    const R0 = Math.max(22, gap * 2.2 + Math.sqrt(n) * gap * 0.6);
    if (b.mAng === undefined || !b.mOn) { b.mAng = Math.atan2(b.pos.z - A.pos.z, b.pos.x - A.pos.x); b.mOn = true; }
    let r = R0 * (0.75 + 0.5 * Math.abs(b.j1));
    const v = Math.max(14, 0.62 * Flock.cruise);
    b.mAng += st.millDir * v / r * dt;
    const y = A.pos.y + 4 + b.j3 * Math.min(10, gap);
    let px = A.pos.x + Math.cos(b.mAng) * r, pz = A.pos.z + Math.sin(b.mAng) * r;
    for (let i = 0; i < 4 && solidAt(px, pz) + 6 > y; i++) { r *= 0.65; px = A.pos.x + Math.cos(b.mAng) * r; pz = A.pos.z + Math.sin(b.mAng) * r; }
    const tx = -Math.sin(b.mAng) * st.millDir, tz = Math.cos(b.mAng) * st.millDir;
    let vx = tx * v + (px - b.pos.x) * 1.4, vy = (y - b.pos.y) * 1.2, vz = tz * v + (pz - b.pos.z) * 1.4;
    const l = Math.hypot(vx, vy, vz), cap = v * 1.8;
    if (l > cap) { vx *= cap / l; vy *= cap / l; vz *= cap / l; }
    const k = st.mill, rate = 2.5;
    b.vel.x = damp(b.vel.x, b.vel.x * (1 - k) + vx * k, rate, dt);
    b.vel.y = damp(b.vel.y, b.vel.y * (1 - k) + vy * k, rate, dt);
    b.vel.z = damp(b.vel.z, b.vel.z * (1 - k) + vz * k, rate, dt);
    if (k < 0.1) b.mOn = false;
  }

  _updateBirds(dt, input) {
    const A = this.anchor, t = this.time;
    const ch = Math.cos(A.heading), sh = Math.sin(A.heading);
    const off = new THREE.Vector3(), tgt = new THREE.Vector3(), dv = new THREE.Vector3();
    const n = this.flockCount;
    this._flockState(dt, A, n);
    // the lead is held up (hovering against a wall, boxed in, or slowed right down): the rest of
    // the flock doesn't stop in mid-air with it. They keep flying and circle around the lead,
    // each on its own ring, until it gets going again.
    const st = this._fs, held = CITY && ((A.blocked || 0) > 0.3 || A.speed < 16);
    st.mill = damp(st.mill || 0, held ? 1 : 0, held ? 4 : 1.2, dt);
    if (held && !st.milling) { st.milling = true; st.millDir = this.rng() < 0.5 ? 1 : -1; }
    if (!held && st.mill < 0.05) st.milling = false;

    for (const b of this.birds) {
      let lift = 0, lane = 0;
      if (b.kind === 'flock' && b.slot > 0 && this._behave(b, dt, A, n)) {
        lift = A.lift; lane = A.lane;
      } else if (b.kind === 'flock') {
        this._slotOffset(b.slot, n, off);
        // local (x right, z back) -> world, rotated by heading
        tgt.set(A.pos.x + off.x * ch - off.z * sh, A.pos.y + off.y, A.pos.z + off.x * sh + off.z * ch);
        tgt.x += Math.sin(t * 0.7 + b.ph1) * 3.5; tgt.y += Math.sin(t * 0.55 + b.ph2) * 3; tgt.z += Math.sin(t * 0.43 + b.ph2) * 3;
        dv.subVectors(tgt, b.pos);
        const catchUp = dv.length();
        dv.multiplyScalar(0.9);
        // new recruits far from their slot fly hard to close the gap (up to ~160 m/s)
        const cap = 45 + Math.min(115, Math.max(0, catchUp - 40) * 0.5);
        if (dv.length() > cap) dv.setLength(cap);
        dv.add(A.vel);
        const lag = b.slot === 0 ? 8 : b.lagRate;
        b.vel.x = damp(b.vel.x, dv.x, lag, dt); b.vel.y = damp(b.vel.y, dv.y, lag, dt); b.vel.z = damp(b.vel.z, dv.z, lag, dt);
        b.catchUp = catchUp;
        lift = A.lift; lane = A.lane;
      }
      if (b.kind === 'flock' && b.slot > 0 && st.mill > 0.02) this._mill(b, dt, A, n, st);
      if (b.detour) {
        const D = b.detour; D.t -= dt;
        if (D.t <= 0) b.detour = null;
        else if (b.kind === 'flock' && b.slot > 0) {
          const sp = Math.max(Math.hypot(b.vel.x, b.vel.z), 14), k = Math.min(1, D.t);
          b.vel.x = b.vel.x * (1 - k) + D.x * sp * k; b.vel.z = b.vel.z * (1 - k) + D.z * sp * k;
          b.vel.y = Math.max(b.vel.y, 2 * k);
        }
      }
      if (b.kind === 'flock') {
        // nothing more: flock birds were steered above
      } else if (b.kind === 'lone') {
        b.ang += dt * 0.28;
        const s = b.spot;
        const dx = b.pos.x - A.pos.x, dz = b.pos.z - A.pos.z, dy = b.pos.y - A.pos.y;
        // lone birds circle at their own height; they do not climb to meet you
        const restY = flightFloor(s.x, s.z) + 75 + Math.sin(t * 0.3 + b.ph1) * 8;
        tgt.set(s.x + Math.cos(b.ang) * b.rad, restY, s.z + Math.sin(b.ang) * b.rad);
        dv.subVectors(tgt, b.pos).multiplyScalar(1.5);
        b.vel.x = damp(b.vel.x, dv.x, 2, dt); b.vel.y = damp(b.vel.y, dv.y, 2, dt); b.vel.z = damp(b.vel.z, dv.z, 2, dt);
        // recruit at any altitude: either the flock passes over/under it, or it looks
        // like it is touching the flock on screen (a bird far below lines up with you)
        const rJoin = 170 + 0.3 * Math.min(600, Math.abs(dy)); // a little more forgiving the further above or below it is
        let join = dx * dx + dz * dz < rJoin * rJoin;
        const cam = this.camera;
        if (!join && cam) {
          const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
          const ax = A.pos.x - cx, ay = A.pos.y - cy, az = A.pos.z - cz;
          const bx = b.pos.x - cx, by = b.pos.y - cy, bz = b.pos.z - cz;
          const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz);
          const cosAng = (ax * bx + ay * by + az * bz) / (la * lb || 1);
          // within ~90 m of the lead at the lead's distance from the camera
          // only birds you can actually see (and that show on the radar) join this way
          join = cosAng > Math.cos(Math.atan2(90, la)) && lb < 2000 && Math.hypot(dx, dz) < 500;
        }
        if (join) {
          b.kind = 'flock'; b.slot = this.flockCount++; b.burst = 1.6; this.gathered++;
          this._resetTrail(b);
          this.onRecruit && this.onRecruit(this.gathered);
        }
        b.catchUp = 0;
      } else if (b.kind === 'hunter' || b.kind === 'caught' || b.kind === 'scatter') {
        // flown by the predator logic (predators.js): just move along
        b.catchUp = 0; lift = b.kind === 'hunter' ? (b.soar || 0) : 0;
      } else { // raptor
        const th = b.th;
        b.ang += dt * 0.32;
        b.climb = (b.climb + dt * 7) % Math.max(300, (th.top || 380) - 380);
        tgt.set(th.x + Math.cos(b.ang) * b.rad, groundAt(th.x, th.z) + 320 + b.climb, th.z + Math.sin(b.ang) * b.rad);
        dv.subVectors(tgt, b.pos).multiplyScalar(1.2);
        b.vel.x = damp(b.vel.x, dv.x, 2, dt); b.vel.y = damp(b.vel.y, dv.y, 2, dt); b.vel.z = damp(b.vel.z, dv.z, 2, dt);
        lift = 1; b.catchUp = 0;
      }
      if (CITY) {
        // each bird is stopped by walls too: it slides along a facade or holds off it, and only
        // eases up (a few m/s) if it is somehow caught inside
        const x0 = b.pos.x, z0 = b.pos.z, yb = b.pos.y;
        b.pos.addScaledVector(b.vel, dt);
        // under a bridge deck: its underside is a ceiling
        const ub = underAt(x0, z0);
        if (yb < ub - 2 && b.pos.y > ub - 2.5) { b.pos.y = ub - 2.5; b.vel.y = Math.min(0, b.vel.y); }
        const open = (x, z) => solidFor(x, z, b.pos.y) + 2 < b.pos.y;
        if (!open(b.pos.x, b.pos.z)) {
          if (open(x0, z0)) {
            // turn along the wall and keep flying (towards the side the lead is on), rising a
            // little; for a moment it flies its own way round before it rejoins
            const sp = Math.max(Math.hypot(b.vel.x, b.vel.z), 14);
            let tx, tz;
            if (open(b.pos.x, z0)) { b.pos.z = z0; tx = Math.sign(b.vel.x) || 1; tz = 0; }
            else if (open(x0, b.pos.z)) { b.pos.x = x0; tx = 0; tz = Math.sign(b.vel.z) || 1; }
            else {
              b.pos.x = x0; b.pos.z = z0;
              // head-on into a corner: pick the side towards the lead
              const lx = A.pos.x - x0, lz = A.pos.z - z0, hx = b.vel.x, hz = b.vel.z;
              const side = hx * lz - hz * lx > 0 ? 1 : -1;
              const l = Math.hypot(hx, hz) || 1; tx = -hz / l * side; tz = hx / l * side;
            }
            b.vel.x = tx * sp; b.vel.z = tz * sp; b.vel.y = Math.max(b.vel.y, 3);
            b.detour = { x: tx, z: tz, t: 1.2 };
          } else {
            const top = solidAt(b.pos.x, b.pos.z) + 2.5;
            b.pos.y += Math.min(top - b.pos.y, 6 * dt); b.vel.y = Math.max(b.vel.y, 2);
          }
        }
      } else if (this.solids && b.kind !== 'hunter' && b.kind !== 'caught' && (b.kind === 'flock' || b.pos.distanceToSquared(A.pos) < 1.4e6)) {
        // each bird has its own body: it slides round what is in its way and then rejoins
        b.held = b.held > 0 ? b.held - dt : 0; const r = this.solids.move(b.pos, b.vel, dt, b.lead ? 7 : 5.5); if (r === 2) b.vel.y += 12;
      } else b.pos.addScaledVector(b.vel, dt);
      if (A.low > 0 && b.kind === 'flock') { const w = groundAt(b.pos.x, b.pos.z) + 1.4 + (b.lead ? 0 : (b.phase || 0) * 0.25); if (b.pos.y < w) { b.pos.y = w; if (b.vel.y < 0) b.vel.y = 0; } }
    }

    // separation inside the flock
    const fl = this.birds.filter((b) => b.kind === 'flock');
    for (let i = 0; i < fl.length; i++) for (let j = i + 1; j < fl.length; j++) {
      const a = fl[i].pos, c = fl[j].pos;
      const dx = a.x - c.x, dy = a.y - c.y, dz = a.z - c.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 64 && d2 > 0.01) {
        const d = Math.sqrt(d2), k = (8 - d) * 0.5 * dt * 4 / d;
        const S = this.solids; if (!S || !S.hit(a.x + dx * k, a.y + dy * k, a.z + dz * k, 4)) { a.x += dx * k; a.y += dy * k; a.z += dz * k; } if (!S || !S.hit(c.x - dx * k, c.y - dy * k, c.z - dz * k, 4)) { c.x -= dx * k; c.y -= dy * k; c.z -= dz * k; }      // (never pushed into a trunk)
      }
    }

    // a thermal changes how soaring species fly (they stop flapping and circle); geese, shorebirds,
    // seabirds and songbirds keep flapping straight through it
    const soarLift = this.spec.soarer ? A.lift : 0;
    for (const b of this.birds) this._wings(b, dt, b.kind === 'flock' ? soarLift : b.kind === 'raptor' ? 1 : b.kind === 'hunter' ? (b.soar || 0) : 0, b.kind === 'flock' ? A.lane : 0);
  }

  // Wing behaviour state machine (PRD section 4)
  _wings(b, dt, lift, lane) {
    const rng = this.rng, t = this.time;
    if (b.kind === 'caught') {          // carried off in the talons: limp, wings half folded and trailing
      b.heading = Math.atan2(b.vel.x, -b.vel.z); b.bank = damp(b.bank, 0.4, 2, dt); b.pitch = damp(b.pitch, -0.3, 2, dt);
      b.amp = 0; b.flapping = false;
      b.wing = [-0.45, 0.3, 0.25, 0]; b.wing2 = [0.55, 0.5, 0.2, 0.45]; b.wing3 = [0, 0, -0.3, 0]; b.wing4 = [0, 0, 0, 0];
      return;
    }
    // orientation from velocity
    const hv = Math.hypot(b.vel.x, b.vel.z);
    let newHeading = hv > 0.5 ? Math.atan2(b.vel.x, -b.vel.z) : b.heading;
    if (this.solids && b.kind === 'flock') newHeading = b.heading + Math.max(-3.4 * dt, Math.min(3.4 * dt, angDiff(newHeading, b.heading)));      // even glancing off a rock, a body turns; it does not flip
    const yawRate = angDiff(newHeading, b.heading) / Math.max(dt, 1e-3);
    b.heading = newHeading;
    const spB = this._specOf(b);
    // shearwaters and albatrosses gliding: steep alternating banks, one wingtip near the surface
    const glidey = 1 - Math.min(1, b.amp / Math.max(0.05, spB.flight.amp));
    const dyn = spB.dynSoar ? 0.85 * glidey * Math.sin(this.time * 0.8 + b.ph1 * 0.3) : 0;
    // dunlins, knots and starlings: the whole flock rolls together as a turn sweeps through it,
    // flashing pale bellies and then dark backs
    const flash = (spB.flashRoll || 0) * (b.flash || 0) * 1.1;
    b.bank = damp(b.bank, Math.max(-1.1, Math.min(1.1, yawRate * 0.9 + dyn + flash)), 5, dt);
    // level in ordinary flight (a gentle glide sink or drift up doesn't tip the body); the nose
    // only goes up or down for a real climb or descent, and never steeper than ~35 degrees
    const slope = Math.atan2(b.vel.y, Math.max(hv, 1)), DZ = 0.14;
    const pitchT = Math.sign(slope) * Math.min(0.6, Math.max(0, Math.abs(slope) - DZ) * 1.15);
    b.pitch = damp(b.pitch, pitchT, 2.5, dt);

    // periodic flapping after a randomised glide, plus effort-driven flapping
    b.flapTimer -= dt;
    const F = this._specOf(b).flight;
    // carried by a canyon draft (and for a few seconds after it lets go): the air does the work, so
    // the bird glides, with only a rare short burst of two or three beats, each bird on its own time
    const AN = this.anchor;
    const inDraft = b.kind === 'flock' && AN && (AN.draft || (AN.draftCool || 0) > 3);
    if (inDraft) {
      if (!b.dGlide) { b.dGlide = true; b.flapping = false; b.flapTimer = 4 + rng() * 10; }
      if (!b.flapping && b.flapTimer <= 0) { b.flapping = true; b.flapLeft = (2 + rng()) / Math.max(0.5, b.freq); }
      if (b.flapping) { b.flapLeft -= dt; if (b.flapLeft <= 0) { b.flapping = false; b.flapTimer = 10 + rng() * 5; } }
    } else {
      if (b.dGlide) { b.dGlide = false; b.flapTimer = Math.min(b.flapTimer, 1 + rng() * 2); }
      if (!b.flapping && b.flapTimer <= 0) { b.flapping = true; b.flapLeft = F.flap[0] + rng() * (F.flap[1] - F.flap[0]); }
      if (b.flapping) { b.flapLeft -= dt; if (b.flapLeft <= 0) { b.flapping = false; b.flapTimer = F.glide[0] + rng() * (F.glide[1] - F.glide[0]); } }
    }
    // birds in a V or line keep the leader's rhythm: they start and stop flapping with it, each
    // a moment after the bird ahead, and their beats run back down the line like a wave
    const form = this.spec.formation || 'loose', lead0 = this.birds[0];
    if (b.kind === 'flock' && b.slot > 0 && lead0 && lead0 !== b && form !== 'cloud' && !inDraft) {
      const row = Math.ceil(b.slot / 2), delay = row * (form === 'v' ? 0.14 : 0.3);
      if (t - lead0.flapSince > delay) b.flapping = lead0.flapping;
      const k = form === 'v' ? 2.5 : 0.8;
      const tgt = lead0.phase - row * (form === 'v' ? 0.9 : 1.7);
      b.phase += Math.atan2(Math.sin(tgt - b.phase), Math.cos(tgt - b.phase)) * Math.min(1, k * dt);
    }
    if (b.flapping !== b._wasFlapping) { b.flapSince = t; b._wasFlapping = b.flapping; }
    b.burst = Math.max(0, b.burst - dt);
    const diving = b.vel.y < -5;
    const climbing = b.vel.y > 1.8 && lift < 0.3;
    const catching = b.catchUp > 24;
    const boosting = b.kind === 'flock' && this.anchor.boosting;
    let effort = b.flapping || climbing || catching || boosting || b.burst > 0 ? 1 : 0;
    if (lift > 0.4 && b.burst <= 0) effort *= 0.25; // thermals: wide, slow, mostly soaring
    if (diving) effort = 0;
    if (inDraft) effort = b.flapping ? 1 : 0;           // no climbing, catching-up or boost flapping in a draft
    if (b.kind === 'raptor') effort = b.flapping && rng() < 0.002 ? 1 : 0;
    // no two beats are alike: each has its own strength and length; the first ones of a burst pull hard, the last ones run out into the glide
    const beatN = Math.floor(b.phase / 6.2832 + 0.25);
    if (beatN !== b.beatN) { b.beatN = beatN; b.beatK = 0.84 + 0.32 * rng(); b.beatF = 0.93 + 0.14 * rng(); }
    const beats = (t - (b.flapSince || 0)) * b.freq, left = b.flapping && effort >= 1 && !climbing && !catching && !boosting && b.burst <= 0 ? b.flapLeft * b.freq : 9;
    const ampT = effort * F.amp * (b.burst > 0 || boosting ? 1.25 : 1) * (b.beatK || 1) * (1 + 0.18 * Math.exp(-beats * 0.8)) * (0.45 + 0.55 * Math.min(1, left / 1.6));
    b.amp = damp(b.amp, ampT, 4, dt);
    // a live wingbeat is never metronomic: the rate drifts a few per cent, bird by bird
    const freq = b.freq * (1 + 0.05 * Math.sin(t * 0.63 + b.ph1) + 0.03 * Math.sin(t * 1.71 + b.ph2))
      * (b.beatF || 1) * (b.burst > 0 || boosting ? 1.45 : 1) * (lift > 0.4 ? 0.7 : 1);
    if (b.amp > 0.02) b.phase += dt * freq * 6.2832;
    // ---- wing pose: articulated arm, forearm and hand (see wingGLSL in birds.js)
    const spec = this._specOf(b);
    const st = this._meshOf(b).style;
    const f = b.phase / 6.2832;
    const A = b.amp, an = Math.min(1.3, A / Math.max(0.05, F.amp));   // stroke size, and as a share of full
    // the beat travels out along the wing like a wave: forearm a little behind the arm, the hand
    // and primaries further behind, so the wing curves through every stroke instead of flapping flat
    const ev = stroke(f, st.down), evE = stroke(f - st.lag * 0.8, st.down), evH = stroke(f - st.lag * 1.9, st.down);
    const up = upBell(f, st.down) * an, dn = downBell(f, st.down) * an;
    // glide posture: tucked in a dive, spread wide in a thermal, shut between bursts (bounding flight)
    let poseT = diving ? 0.8 : lift > 0.4 ? -0.6 : 0;
    if (st.bound && !b.flapping && !climbing && !catching && !boosting && b.burst <= 0 && !diving) poseT = 1.15 * st.bound;
    // in a draft: swept back for the fast glide down the street, half tucked swooping in, spread
    // wide on the lift out over the roofs
    if (inDraft && !b.flapping) poseT = b.vel.y > 3 ? -0.7 : b.vel.y < -5 ? 0.45 : 0.3;
    b.pose = damp(b.pose, poseT, inDraft ? 3 : 6, dt);
    const tuck = Math.max(0, b.pose), spread = Math.max(0, -b.pose), glide = Math.max(0, 1 - an);
    const soar = (0.05 + 0.035 * Math.sin(t * 0.9 + b.ph1)) * (lift > 0.4 ? 0.6 : 1) * glide;
    const W = b.wing, W2 = b.wing2;
    // held wings are never still: small corrections all the time, each wing on its own, stronger low over the ground's rough air
    const g1 = Math.sin(t * 2.9 + b.ph1 * 3.1) * Math.sin(t * 0.83 + b.ph2) , g2 = Math.sin(t * 4.3 + b.ph2 * 2.3) * Math.sin(t * 1.07 + b.ph1);
    // shoulder: the main stroke, a little higher at the top than low at the bottom
    W[0] = (st.dihedral + spread * 0.08) * glide + soar + 0.022 * g1 * glide + A * 0.78 * (0.12 + ev) - tuck * 0.12;
    // elbow and hand trail the arm, so the wing bends like a whip through each stroke
    // (absolute stroke angles: arm 0.78, forearm 0.92, hand 1.05 of the amplitude - the tips travel furthest)
    W[1] = A * (0.92 * (0.12 + evE) - 0.78 * (0.12 + ev)) + up * st.fold * 0.25;
    W[2] = st.hand * glide + A * (1.05 * (0.12 + evH) - 0.92 * (0.12 + evE)) - up * st.fold * 0.48 + 0.035 * g2 * glide + spread * 0.05
      + (inDraft ? 0.06 : 0.12) * lane * Math.sin(t * 13 + b.ph2) + 0.04 * Math.sin(t * 2.3 + b.ph1) - tuck * 0.1;
    W[3] = b.bank / 0.6 + 0.16 * g2 * (0.4 + 0.6 * glide);
    // sweep: flex at elbow and wrist on the upstroke, arm reaches forward on the downstroke
    W2[0] = up * st.fold * 0.68 + 0.02 * g1 * glide + tuck * 0.55 + st.sweep * 0.3 * glide - spread * 0.03;
    W2[1] = up * st.fold * 1.25 + 0.05 * g2 * glide + tuck * 1.05 + st.sweep * glide - spread * 0.1;
    W2[2] = st.twist * (1.15 * dn - 1.6 * up) + 0.03 * g1 * glide;
    W2[3] = -0.1 * dn - tuck * 0.05;
    // the body rises on the downstroke and sinks on the upstroke
    b.heave = -0.055 * halfSpanOf(spec) * b.scale * A * stroke(f - 0.15, st.down);
    // ...and rocks a little with each beat: nose up as the wings sweep down, level on the way up
    b.flapPitch = 0.04 * A * stroke(f - 0.3, st.down);
    // tail: spread wide to brake, climb, turn or ride a thermal, closed narrow in fast straight
    // flight and dives; twisted to steer in turns; bobbing a little with the beat
    const turn = Math.min(1, Math.abs(b.bank) / 0.6), W3 = b.wing3, W4 = b.wing4;
    const fanT = Math.max(-0.35, Math.min(1.2, 0.9 * spread + 0.55 * turn + (climbing ? 0.45 : 0) + (catching || boosting ? -0.25 : 0)
      - 0.4 * tuck + 0.1 * glide + 0.06 * Math.sin(t * 0.7 + b.ph1)));
    W3[0] = damp(W3[0], fanT, 3, dt);
    W3[1] = damp(W3[1], -0.45 * b.bank, 4, dt);
    W3[2] = 0.06 * A * stroke(f - 0.35, st.down) - 0.12 * spread + 0.08 * tuck + 0.03 * Math.sin(t * 1.3 + b.ph2);
    // head and neck held steady: they undo the body's rocking and heave, and look toward the horizon
    W3[3] = -(b.flapPitch) - 0.5 * b.pitch;
    W4[0] = -(b.heave || 0) / Math.max(0.1, b.scale) * 0.85;
    // primaries: fingers spread when soaring, slow or turning, closed in a dive and on the upstroke;
    // bent up by the air load of each downstroke
    const fk = spec.wing.tipsU && spec.wing.tipsU.length > 1 ? 1 : 0.25;
    W4[1] = fk * Math.max(-0.1, Math.min(0.6, 0.3 * glide + 0.45 * spread + 0.25 * turn - 0.6 * tuck - 0.35 * up));
    W4[2] = 0.42 * A * dn - 0.2 * A * up + 0.05 * glide * (1 + 0.6 * g1);
    // how much the feather tips shiver: hardly at a calm cruise, more with speed, most in a dive, a boost or rough air
    const sp = Math.hypot(b.vel.x, b.vel.y, b.vel.z) / 42;
    W4[3] = damp(W4[3], Math.min(1.6, 0.16 + 0.55 * Math.max(0, sp - 0.9) + 0.75 * tuck + (diving ? 0.35 : 0) + (boosting ? 0.35 : 0) + 0.5 * Math.min(1, lane) + 0.12 * Math.abs(g1)), 3, dt);
  }

  // Push everything to the GPU. sunDir: THREE.Vector3 toward the sun.
  sync(sunDir) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
    const sc = new THREE.Vector3(), tip = new THREE.Vector3(), hv3 = new THREE.Vector3();
    const t = this.time;
    let i = 0, ti = 0, ip = 0, ir = 0, ih = 0;
    for (const b of this.birds) {
      e.set(b.pitch + (b.flapPitch || 0), -b.heading, -b.bank);
      q.setFromEuler(e); (b._q || (b._q = new THREE.Quaternion())).copy(q);
      sc.setScalar(b.lead && this.hideLead ? 0.0001 : b.scale);   // first-person view: you are the lead bird, so it isn't drawn
      hv3.copy(b.pos); hv3.y += b.heave || 0;
      m.compose(hv3, q, sc);
      const M = this._meshOf(b);
      const j = b.kind === 'raptor' ? ir++ : b.kind === 'hunter' ? ih++ : ip++;
      M.mesh.setMatrixAt(j, m);
      M.aWing.setXYZW(j, b.wing[0], b.wing[1], b.wing[2], b.wing[3]);
      M.aWing2.setXYZW(j, b.wing2[0], b.wing2[1], b.wing2[2], b.wing2[3]);
      M.aWing3.setXYZW(j, b.wing3[0], b.wing3[1], b.wing3[2], b.wing3[3]);
      M.aWing4.setXYZW(j, b.wing4[0], b.wing4[1], b.wing4[2], b.wing4[3]);
      if (M.model && M.model.frames) {
        // the model's flap cycle at this bird's phase, blended towards the glide pose as it stops flapping
        const md = M.model, w = md.dummy.morphTargetInfluences, N = md.frames;
        w.fill(0);
        const a = Math.max(0, Math.min(1, b.amp / Math.max(0.05, M.spec.flight.amp)));
        const f = (((b.phase / 6.2832) % 1) + 1) % 1 * N, i0 = Math.floor(f) % N, i1 = (i0 + 1) % N, u = f - Math.floor(f);
        w[md.glide] += 1 - a; w[i0] += a * (1 - u); w[i1] += a * u;
        md.mesh.setMorphAt(j, md.dummy);
      }
      // adaptive luminance: darker over snow and glare, brighter rim over dark ground
      const g = height(b.pos.x, b.pos.z);
      const bright = smooth(430, 560, g);
      const water = isWater(b.pos.x, b.pos.z) ? 1 : 0;
      if (b.lead) M.aTint.setXY(j, 1.0, 0.5);
      else if (b.kind === 'raptor' || b.kind === 'hunter') M.aTint.setXY(j, 1.0, 0.2);
      else if (b.kind === 'lone') M.aTint.setXY(j, 1.0, 0.5 + 0.4 * Math.sin(t * 3 + b.ph1));
      else M.aTint.setXY(j, 1.0 - 0.15 * bright, (1 - bright) * (1 - water * 0.5) * 0.6);

      // ground shadow: where the sun ray through the bird meets the ground, and the ground's
      // tilt there; it fades with height (a high bird's shadow is soft and faint)
      const g0 = groundAt(b.pos.x, b.pos.z);
      let sx = b.pos.x - sunDir.x * (b.pos.y - g0) / sunDir.y;
      let sz = b.pos.z - sunDir.z * (b.pos.y - g0) / sunDir.y;
      const g1 = height(sx, sz);
      sx = b.pos.x - sunDir.x * (b.pos.y - g1) / sunDir.y;
      sz = b.pos.z - sunDir.z * (b.pos.y - g1) / sunDir.y;
      const gh = height(sx, sz);
      const agl = b.pos.y - gh;
      const hx = (height(sx + 6, sz) - height(sx - 6, sz)) / 12, hz = (height(sx, sz + 6) - height(sx, sz - 6)) / 12;
      const nl = Math.hypot(hx, 1, hz), nx = -hx / nl, ny = 1 / nl, nz = -hz / nl;
      M.aGround.setXYZW(j, nx, ny, nz, nx * sx + ny * gh + nz * sz);
      M.aShadowA.setX(j, isWater(sx, sz) || sunDir.y < 0.05 ? 0 : 0.3 * (1 - smooth(120, 620, agl)) * smooth(0.05, 0.2, sunDir.y));

      // wingtip trails
      if (b.trail && ti < MAX_TRAIL_BIRDS * 2 - 1) {
        const T = b.trail;
        if (T.needSample) {
          T.head = (T.head + 1) % TRAIL_PTS; T.n = Math.min(TRAIL_PTS, T.n + 1);
          for (const [arr, side] of [[T.L, -1], [T.R, 1]]) {
            wingTipLocal(this.spec, b, side, tip, t);
            tip.multiplyScalar(b.scale).applyQuaternion(q.setFromEuler(e)).add(b.pos);
            arr[T.head * 3] = tip.x; arr[T.head * 3 + 1] = tip.y; arr[T.head * 3 + 2] = tip.z;
          }
          T.needSample = false;
        }
        // newest point follows the live tip
        for (const [arr, side] of [[T.L, -1], [T.R, 1]]) {
          wingTipLocal(this.spec, b, side, tip, t);
          tip.multiplyScalar(b.scale).applyQuaternion(q.setFromEuler(e)).add(b.pos);
          arr[T.head * 3] = tip.x; arr[T.head * 3 + 1] = tip.y; arr[T.head * 3 + 2] = tip.z;
        }
        // no trails on birds racing in to join (they would stretch into long zigzag lines)
        const relV = Math.hypot(b.vel.x - this.anchor.vel.x, b.vel.y - this.anchor.vel.y, b.vel.z - this.anchor.vel.z);
        const fade = Math.min(1, (T.n - 1) / 4) * (1 - smooth(14, 30, relV));
        for (const arr of [T.L, T.R]) {
          for (let k = 0; k < TRAIL_PTS - 1; k++) {
            const base = (ti * (TRAIL_PTS - 1) + k) * 2;
            const a0 = (T.head - k + TRAIL_PTS) % TRAIL_PTS, a1 = (T.head - k - 1 + TRAIL_PTS) % TRAIL_PTS;
            const valid = k + 1 < T.n;
            for (let c = 0; c < 3; c++) {
              this.trailPos[base * 3 + c] = arr[a0 * 3 + c];
              this.trailPos[base * 3 + 3 + c] = arr[a1 * 3 + c];
            }
            const segL = Math.hypot(arr[a0 * 3] - arr[a1 * 3], arr[a0 * 3 + 1] - arr[a1 * 3 + 1], arr[a0 * 3 + 2] - arr[a1 * 3 + 2]);
            const al = valid && segL < 9 ? (b.lead ? 0.32 : 0.14) * fade * (this.spec.spirit ? 2.6 : 1) : 0;   // never bridge a jump
            this.trailWarm[base] = this.trailWarm[base + 1] = b.lead ? 1 : 0;
            this.trailAlpha[base] = al * (1 - k / (TRAIL_PTS - 1));
            this.trailAlpha[base + 1] = al * (1 - (k + 1) / (TRAIL_PTS - 1));
          }
          ti++;
        }
      }
      i++;
    }
    // hide unused trail slots
    for (let k = ti * (TRAIL_PTS - 1) * 2; k < this.trailAlpha.length; k++) this.trailAlpha[k] = 0;
    this.P.mesh.count = Math.min(ip, MAX_BIRDS); this.R.mesh.count = Math.min(ir, MAX_BIRDS);
    if (this.H) this.H.mesh.count = Math.min(ih, 8);
    for (const M of [this.P, this.R, this.H]) if (M && M.model) { M.model.mesh.count = M.mesh.count; if (M.model.mesh.morphTexture) M.model.mesh.morphTexture.needsUpdate = true; }
    if (this.birdLights) this.birdLights.update(this.uniforms, this.bounce, this.anchor || (this.birds && this.birds[0] && this.birds[0].pos));
    for (const M of [this.P, this.R, this.H]) { if (!M) continue; M.shadow.count = M.mesh.count; M.mesh.instanceMatrix.needsUpdate = true; M.aWing.needsUpdate = true; M.aWing2.needsUpdate = true; M.aWing3.needsUpdate = true; M.aWing4.needsUpdate = true; M.aTint.needsUpdate = true; M.aGround.needsUpdate = true; M.aShadowA.needsUpdate = true; }
    this.trails.geometry.attributes.position.needsUpdate = true;
    this.trails.geometry.attributes.aAlpha.needsUpdate = true;
    this.trails.geometry.attributes.aWarm.needsUpdate = true;
  }

  // call once per frame before sync: schedules trail samples at a fixed rate
  tickTrails(dt) {
    this._trailAcc = (this._trailAcc || 0) + dt;
    if (this._trailAcc >= TRAIL_DT) {
      this._trailAcc %= TRAIL_DT;
      for (const b of this.birds) if (b.trail) b.trail.needSample = true;
    }
  }
}
