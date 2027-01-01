// The camera of the city: one view for every height. Between houses it sits low and close behind the bird, over the roofs it draws back and up, and there is
// no moment at which it changes over: how low it is flying is a number that slides, never a switch. It looks where the bird goes, holds it at one place of the
// picture, and takes the small ups and downs of the flight as movements of the bird, not of the world.
import * as THREE from 'three';
import { groundAt, solidFor, underAt, isWater, shipPush } from './world.js';
const damp = (a, b, k, t) => a + (b - a) * (1 - Math.exp(-k * t)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sst = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, diff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), _l = new THREE.Vector3();
export class CityCam {
  constructor() { this.pos = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.on = false; }
  reset() { this.on = false; }
  // far: how far behind in open air; aspect: of the picture; fov in degrees
  update(dt, A, yaw, far, fov, aspect) {
    const P = A.pos, first = !this.on || Math.hypot(P.x - this.lx, P.z - this.lz) > 60; this.lx = P.x; this.lz = P.z; this.on = true; const tall = aspect < 1, g = groundAt(P.x, P.z), agl = P.y - g, roof = underAt(P.x, P.z) > P.y;
    // 0 in a street or under a bridge … 1 high over the roofs. Over open water nothing stands in the way: there it stays a little back
    const wet = isWater(P.x, P.z) && !roof, want = roof ? 0 : Math.max(sst(9, 60, agl), wet ? 0.32 : 0) * (1 - 0.65 * (A.narrow || 0)); this.h = first ? want : damp(this.h, want, want < this.h ? 1.5 : 0.7, dt); const h = this.h;
    // the height it follows: the bird's, but calmly; it may lag a few metres, no more
    if (first) { this.y = P.y; this.vy = 0; } { const k = 2.6 + 3 * (A.narrow || 0), e = P.y - this.y, a = k * k * e - 2 * k * (this.vy - (A.vy || 0) * 0.55); this.vy += a * Math.min(dt, 0.05); this.y += this.vy * Math.min(dt, 0.05); const lim = 1.2 + 4.5 * h; this.y = clamp(this.y, P.y - lim, P.y + lim); }
    if (first) this.yaw = yaw; this.yaw += diff(yaw, this.yaw) * (1 - Math.exp(-(3.2 - 1.4 * h) * dt)); const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const D = (tall ? 13 : 11.5) + (far - 12) * h * h * 0.5 + (far - 12) * h * 0.5, el = 0.10 + (tall ? 0.21 : 0.17) * h;      // how far back, how steeply from above
    // the farthest place on that line which is free, and sees the bird; it closes in quickly and lets go slowly
    let free = 4.5, lift = 0; const yb = this.y + 0.8;
    for (const up of [0, 0.14, 0.32, 0.55]) { let d = 2.5; for (; d < D; d += 1.6) { const x = P.x - fx * d, z = P.z - fz * d, y = yb + Math.tan(el + up) * d, u = underAt(x, z); if (solidFor(x, z, y) + 0.9 > y || (u > P.y && y > u - 0.7) || (d < 9 && solidFor(x, z, P.y + 0.6) + 0.2 > P.y + 0.6 && up === 0)) break; } d = Math.min(D, d) - (d < D ? 1.2 : 0); if (d > free + 2.5) { free = d; lift = up; } if (free > D * 0.82 || roof) break; }
    free = Math.max(4, free); if (first) { this.d = this.f = free; this.e = el + lift; this.l = lift; this.off = 0; } this.f = free < this.f ? damp(this.f, free, 9, dt) : free; this.l = damp(this.l, lift, 3.5, dt);      // (every change begins softly)
    { const d = damp(this.d, this.f, this.f < this.d ? 8 : 0.9, dt); this.d = Math.max(d, this.d - 55 * dt); } this.e = damp(this.e, el + this.l, 1.9, dt);
    let x = P.x - fx * this.d, z = P.z - fz * this.d, y = yb + Math.tan(this.e) * this.d; const lo = groundAt(x, z) + 1.2; let o = 0; for (let k = -7.5; k <= 7.5; k += 0.5) { const u = underAt(x + fx * k, z + fz * k); if (u > P.y) o = Math.max(o, y - (u - 0.6 + Math.abs(k) * 0.42)); } this.off = o > this.off ? damp(this.off, o, 22, dt) : damp(this.off, o, 3, dt); y -= this.off; y = Math.max(lo, y);
    // a roof's edge in the way: eased up over it; a wall: drawn in quicker
    { if (first) this.up = 0; const top = solidFor(x, z, y), over = top - y, edge = over > -0.5 && over < 6; this.up = damp(this.up, edge ? over + 0.8 : 0, edge && over + 0.8 > this.up ? 16 : 1.6, dt); if (this.up > 0.01) { const u = underAt(x, z); y = u > P.y ? Math.min(Math.max(y, u - 0.6), y + this.up) : y + this.up; } if (over >= 6) { this.d = damp(this.d, this.f, 16, dt); x = P.x - fx * this.d; z = P.z - fz * this.d; } }      // (a deck it is coming to lowers it in good time, and one it has left lets it up again slowly)
    this.pos.set(x, y, z); shipPush(this.pos, 1.8);
    // it looks along the way, tilted so that the bird keeps its place a little under the middle (a little lower in a street, where the way ahead matters most)
    const px = this.pos.x, py = this.pos.y, pz = this.pos.z, dn = Math.atan2(py - this.y, Math.hypot(P.x - px, P.z - pz)), half = fov * Math.PI / 360, at = -(0.16 + 0.12 * (1 - h)), tilt = -dn - Math.atan(at * Math.tan(half)); if (first) this.t = tilt; this.t = damp(this.t, tilt, 3, dt);
    const c = Math.cos(this.t); _l.set(px + fx * c, py + Math.sin(this.t), pz + fz * c); _m.lookAt(this.pos, _l, UP); this.q.setFromRotationMatrix(_m); return this;
  }
}
