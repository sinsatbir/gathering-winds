// Predators. A few hunting grounds lie along the route (near the slopes), each the territory of
// a peregrine falcon or a golden eagle, matched to the flock's size. Inside one, the predator
// lines up and stoops through the flock; if its line crosses the flock it takes one bird, most
// likely a straggler at the edge (a tight, fast-turning flock confuses it). It comes round again
// every few seconds until the flock is out of its territory. It can't be fought: turn off its
// line, boost, climb or dive, and get clear. A caught bird is carried off; sometimes the bird
// only scatters and turns up later further along the route, waiting to rejoin.
import * as THREE from 'three';
import { ROUTE, groundAt } from './world.js';
import { HUNTERS, hunterFor, halfSpanOf } from './birds.js';

const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const LEVELS = {
  rare: { zones: 2, p: 0.5, rest: [12, 18], passes: 3 },
  normal: { zones: 4, p: 0.78, rest: [8, 14], passes: 5 },
};

export class Predators {
  constructor(flock, rng) {
    this.flock = flock; this.rng = rng; this.level = 'rare'; this.zones = [];
    this.hunter = null; this.state = 'none'; this.zone = null; this.events = [];
    this.lost = 0; this.scattered = 0; this.alarm = 0;
  }

  // a new stage or a new flock species: lay out the hunting grounds and pick the predator
  setup(speciesKey) {
    this.who = hunterFor(speciesKey);
    this._clearHunter();
    this.zones = [];
    if (!this.who || this.level === 'off' || !ROUTE || ROUTE.length < 4) { this.flock.setHunter(null); return; }
    this.flock.setHunter(HUNTERS[this.who.type]);
    const L = LEVELS[this.level], n = L.zones;
    for (let i = 0; i < n; i++) {
      const f = (i + 0.7 + this.rng() * 0.6) / (n + 0.6);
      const k = Math.min(ROUTE.length - 2, Math.max(1, Math.floor(f * ROUTE.length)));
      const [x, z] = ROUTE[k], [x1, z1] = ROUTE[k + 1], dl = Math.hypot(x1 - x, z1 - z) || 1;
      const side = (this.rng() - 0.5) * 500;
      this.zones.push({ x: x - (z1 - z) / dl * side, z: z + (x1 - x) / dl * side, r: 700 + this.rng() * 250, found: false, passes: 0 });
    }
  }
  setLevel(lv, speciesKey) { this.level = lv; this.setup(speciesKey); }
  reset(speciesKey) { this.lost = 0; this.scattered = 0; this.events = []; this.setup(speciesKey); }

  _clearHunter() {
    if (this.hunter) this.flock.removeBird(this.hunter);
    if (this.prey && this.prey.kind === 'caught') this.flock.removeBird(this.prey);
    this.hunter = null; this.prey = null; this.state = 'none'; this.zone = null; this.alarm = 0; this.flock.alarm = 0;
  }

  _spawnHunter(zone) {
    const b = this.flock.addHunter(), A = this.flock.anchor;
    b.pos.set(zone.x + 300, Math.max(A.pos.y, groundAt(zone.x, zone.z)) + 320, zone.z);
    b.vel.set(0, 0, -20); b.ang = 0;
    this.hunter = b; this.zone = zone; this.state = 'circle'; this.t = 0;
  }

  // the flock's straggler: the bird furthest from the others (never the lead)
  _pickTarget() {
    const F = this.flock.birds.filter((b) => b.kind === 'flock');
    if (F.length < 2) return null;
    const c = new THREE.Vector3(); for (const b of F) c.add(b.pos); c.divideScalar(F.length);
    let best = null, bd = -1;
    for (const b of F) { if (b.lead) continue; const d = b.pos.distanceTo(c) * (0.7 + this.rng() * 0.6); if (d > bd) { bd = d; best = b; } }
    return best;
  }

  _steer(b, tx, ty, tz, speed, turn, dt) {
    const dx = tx - b.pos.x, dy = ty - b.pos.y, dz = tz - b.pos.z, l = Math.hypot(dx, dy, dz) || 1;
    // limited turn rate: once committed it can't follow a sharp dodge
    const cur = b.vel.clone(), want = new THREE.Vector3(dx / l, dy / l, dz / l).multiplyScalar(speed);
    const k = Math.min(1, turn * dt);
    b.vel.lerp(want, k);
    if (cur.lengthSq() > 1) b.vel.setLength(THREE.MathUtils.lerp(cur.length(), speed, Math.min(1, dt * 1.5)));
    return l;
  }

  update(dt, active, onEvent) {
    const A = this.flock.anchor, fl = this.flock;
    this.alarm = Math.max(0, this.alarm - dt * 0.15); fl.alarm = this.alarm;
    if (!this.who || this.level === 'off' || !active) { if (this.hunter && !active) { /* paused-ish: leave as is */ } return; }
    const L = LEVELS[this.level];
    // the zone we're in (or the nearest ahead within sight) owns the predator
    let inZone = null, near = null, nd = 1e9;
    for (const z of this.zones) {
      const d = Math.hypot(A.pos.x - z.x, A.pos.z - z.z);
      if (d < z.r) inZone = z;
      if (d < nd) { nd = d; near = z; }
    }
    if (!this.hunter && near && nd < near.r + 2200) this._spawnHunter(near);
    if (this.hunter && this.zone !== near && this.state === 'circle' && nd < near.r + 2200) { this.zone = near; }
    const b = this.hunter;
    if (!b) return;
    const Z = this.zone, sp = this.who.type === 'peregrine' ? 1 : 0.8;
    this.t += dt;
    switch (this.state) {
      case 'circle': {             // soaring over its ground, watching
        b.soar = 1;
        b.ang = (b.ang || 0) + dt * 0.25;
        const tx = Z.x + Math.cos(b.ang) * 260, tz = Z.z + Math.sin(b.ang) * 260;
        const ty = Math.max(groundAt(tx, tz) + 260, A.pos.y + 220);
        this._steer(b, tx, ty, tz, 24 + Math.min(50, Math.hypot(b.pos.x - Z.x, b.pos.z - Z.z) / 15), 1.2, dt);
        if (inZone === Z && Z.passes < L.passes) {
          if (!Z.found) { Z.found = true; onEvent && onEvent('spotted', { zone: Z, who: this.who }); }
          this.state = 'stalk'; this.t = 0; this.alarm = 1;
          onEvent && onEvent('stalk', { b });
        }
        break;
      }
      case 'stalk': {             // gets into position: off to one side, above (falcon) or level (eagle)
        b.soar = 0;
        const side = (b.stalkSide = b.stalkSide || (this.rng() < 0.5 ? 1 : -1));
        const ch = Math.cos(A.heading), sh = Math.sin(A.heading);
        const ox = A.pos.x + (ch * side * 240) + sh * 260, oz = A.pos.z + (sh * side * 240) - ch * 260;   // ahead and off to one side, where you can see it
        const oy = A.pos.y + (this.who.type === 'peregrine' ? 55 : 15);
        const d = this._steer(b, ox, oy, oz, 70 * sp + Math.hypot(A.vel.x, A.vel.z), 1.6, dt);
        this.alarm = 1;
        if (d < 90 || this.t > 7) {
          this.state = 'attack'; this.t = 0; b.stalkSide = 0;
          this.target = this._pickTarget();
          this.minD = 1e9; this.start = b.pos.distanceTo(A.pos);
          onEvent && onEvent('attack', { b });
          if (fl.spec.formation === 'cloud' && fl._fs) fl._fs.waveT = 0;    // the murmuration flinches
        }
        break;
      }
      case 'attack': {            // the stoop: committed to a line through where the flock will be
        b.soar = 0; this.alarm = 1;
        const tgt = this.target && this.target.kind === 'flock' ? this.target : fl.birds[0];
        const speed = (this.who.type === 'peregrine' ? 105 : 78);
        const lead = Math.min(3, tgt.pos.distanceTo(b.pos) / speed);
        // it turns hard to line up, then is committed: it can only bend its line a little
        this._steer(b, tgt.pos.x + tgt.vel.x * lead, tgt.pos.y + tgt.vel.y * lead, tgt.pos.z + tgt.vel.z * lead, speed, this.t < 1.2 ? 4 : 0.9, dt);
        // closest approach to any flock bird (not the lead)
        let cb = null, cd = 1e9;
        for (const q of fl.birds) if (q.kind === 'flock' && !q.lead) { const d = q.pos.distanceTo(b.pos); if (d < cd) { cd = d; cb = q; } }
        const catchR = (halfSpanOf(fl.hunterSpec) + halfSpanOf(fl.spec)) * 0.9;
        if (cd < this.minD) { this.minD = cd; this.closest = cb; }
        const passed = this.minD < catchR * 3 && cd > this.minD + 20;
        if (passed || this.t > 9 || b.pos.distanceTo(A.pos) > this.start + 600) {
          Z.passes++;
          let p = L.p * (fl.spec.formation === 'cloud' && fl.gathered > 12 ? 0.6 : 1) * (A.boosting ? 0.85 : 1);
          if (this.closest !== this.target) p *= 0.75;            // it was after another bird
          const hit = this.minD < catchR && this.closest && this.rng() < p;
          if (hit) this._strike(this.closest, onEvent);
          else { onEvent && onEvent('miss', { d: this.minD }); this.state = 'recover'; }
          this.rest = L.rest[0] + this.rng() * (L.rest[1] - L.rest[0]); this.t = 0;
          if (this.state === 'attack') this.state = 'recover';
        }
        break;
      }
      case 'recover': {           // swings away, climbs, comes round again if the flock is still here
        b.soar = 0.5;
        const away = new THREE.Vector3(b.vel.x, 0, b.vel.z).normalize();
        this._steer(b, b.pos.x + away.x * 300 + Math.cos(this.t * 0.6) * 200, A.pos.y + 240, b.pos.z + away.z * 300 + Math.sin(this.t * 0.6) * 200, 40, 0.8, dt);
        if (this.t > this.rest) {
          const still = Math.hypot(A.pos.x - Z.x, A.pos.z - Z.z) < Z.r * 1.25;
          this.state = still && Z.passes < L.passes ? 'stalk' : 'circle'; this.t = 0;
          if (this.state === 'stalk') onEvent && onEvent('stalk', { b }); else onEvent && onEvent('clear', {});
        }
        break;
      }
      case 'carry': {             // off with its catch, back to its ground
        b.soar = 0;
        const out = new THREE.Vector3(b.pos.x - A.pos.x, 0, b.pos.z - A.pos.z).normalize();
        this._steer(b, b.pos.x + out.x * 400, Math.max(b.pos.y, groundAt(b.pos.x, b.pos.z) + 150), b.pos.z + out.z * 400, 34, 1, dt);
        const P = this.prey;
        if (P) { P.pos.copy(b.pos); P.pos.y -= halfSpanOf(fl.hunterSpec) * 0.35; P.vel.copy(b.vel); }
        if (this.t > 14 || b.pos.distanceTo(A.pos) > 1600) {
          if (P) fl.removeBird(P); this.prey = null;
          this.state = 'circle'; this.t = 0; onEvent && onEvent('clear', {});
        }
        break;
      }
    }
    // scattered birds: flee, then turn up again further along the route
    for (const q of fl.birds) {
      if (q.kind !== 'scatter') continue;
      q.scT = (q.scT || 0) + dt;
      q.vel.setLength(Math.max(q.vel.length(), 48));
      q.vel.y = Math.max(-8, Math.min(8, q.vel.y));
      if (q.scT > 7 || q.pos.distanceTo(A.pos) > 900) fl.makeLone(q, this._spotAhead(A));
    }
    // the flock keeps out of the ground while fleeing etc.
    if (b.pos.y < groundAt(b.pos.x, b.pos.z) + 25) b.pos.y = groundAt(b.pos.x, b.pos.z) + 25;
  }

  _strike(victim, onEvent) {
    const fl = this.flock, b = this.hunter;
    const scatter = this.who.rival || this.rng() < 0.35;
    if (scatter) {
      fl.dropFromFlock(victim, 'scatter');
      const away = victim.pos.clone().sub(b.pos).setY(0).normalize();
      victim.vel.set(away.x * 55, 6, away.z * 55); victim.scT = 0;
      this.scattered++; this.state = 'recover';
      onEvent && onEvent('scatter', { victim });
    } else {
      fl.dropFromFlock(victim, 'caught');
      this.prey = victim; this.lost++; fl.lost = (fl.lost || 0) + 1;
      this.state = 'carry'; this.t = 0;
      onEvent && onEvent('caught', { victim });
    }
  }

  _spotAhead(A) {
    if (!ROUTE) return { x: A.pos.x, z: A.pos.z };
    let bi = 0, bd = 1e18;
    for (let i = 0; i < ROUTE.length; i++) { const d = (ROUTE[i][0] - A.pos.x) ** 2 + (ROUTE[i][1] - A.pos.z) ** 2; if (d < bd) { bd = d; bi = i; } }
    let i = bi, dist = 0, want = 2500 + this.rng() * 2000;
    while (i < ROUTE.length - 1 && dist < want) { dist += Math.hypot(ROUTE[i + 1][0] - ROUTE[i][0], ROUTE[i + 1][1] - ROUTE[i][1]); i++; }
    const side = (this.rng() - 0.5) * 400;
    return { x: ROUTE[i][0] + side, z: ROUTE[i][1] - side * 0.5 };
  }

  // for the HUD
  threat() {
    const b = this.hunter;
    if (!b || !['stalk', 'attack'].includes(this.state)) return null;
    return { x: b.pos.x, y: b.pos.y, z: b.pos.z, state: this.state };
  }
  hunterPos() { return this.hunter ? { x: this.hunter.pos.x, z: this.hunter.pos.z, state: this.state } : null; }
}

// a puff of feathers where a bird was struck, drifting down
export class FeatherPuff {
  constructor(scene) {
    this.n = 40; this.pos = new Float32Array(this.n * 3); this.vel = new Float32Array(this.n * 3); this.life = new Float32Array(this.n);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.col = new Float32Array(this.n * 3); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.6, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
    this.pts.frustumCulled = false; this.pts.visible = false; scene.add(this.pts); this.k = 0;
  }
  burst(p, spec, count = 16) {
    const c = spec.col && spec.col.body ? spec.col.body : null;
    for (let i = 0; i < count; i++) {
      const j = this.k++ % this.n;
      this.pos.set([p.x, p.y, p.z], j * 3);
      this.vel.set([(Math.random() - 0.5) * 14, Math.random() * 6, (Math.random() - 0.5) * 14], j * 3);
      const w = Math.random() < 0.5;
      this.col.set(w || !c ? [0.92, 0.9, 0.86] : [c.r ?? c[0] ?? 0.5, c.g ?? c[1] ?? 0.5, c.b ?? c[2] ?? 0.5], j * 3);
      this.life[j] = 3 + Math.random() * 2;
    }
    this.pts.visible = true;
  }
  update(dt) {
    if (!this.pts.visible) return;
    let any = false;
    for (let j = 0; j < this.n; j++) {
      if (this.life[j] <= 0) { this.pos[j * 3 + 1] = -1e5; continue; }
      any = true; this.life[j] -= dt;
      const v = this.vel; v[j * 3] *= 1 - dt * 1.2; v[j * 3 + 2] *= 1 - dt * 1.2; v[j * 3 + 1] += (-2.2 - v[j * 3 + 1]) * dt * 1.5;
      this.pos[j * 3] += v[j * 3] * dt + Math.sin(this.life[j] * 5 + j) * dt * 2; this.pos[j * 3 + 1] += v[j * 3 + 1] * dt; this.pos[j * 3 + 2] += v[j * 3 + 2] * dt;
    }
    this.pts.geometry.attributes.position.needsUpdate = true; this.pts.geometry.attributes.color.needsUpdate = true;
    if (!any) this.pts.visible = false;
  }
}
