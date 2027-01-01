// Rivers of air. Along every route run long drafts, in parts: each takes the flock for a couple of kilometres, high over a
// ridge or down along the water as the land asks, and sets it down before the mouth of the next, so that a flock left to the
// wind reaches the end of the map by itself. Steering, climbing or diving takes you out of one at any time.
// And whoever has been far from the route for a while finds a wind rising ahead that knows the way back.
import { peakWind } from './lifts.js';
import { AT, ROUTE_LENGTH, DRAFTS, draftAt, groundAt, waterMask, CEIL, CHAPTER_FREE, progress, LINE, SIGHTS, WINDS } from './world.js';

const STEP = 25, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sst = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const NAMES = { up: 'Rising wind', down: 'Down with the wind', level: 'River of air', back: 'The wind that knows the way', city: 'The wind between the towers', street: 'A wind down the street', peak: 'The wind to the Peak' };

// heights for a path of [x, z] points: aglAt(i, n) metres over the highest ground near by, never steeper than a bird can ride
function heights(xz, aglAt, slope = 0.3) {
  const n = xz.length, g = xz.map(([x, z], i) => {
    const a = xz[Math.max(0, i - 1)], b = xz[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    return Math.max(groundAt(x, z), groundAt(x + nx * 45, z + nz * 45), groundAt(x - nx * 45, z - nz * 45));
  });
  let y = g.map((_, i) => { let m = -1e9; for (let k = Math.max(0, i - 6); k <= Math.min(n - 1, i + 6); k++) m = Math.max(m, g[k]); return m + aglAt(i, n); });
  const lift = () => { for (let i = 1; i < n; i++) y[i] = Math.max(y[i], y[i - 1] - slope * STEP); for (let i = n - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - slope * STEP); };
  lift();
  const W = 7, s = y.map((_, i) => { let t = 0, c = 0; for (let k = -W; k <= W; k++) { const j = clamp(i + k, 0, n - 1), w = 1 + Math.cos(Math.PI * k / (W + 1)); t += y[j] * w; c += w; } return t / c; });
  return s.map((v, i) => clamp(v, g[i] + 55, Math.max(g[i] + 60, CEIL - 60)));
}
// keep clear of anything that stands in the air (floating mountains, trunks, arches, towers): over it, or round it
function clear(pts, solids) {
  if (!solids) return pts; const hit = (x, y, z) => solids.hit(x, y, z, 26);
  const P = pts.map((p) => p.slice());
  for (const p of P) if (hit(p[0], p[2], p[1])) { let best = null; for (const [dx, dz, dy] of AROUND) if (!hit(p[0] + dx, p[2] + dy, p[1] + dz)) { best = [dx, dz, dy]; break; } if (best) { p[0] += best[0]; p[1] += best[1]; p[2] += best[2]; } else p.bad = true; }
  // eased, so the way round is a curve; then whatever is still blocked ends the draft there
  for (let r = 0; r < 3; r++) for (let i = 1; i < P.length - 1; i++) for (let k = 0; k < 3; k++) P[i][k] = (P[i - 1][k] + 2 * P[i][k] + P[i + 1][k]) / 4;
  let a = 0, best = [0, 0]; for (let i = 0; i <= P.length; i++) if (i === P.length || P[i].bad || solids.hit(P[i][0], P[i][2], P[i][1], 14)) { if (i - a > best[1] - best[0]) best = [a, i]; a = i + 1; }
  return P.slice(best[0], best[1]);
}
const AROUND = []; for (const dy of [0, 45, 90, 150, 230, -45, 330]) for (const r of [0, 60, 120, 190]) for (let k = 0; k < (r ? 8 : 1); k++) AROUND.push([Math.cos(k * 0.785) * r, Math.sin(k * 0.785) * r, dy, r + Math.abs(dy) * 0.8]); AROUND.sort((a, b) => a[3] - b[3]); AROUND.shift();

function make(name, xz, ys, extra) {
  const pts = xz.map((p, i) => [p[0], p[1], ys[i]]), cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { name, pts, cum, len: cum[cum.length - 1], open: true, half: 55, ...extra };
}

export class Currents {
  constructor(toast) { this.toast = toast; this.built = false; this.route = []; this.lost = 0; this.rest = 0; this.idle = 0; this.back = null; this.ok = !!AT && !!ROUTE_LENGTH; }

  // the route with its corners rounded, and a slow sway from side to side
  _at(s) { let x = 0, z = 0, c = 0; for (let k = -3; k <= 3; k++) { const w = 4 - Math.abs(k), p = AT(clamp(s + k * 60, 0, ROUTE_LENGTH)); x += p.x * w; z += p.z * w; c += w; } const p = AT(s), o = 55 * Math.sin(s / 830 + 0.6); return [x / c - p.tz * o, z / c + p.tx * o]; }

  build(solids, end = 1000) {
    if (!this.ok || this.built) return; this.built = true;
    // a way that was laid out by hand (through streets, past the sights): one wind from the start to the end
    if (LINE) { const D = make(NAMES.city, LINE, LINE.map((p) => p[2]), { s0: 0, s1: ROUTE_LENGTH, i: 0, line: true, half: 26, low: LINE.map((p) => p[3]) }); this.route.push(D); DRAFTS.push(D);
      // and winds down the other streets, under their footbridges, for whoever leaves the way and lets go
      for (const W of WINDS || []) DRAFTS.push(make(NAMES.street, W, W.map((p) => p[2]), { line: true, side: true, half: 5, low: W.map((p) => p[3]) }));
      const up = peakWind(); if (up) DRAFTS.push(make(NAMES.peak, up, up.map((p) => p[2]), { line: true, side: true, half: 9, low: up.map(() => 0) }));
      return; }
    const L = ROUTE_LENGTH - end; let s = 420, k = 0, a1 = 130;
    while (s < L - 700) {
      const len = Math.min(L - s, 1700 + 620 * Math.abs(Math.sin(k * 2.4 + 1))), n = Math.max(8, Math.round(len / STEP)), xz = []; for (let i = 0; i <= n; i++) xz.push(this._at(s + len * i / n));
      // down over water and through the valleys, up and over where the land rises ahead
      let wet = 0; for (const p of xz) if (waterMask(p[0], p[1])) wet++; const rise = groundAt(...this._at(Math.min(ROUTE_LENGTH, s + len + 900))) - groundAt(...xz[0]);
      const a0 = a1; a1 = rise > 90 ? 210 : wet > n * 0.4 ? 85 : k % 3 === 1 ? 330 : k % 3 === 2 ? 95 : 180;
      let ys = heights(xz, (i, m) => a0 + (a1 - a0) * sst(0.12, 0.88, i / m)), pts = clear(xz.map((p, i) => [p[0], p[1], ys[i]]), solids);
      if (pts.length > 24) { const dy = pts[pts.length - 1][2] - pts[0][2], D = make(NAMES[dy > 90 ? 'up' : dy < -90 ? 'down' : 'level'], pts, pts.map((p) => p[2]), { s0: s, s1: s + len, i: this.route.length }); this.route.push(D); DRAFTS.push(D); }
      s += len + 420 + 160 * Math.abs(Math.sin(k * 1.7)); k++;
    }
  }

  // where a flock that is left alone should drift to: the draft ahead of it (its mouth, or a little further along it)
  ahead(s, d = 0) { if (LINE) { const D = this.route[0], r = D.len / ROUTE_LENGTH; return s > ROUTE_LENGTH - 60 ? null : { D, ...draftAt(D, s * r + clamp(d * 1.3, 36, 260)) }; } for (const D of this.route) if (D.s1 > s + 260) { const u = Math.max(0, (s + 320 - D.s0) / (D.s1 - D.s0)); return { D, ...draftAt(D, u * D.len) }; } return null; }

  // a wind rises before a flock that has lost its way, and leads back to the route a good way on
  // (among mountains that hang in the air it may take a few tries to find a way through)
  _rescue(A, s, d, solids) {
    for (const up of solids ? [0, 160, 340, 520, 60] : [0]) for (const on of solids ? [0, 900, -500, 1800] : [0]) { const D = this._way(A, clamp(s + on, 0, ROUTE_LENGTH), d, solids, up); if (D) return D; } return null;
  }
  _way(A, s, d, solids, up) {
    const hx = Math.sin(A.heading), hz = -Math.cos(A.heading), s1 = Math.min(ROUTE_LENGTH - 700, s + 700 + d * 0.45), q = this._at(s1), q2 = this._at(Math.min(ROUTE_LENGTH, s1 + 120)), tl = Math.hypot(q2[0] - q[0], q2[1] - q[1]) || 1;
    const p0 = [A.pos.x + hx * 170, A.pos.z + hz * 170], D = Math.hypot(q[0] - p0[0], q[1] - p0[1]), m = Math.min(D * 0.9, 1500), t0 = [hx * m, hz * m], t1 = [(q2[0] - q[0]) / tl * m, (q2[1] - q[1]) / tl * m], xz = [], n0 = Math.max(12, Math.round(D * 1.15 / STEP));
    for (let i = 0; i <= n0; i++) { const u = i / n0, u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u, c = -2 * u3 + 3 * u2, e = u3 - u2; xz.push([a * p0[0] + b * t0[0] + c * q[0] + e * t1[0], a * p0[1] + b * t0[1] + c * q[1] + e * t1[1]]); }
    const agl = clamp(A.pos.y - groundAt(p0[0], p0[1]), 80, 700), ys = heights(xz, (i, n) => agl + (150 - agl) * sst(0.1, 0.9, i / n) + up * Math.sin(Math.PI * Math.min(1, i / n * 1.15)) ), h0 = clamp(A.pos.y - ys[0], -400, 400); for (let i = 0; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i] + h0 * (1 - sst(0, 0.35, i / ys.length)));   // it takes them up at the height they are flying
    const pts = clear(xz.map((p, i) => [p[0], p[1], ys[i]]), solids); if (pts.length < 14 || Math.hypot(pts[0][0] - p0[0], pts[0][1] - p0[1]) > 200) return null; const z = pts[pts.length - 1]; if (Math.hypot(z[0] - q[0], z[1] - q[1]) > 700) return null;
    return make(NAMES.back, pts, pts.map((p) => p[2]), { back: true, t: 0 });
  }

  // each frame in flight. hands: the player is steering, climbing or calling. Returns where the wind would take an idle flock
  update(dt, A, hands, solids, busy) {
    if (!this.built || !this.ok) return null;
    this.idle = hands ? 0 : this.idle + dt; const u = progress(A.pos.x, A.pos.z), s = u * ROUTE_LENGTH, c = AT(s), d = Math.hypot(A.pos.x - c.x, A.pos.z - c.z), far = CHAPTER_FREE ? 1250 : 800;
    // lost: far from the route for a good while
    this.rest = Math.max(0, this.rest - dt); if (d > far && !A.draft && !busy) this.lost += dt; else if (!A.draft) this.lost = Math.max(0, this.lost - dt * 3);
    if (this.back) { const B = this.back; B.t += dt; const on = A.draft && A.draft.D === B; if (on) { B.rode = true; this.lost = 0; } if (!on && (B.rode || B.t > 14)) { DRAFTS.splice(DRAFTS.indexOf(B), 1); this.back = null; this.rest = B.rode ? 12 : 4; } }
    else if (this.lost > 24 && !this.rest) { const B = this._rescue(A, s, d, solids); if (B) { this.back = B; DRAFTS.push(B); this.toast('A wind is rising that knows the way back'); this.lost = 10; } else this.rest = 3; }
    A.wind = null;
    if (A.draft || busy || this.idle < 2.2) return null; if (this.back) return (A.wind = { ...draftAt(this.back, 40), D: this.back });
    if (d > far) return null; return (A.wind = this.ahead(s, d));
  }
  // the name of what comes into view, once for each place
  sight(A) { if (!SIGHTS) return null; this.seen = this.seen || new Set(); for (let i = 0; i < SIGHTS.length; i++) { const q = SIGHTS[i]; if (!this.seen.has(i) && Math.hypot(A.pos.x - q[0], A.pos.z - q[1]) < q[2]) { this.seen.add(i); return q; } } return null; }
  // back at the start of the map
  reset() { this.seen = null;  if (this.back) { DRAFTS.splice(DRAFTS.indexOf(this.back), 1); this.back = null; } this.lost = this.rest = this.idle = 0; }
}
