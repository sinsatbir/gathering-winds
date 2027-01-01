// Flying between houses. Every map but the city lets the flock pass over open land; here it has to find its way down streets, under
// footbridges and flyovers and round towers, and must neither stop, nor bounce, nor get caught.
//   1  a fan of feelers looks ahead (level, ducking under, climbing over) and the freest way near the wished one is taken
//   2  the height follows what stands ahead, not what is right below: a rise is begun early and gently, and let go slowly
//   3  the last step is made in small pieces that slide along a wall. Speed is never lost altogether
//   4  whoever still does not get on for two seconds is carried out along the nearest free way
import { CEIL, postAt, postTop, buildingH, groundAt, isWater, solidFor, thermalLift, underAt, shipPush } from './world.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), damp = (a, b, k, t) => a + (b - a) * (1 - Math.exp(-k * t)), diff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const TURNS = [0, 0.2, -0.2, 0.42, -0.42, 0.7, -0.7, 1.05, -1.05, 1.5, -1.5, 2.1, -2.1, 2.7, -2.7];
// how much air there is between the bird and what is solid at this place and height
const room = (x, z, y, m = 0.9) => { if (postAt(x, z, y, m)) return -1; const u = underAt(x, z), s = solidFor(x, z, y); if (s <= groundAt(x, z) + 0.01) return u > y ? Math.min(y - s, u - y) : y - s; return y - s - 0.6; };
export const freeAt = (x, z, y, m = 1.2) => room(x, z, y) > m;

// how far one can fly from here that way. how: 0 level (dy a metre), 1 down under a bridge, 2 up over a roof
function feel(p, h, how, dy, max, wide) {
  const sx = Math.sin(h), sz = -Math.cos(h); let y = p.y;
  for (let d = 2; d <= max; d += 2.5) {
    const x = p.x + sx * d, z = p.z + sz * d, g = groundAt(x, z);
    if (how === 1) y = Math.max(g + 2.1, y - 0.42 * 2.5); else if (how === 2) y += 0.5 * 2.5; else y = Math.max(g + 2.1, y + dy * 2.5);
    if (room(x, z, y, 1.5) < 1.2) return d - 2;
    if (d > 3 && (room(x - sz * wide, z + sx * wide, y) < 0.7 || room(x + sz * wide, z - sx * wide, y) < 0.7)) return d - 2;
  }
  return max;
}
// out of the wall: the nearest free air, sideways or up
function outOf(p, y) {
  for (let r = 2; r <= 60; r += 2) for (let k = 0; k < 16; k++) { const a = k * 0.3927, x = p.x + Math.sin(a) * r, z = p.z - Math.cos(a) * r; if (freeAt(x, z, y, 1.6)) return { x, y, z }; }
  return { x: p.x, y: groundAt(p.x, p.z) + buildingH(p.x, p.z) + 4, z: p.z };
}

export function cityFly(flock, A, dt, inp, goal, wish, rate, cruise) {
  const k = cruise / 42, pitch = goal ? 0 : inp.pitch || 0, over = groundAt(A.pos.x, A.pos.z), p = A.pos, wet = isWater(p.x, p.z), lift = thermalLift(p.x, p.z);
  A.lift = lift;
A.low = 0;
  A.low = clamp((A.low || 0) + (A.skim ? 0.55 : -0.36) * dt, 0, 1);

  // whoever climbs or sinks by hand stays at the height he let go at
  if (goal) A.keep = undefined; else if (Math.abs(pitch) > 0.05) { A.keep = p.y; A.hand = true; }

  // ---- 1 the way
  const v = Math.max(10, A.speed), far = clamp(v * 2.6, 30, 70);
  // level, or a little up or down as wished, seen over the next seconds
  const dy = clamp(pitch > 0 ? 0.35 * pitch : pitch < 0 ? 0.3 * pitch : A.keep !== undefined && !goal ? (A.keep - p.y) / 60 : A.wind && !goal ? (A.wind.y + (A.up || 0) - p.y) / 60 : 0, -0.3, 0.35);
  A.seeT = (A.seeT || 0) - dt;
  if (A.seeT <= 0 || !A.way) {
    A.seeT = 0.09; const last = A.way, w0 = A.heading + clamp(diff(wish, A.heading), -1.1, 1.1); let best = null, bc = 1e9;
    const agl = p.y - over;
    for (let i = 0; i < TURNS.length; i++) {
      for (const how of [0, 1, 2]) {
        if (how === 1 && agl > 26) continue; const h = (i < 9 ? w0 : A.heading) + TURNS[i], d = feel(p, h, how, dy, far, 2.4), short = 1 - d / far;
        let c = Math.abs(diff(h, wish)) * 0.55 + Math.abs(diff(h, A.heading)) * 0.35 + short * short * 5 + (d < 9 ? 3 : 0) + (how === 1 ? (pitch < -0.1 ? 0.02 : 0.25) : how === 2 ? (pitch > 0.1 ? 0.05 : 0.55) : 0);
        if (last) c += (last.how === how ? 0 : 0.12) + Math.min(0.3, Math.abs(diff(h, last.h)) * 0.3);
        if (c < bc) { bc = c; best = { h, how, d, k: short }; }
      }
      if (i === 0 && best.k <= 0 && best.how === 0) break;      // nothing in the way
    }
    A.way = best;
    const side = (s) => { for (let d = 3; d <= 24; d += 3) if (room(p.x + Math.cos(A.heading) * s * d, p.z + Math.sin(A.heading) * s * d, p.y) < 0.7) return d; return 27; };
    A.sideL = side(-1); A.sideR = side(1);
  }
  const way = A.way, tight = 1 - clamp(way.d / far, 0, 1);
  A.narrow = damp(A.narrow || 0, underAt(p.x, p.z) > p.y || way.how === 1 ? 1 : 1 - clamp((Math.min(A.sideL, A.sideR) - 9) / 14, 0, 1), 2.5, dt);
  const r = Math.max(rate, Math.abs(diff(way.h, wish)) > 0.1 ? 0.9 + 1.9 * tight : rate);
  A.turnRate = damp(A.turnRate, clamp(diff(way.h, A.heading) * (2 + 1.5 * tight), -r, r), 5, dt); A.heading += A.turnRate * dt;

  // ---- 2 the height
  let S = pitch > 0 ? 13 * pitch + lift * 4 : pitch < 0 ? 17 * pitch : goal ? clamp((over + 45 - p.y) * 0.3, -9, 9) : A.keep !== undefined ? clamp((A.keep - p.y) * 0.5, -3, 6) : A.wind ? clamp((A.wind.y + (A.up || 0) - p.y) * 0.3, -8, 8) : lift * 9 - (p.y - over > 60 ? 0.5 : 0);
  if (way.how === 2) S = Math.max(S, 0.5 * v); const sx = Math.sin(A.heading), sz = -Math.cos(A.heading), low = way.how === 1 || (wet && pitch < 0) || underAt(p.x, p.z) > p.y;
  let up = -1e3, down = 1e3, fy = p.y;      // the least rise that clears what comes, the most that stays under a deck
  for (let d = 0; d <= 64; d += d < 16 ? 2 : 4) {
    const x = p.x + sx * d, z = p.z + sz * d, g = groundAt(x, z); if (way.how === 1) fy = Math.max(g + 2.1, fy - 0.8); const u = underAt(x, z), y = way.how === 1 ? fy : p.y, s = solidFor(x, z, y), on = s > g + 0.01, t = (d + 7) / v;
    if (u > y && !on) { down = Math.min(down, (u - 1.9 - p.y) / Math.max(0.35, d / v)); up = Math.max(up, (g + 2 - p.y) / t); continue; }
    const tr = postTop(x, z, y), c = tr > y - 3 ? tr + 2.6 : (on ? s + 3.2 : g + (low ? 2 : wet ? 4 : 3.4)), need = (c - p.y) / t; if ((on && need > 0.75 * v || tr > y - 3 && need > 0.6 * v) && d > 6) break;      // a wall: gone round, not over
    up = Math.max(up, need);
  }
  // eased: quick enough to clear a roof, slow to let go, so a row of houses is one long arc
  A.need = A.need === undefined ? up : damp(A.need, up, up > A.need ? 6 : 1.1, dt); if (up < 0 && A.need > 0 && !(up < -6)) A.need = Math.min(A.need, 4);
  S = Math.max(S, Math.min(12, Math.max(up > 6 ? up * 0.8 : -1e3, A.need))); if (down < 1e2) S = Math.min(S, Math.max(-11, down));
  const top = Math.min(CEIL, over + 2200); if (p.y > top) S = Math.min(S, Math.max(-22, (top - p.y) * 0.5));
  A.vyT = damp(A.vyT === undefined ? A.vy : A.vyT, S, pitch ? 6 : 4, dt); A.vy = damp(A.vy, A.vyT, Math.abs(S - A.vy) > 6 ? 7 : 4.5, dt);
  A.atCeil = p.y > top - 15; A.agl = p.y - over; A.atFloor = A.agl < 11; A.blockClimb = 0; A.around = null;
  if (lift > 0.4 && !flock._inThermal) { flock._inThermal = true; flock.thermalsRidden++; if (flock.onThermal) flock.onThermal(); } if (lift < 0.2) flock._inThermal = false;

  // ---- 3 the step
  A.boosting = !!inp.boost && !goal; A.stamina = 1; A.boostLock = false; A.lane = 0; A.stall = 0;
  const want = k * Math.max(30, 42 + (A.boosting ? 34 : 0) + 30 * (A.slip || 0) + (pitch < 0 ? Math.max(0, -A.vy) * 0.6 : 0) - Math.max(0, A.vy) * 0.3) * (1 - 0.5 * tight * tight);
  A.speed = damp(A.speed, want, tight > 0.4 ? 2.4 : A.boosting ? 2.2 : 1.2, dt); A.vel.set(sx * A.speed, A.vy, sz * A.speed);
  const x0 = p.x, z0 = p.z, L = Math.hypot(A.vel.x, A.vel.z) * dt, n = Math.max(1, Math.ceil(L / 0.8)), st = L / n; let hit = 0;
  if (!freeAt(p.x, p.z, p.y, 0.15)) {      // in something solid (it can only have been set down there): out by the shortest way
    const o = (A.outP && A.outP.t > 0 && A.outP) || outOf(p, p.y); A.outP = { ...o, t: (o.t || 1) - dt }; const dx = o.x - p.x, ey = o.y - p.y, dz = o.z - p.z, l = Math.hypot(dx, ey, dz) || 1, m = Math.min(l, 16 * dt); p.x += dx / l * m; p.y += ey / l * m; p.z += dz / l * m; hit = 1;
  } else {
    A.outP = null;
    for (let i = 0; i < n; i++) {
      let y = p.y + A.vy * dt / n; const u = underAt(p.x, p.z); if (p.y < u && y > u - 1) { y = Math.min(p.y, u - 1); A.vy = Math.min(A.vy, 0); }
      const g = groundAt(p.x, p.z) + 1.5; if (y < g) { y = Math.min(g, p.y + 9 * dt / n + 0.02); A.vy = Math.max(A.vy, 0); }
      let ok = false;
      for (const a of [0, 0.4, -0.4, 0.9, -0.9, 1.45, -1.45, 2.1, -2.1]) {
        const s = Math.sign(diff(way.h, A.heading)) || 1, b = A.heading + a * s, x = p.x + Math.sin(b) * st, z = p.z - Math.cos(b) * st;
        for (const e of [0, 0.35, -0.35]) if (freeAt(x, z, y + e * 0.5, 0.6)) { p.set(x, y + e * 0.5, z); ok = true; break; }
        if (ok) { if (a) { hit = Math.max(hit, Math.abs(a) / 2); A.heading += clamp(a * s, -1, 1) * Math.min(1, dt * 5) / n; } break; }
      }
      if (!ok) { hit = 1; const q = y; if (freeAt(p.x, p.z, q, 0.6)) p.y = q; else if (!(u > p.y)) p.y += 5 * dt / n; A.heading += clamp(diff(way.h, A.heading), -1, 1) * Math.min(1, dt * 4); break; }
    }
  }
  A.blocked = Math.max(0, (A.blocked || 0) - dt); if (hit >= 0.6) A.blocked = 0.2;
  if (shipPush(p, 2.4)) { A.vy = Math.max(A.vy, 2.5); A.vyT = Math.max(A.vyT, 2.5); }

  // ---- 4 still in the same place after two seconds: a way is looked for and flown, through whatever gap there is
  const m = A.mark || (A.mark = { x: p.x, y: p.y, z: p.z, t: 0 }); if (Math.hypot(p.x - m.x, p.y - m.y, p.z - m.z) > 9) { m.x = p.x; m.y = p.y; m.z = p.z; m.t = 0; } else m.t += dt;
  A.boxT = way.d < 5 && hit ? (A.boxT || 0) + dt : 0;
  if (m.t > 2 || A.boxT > 0.45) { m.t = A.boxT = 0; const w = escape(A) || escape(A, 14); if (w) { A.lead = w; A.leadI = 0; A.lost = 0; } else A.lost = (A.lost || 0) + 1; }
}

// the nearest open place by a flood through the free air at this height, then the way there
export function escape(A, reach = 40) {
  const p = A.pos, C = 2, R = 60, W = R * 2 + 1, from = new Int32Array(W * W).fill(-1), Y = new Float32Array(W * W), q = [], at = (i) => [p.x + ((i % W) - R) * C, p.z + (Math.floor(i / W) - R) * C], o = R * W + R; from[o] = o; Y[o] = p.y; q.push(o); let end = -1;
  // the height nearest to y at which this place is free, not more than one storey off
  const fit = (x, z, y) => { const g = groundAt(x, z), u = underAt(x, z), t = g + buildingH(x, z); for (const w of [y, u > g ? clamp(y, g + 2, u - 1.9) : y, g + 2, u > g ? (g + u) / 2 : y, t + 1.6]) if (Math.abs(w - y) < 7 && freeAt(x, z, w, 0.9)) return w; return null; };
  for (let h = 0; h < q.length; h++) {
    const i = q[h], [x, z] = at(i), y = Y[i]; if (Math.hypot(x - p.x, z - p.z) > reach && !(underAt(x, z) > y)) { let open = 0; for (let k = 0; k < 8; k++) if (freeAt(x + Math.cos(k * 0.785) * 7, z + Math.sin(k * 0.785) * 7, y, 1)) open++; if (open > 6) { end = i; break; } }
    const cx = i % W, cz = Math.floor(i / W); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const u = cx + a, w = cz + b; if (u < 0 || w < 0 || u >= W || w >= W) continue; const j = w * W + u; if (from[j] >= 0) continue; const [xx, zz] = at(j), yy = fit(xx, zz, y); if (yy === null) continue; from[j] = i; Y[j] = yy; q.push(j); }
  }
  if (end < 0) { if (underAt(p.x, p.z) > p.y) return null; const g = groundAt(p.x, p.z) + buildingH(p.x, p.z) + 6; return [[p.x, p.y, p.z], [p.x, Math.max(g, p.y + 14), p.z]]; }
  const w = []; for (let i = end; i !== from[i]; i = from[i]) { const [x, z] = at(i); w.push([x, Y[i], z]); } w.push([p.x, p.y, p.z]); w.reverse();
  for (let r = 0; r < 4; r++) for (let i = 1; i < w.length - 1; i++) { const a = w[i - 1], b = w[i], c = w[i + 1], m = [(a[0] + b[0] * 2 + c[0]) / 4, (a[1] + b[1] * 2 + c[1]) / 4, (a[2] + b[2] * 2 + c[2]) / 4]; if (freeAt(m[0], m[2], m[1], 0.7)) w[i] = m; }
  return w;
}
// along the way found; true while it lasts
export function followLead(A, dt) {
  const w = A.lead; if (!w) return false; let left = 13 * dt; const p = A.pos, x = p.x, y = p.y, z = p.z;
  while (left > 0 && A.leadI < w.length) { const q = w[A.leadI], l = Math.hypot(q[0] - p.x, q[1] - p.y, q[2] - p.z); if (l <= left) { p.set(q[0], q[1], q[2]); left -= l; A.leadI++; } else { p.x += (q[0] - p.x) / l * left; p.y += (q[1] - p.y) / l * left; p.z += (q[2] - p.z) / l * left; left = 0; } }
  A.vel.set((p.x - x) / dt, (p.y - y) / dt, (p.z - z) / dt); if (Math.hypot(A.vel.x, A.vel.z) > 3) { const d = diff(Math.atan2(A.vel.x, -A.vel.z), A.heading), s = clamp(d * 4, -2.6, 2.6); A.turnRate = damp(A.turnRate, s, 6, dt); A.heading += A.turnRate * dt; }
  A.speed = 13; A.vy = A.vel.y; A.vyT = A.vy; A.need = undefined; A.way = null; A.narrow = 1; A.agl = p.y - groundAt(p.x, p.z); if (A.leadI >= w.length) { A.lead = null; A.mark = null; } return true;
}
