// The real houses round Lake Thun: every roof plane and wall of swissBUILDINGS3D 3.0 (c) swisstopo (tools/buildings_real.py packs them).
// Lengths are stored in 2 cm steps, sorted by plane, so each wall gets whole windows from corner to corner and each roof its rows of tiles.
import { fetchBlob, stamped } from './teximg.js';

// kind (as in buildings.js) -> wall material
const WALL = { 0: 2, 1: 3, 2: 3, 3: 1, 4: 6, 5: 4, 6: 9, 7: 7, 8: 8, 10: 12 }, PER = { 1: 2.7, 2: 2.4, 4: 5, 3: 4.5, 6: 6 }, FLOOR = { 1: 2.85, 2: 2.6, 4: 7, 3: 3 };
const lin = (c) => Math.pow(c / 255, 2.2), U = 0.02;

export async function loadHouses(url) {
  if (typeof DecompressionStream === 'undefined') return null;
  const b = await fetchBlob(stamped(url), 4), buf = await new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), h = new Int32Array(buf, 0, 7); if (h[0] !== 0x48475731) throw new Error('houses');
  const [, n, w, nv, nf, nn, nk] = h; let o = 28; const H = new Int32Array(buf, o, n * w); o += n * w * 4; const keep = new Int32Array(buf, o, nk); o += nk * 4; const X = new Int16Array(buf, o, nv * 3); o += nv * 6; const F = new Uint16Array(buf, o, nf); o += nf * 2; const N = new Uint16Array(buf, o, nn);
  // where each house's numbers start
  const at = new Uint32Array(n * 3), g = (i, k) => H[k * n + i]; let v = 0, f = 0, q = 0;
  for (let i = 0; i < n; i++) { at[i * 3] = v; at[i * 3 + 1] = f; at[i * 3 + 2] = q; v += g(i, 7); const m = g(i, 8) + g(i, 9); for (let k = 0; k < m; k++) f += N[q + k] * 3; q += m; f += g(i, 10) * 2; }
  return { n, g, keep, X, F, N, nv, at };
}

// one house. out(a, b, c, col, mat, ua, ub, uc): a flat triangle; fine(...): the same for small parts, left out far away
export function buildHouse(D, i, ground, out, fine) {
  const { g, X, F, N, nv, at } = D, cx = g(i, 0) / 10, cz = g(i, 1) / 10, lo0 = g(i, 2) / 10, kind = g(i, 3), n = g(i, 7), nr = g(i, 8), nw = g(i, 9), ne = g(i, 10), v0 = at[i * 3]; let f = at[i * 3 + 1], q = at[i * 3 + 2];
  const seed = (i * 0.6180339) % 1, P = []; let gMin = Infinity, top = 0;
  for (let k = 0; k < n; k++) { const p = [cx + X[v0 + k] * U, X[nv + v0 + k] * U, cz + X[2 * nv + v0 + k] * U]; P.push(p); top = Math.max(top, p[1]); if (p[1] < 0.6 || n < 12) gMin = Math.min(gMin, ground(p[0], p[2])); }
  if (gMin === Infinity) gMin = ground(cx, cz); const lo = Math.abs(gMin - lo0) < 9 ? gMin : lo0;      // (the game's land is a little smoother than the real one: the house stands on the game's)
  for (const p of P) p[1] += lo;
  const roofCol = [lin(g(i, 4)), lin(g(i, 5)), lin(g(i, 6))], town = Math.min(1, Math.max(0, (-cz - 7000) / 3000)), wm = kind === 0 && (seed * 91.7) % 1 < (top > 13.5 ? 0.72 : 0.24 + 0.36 * town) ? 1 : WALL[kind] ?? 2, nrm = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
  const quad = (o, a, b, c, d, col, mat, ua, ub, uc, ud) => { o(a, b, c, col, mat, ua, ub, uc); o(a, c, d, col, mat, ua, uc, ud); };
  // ---- the roof, plane by plane: v runs down the slope from its highest line, so the tiles lie in rows
  let eave = Infinity; const f0 = f;
  for (let k = 0; k < nr; k++) {
    const m = N[q + k] * 3, T = P[F[f]], nn = nrm(P[F[f]], P[F[f + 1]], P[F[f + 2]]), s = Math.hypot(nn[0], nn[2]), hx = s > 0.05 ? -nn[2] / s : 1, hz = s > 0.05 ? nn[0] / s : 0, steep = s > 0.05 && Math.abs(nn[1]) > 0.02; let ym = -Infinity;
    for (let j = 0; j < m; j++) { const y = P[F[f + j]][1]; if (y > ym) ym = y; if (y < eave && Math.abs(nn[1]) > 0.1) eave = y; }
    const uv = (p) => [(p[0] - T[0]) * hx + (p[2] - T[2]) * hz + 50, steep || Math.abs(nn[1]) <= 0.02 ? (ym - p[1]) / Math.max(s, 0.1) : (p[0] - T[0]) * hz - (p[2] - T[2]) * hx + 50];
    for (let j = 0; j < m; j += 3) { const a = P[F[f + j]], b = P[F[f + j + 1]], c = P[F[f + j + 2]]; out(a, b, c, roofCol, Math.abs(nn[1]) < 0.12 ? [5, seed] : [0, seed], uv(a), uv(b), uv(c)); } f += m;
  }
  if (eave === Infinity) eave = top + lo; const fw = f; q += nr; const q0w = q;
  // ---- the walls: windows fitted to each wall's own length and height
  const per = PER[wm], fl = FLOOR[wm], hE = Math.max(eave - lo, 1), ky = fl ? Math.min(1.18, Math.max(0.86, Math.max(1, Math.round(hE / fl)) * fl / hE)) : 1, bal = g(i, 11) - 1; let B = null, W = null;
  // which side of a wall is the open air: count how often a line across the house, from the middle of the wall, meets its other walls
  const outer = (c, nn, tx, tz, along) => { const x = c[0] + tx * along + nn[0] * 0.05, z = c[2] + tz * along + nn[2] * 0.05; let f2 = fw, q2 = q0w, hit = 0; const dx = nn[0], dz = nn[2]; const E = new Set(); for (let k = 0; k < nw; k++) { const m = N[q2 + k] * 3; let a = null, b = null, bd = 0; for (let j = 0; j < m; j++) for (let h = j + 1; h < Math.min(m, j + 3); h++) { const u = P[F[f2 + j]], v = P[F[f2 + h]], d = Math.hypot(u[0] - v[0], u[2] - v[2]); if (d > bd) { bd = d; a = u; b = v; } } f2 += m; if (!a) continue; const ex = b[0] - a[0], ez = b[2] - a[2], de = dx * ez - dz * ex; if (Math.abs(de) < 1e-6) continue; const t = ((a[0] - x) * ez - (a[2] - z) * ex) / de, w = ((a[0] - x) * dz - (a[2] - z) * dx) / de; if (t > 0 && w >= 0 && w <= 1) { const id = Math.round(t * 5); if (!E.has(id)) { E.add(id); hit++; } } } return hit % 2 ? -1 : 1; };
  for (let k = 0; k < nw; k++) {
    const m = N[q + k] * 3; if (kind === 6) { f += m; continue; }
    const nn = nrm(P[F[f]], P[F[f + 1]], P[F[f + 2]]), s = Math.hypot(nn[0], nn[2]) || 1, tx = -nn[2] / s, tz = nn[0] / s; let s0 = Infinity, s1 = -Infinity, y1 = -Infinity; const V = new Map();
    for (let j = 0; j < m; j++) { const id = F[f + j], p = P[id], S = p[0] * tx + p[2] * tz; V.set(id, S); if (S < s0) s0 = S; if (S > s1) s1 = S; if (p[1] > y1) y1 = p[1]; }
    const L = s1 - s0, fit = per ? Math.round(L / per) : 1, win = per && fit > 0 && L > per * 0.7 && y1 - lo > 2.2 ? 1 : 0, kx = win ? fit * per / L : 1, T = [...V].map(([id, S]) => [S, P[id][1]]).sort((a, b) => a[0] - b[0] || b[1] - a[1]), up = [];
    for (const t of T) { if (up.length && t[0] - up[up.length - 1][0] < 0.02) { if (t[1] <= up[up.length - 1][1]) continue; up.pop(); } while (up.length > 1) { const a = up[up.length - 2], b = up[up.length - 1]; if ((b[0] - a[0]) * (t[1] - a[1]) - (b[1] - a[1]) * (t[0] - a[0]) < 0) break; up.pop(); } up.push(t); }      // the line under the roof
    const over = (id) => { const S = V.get(id); for (let j = 1; j < up.length; j++) if (S <= up[j][0] + 0.02) { const a = up[j - 1], b = up[j]; return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (S - a[0]) / Math.max(b[0] - a[0], 0.01))); } return up[0][1]; };
    const dn = (id) => P[id][1] - lo < 0.35 ? 1.6 : 0, col = (id) => [Math.min(60, Math.max(0.02, over(id) - P[id][1] + dn(id))), win, 1], uv = (id) => [(V.get(id) - s0) * kx, (P[id][1] - dn(id) - lo) * ky], pt = (id) => { const p = P[id], d = dn(id); return d ? [p[0], p[1] - d, p[2]] : p; };      // walls reach 1.6 m into the ground; the windows keep their true height
    for (let j = 0; j < m; j += 3) { const a = F[f + j], b = F[f + j + 1], c = F[f + j + 2]; out(pt(a), pt(b), pt(c), [col(a), col(b), col(c)], [wm, seed], uv(a), uv(b), uv(c)); }
    if (win && L > 5 && (!W || L > W.L) && kind === 0) { const c0 = P[F[f]], S = V.get(F[f]), sg = outer(c0, nn, tx, tz, (s0 + s1) / 2 - S), q0 = nn[0] * sg / s, q1 = nn[2] * sg / s; W = { L, k, sg, s0, s1, y1, up: over, p: (S1, d, y) => [c0[0] + tx * (S1 - S) + q0 * d, y, c0[2] + tz * (S1 - S) + q1 * d] }; }
    if (k === bal && L > 4) { const c0 = P[F[f]], S = V.get(F[f]), sg = (c0[0] - cx) * nn[0] + (c0[2] - cz) * nn[2] > 0 ? 1 : -1; B = { p: (S1, d, y) => [c0[0] + tx * (S1 - S) + nn[0] * sg * d, y, c0[2] + tz * (S1 - S) + nn[2] * sg * d], s0, s1, y1, L }; } f += m;
  }
  // what the years and the trade put on a house: a painted board between door and first floor (more of them in the towns), ivy climbing from the ground
  if (W) {
    const h1 = (seed * 53.7) % 1, h2 = (seed * 29.3) % 1, uvq = W.sg > 0 ? [[1, 0], [0, 0], [0, 1], [1, 1]] : [[0, 0], [1, 0], [1, 1], [0, 1]];
    if (h1 < 0.025 + 0.055 * town && W.k !== bal && eave - lo > 5) { const l = Math.min(W.L * 0.5, 2.6 + 1.4 * h2), m = W.s0 + W.L * (0.35 + 0.3 * h2), y = lo + 2.42 / ky, hh = l * 0.21, a = m - l / 2, b = m + l / 2, id = Math.floor(h2 * 7.999) / 16; quad(fine, W.p(a, 0.09, y), W.p(b, 0.09, y), W.p(b, 0.09, y + hh), W.p(a, 0.09, y + hh), [0, 0, 1], [13, id], ...uvq); for (const [A, C, Y0, Y1] of [[a, a, y, y + hh], [b, b, y, y + hh]]) quad(fine, W.p(A, 0.02, Y0), W.p(C, 0.09, Y0), W.p(C, 0.09, Y1), W.p(A, 0.02, Y1), [0, 0, 1], [9, seed], [0, 0], [0.1, 0], [0.1, 0.5], [0, 0.5]); quad(fine, W.p(a, 0.02, y + hh), W.p(b, 0.02, y + hh), W.p(b, 0.09, y + hh), W.p(a, 0.09, y + hh), [0, 0, 1], [9, seed], [0, 0], [l, 0], [l, 0.1], [0, 0.1]); }
    else if (h1 > 0.90) { const w = Math.min(W.L * 0.62, 4.2 + 2.6 * h2), left = h2 < 0.5, a = left ? W.s0 - 0.1 : W.s1 - w + 0.1, hh = Math.min(eave - lo - 0.3, 3.4 + 3.2 * ((seed * 11.9) % 1)), id = (h2 > 0.7 ? 1 : 0) / 16; if (hh > 2) quad(fine, W.p(a, 0.12, lo - 0.4), W.p(a + w, 0.12, lo - 0.4), W.p(a + w, 0.12, lo + hh), W.p(a, 0.12, lo + hh), [0, 0, 1], [14, id], ...uvq); }
  }
  // an open shed stands on posts
  if (kind === 6) { const E = []; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { let best = null, w = -Infinity; for (const p of P) { const d = (p[0] - cx) * a + (p[2] - cz) * b * 1.01; if (d > w && p[1] - lo > 1.6) { w = d; best = p; } } if (best) E.push(best); }
    for (const p of E) { const x = cx + (p[0] - cx) * 0.93, z = cz + (p[2] - cz) * 0.93, t = 0.13, c = [[x - t, z - t], [x + t, z - t], [x + t, z + t], [x - t, z + t]]; for (let k = 0; k < 4; k++) { const A = c[k], C = c[(k + 1) % 4]; quad(out, [A[0], lo - 1, A[1]], [C[0], lo - 1, C[1]], [C[0], p[1], C[1]], [A[0], p[1], A[1]], [5, 0, 1], [9, seed], [0, 0], [0.3, 0], [0.3, 3], [0, 3]); } } }
  // ---- small parts: the roof's edge has thickness, a chimney, wooden balconies across the front
  for (let k = 0; k < ne; k++) { const a = P[F[f + 2 * k]], b = P[F[f + 2 * k + 1]], t = 0.24, L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (L < 0.4) continue; quad(fine, [a[0], a[1] - t, a[2]], [b[0], b[1] - t, b[2]], b, a, [5, 0, 1], kind <= 1 ? [9, seed] : [5, seed], [0, 0], [L, 0], [L, 1], [0, 1]); }
  if (g(i, 12) || g(i, 13) || g(i, 14)) {
    const x = cx + g(i, 12) * U, y = lo + g(i, 13) * U, z = cz + g(i, 14) * U, s = 0.3 + 0.1 * seed, y0 = y - 0.45, y2 = y + 1.15, c = [[x - s, z - s], [x + s, z - s], [x + s, z + s], [x - s, z + s]], e = s + 0.09, k4 = [[x - e, z + e], [x + e, z + e], [x + e, z - e], [x - e, z - e]];
    for (let k = 0; k < 4; k++) { const A = c[k], C = c[(k + 1) % 4]; quad(fine, [A[0], y0, A[1]], [C[0], y0, C[1]], [C[0], y2, C[1]], [A[0], y2, A[1]], [9, 0, 1], [8, seed], [0, 2], [2 * s, 2], [2 * s, 4], [0, 4]); const G = k4[k], J = k4[(k + 1) % 4]; quad(fine, [G[0], y2, G[1]], [J[0], y2, J[1]], [J[0], y2 + 0.1, J[1]], [G[0], y2 + 0.1, G[1]], [5, 0, 1], [5, seed], [0, 0], [1, 0], [1, 1], [0, 1]); }
    quad(fine, ...k4.map((p) => [p[0], y2 + 0.1, p[1]]), [5, 0, 1], [5, seed], [0, 0], [1, 0], [1, 1], [0, 1]);
  }
  if (B) for (const lv of [1, 2]) {
    const y = lo + (lv * 2.6 + 0.12) / ky, dep = 1.15, in_ = lv === 2 ? Math.max(0.25, B.L * 0.16) : 0.12, a = B.s0 + in_, b = B.s1 - in_; if (y + 1.7 > B.y1 || (lv === 2 && y + 1.2 > eave + (B.y1 - eave) * 0.55) || b - a < 2.5) continue; const w = [5, 0, 1], M = [9, seed], R = [10, seed], u = [[0, 0], [1, 0], [1, 1], [0, 1]];
    quad(fine, B.p(a, 0, y), B.p(a, dep, y), B.p(b, dep, y), B.p(b, 0, y), w, M, ...u); quad(fine, B.p(a, 0, y - 0.18), B.p(b, 0, y - 0.18), B.p(b, dep, y - 0.18), B.p(a, dep, y - 0.18), w, M, ...u); quad(fine, B.p(a, dep, y - 0.18), B.p(b, dep, y - 0.18), B.p(b, dep, y), B.p(a, dep, y), w, M, ...u);
    const l = b - a; quad(fine, B.p(a, dep, y), B.p(b, dep, y), B.p(b, dep, y + 1.02), B.p(a, dep, y + 1.02), w, R, [0, 0], [l, 0], [l, 1.05], [0, 1.05]); for (const e of [a, b]) quad(fine, B.p(e, 0, y), B.p(e, dep, y), B.p(e, dep, y + 1.02), B.p(e, 0, y + 1.02), w, R, [0, 0], [dep, 0], [dep, 1.05], [0, 1.05]);
  }
}
