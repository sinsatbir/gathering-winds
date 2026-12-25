// Weather balloons in light round cages, an instrument box hanging below. Some float at height,
// drifting with the wind and bobbing; others are launched from the valley floor and rise at a few
// metres a second, swelling as the air thins, until they climb out of sight. Any bird of the
// flock that touches a cage knocks it away: it spins, swings and slowly settles. No score.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROUTE, windAt, flightFloor, groundAt, CEIL } from './world.js';
import { LANDMARKS } from './places.js';
import { balloonSkin, steelTex, sondeTex, chuteTex } from './craft-textures.js';

const N = 4;               // balloons around the flock at any time, and only one in sight as a flight begins
const R = 13;              // balloon radius, metres (drawn at the game's bird scale)

function cageGeometry() {
  const parts = [], rc = R * 1.14, tube = 0.32;
  for (let k = 0; k < 4; k++) {               // four meridian hoops
    const t = new THREE.TorusGeometry(rc, tube, 6, 48); t.rotateY((k / 4) * Math.PI); parts.push(t);
  }
  for (const y of [0, -0.55, 0.55]) {          // equator and two latitude hoops
    const r = rc * Math.sqrt(1 - y * y), t = new THREE.TorusGeometry(r, tube, 6, 44); t.rotateX(Math.PI / 2); t.translate(0, y * rc, 0); parts.push(t);
  }
  for (const y of [1, -1]) { const hub = new THREE.SphereGeometry(0.9, 10, 6); hub.translate(0, y * rc, 0); parts.push(hub); }   // where the hoops meet
  return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)), false);
}
// what hangs below: the neck, the cord, a small parachute, the instrument box and its antenna
function payloadGeometry() {
  const rc = R * 1.14, top = -rc;
  const ni = (g) => (g.index ? g.toNonIndexed() : g);
  const neck = new THREE.CylinderGeometry(0.5, 0.9, 3, 10); neck.translate(0, -R * 1.02 - 1, 0);
  const cord = new THREE.CylinderGeometry(0.1, 0.1, R * 1.9, 4); cord.translate(0, top - R * 0.95, 0);
  const chute = new THREE.SphereGeometry(2.6, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2.4); chute.scale(1, 0.7, 1); chute.translate(0, top - R * 0.55, 0);
  const box = new THREE.BoxGeometry(2.6, 3.2, 2.6); box.translate(0, top - R * 1.9 - 1.6, 0);
  const ant = new THREE.CylinderGeometry(0.08, 0.08, 3.5, 4); ant.translate(0, top - R * 1.9 - 4.9, 0);
  return mergeGeometries([ni(neck), ni(cord), ni(chute), ni(box), ni(ant)], true);
}

export class Balloons {
  constructor(scene, rng) {
    this.rng = rng; this.enabled = true; this.list = [];
    // a latex balloon, a little pear-shaped: it narrows into the neck at the bottom
    const sphere = new THREE.SphereGeometry(R, 40, 26); const sp = sphere.attributes.position;
    for (let i = 0; i < sp.count; i++) { const y = sp.getY(i) / R; const k = y < -0.55 ? 1 - Math.pow((-0.55 - y) / 0.45, 1.6) * 0.62 : 1; sp.setX(i, sp.getX(i) * k); sp.setZ(i, sp.getZ(i) * k); sp.setY(i, sp.getY(i) * (y > 0 ? 1.06 : 1)); }
    sphere.computeVertexNormals();
    const skin = new THREE.MeshPhysicalMaterial({ map: balloonSkin(), roughness: 0.38, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.35, sheen: 0.4, sheenColor: new THREE.Color(0xfff4dd), transparent: true, opacity: 0.94 });
    this.ball = new THREE.InstancedMesh(sphere, skin, N);
    const steel = steelTex(); steel.repeat.set(10, 1);
    this.cage = new THREE.InstancedMesh(cageGeometry(), new THREE.MeshStandardMaterial({ map: steel, color: 0xc8ccd0, roughness: 0.4, metalness: 0.7 }), N);
    const dark = new THREE.MeshStandardMaterial({ color: 0x3a3630, roughness: 0.8 });
    this.payload = new THREE.InstancedMesh(payloadGeometry(), [
      new THREE.MeshStandardMaterial({ color: 0xc9a467, roughness: 0.5 }), dark,
      new THREE.MeshStandardMaterial({ map: chuteTex(), roughness: 0.7, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ map: sondeTex(), roughness: 0.85 }), dark,
    ], N);
    for (const m of [this.ball, this.cage, this.payload]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; scene.add(m); }
    // launch sites: villages along the valley
    this.sites = LANDMARKS.filter((L) => L.type === 'village').map((L) => ({ x: L.x, z: L.z }));
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._p = new THREE.Vector3();
    this.hits = 0; this.onHit = null; this.size = 1;   // size: scale to the birds (set each frame)
  }

  // a spot along the route ahead of (or around) the flock
  _routeSpot(A, ahead) {
    if (!ROUTE || !ROUTE.length) return { x: A.pos.x + (this.rng() - 0.5) * 3000, z: A.pos.z + (this.rng() - 0.5) * 3000 };
    let bi = 0, bd = 1e18;
    for (let i = 0; i < ROUTE.length; i++) { const d = (ROUTE[i][0] - A.pos.x) ** 2 + (ROUTE[i][1] - A.pos.z) ** 2; if (d < bd) { bd = d; bi = i; } }
    // route points are roughly evenly spaced: walk ahead by distance
    let i = bi, dist = 0;
    while (i < ROUTE.length - 1 && dist < ahead) { dist += Math.hypot(ROUTE[i + 1][0] - ROUTE[i][0], ROUTE[i + 1][1] - ROUTE[i][1]); i++; }
    const side = (this.rng() - 0.5) * 700;
    const j = Math.min(ROUTE.length - 1, i + 1), dx = ROUTE[j][0] - ROUTE[i][0] || 1, dz = ROUTE[j][1] - ROUTE[i][1], l = Math.hypot(dx, dz) || 1;
    return { x: ROUTE[i][0] - dz / l * side, z: ROUTE[i][1] + dx / l * side };
  }

  _spawn(b, A, first, i = 0) {
    const rng = this.rng, rising = !first && rng() < 0.35 && this.sites.length;
    let s;
    if (rising) {
      // the nearest few villages ahead of the flock
      const near = this.sites.map((v) => ({ v, d: Math.hypot(v.x - A.pos.x, v.z - A.pos.z) })).filter((o) => o.d > 500 && o.d < 6000).sort((a, b) => a.d - b.d);
      s = near.length ? near[Math.floor(rng() * Math.min(3, near.length))].v : this._routeSpot(A, 2500);
      s = { x: s.x + (rng() - 0.5) * 300, z: s.z + (rng() - 0.5) * 300 };
    } else s = this._routeSpot(A, first ? 1900 + i * 1050 + rng() * 500 : 2800 + rng() * 2200);
    const floor = flightFloor(s.x, s.z);
    Object.assign(b, {
      // floating ones mostly a little below the flock's height, where the camera looking down sees them
      // (never skimming the ground)
      rising, x: s.x, z: s.z, y: rising ? groundAt(s.x, s.z) + R * 3 : Math.min(CEIL - 60, Math.max(floor + 120, A.pos.y + (rng() - 0.62) * 280)),
      vx: 0, vy: 0, vz: 0, hold: 0, q: new THREE.Quaternion(), w: new THREE.Vector3(), ph: rng() * 6.28, cool: 0, fade: 1,
    });
    b.hold = b.y; b.top = Math.min(CEIL + 400, floor + 1100 + rng() * 600);
  }

  update(dt, t, A, birds, halfSpan, active) {
    this.size = Math.max(0.5, Math.min(1.4, halfSpan * 2.6 / R));     // five or so wingspans across
    const on = this.enabled && active;
    this.ball.visible = this.cage.visible = this.payload.visible = on;
    if (!on) return;
    if (!this.list.length) for (let i = 0; i < N; i++) { const b = {}; this._spawn(b, A, true, i); this.list.push(b); }
    const m = this._m, sc = this._s, p = this._p;
    let k = 0;
    for (const b of this.list) {
      // gone far behind, or risen out of sight: a new one ahead
      const d = Math.hypot(b.x - A.pos.x, b.z - A.pos.z);
      if (d > 5500 || (b.rising && b.y > b.top)) { b.fade -= dt * 0.5; if (b.fade <= 0) this._spawn(b, A, false); }
      const [wx, wz] = windAt(b.x, b.z);
      // drift with the breeze; buoyancy holds the float height (or lifts the rising ones)
      const tvy = b.rising ? 7 : (b.hold - b.y) * 0.25 + Math.sin(t * 0.4 + b.ph) * 0.6;
      b.vx += (wx * 0.35 - b.vx) * Math.min(1, dt * 0.35);
      b.vz += (wz * 0.35 - b.vz) * Math.min(1, dt * 0.35);
      b.vy += (tvy - b.vy) * Math.min(1, dt * 0.6);
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const g = groundAt(b.x, b.z) + R * 2.2; if (b.y < g) { b.y = g; b.vy = Math.abs(b.vy) * 0.3; }
      if (!b.rising) b.hold += (b.y - b.hold) * Math.min(1, dt * 0.08);     // it settles where it was knocked to
      // spin and swing settle out; a gentle sway keeps it alive
      b.w.multiplyScalar(Math.exp(-dt * 0.45));
      const ang = b.w.length();
      if (ang > 1e-4) { this._q.setFromAxisAngle(p.copy(b.w).divideScalar(ang), ang * dt); b.q.premultiply(this._q); }
      // pendulum back toward upright
      const up = p.set(0, 1, 0).applyQuaternion(b.q);
      const tilt = Math.acos(Math.min(1, up.y));
      if (tilt > 1e-3) { const ax = new THREE.Vector3(up.z, 0, -up.x).normalize(); b.w.addScaledVector(ax, -tilt * dt * 1.6); }
      b.cool -= dt;
      // the flock knocks it
      const swell = b.rising ? 1 + Math.min(0.35, Math.max(0, b.y - groundAt(b.x, b.z)) / 3000) : 1;
      const rc = R * 1.14 * swell * this.size;
      for (const bd of birds) {
        if (bd.kind !== 'flock') continue;
        const rb = halfSpan * bd.scale * 0.55;
        const dx = bd.pos.x - b.x, dy = bd.pos.y - b.y, dz = bd.pos.z - b.z, dd = Math.hypot(dx, dy, dz);
        if (dd > rc + rb || dd < 0.01) continue;
        const nx = dx / dd, ny = dy / dd, nz = dz / dd;
        // relative closing speed along the contact normal
        const rel = (bd.vel.x - b.vx) * nx + (bd.vel.y - b.vy) * ny + (bd.vel.z - b.vz) * nz;
        if (rel < 0) {
          const J = -rel * 0.55 + 3;
          b.vx -= nx * J; b.vy -= ny * J * 0.6; b.vz -= nz * J;
          b.w.x += (bd.vel.z * ny - bd.vel.y * nz) * 0.012; b.w.y += (bd.vel.x * nz - bd.vel.z * nx) * 0.02; b.w.z += (bd.vel.y * nx - bd.vel.x * ny) * 0.012;
          bd.vel.x -= nx * rel * 0.6; bd.vel.y -= ny * rel * 0.6; bd.vel.z -= nz * rel * 0.6;   // the bird bounces off a little
          if (b.cool <= 0) { b.cool = 0.35; this.hits++; this.onHit && this.onHit(b, Math.min(1, Math.abs(rel) / 40), d, bd); }
        }
        const push = rc + rb - dd; bd.pos.x += nx * push; bd.pos.y += ny * push; bd.pos.z += nz * push;
      }
      sc.setScalar(swell * this.size * Math.max(0.001, Math.min(1, b.fade)));
      m.compose(p.set(b.x, b.y, b.z), b.q, sc);
      this.ball.setMatrixAt(k, m); this.cage.setMatrixAt(k, m); this.payload.setMatrixAt(k, m); k++;
    }
    this.ball.count = this.cage.count = this.payload.count = k;
    this.ball.instanceMatrix.needsUpdate = this.cage.instanceMatrix.needsUpdate = this.payload.instanceMatrix.needsUpdate = true;
  }
}

// the sound of a knock: a hollow rubbery thump and the cage's metal rattle
export function balloonKnock(ctx, out, strength, pan) {
  const t = ctx.currentTime + 0.01, g0 = 0.05 + strength * 0.12;
  const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.25);
  const og = ctx.createGain(); og.gain.setValueAtTime(g0, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  let dest = out;
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out); dest = p; }
  o.connect(og).connect(dest); o.start(t); o.stop(t + 0.4);
  for (let i = 0; i < 4; i++) {        // the hoops ring: a few short metallic pings
    const f = 700 + Math.random() * 2300, at = t + i * 0.03 + Math.random() * 0.05;
    const s = ctx.createOscillator(); s.type = 'triangle'; s.frequency.value = f;
    const sg = ctx.createGain(); sg.gain.setValueAtTime(g0 * 0.22, at); sg.gain.exponentialRampToValueAtTime(0.0001, at + 0.25 + Math.random() * 0.3);
    s.connect(sg).connect(dest); s.start(at); s.stop(at + 0.6);
  }
}
