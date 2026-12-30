// Solid things for wings (Canyon of Wonders): mountains, trunks, crowns, arches, the ground, tall trees, ships and beasts.
// The flock looks ahead and flies round them; whatever still touches slides along the surface instead of passing through.
import { groundAt } from './world.js';

const CELL = 24;
export class Solids {
  constructor(wonders) { this.w = wonders; this.tops = new Map(); this.movers = []; this.t = 0; }
  // small trees, as they are planted: the highest leaf in each 24 m square
  plant(x, y, z, H, R) {
    if (H < 9) return; for (const [a, b] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]]) { const k = Math.floor((x + a) / CELL) * 4096 + Math.floor((z + b) / CELL), t = y + H * (a || b ? 0.8 : 1); let L = this.tops.get(k); if (!L) this.tops.set(k, L = []); let i = 0; while (i < L.length && Math.abs(L[i] - y) > 60) i += 2; if (i === L.length) L.push(y, t); else { L[i] = Math.min(L[i], y); L[i + 1] = Math.max(L[i + 1], t); } }      // (some grow on islands, high over others)
  }
  // is a wing of reach m touching anything here?
  hit(x, y, z, m) {
    if (y < groundAt(x, z) + m) return true;
    const top = this.tops.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); if (top) for (let i = 0; i < top.length; i += 2) if (y < top[i + 1] + m * 0.35 && y > top[i] - 4) return true;
    const W = this.w; if (W.near) for (const f of W.near(x, z)) if (this._rock(f, x, y, z, m)) return true;
    for (const q of this.movers) if (q.hit ? q.hit(x, y, z, m) : y > q.y0 - m && y < q.y1 + m && (x - q.x) * (x - q.x) + (z - q.z) * (z - q.z) < (q.r + m) * (q.r + m)) return true;
    return false;
  }
  _rock(f, x, y, z, m) {
    const W = this.w; let dx = x - f.x, dz = z - f.z; const d = Math.hypot(dx, dz);
    if (f.kind === 'tree') {
      if (y > f.top + m) return false; if (d < f.trunk + m) return true; if (d > f.R + m || f.crownBot >= f.top) return false;
      const u = (y - f.crownBot) / Math.max(1, f.top - f.crownBot); return u > -m / 40 && d < f.R * (u < 0.2 ? 0.62 + 1.5 * Math.max(0, u) : 0.92 - 0.62 * (u - 0.2)) + m * 0.4;      // the crown narrows upward
    }
    if (f.kind === 'gate') {
      const g = W.gate, s = dx * g.ax + dz * g.az, q = Math.abs(dx * g.fx + dz * g.fz); if (q > g.D / 2 + m || Math.abs(s) > g.W2 + m || y > g.g0 + g.topAt(s) + m) return false;
      const a = g.holeAt(s - m * 0.6), b = g.holeAt(s + m * 0.6); if (a && b && Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 24 && y > g.g0 + Math.max(a[0], b[0]) + m * 0.6 && y < g.g0 + Math.min(a[1], b[1]) - m * 0.6) return false; return true;
    }
    if (d > 0.1 && f.kind !== 'treearch') { const k = Math.max(0, d - m) / d; dx *= k; dz *= k; }      // thickened by the wing's reach
    const v = W.span(f, f.x + dx, f.z + dz, y); return !!v && y < v[0] + m && y > v[1] - m;
  }
  // how far it is clear along a line, in metres
  clear(p, hx, hy, hz, L, m, step = 15) { for (let s = step; s <= L; s += step) if (this.hit(p.x + hx * s, p.y + hy * s, p.z + hz * s, m)) return s - step; return L; }
  // the way round: the smallest change of course that is clear, nearest to where the player wants to go
  way(A, want, L, m) {
    const p = A.pos; let best = null, far = -1;
    for (const c of FAN) { const h = want + c[0], cp = Math.cos(c[1]), d = this.clear(p, Math.sin(h) * cp, Math.sin(c[1]), -Math.cos(h) * cp, L, m); if (d >= L) return { h, pt: c[1], d }; if (d > far + 12) { far = d; best = { h, pt: c[1], d }; } }
    return best;
  }
  // boxed in (a pocket under a tree bridge, a corner between two mountains): the longest open way out, whichever side it lies on, behind too.
  // want: where the player is steering, if at all; of two good ways that one is taken
  // tries: how often it has come back to this corner; then rather up and over
  out(p, want, tries = 0) {
    let best = null; for (const m of [9, 5]) { for (const c of [0, 0.35, -0.35, 0.8, -0.8, 1.25]) for (let k = 0; k < 20; k++) { const h = k * 0.31416, cp = Math.cos(c), d = this.clear(p, Math.sin(h) * cp, Math.sin(c), -Math.cos(h) * cp, 300, m, 10), t = want === null ? 0 : Math.abs(Math.atan2(Math.sin(h - want), Math.cos(h - want))), q = d - t * (tries ? 0 : 22) - Math.abs(c) * 30 + c * 45 * Math.min(3, tries); if (!best || q > best.q) best = { h, pt: c, d, m, q }; } if (best.d > 60) break; }
    return best;
  }
  // move by v * dt without going through anything. Returns 0 free, 1 slid along, 2 held
  move(p, v, dt, m) {
    const nx = p.x + v.x * dt, ny = p.y + v.y * dt, nz = p.z + v.z * dt; if (!this.hit(nx, ny, nz, m)) { p.set(nx, ny, nz); return 0; }
    if (this.hit(p.x, p.y, p.z, m)) {                // something has come to us (or grown up round us): eased out by the nearest way, never thrown
      let bd = 1e9, bx = 0, by = 1, bz = 0; for (const R of [8, 18, 36, 70]) { for (const [a, b, c] of DIRS) if (!this.hit(p.x + a * R, p.y + b * R, p.z + c * R, m)) { const q = R - 6 * (a * v.x + c * v.z) / (Math.hypot(v.x, v.z) + 1) - 3 * b; if (q < bd) { bd = q; bx = a; by = b; bz = c; } } if (bd < 1e8) break; }
      const s = Math.min(1, dt * 42 / 1); p.x += v.x * dt * 0.75 + bx * 42 * dt; p.y += v.y * dt * 0.5 + by * 42 * dt; p.z += v.z * dt * 0.75 + bz * 42 * dt; return s > 0 ? 1 : 1;
    }
    const sp = Math.hypot(v.x, v.y, v.z) || 1, h = Math.atan2(v.x, -v.z), pt = Math.asin(Math.max(-1, Math.min(1, v.y / sp)));
    for (const [a, b] of SLIDE) { const H = h + a, P = Math.max(-1.2, Math.min(1.3, pt + b)), k = sp * Math.max(0.45, Math.cos(Math.hypot(a, b))), cp = Math.cos(P), x = Math.sin(H) * cp * k, y = Math.sin(P) * k, z = -Math.cos(H) * cp * k; if (!this.hit(p.x + x * dt, p.y + y * dt, p.z + z * dt, m) && !this.hit(p.x + x * 0.12, p.y + y * 0.12, p.z + z * 0.12, m)) { p.x += x * dt; p.y += y * dt; p.z += z * dt; v.set(x, y, z); return 1; } }
    v.multiplyScalar(0.2); v.y = Math.max(v.y, 6); return 2;
  }
}
const FAN = []; for (const p of [0, 0.3, -0.3, 0.62]) for (const h of [0, 0.22, -0.22, 0.45, -0.45, 0.72, -0.72, 1.05, -1.05, 1.45, -1.45]) FAN.push([h, p, Math.abs(h) + Math.abs(p) * (p > 0 ? 1.15 : 1.5)]); for (const p of [0, 0.35]) for (const h of [1.9, -1.9, 2.5, -2.5, 3.14]) FAN.push([h, p, 4 + Math.abs(h) + p]);      // (turning back, if there is nothing else)
 FAN.sort((a, b) => a[2] - b[2]);
const SLIDE = []; for (const b of [0, 0.35, -0.35, 0.8, 1.2]) for (const a of [0, 0.25, -0.25, 0.55, -0.55, 0.95, -0.95, 1.4, -1.4]) if (a || b) SLIDE.push([a, b, Math.abs(a) + Math.abs(b) * 1.1]); for (const b of [0, -0.8]) for (const a of [1.9, -1.9, 2.5, -2.5, 3.14]) SLIDE.push([a, b, 5 + a * a + Math.abs(b)]); SLIDE.sort((a, b) => a[2] - b[2]);
const DIRS = [[0, 1, 0], [0, -1, 0]]; for (let k = 0; k < 8; k++) { const a = k * 0.7854; DIRS.push([Math.cos(a), 0, Math.sin(a)], [Math.cos(a) * 0.7, 0.7, Math.sin(a) * 0.7]); }
