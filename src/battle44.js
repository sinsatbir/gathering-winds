// The ground fight (Normandy map), at both ends of the flight:
//   Utah Beach: German strongpoints along the dunes behind the sea wall (concrete casemates,
//   Tobruk pits, zig-zag trenches with sandbag parapets). Their machine guns rake the sand with
//   tracer; mortars and guns burst on the beach and in the shallows; destroyers and the cruisers
//   answer with direct fire on the dunes; tanks and landing craft on the sand shoot at the bunkers;
//   infantry run up from the craft to the sea wall and fire from it.
//   Along the route: skirmishes in the hedgerow country ahead of the flock, each a German
//   machine-gun post and an American squad trading tracer and rifle fire, with mortar bursts
//   round both and now and then a vehicle burning.
// Every shot comes from something on the ground you can see; nothing lands near the flock (Fx44's
// safe distance), and nobody is ever shown hit.
import * as THREE from 'three';
import { merge, box, cyl, log } from './kit.js';

const rnd = Math.random;
let seed = 7; const srnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);   // the same strongpoints every visit
const CONC = [0.3, 0.29, 0.26, 0], CONC2 = [0.2, 0.19, 0.17, 0], DARK = [0.02, 0.02, 0.02, 0], DITCH = [0.05, 0.042, 0.032, 0], SAND = [0.26, 0.23, 0.17, 5], GUN = [0.06, 0.06, 0.055, 2];

function casemate(L, x, y, z) {     // a squat concrete gun casemate, its embrasure toward the sea (+x)
  box(L, [x, y + 0.6, z], [7, 3.2, 8], CONC); box(L, [x + 0.4, y + 2.4, z], [8.2, 0.7, 9.2], CONC2);
  box(L, [x + 3.55, y + 1.0, z], [0.2, 0.9, 3.0], DARK); log(L, [x + 2.5, y + 1.05, z], [x + 5.3, y + 1.05, z], 0.1, GUN, 6);
  for (const s of [-1, 1]) box(L, [x + 3.4, y + 0.3, z + s * 5.2], [1.6, 1.8, 2.8], CONC2, s * 0.5);    // wing walls
}
function tobruk(L, x, y, z) { cyl(L, [x, y + 0.35, z], 1.6, 1.8, 0.9, CONC, 12); cyl(L, [x, y + 0.82, z], 0.75, 0.75, 0.06, DARK, 10); log(L, [x, y + 1.0, z], [x + 1.4, y + 1.1, z], 0.04, GUN, 4); }
// a zig-zag trench along z from z0 to z1 near x: a dark ditch with sandbag parapets on the sea side
function trench(L, ga, x, z0, z1) {
  let px = x, pz = z0, k = 0;
  while (pz < z1) {
    const nz = pz + 9 + srnd() * 5, nx = x + (k++ % 2 ? 4 : -4) + (srnd() - 0.5) * 2;
    const mx = (px + nx) / 2, mz = (pz + nz) / 2, len = Math.hypot(nx - px, nz - pz), ry = Math.atan2(nx - px, nz - pz), y = ga(mx, mz);
    box(L, [mx, y - 0.2, mz], [1.4, 0.56, len + 0.6], DITCH, ry);
    box(L, [mx + 1.1 * Math.cos(ry), y + 0.3, mz - 1.1 * Math.sin(ry)], [0.9, 0.75, len], SAND, ry, 0, 0.15);
    px = nx; pz = nz;
  }
}

export class Battle44 {
  constructor(scene, groundAt, { waterMask, fx, air, sound, mat, defencesUrl, seaLevel }) {
    Object.assign(this, { groundAt, waterMask, fx, air, sound, mat, seaLevel });
    this.group = new THREE.Group(); this.group.name = 'battle44'; scene.add(this.group);
    this.sps = []; this.beach = []; this.sk = []; this.ok = false;
    fetch(defencesUrl).then((r) => r.json()).then((d) => this._setup(d)).catch(() => {});
  }
  _setup(d) {
    const ga = this.groundAt, wall = d.wall.slice().sort((a, b) => a[1] - b[1]);
    // the beach, row by row: the sea wall's x and where the sand meets the sea
    let lastZ = -1e9;
    for (const [wx, z] of wall) {
      if (z - lastZ < 40) continue; lastZ = z;
      let x = wx + 4; while (x < wx + 900 && ga(x, z) > this.seaLevel + 0.12) x += 5;
      if (x < wx + 900) this.beach.push({ z, wx, sx: x });
    }
    // strongpoints every ~550 m behind the wall, plus the bunkers already on the map
    const L = [];
    let nextZ = -1e9;
    for (const B of this.beach) {
      if (B.z < nextZ) continue; nextZ = B.z + 480 + srnd() * 160;
      const x = B.wx - 40 - srnd() * 30, z = B.z, y = ga(x, z) - 0.8;
      casemate(L, x, y, z); tobruk(L, x + 8, ga(x + 8, z + 26), z + 26); tobruk(L, x + 6, ga(x + 6, z - 30), z - 30);
      trench(L, ga, x + 12, z - 80, z + 80);
      this.sps.push({ x: x + 4, z, y: y + 1.4, next: srnd() * 3, burn: 0 });
    }
    for (const [x, z] of d.bunker) this.sps.push({ x: x + 4, z, y: ga(x, z) + 1.2, next: srnd() * 3, burn: 0 });
    if (L.length) { const m = new THREE.Mesh(merge(L), this.mat); this.group.add(m); }
    this.ok = true;
  }
  // a burst of machine-gun tracer from p0 toward p1 (scattered), with the flash at the muzzle
  _mg(p0, p1, n, near) {
    const fx = this.fx, air = this.air;
    fx.flash(p0.x, p0.y, p0.z, 2.6);
    for (let k = 0; k < n; k++) {
      if (rnd() > 0.45) continue;                                           // every few rounds a tracer
      const tx = p1.x + (rnd() - 0.5) * 30, tz = p1.z + (rnd() - 0.5) * 30, ty = p1.y + (rnd() - 0.3) * 4;
      const dx = tx - p0.x, dy = ty - p0.y, dz = tz - p0.z, L = Math.hypot(dx, dy, dz) || 1, v = 760;
      air._tracer(new THREE.Vector3(p0.x + dx / L * (3 + k * 9), p0.y + dy / L * (3 + k * 9), p0.z + dz / L * (3 + k * 9)), new THREE.Vector3(dx / L * v, dy / L * v, dz / L * v), Math.min(1.6, L / v));
    }
    if (near && this.sound) this.sound.burst(p0.x, p0.y, p0.z, n, 20);
  }
  // a tank or a landing craft's gun on the sand firing at a strongpoint
  _shot(x0, z0, x1, z1, t) {
    const fx = this.fx, y0 = this.groundAt(x0, z0) + 2.2, dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1, v = 760, life = L / v, y1 = this.groundAt(x1, z1) + 1.5;
    fx._glow(x0, y0, z0, 7, 0.14, 0.9);
    fx._smoke(x0, y0, z0, { vx: dx / L * 6, vy: 1.2, vz: dz / L * 6, drag: 0.8, s0: 3, s1: 14, life: 6, a: 0.5, tone: 0.8 });
    fx._glow(x0, y0, z0, 1.4, life, 0.35, { vx: dx / L * v, vy: (y1 - y0) / life, vz: dz / L * v });
    if (this.sound) this.sound.cannon(x0, y0, z0, 0.4);
    fx.pending.push({ at: t + life, x: x1 + (rnd() - 0.5) * 30, z: z1 + (rnd() - 0.5) * 30, big: 0.4 });
  }
  update(t, dt, cam, F) {
    if (!this.ok || dt <= 0) return;
    if (dt > 0.25) dt = 0.016;
    const fx = this.fx, ga = this.groundAt, V = (x, y, z) => new THREE.Vector3(x, y, z), far = (x, z) => Math.hypot(x - cam.x, z - cam.z);
    // ---------------- Utah Beach
    const rows = this.beach.filter((B) => Math.abs(B.z - cam.z) < 2200 && Math.abs(B.wx - cam.x) < 3000);
    if (rows.length) {
      const row = () => rows[Math.floor(rnd() * rows.length)];
      for (const S of this.sps) {
        const d = far(S.x, S.z); if (d > 2600) continue;
        if ((S.next -= dt) <= 0) {                                          // the MG in the strongpoint rakes the sand
          S.next = 1.2 + rnd() * 2.8;
          const B = this.beach.reduce((a, b) => (Math.abs(b.z - S.z) < Math.abs(a.z - S.z) ? b : a));
          const tx = B.wx + 10 + rnd() * Math.max(10, B.sx - B.wx - 10), tz = S.z + (rnd() - 0.5) * 400;
          this._mg(V(S.x + 3, S.y, S.z + (rnd() - 0.5) * 30), V(tx, ga(tx, tz) + 0.5, tz), 8 + Math.floor(rnd() * 8), d < 900);
        }
        if (rnd() < dt * 0.8) { const z = S.z + (rnd() - 0.5) * 150; fx.muzzle(S.x + 10, ga(S.x + 10, z) + 0.6, z); }   // rifles along the trench
        if (S.burn > 0) S.burn -= dt;
      }
      // the navy's direct fire on the dunes, and tanks and craft on the sand shooting at the bunkers
      this.navT = (this.navT || 0) - dt;
      if (this.navT <= 0 && fx.guns.length) {
        this.navT = 2 + rnd() * 2.5;
        const S = this.sps[Math.floor(rnd() * this.sps.length)];
        if (far(S.x, S.z) < 3200) { const g = fx.guns[Math.floor(rnd() * fx.guns.length)]; fx.fireGun(g, S.x - 20 + rnd() * 40, S.z + (rnd() - 0.5) * 120, t, 90);
          if (S.burn <= 0 && rnd() < 0.25) { S.burn = 100; fx._fire(S.x, S.y, S.z, 3.5, 100); } }
      }
      this.tankT = (this.tankT || 0) - dt;
      if (this.tankT <= 0) {
        this.tankT = 0.9 + rnd() * 1.6;
        const B = row(), sx = B.wx + 20 + rnd() * Math.max(10, B.sx - B.wx - 30);
        let best = null; for (const S of this.sps) if (!best || Math.abs(S.z - B.z) < Math.abs(best.z - B.z)) best = S;
        if (best && far(best.x, best.z) > 450) this._shot(sx, B.z, best.x, best.z + (rnd() - 0.5) * 60, t);
      }
      // German mortars and guns bursting on the sand and in the shallows
      this.morT = (this.morT || 0) - dt;
      if (this.morT <= 0) {
        this.morT = 0.6 + rnd() * 1.2;
        const B = row(), wet = rnd() < 0.3, x = wet ? B.sx + 10 + rnd() * 160 : B.wx + 12 + rnd() * Math.max(10, B.sx - B.wx - 12), z = B.z + (rnd() - 0.5) * 40;
        if (far(x, z) > 470) fx._impact(x, z, 0.3 + rnd() * 0.3, wet);
      }
      // infantry coming off the craft, running up the sand to the sea wall
      this.infT = (this.infT || 0) - dt;
      if (this.infT <= 0 && this.air) {
        this.infT = 0.5 + rnd() * 0.7;
        const near = rows.filter((B) => Math.abs(B.z - cam.z) < 1100);
        if (near.length) { const B = near[Math.floor(rnd() * near.length)], z = B.z + (rnd() - 0.5) * 30;
          this.air.addTroop(B.sx - 4 - rnd() * 8, z, B.wx + 5 + rnd() * 3, z + (rnd() - 0.5) * 12, -0.8, 0.6); }
      }
    }
    // ---------------- skirmishes along the route ahead of the flock
    if (F) {
      this.sk = this.sk.filter((K) => t < K.end && far(K.G.x, K.G.z) < 3200);
      this.skT = (this.skT || 0) - dt;
      if (this.skT <= 0 && this.sk.length < 5) {
        this.skT = 3 + rnd() * 3;
        const sx = -F.tz, sz = F.tx;
        for (let k = 0; k < 12; k++) {
          const u = 250 + rnd() * 1700, v = (rnd() < 0.5 ? -1 : 1) * (150 + rnd() * 900);
          const gx = F.x + F.tx * u + sx * v, gz = F.z + F.tz * u + sz * v, a = rnd() * 6.28, r = 140 + rnd() * 130, axp = gx + Math.cos(a) * r, azp = gz + Math.sin(a) * r;
          if (this.waterMask(gx, gz) || this.waterMask(axp, azp) || far(gx, gz) < 420 || far(axp, azp) < 420) continue;
          const K = { G: V(gx, ga(gx, gz) + 1.0, gz), A: V(axp, ga(axp, azp) + 1.0, azp), end: t + 60 + rnd() * 40, mg: rnd() * 2, us: rnd(), mor: 2 + rnd() * 3 };
          this.sk.push(K);
          if (this.air) for (let i = 0; i < 6; i++) { const ox = (rnd() - 0.5) * 40, oz = (rnd() - 0.5) * 40; this.air.addTroop(axp + ox * 2, azp + oz * 2, axp + ox, azp + oz, (gx - axp) / r, (gz - azp) / r); }
          if (rnd() < 0.3) fx._fire(axp + (rnd() - 0.5) * 40, ga(axp, azp) + 1, azp + (rnd() - 0.5) * 40, 3, 90);
          break;
        }
      }
      for (const K of this.sk) {
        const dG = far(K.G.x, K.G.z);
        if ((K.mg -= dt) <= 0) { K.mg = 1.4 + rnd() * 2.2; this._mg(K.G, K.A, 7 + Math.floor(rnd() * 8), dG < 800); }
        if ((K.us -= dt) <= 0) { K.us = 0.4 + rnd() * 1.2; const ox = (rnd() - 0.5) * 40, oz = (rnd() - 0.5) * 40;
          if (rnd() < 0.3) this._mg(V(K.A.x + ox, K.A.y, K.A.z + oz), K.G, 4, false); else fx.muzzle(K.A.x + ox, K.A.y, K.A.z + oz); }
        if ((K.mor -= dt) <= 0) { K.mor = 2.5 + rnd() * 4; const P = rnd() < 0.55 ? K.G : K.A, x = P.x + (rnd() - 0.5) * 110, z = P.z + (rnd() - 0.5) * 110;
          if (far(x, z) > 460 && !this.waterMask(x, z)) fx._impact(x, z, 0.25 + rnd() * 0.25); }
      }
    }
  }
}
