// The fight off Utah Beach (Normandy map): columns of Shermans, half-tracks, trucks and jeeps rolling
// off the sand, along the beach and up the exit causeways inland, and German tanks dug in behind the
// hedges and dunes 0.7-1.5 km west, the two sides trading fire: a flash and a puff at the gun, the
// glowing shot streaking across, a burst where it lands. The Germans never hit anything; now and
// then a German tank is knocked out and burns (it is back, unseen, a couple of minutes later).
// All shots land well away from the flock (Fx44 keeps the safe distance).
import * as THREE from 'three';
import { merge, BURNT } from './kit.js';
import { VEH } from './ww2.js';

const g = (E, N) => [E - 394000, 6924500 - N];          // Lambert-93 to game coords
const EXIT2 = [[397950, 6930150], [397450, 6930250], [396700, 6930350], [396000, 6930550], [395450, 6930700], [395190, 6930200], [394440, 6929616], [393840, 6929144], [393270, 6928240]].map((p) => g(...p));
const EXIT1 = [[397500, 6929250], [396900, 6929250], [396500, 6929150], [395990, 6929008], [395300, 6928700], [394600, 6928300]].map((p) => g(...p));
const GERMANS = [[396350, 6930950, 'panzer4'], [395800, 6929750, 'stug'], [396450, 6929450, 'panzer4'], [396000, 6931500, 'stug'], [395550, 6930250, 'panzer4'], [396800, 6928650, 'stug'], [395200, 6929250, 'panzer4']];
const MIX = ['sherman', 'sherman', 'halftrack', 'sherman', 'truck', 'halftrack', 'sherman', 'jeep', 'halftrack', 'sherman'];
const rnd = Math.random;

function poly(pts) {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const at = (s) => { s = Math.max(0, Math.min(cum[cum.length - 1] - 0.01, s)); let i = 0; while (cum[i + 1] < s) i++;
    const u = (s - cum[i]) / (cum[i + 1] - cum[i]), [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    return { x: ax + (bx - ax) * u, z: az + (bz - az) * u, h: Math.atan2(bx - ax, bz - az) }; };
  return { at, len: cum[cum.length - 1] };
}

export class Ground44 {
  constructor(scene, uniforms, groundAt, { mat, fx, defencesUrl }) {
    Object.assign(this, { groundAt, fx, mat });
    this.group = new THREE.Group(); this.group.name = 'ground44'; scene.add(this.group);
    this.o = new THREE.Object3D(); this.movers = []; this.paths = [];
    const geo = {};
    const mesh = (k, n, wreck = false) => { const m = new THREE.InstancedMesh(geo[k + wreck] || (geo[k + wreck] = merge(VEH[k](wreck), wreck ? BURNT : null)), mat, n); m.frustumCulled = false; m.count = 0; this.group.add(m); return m; };
    this.meshes = { sherman: mesh('sherman', 40), halftrack: mesh('halftrack', 30), truck: mesh('truck', 12), jeep: mesh('jeep', 12),
      panzer4: mesh('panzer4', 6), stug: mesh('stug', 6), panzer4w: mesh('panzer4', 6, true), stugw: mesh('stug', 6, true) };
    this.germans = GERMANS.map(([E, N, kind]) => { const [x, z] = g(E, N); return { x, z, kind, alive: true, back: 0, next: 4 + rnd() * 10, rot: Math.PI / 2 + (rnd() - 0.5) * 0.6 }; });
    // the beach lanes come from the sea wall line (on the sand just seaward of it)
    fetch(defencesUrl).then((r) => r.json()).then((d) => this._paths(d.wall)).catch(() => this._paths([]));
  }
  _paths(wall) {
    const sand = (n0, n1, north) => { const L = wall.filter(([, z]) => z <= 6924500 - n0 && z >= 6924500 - n1).map(([x, z]) => [x + 28, z]); L.sort((a, b) => (north ? b[1] - a[1] : a[1] - b[1])); return L.filter((p, i) => i % 2 === 0); };
    const lanes = [EXIT2, EXIT1];
    const s1 = sand(6929300, 6930150, false); if (s1.length > 2) lanes.push([...s1.reverse(), ...EXIT2.slice(1)]);
    const s2 = sand(6930150, 6931700, true); if (s2.length > 2) lanes.push([...s2.reverse(), ...EXIT2.slice(1)]);
    const per = [12, 7, 6, 6];
    lanes.forEach((L, k) => {
      const P = poly(L); this.paths.push(P);
      for (let i = 0; i < per[k]; i++) this.movers.push({ path: P, s: P.len - i * (P.len / per[k]) * (k < 2 ? 0.55 : 0.9), v: 4.5 + rnd() * 1.5, kind: MIX[(i + k * 3) % MIX.length], next: 3 + rnd() * 8 });
    });
  }
  update(t, dt, cam) {
    if (dt <= 0 || dt > 0.25) dt = 0.016;
    const o = this.o, n = {}; for (const k in this.meshes) n[k] = 0;
    const put = (k, x, z, rot, tilt = 0) => { const m = this.meshes[k]; if (n[k] >= m.instanceMatrix.count) return; o.position.set(x, this.groundAt(x, z) - 0.05, z); o.rotation.set(tilt, rot, tilt * 0.5); o.scale.set(1, 1, 1); o.updateMatrix(); m.setMatrixAt(n[k]++, o.matrix); };
    // the columns roll on; at the end of a road they start again from the sand
    for (const M of this.movers) {
      M.s += M.v * dt; if (M.s > M.path.len) M.s -= M.path.len;
      const p = M.path.at(M.s); M.x = p.x; M.z = p.z; M.h = p.h;
      put(M.kind, p.x, p.z, p.h, Math.sin(t * 2 + M.s) * 0.01);
    }
    // the German tanks: alive and firing, or burning wrecks; a knocked-out one is replaced unseen later
    for (const G of this.germans) {
      if (!G.alive && t > G.back && Math.hypot(G.x - cam.x, G.z - cam.z) > 1500) G.alive = true;
      put(G.alive ? G.kind : G.kind + 'w', G.x, G.z, G.rot);
    }
    for (const k in this.meshes) { const m = this.meshes[k]; m.count = n[k]; m.visible = n[k] > 0; m.instanceMatrix.needsUpdate = true; }
    if (!this.fx) return;
    // the duel: Shermans fire at the nearest live German tank in range; the Germans answer
    for (const M of this.movers) {
      if (M.kind !== 'sherman' || M.x === undefined || t < M.next) continue;
      M.next = t + 5 + rnd() * 7;
      let best = null, bd = 1900;
      for (const G of this.germans) { if (!G.alive) continue; const d = Math.hypot(G.x - M.x, G.z - M.z); if (d < bd) { bd = d; best = G; } }
      if (best) this._shot(M.x, M.z, M.h, best.x, best.z, t, best);
    }
    for (const G of this.germans) {
      if (!G.alive || t < G.next) continue;
      G.next = t + 7 + rnd() * 8;
      const cand = this.movers.filter((M) => M.x !== undefined && Math.hypot(M.x - G.x, M.z - G.z) < 1900);
      if (cand.length) { const M = cand[Math.floor(rnd() * cand.length)]; this._shot(G.x, G.z, G.rot, M.x + (rnd() - 0.5) * 60, M.z + (rnd() - 0.5) * 60, t, null); }
    }
  }
  _shot(x0, z0, h, x1, z1, t, target) {
    const F = this.fx, y0 = this.groundAt(x0, z0) + 2.1, bx = x0 + Math.sin(h) * 4.2, bz = z0 + Math.cos(h) * 4.2;
    const dx = x1 - bx, dz = z1 - bz, L = Math.hypot(dx, dz) || 1, y1 = this.groundAt(x1, z1) + 1.5, v = 760, life = L / v;
    F._glow(bx, y0, bz, 7, 0.14, 0.9);
    F._smoke(bx, y0, bz, { vx: dx / L * 6, vy: 1.2, vz: dz / L * 6, drag: 0.8, s0: 3, s1: 14, life: 6, a: 0.5, tone: 0.8 });
    F._glow(bx, y0, bz, 1.4, life, 0.35, { vx: dx / L * v, vy: (y1 - y0) / life, vz: dz / L * v });
    if (F.sound) F.sound.cannon(bx, y0, bz, 0.4);
    const hit = target && rnd() < 0.14, mx = hit ? 0 : (rnd() - 0.5) * 50, mz = hit ? 0 : (rnd() - 0.5) * 50;
    F.pending.push({ at: t + life, x: x1 + mx, z: z1 + mz, big: hit ? 0.8 : 0.35, then: hit ? () => { target.alive = false; target.back = t + 140 + rnd() * 60; F._fire(target.x, this.groundAt(target.x, target.z) + 1.5, target.z, 3.5, 130); } : null });
  }
}
