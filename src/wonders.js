// Canyon of Wonders: the sculpted features over the stitched terrain (data/wonders).
//   - finger mountains: tall vertical sandstone columns with green tops, after Zhangjiajie, rising through
//     a cloud sea in the western valley
//   - floating mountains: cliff-walled, forest-topped islands with ragged undersides, and drifting rocks
//   - Tianmen ("Heaven's Gate"): a mountain massif with a window cut through it, flown through at the end
//   - tree arches: living arches of twisted trunks across the narrow Azure Gorge, vines glowing at night
//   - the Giant Forest: dense giant sequoias of several kinds along the route, flown between the trunks
//   - flowing water on the Colorado and the Verdon, and glowing motes in the gorge at night
// All rock and trees are ONE merged mesh with one material (triplanar CC0 grain from
// data/wonders/textures/detail_2k.jpg), the rivers one more, the cloud sea one, the glow one.
// Solid to the flock: setBuildingHeight / setUnderHeight (open air under the arches, the floating
// mountains, the crowns and through Tianmen's window) and setRockCollide (slide off, never through).
import * as THREE from 'three';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE_TEX as NOISE, ATMOS, SHADOW, BOUNCE, BNC, BNC_SUN } from './glsl.js';
import { loadTex, stamped, fetchBlob } from './teximg.js';
import { Solids } from './solid.js';
import { Flora, P as PL } from './flora.js';
import { groundAt, waterMask, setBuildingHeight, setUnderHeight, setRockCollide, ROUTE, RIVERS, ORIGIN } from './world.js';
const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function rng(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const segDist = (x, z, pts) => { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], vx = b[0] - a[0], vz = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1))); d = Math.min(d, Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t)); } return d; };
const routeDist = (x, z) => segDist(x, z, ROUTE);
// is a place within reach of the route? A 40 m grid answers nearly always; the exact distance only at the limit
const RG = new Map(), nearRoute = (x, z, reach) => {
  const i = Math.round(x / 40), j = Math.round(z / 40), k = i * 4096 + j; let d = RG.get(k); if (d === undefined) RG.set(k, d = routeDist(i * 40, j * 40));
  return d < reach - 29 ? true : d > reach + 29 ? false : routeDist(x, z) < reach;
};
// smooth 3D value noise, -1..1 (for displacing rock)
const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => h3(xi + i, yi + j, zi + k);
  return 2 * l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w) - 1;
}
// irregular outlines: 18 random radii round a feature, blended between two sets with height (interpolated
// between the 18 so finer rings stay smooth)
const irr = (r, amp) => { const a = []; for (let i = 0; i < 18; i++) a.push(1 + (r() - 0.5) * 2 * amp); for (let k = 0; k < 2; k++) for (let i = 0; i < 18; i++) a[i] = (a[i] * 2 + a[(i + 1) % 18] + a[(i + 17) % 18]) / 4; return a; };
const at = (A1, A2, a, u) => { const f = (((a / (Math.PI * 2)) * 18) % 18 + 18) % 18, i = Math.floor(f) % 18, k = (i + 1) % 18, t = f - Math.floor(f); return (A1[i] * (1 - t) + A1[k] * t) * (1 - u) + (A2[i] * (1 - t) + A2[k] * t) * u; };
const ROCK = [0.56, 0.53, 0.48], MOSS = [0.2, 0.3, 0.13], LEAF = [0.13, 0.22, 0.09], NEEDLE = [0.11, 0.19, 0.1];
// kinds: 0 rock (grey quartz sandstone, plants clinging to ledges and walls), 1 low vegetation (moss and
// shrub mats), 2 bark (sequoia: cinnamon, deep fibrous furrows), 3 bark (other trees, grey-brown),
// 4 foliage clumps (needle sprays: ragged edges, sunlit tips, light through them)

// the carved mountains (tools/islands/bake.py): meshes, places where plants grow, and the rock's extent over a grid
export async function loadShapes(base) {
  const [J, B] = await Promise.all([fetchBlob(`${base}shapes.json`, 8).then((b) => b.text()).then(JSON.parse), fetchBlob(`${base}shapes.bin`, 8).then((b) => b.arrayBuffer())]);
  return J.shapes.map((s) => ({ kind: s.kind, name: s.name, v: Float32Array.from(new Int16Array(B, ...s.v), (x) => x * J.scale), f: new Uint16Array(B, ...s.f), s: new Float32Array(B, ...s.s), span: new Float32Array(B, ...s.span), g0: s.g[0], g1: s.g[1], n: s.g[2], lo: s.lo, hi: s.hi }));
}

const _gv = new THREE.Vector3();
export class Wonders {
  constructor(scene, uniforms, base, renderer, shapes) {
    this.scene = scene; this.u = uniforms; this.flora = new Flora(scene, uniforms, base, renderer); this.flora.solids = this.solids = new Solids(this); this.plantL = []; this.boughL = [];
    const r = rng(7331);
    const P = [], N = [], C = [], K = [], I = [];
    this.feats = [];
    const push = (x, y, z, nx, ny, nz, c, k) => { P.push(x, y, z); N.push(nx, ny, nz); C.push(c[0], c[1], c[2]); K.push(k); };
    // ---- a ring stack: rings[j] = { y, r(theta), ox, oz }, with an optional dome cap
    const stack = (cx, cz, rings, capKind, sideCol, capCol, kind = 0, NR = 18) => {
      const b0 = P.length / 3;
      rings.forEach((ring) => {
        for (let i = 0; i <= NR; i++) {
          const a = (i / NR) * Math.PI * 2, rr = ring.r(a);
          push(cx + (ring.ox || 0) + Math.cos(a) * rr, ring.y, cz + (ring.oz || 0) + Math.sin(a) * rr, Math.cos(a), 0, Math.sin(a), ring.col || sideCol, ring.k ?? kind);
        }
      });
      for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < NR; i++) { const a = b0 + j * (NR + 1) + i, b = a + NR + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
      if (capKind !== null) {
        const top = rings[rings.length - 1], c0 = P.length / 3;
        push(cx + (top.ox || 0), top.y + (top.dome || 4), cz + (top.oz || 0), 0, 1, 0, capCol, capKind);
        const l0 = b0 + (rings.length - 1) * (NR + 1);
        for (let i = 0; i < NR; i++) I.push(c0, l0 + i + 1, l0 + i);
      }
    };
    // ---- a tube along points [x, y, z], radius rad(s) for s 0..1
    const tube = (pts, rad, col, kind, NC = 7) => {
      const b0 = P.length / 3;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
        let ux = -tz, uz = tx; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;          // horizontal side
        const vx = ty * uz, vy = tz * ux - tx * uz, vz = -ty * ux;                               // t x u
        for (let c = 0; c <= NC; c++) { const g = c / NC * Math.PI * 2, cs = Math.cos(g), sn = Math.sin(g), rr = rad(i / (pts.length - 1)); push(pts[i][0] + (ux * cs + vx * sn) * rr, pts[i][1] + vy * sn * rr, pts[i][2] + (uz * cs + vz * sn) * rr, 0, 1, 0, col, kind); }
      }
      for (let i = 0; i < pts.length - 1; i++) for (let c = 0; c < NC; c++) { const a = b0 + i * (NC + 1) + c, b = a + NC + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    };
    // ---- plants: real ones (flora.js). plant(): one tree or shrub; bough(): a branch or a hanging vine card
    const plant = (x, y, z, h, k, lx = 0, lz = 0, w = 1) => this.plantL.push([x, y - h * 0.02, z, h, k, r() * 6.28, r(), lx, lz, w]);
    const bough = (x, y, z, L, dx, dy, dz, droop, card, w) => this.boughL.push([x, y, z, L, dx, dy, dz, droop, card ?? Math.floor(r() * 6), w ?? 0.85 + r() * 0.35, r()]);
    const pick = (t) => { let q = r() * t.reduce((m, e) => m + e[1], 0); for (const [k, w] of t) { q -= w; if (q <= 0) return k; } return t[0][0]; };
    // a clump of undergrowth
    const blob = (x, y, z, R, H) => { const n = 1 + Math.floor(R / 7); for (let i = 0; i < n; i++) { const a = r() * 6.28, d = i ? R * (0.3 + 0.5 * r()) : 0, h = Math.max(2.4, H * (0.5 + 0.5 * r())); plant(x + Math.cos(a) * d, y - H * 0.42, z + Math.sin(a) * d, h, pick([[PL.bush, 3], [PL.shrub, 4], [PL.islA, 1.5], [PL.fern, 1]]), 0, 0, r() < 0.5 ? 1.25 : 0.95); } };
    // growing out of a wall: a crooked little tree leaning out over its ledge, shrubs round its foot, a curtain of vines below
    const bunch = (x, y, z, ox, oz, s) => {
      const k = pick([[PL.islA, 3], [PL.islB, 3], [PL.islC, 3], [PL.bush, 2], [PL.yfirB, 1.5], [PL.pineB, 1]]), h = s * (1.5 + r() * 0.9), le = 0.15 + r() * 0.35;
      plant(x - ox * s * 0.12, y - s * 0.4, z - oz * s * 0.12, h, k, ox * le, oz * le);
      for (let i = 0; i < 1 + (s > 7); i++) { const t = (r() - 0.5) * s * 1.5; plant(x - oz * t - ox * 0.5, y - s * (0.35 + 0.3 * r()), z + ox * t - oz * 0.5, s * (0.45 + 0.4 * r()), r() < 0.6 ? PL.shrub : PL.bush, ox * 0.3, oz * 0.3, 1.1); }
      if (r() < 0.6) { const L = s * (1.4 + r() * 1.8), t = (r() - 0.5) * s; bough(x - oz * t + ox * 1.2, y - s * 0.2, z + ox * t + oz * 1.2, L, ox * 0.12, -1, oz * 0.12, 0, r() < 0.5 ? 6 : 7, 0.55 + r() * 0.3); }
    };
    const leafCol = (base = NEEDLE) => [base[0] * (0.8 + r() * 0.45), base[1] * (0.85 + r() * 0.35), base[2] * (0.85 + r() * 0.3)];
    const TOPS = [[PL.firA, 2.2], [PL.firB, 2], [PL.yfirA, 2], [PL.yfirB, 1.5], [PL.yfirC, 1], [PL.pineA, 1.4], [PL.pineB, 1.4], [PL.islA, 1.6], [PL.islB, 1], [PL.small, 0.8], [PL.jaca, 0.5]];
    const smallTree = (x, y, z, h) => { const k = pick(TOPS), big = k === PL.firA || k === PL.firB || k === PL.pineA; plant(x, y, z, h * (big ? 1.5 : k === PL.jaca ? 1.1 : 1) * (0.7 + 0.7 * r() * r() + 0.3 * r()), k, (r() - 0.5) * 0.12, (r() - 0.5) * 0.12, 0.9 + r() * 0.3); };
    // a wood on a summit: tall trees gathered in groves with gaps between, saplings and shrubs at their feet, crooked ones along the edge
    const greenTop = (cx, cz, y, R, n, dome = 0, yAt = null) => {
      const sd = r() * 100;
      for (let i = 0, t = 0; i < n * 2.6 && t < n * 9; t++) {
        const a = r() * 6.28, q = Math.sqrt(r()), d = q * R * 0.94, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, gv = noise3(x * 0.018 + sd, z * 0.018, 5.5); if (gv < -0.12 && r() < 0.75) continue;
        const Y = yAt ? yAt(x, z) : y + dome * (1 - q); if (Y === null) continue; i++;
        if (q > 0.86) { plant(x, Y, z, 5 + r() * 9, pick([[PL.islA, 2], [PL.islB, 2], [PL.bush, 2], [PL.shrub, 2], [PL.yfirB, 1]]), Math.cos(a) * 0.25 * r(), Math.sin(a) * 0.25 * r()); if (r() < 0.4) bough(cx + Math.cos(a) * R * 0.99, y + 1, cz + Math.sin(a) * R * 0.99, 9 + r() * 16, Math.cos(a) * 0.15, -1, Math.sin(a) * 0.15, 0, r() < 0.5 ? 6 : 7, 0.6); }
        else if (i % 3 === 0) plant(x, Y, z, 2.5 + r() * 4, pick([[PL.shrub, 3], [PL.bush, 2], [PL.fern, 2]]), 0, 0, 1.2);
        else smallTree(x, Y, z, (9 + r() * 15) * (0.75 + 0.6 * Math.max(0, gv + 0.3)));
      }
    };

    // ---- where a big feature may stand: inside the map, off the route (by `clear`), out of the Giant
    //      Forest, away from the rivers and from Heaven's Gate
    const GE = ROUTE[ROUTE.length - 1];
    const inForest = (x, z) => x > 1750 && z < 900 && z > -2300;
    const okSite = (x, z, R, clear) => Math.abs(x) < 4400 - R && Math.abs(z) < 4400 - R && !inForest(x, z) && routeDist(x, z) > R + clear
      && Math.hypot(x - GE[0], z - GE[1]) > 950 + R && !RIVERS.some((rv) => segDist(x, z, rv.pts) < R + 110);
    const gAround = (x, z, R, f) => { let m = groundAt(x, z); for (let k = 0; k < 12; k++) for (const q of [0.5, 1]) m = f(m, groundAt(x + Math.cos(k * 0.5236) * R * q, z + Math.sin(k * 0.5236) * R * q)); return m; };
    this.falls = []; this.mist = [];                     // waterfalls; cloud and spray puffs [x, y, z, size, kind]
    // ---- set a carved shape into the world: turned by yaw, half breadth R, heights times V, its zero level at y
    const SH = { float: [], col: [], rock: [] }; for (const q of shapes || []) SH[q.kind].push(q);
    const setShape = (S, x, y, z, R, V, yaw, kind, dens = 1) => {
      const c = Math.cos(yaw), sn = Math.sin(yaw), b0 = P.length / 3, v = S.v, f = S.f, at3 = (i, a = v) => [x + (a[i] * c - a[i + 2] * sn) * R, y + a[i + 1] * V, z + (a[i] * sn + a[i + 2] * c) * R];
      for (let i = 0; i < v.length; i += 3) { const q = at3(i); P.push(q[0], q[1], q[2]); N.push(0, 1, 0); C.push(ROCK[0], ROCK[1], ROCK[2]); K.push(0); } for (let i = 0; i < f.length; i++) I.push(b0 + f[i]);
      const F = { kind, x, z, R: R * 1.45, top: y + S.hi[1] * V, wall: y, tip: y + S.lo[1] * V, sh: S, yaw, R1: R, V1: V, y1: y }; this.feats.push(F);
      const sd = r() * 100, n = S.s.length / 7, tall = kind === 'pillar' ? 0.85 : 1;
      for (let i = 0; i < n; i++) {
        const o = i * 7, t = S.s[o + 6], q = at3(o, S.s), nx = S.s[o + 3] * c - S.s[o + 5] * sn, ny = S.s[o + 4], nz = S.s[o + 3] * sn + S.s[o + 5] * c, nl = Math.hypot(nx, nz) || 1, ox = nx / nl, oz = nz / nl, gv = noise3(q[0] * 0.016 + sd, q[2] * 0.016, 5.5);
        if (t === 0) {                                   // open tops: groves with clearings, undergrowth between
          if (r() > dens * (gv > -0.1 ? 1 : 0.35)) continue;
          if (i % 5 < 2) plant(q[0], q[1], q[2], 2.6 + r() * 4.5, pick([[PL.shrub, 3], [PL.bush, 3], [PL.fern, 2], [PL.islC, 1]]), 0, 0, 1.2); else smallTree(q[0], q[1], q[2], (9 + r() * 15) * tall * (0.75 + 0.6 * Math.max(0, gv + 0.3)));
        } else if (t === 1) {                            // ledges and walls: crooked trees leaning out, curtains of vines
          if (r() > 0.62 * dens) continue; const bs = (kind === 'pillar' ? 4 + r() * 6 : 6 + r() * 9);
          if (ny > 0.25 || r() < 0.5) bunch(q[0], q[1], q[2], ox, oz, bs); else bough(q[0] + ox, q[1], q[2] + oz, 10 + r() * 22, ox * 0.06, -1, oz * 0.06, 0, r() < 0.5 ? 6 : 7, 0.5 + r() * 0.35);
        } else {                                         // the torn underside: roots and trailing green
          if (r() > 0.7) continue; const L = 14 + r() * r() * 70 * Math.min(1.4, R / 200);
          if (r() < 0.55) for (let k = 0, m = Math.ceil(L / 24); k < m; k++) bough(q[0], q[1] + 2 - k * L / m, q[2], L / m * 1.3, 0, -1, 0, 0, r() < 0.5 ? 6 : 7, 0.45 - 0.05 * k);
          else tube([[q[0], q[1] + 5, q[2]], [q[0] + (r() - 0.5) * 9, q[1] - L * 0.35, q[2] + (r() - 0.5) * 9], [q[0] + (r() - 0.5) * 12, q[1] - L * 0.7, q[2] + (r() - 0.5) * 12], [q[0] + (r() - 0.5) * 9, q[1] - L, q[2] + (r() - 0.5) * 9]], (s) => (0.6 + R * 0.006) * (1 - 0.88 * s), [0.27, 0.21, 0.15], 3, 5);
        }
      }
      return F;
    };
    // the rock over and under a spot of a carved shape: [top, under] seen from height y, or null
    this.shapeSpan = (F, x, z, y) => {
      const S = F.sh, dx = (x - F.x) / F.R1, dz = (z - F.z) / F.R1, c = Math.cos(F.yaw), sn = Math.sin(F.yaw), a = dx * c + dz * sn, b = -dx * sn + dz * c, i = Math.round((a - S.g0) / (S.g1 - S.g0) * (S.n - 1)), j = Math.round((b - S.g0) / (S.g1 - S.g0) * (S.n - 1)); if (i < 0 || j < 0 || i >= S.n || j >= S.n) return null;
      const k = (i * S.n + j) * 4, lo = S.span[k], hi = S.span[k + 1]; if (lo < -90) return null; const g0 = S.span[k + 2], g1 = S.span[k + 3], Y = (v) => F.y1 + v * F.V1, under = F.kind === 'pillar' ? -1e9 : Y(lo);
      if (g0 > -90 && y !== undefined) return y < Y((g0 + g1) / 2) ? (y < Y(g0) ? [Y(g0), under] : [Y(hi), Y(g1)]) : [Y(hi), Y(g1)]; if (g0 > -90) return [Y(hi), Y(g1)]; return [Y(hi), under];
    };
    // where the rim lies in direction a, and how high the ground is just inside it
    const rimOf = (F, a) => { for (let d = 1.45; d > 0.2; d -= 0.04) { const x = F.x + Math.cos(a) * d * F.R1, z = F.z + Math.sin(a) * d * F.R1, v = this.shapeSpan(F, x, z); if (v) { const w = this.shapeSpan(F, F.x + Math.cos(a) * (d - 0.09) * F.R1, F.z + Math.sin(a) * (d - 0.09) * F.R1) || v; return { x, z, top: w[0] }; } } return { x: F.x, z: F.z, top: F.top }; };

    // ---- floating mountains: huge cliff-walled islands, forest on top, greenery spilling over the rim,
    //      roots and vines under a ragged underside, drifting rocks round them; a cluster in the west and
    //      more all over the map at different heights. Placed first: columns below keep clear of them.
    let fi = Math.floor(r() * 10);
    const floatAt = (x, z, R, tip) => {
      if (SH.float.length) {
        const S = SH.float[(fi += 3) % SH.float.length], big = S.name === 'table' || S.name === 'bowl' || S.name === 'hollow' ? 1.08 : S.name === 'spire' || S.name === 'shard' ? 1.0 : 1.02, V = R * (S.name === 'ridge' || S.name === 'table' ? 1.25 : 1.05) * (0.9 + r() * 0.35), y = tip - S.lo[1] * V, F = setShape(S, x, y, z, R * big, V, r() * 6.28, 'float');
        for (let k = 0; k < 5 + R / 60; k++) { const a = r() * 6.28, u = 0.4 + r() * 0.8; this.mist.push([x + Math.cos(a) * R * u, y + V * (S.lo[1] * (0.15 + 0.7 * r())), z + Math.sin(a) * R * u, R * (0.34 + r() * 0.34), 0]); }
        const nf = S.name === 'bowl' || S.name === 'table' ? 2 : r() < 0.6 ? 1 : 0; for (let k = 0; k < nf; k++) { const a = r() * 6.28, e = rimOf(F, a); this.falls.push({ x: e.x, z: e.z, nx: Math.cos(a), nz: Math.sin(a), top: e.top - 1, drop: Math.min(e.top - groundAt(x, z) - 40, 260 + r() * 300), w: 9 + r() * 18, thin: 1 }); }
        for (let k = 0; k < 7; k++) { const a = r() * 6.28, d = R * (1.35 + r() * 1.2), rr = 9 + r() * r() * 46, x2 = x + Math.cos(a) * d, z2 = z + Math.sin(a) * d, y2 = y + V * (0.4 - r() * 1.1); if (y2 - rr * 1.6 < groundAt(x2, z2) + 150) continue; setShape(SH.rock[Math.floor(r() * SH.rock.length)], x2, y2, z2, rr, rr * (0.9 + r() * 0.6), r() * 6.28, 'float', rr > 20 ? 0.09 : 0.03); }
        return;
      }
      const cliff = R * (0.6 + r() * 0.35), under = R * (0.6 + r() * 0.35), topY = tip + under + cliff, sd = r() * 100;
      const A1 = irr(r, 0.4), A2 = irr(r, 0.28), rings = [], NRf = R > 300 ? 36 : 30;
      const flute = (a, y) => 1 + 0.08 * noise3(Math.cos(a) * 2.5 + sd, Math.sin(a) * 2.5, y * 0.01) + 0.05 * noise3(Math.cos(a) * 7 + sd, Math.sin(a) * 7, y * 0.03);
      for (let j = 0; j <= 18; j++) { const u = j / 18, y = topY - cliff - under * (1 - u); rings.push({ y, col: ROCK, r: (a) => Math.max(2, R * 0.92 * Math.pow(u, 0.55) * at(A1, A2, a, u) * (1 + 0.28 * noise3(Math.cos(a) * 1.6 + sd, Math.sin(a) * 1.6, y * 0.03)) * flute(a, y)) }); }
      for (let j = 1; j <= 18; j++) { const u = j / 18, y = topY - cliff * (1 - u); rings.push({ y, col: ROCK, r: (a) => R * (0.93 + 0.07 * u) * at(A2, A1, a, 0.2) * flute(a, y) * (1 + 0.02 * Math.sin(y * 0.11 + Math.cos(a) * 3 + Math.sin(a) * 2)) }); }
      rings.push({ y: topY + 3, col: MOSS, k: 1, dome: 18, r: (a) => R * 0.97 * at(A2, A1, a, 0.2) * flute(a, topY) });
      stack(x, z, rings, 1, ROCK, MOSS, 0, NRf);
      greenTop(x, z, topY + 3, R, 14 + Math.floor(R / 12), 18);
      for (let k = 0; k < 3 + R / 90; k++) { const a = r() * 6.28, d = r() * R * 0.6; blob(x + Math.cos(a) * d, topY + 12 * (1 - d / R) + 6, z + Math.sin(a) * d, 14 + r() * 14, 16, leafCol()); }
      const rimR = (a) => R * 0.95 * at(A2, A1, a, 0.2) * flute(a, topY);
      for (let k = 0, nk = Math.floor(R / 8); k < nk; k++) { const a = r() * 6.28, rr = rimR(a), bs = 7 + r() * 10; bunch(x + Math.cos(a) * rr, topY - r() * r() * cliff * 0.7, z + Math.sin(a) * rr, Math.cos(a), Math.sin(a), bs); }
      for (let k = 0, nk = Math.floor(R / 12); k < nk; k++) {   // vines falling down the cliff
        const a = r() * 6.28, rr = rimR(a) + 1.5, L = cliff * (0.25 + r() * 0.6), vx = x + Math.cos(a) * rr, vz = z + Math.sin(a) * rr;
        for (let q = 0, n = Math.min(7, Math.ceil(L / 20)); q < n; q++) bough(vx + Math.cos(a) * 1.5, topY + 2 - q * L / n, vz + Math.sin(a) * 1.5, L / n * 1.35, Math.cos(a) * 0.05, -1, Math.sin(a) * 0.05, 0, r() < 0.5 ? 6 : 7, 0.7 - 0.06 * q);
      }
      for (let k = 0; k < 10 + R / 20; k++) {             // roots and vines hanging from the underside
        const a = r() * 6.28, u = 0.3 + r() * 0.65, rr = R * 0.85 * Math.pow(u, 0.55), y0 = topY - cliff - under * (1 - u), len = 30 + r() * 110, vx = x + Math.cos(a) * rr, vz = z + Math.sin(a) * rr;
        tube([[vx, y0 + 6, vz], [vx + (r() - 0.5) * 8, y0 - len * 0.5, vz + (r() - 0.5) * 8], [vx + (r() - 0.5) * 5, y0 - len, vz + (r() - 0.5) * 5]], (s) => 2 * (1 - 0.8 * s), r() < 0.5 ? [0.13, 0.19, 0.09] : [0.24, 0.2, 0.15], r() < 0.5 ? 1 : 3, 5);
      }
      this.feats.push({ kind: 'float', x, z, R: R * 0.95, top: topY + 22, wall: topY - cliff, tip });
      // cloud clinging round its underside and along its walls
      for (let k = 0; k < 4 + R / 70; k++) { const a = r() * 6.28, u = r(); this.mist.push([x + Math.cos(a) * R * (0.5 + 0.6 * u), topY - cliff - under * (0.2 + 0.7 * r()), z + Math.sin(a) * R * (0.5 + 0.6 * u), R * (0.45 + r() * 0.4), 0]); }
      // a thin fall off the rim of some, blowing to spray far below
      if (r() < 0.45) { const a = r() * 6.28, rr = rimR(a); this.falls.push({ x: x + Math.cos(a) * rr, z: z + Math.sin(a) * rr, nx: Math.cos(a), nz: Math.sin(a), top: topY - 1, drop: Math.min(topY - groundAt(x, z) - 40, 260 + r() * 260), w: 10 + r() * 16, thin: 1 }); }
      for (let k = 0; k < 5; k++) {                       // drifting rocks around it
        const a = r() * 6.28, d = R * (1.35 + r() * 1.1), rr = 14 + r() * 38, x2 = x + Math.cos(a) * d, z2 = z + Math.sin(a) * d, y2 = topY - cliff * (0.1 + r() * 1.2);
        if (y2 - rr * 1.6 < groundAt(x2, z2) + 150) continue;
        const B1 = irr(r, 0.4), rs = [], s2 = r() * 50;
        for (let j = 0; j <= 8; j++) { const u = j / 8; rs.push({ y: y2 - rr * 1.6 * (1 - u), col: ROCK, r: (q) => Math.max(1, rr * Math.pow(u, 0.6) * at(B1, B1, q, 0) * (1 + 0.25 * noise3(Math.cos(q) * 2 + s2, Math.sin(q) * 2, u * 3))) }); }
        stack(x2, z2, rs, 1, ROCK, MOSS, 0, 12);
        if (rr > 24) greenTop(x2, z2, y2 + 2, rr * 0.8, 3, 3);
        this.feats.push({ kind: 'float', x: x2, z: z2, R: rr * 0.9, top: y2 + 8, wall: y2 - rr * 0.4, tip: y2 - rr * 1.6 });
      }
    };
    const floats = [[-2350, -3400, 420], [-3700, -2750, 330], [-1550, -2300, 280], [-3950, -1450, 300], [-2050, -1500, 260], [-2950, -4350, 360], [-1200, -4450, 270], [-4200, -3900, 290]];
    for (const [x, z, R] of floats) floatAt(x, z, R, gAround(x, z, R, Math.max) + 470 + r() * 230);
    for (let t = 0, n2 = 0; t < 600 && n2 < 11; t++) {    // more, anywhere, at different heights
      const R = 200 + r() * 190, x = (r() - 0.5) * 8400, z = (r() - 0.5) * 8400;
      if (Math.abs(x) > 4350 - R || Math.abs(z) > 4350 - R || inForest(x, z) || Math.hypot(x - GE[0], z - GE[1]) < 900 + R) continue;
      if (this.feats.some((f) => f.kind === 'float' && f.R > 100 && Math.hypot(f.x - x, f.z - z) < f.R + R + 300)) continue;
      floatAt(x, z, R, gAround(x, z, R, Math.max) + 330 + r() * 650); n2++;
    }

    // ---- finger mountains: massive sandstone columns (often two or three grown together), forested
    //      tops, plants all the way up their walls, cloud round their flanks; a great cluster in the west
    //      valley and more across the map, clear of the route
    const column = (x, z, R, h, g) => {
      { const g2 = Math.min(g, gAround(x, z, R * 1.3, Math.min) - 5); h += g - g2; g = g2; }   // rooted in its own slope
      if (SH.col.length) { let S = SH.col[Math.floor(r() * SH.col.length)]; if ((S.name === 'window' && R < 45) || (S.name === 'needle' && R > 75)) S = SH.col[0]; const V = h / S.hi[1], F = setShape(S, x, g, z, R, V, r() * 6.28, 'pillar', Math.min(1, 0.22 + R / 130)); return { tx: x, tz: z, F }; }
      const rings = [], A1 = irr(r, 0.45), A2 = irr(r, 0.5), lx = (r() - 0.5) * 0.06, lz = (r() - 0.5) * 0.06, sd = r() * 100, pointed = r() < 0.35, NR = R > 55 ? 32 : 26;
      const rad = (a, y, u) => R * (pointed ? 1.1 - 0.5 * u * u : 1.1 - 0.2 * u) * at(A1, A2, a, Math.min(1, u * 1.4)) * (1 + 0.11 * noise3(Math.cos(a) * 2 + sd, Math.sin(a) * 2, y * 0.01) + 0.06 * noise3(Math.cos(a) * 6 + sd, Math.sin(a) * 6, y * 0.035));
      for (let j = 0; j <= 40; j++) {
        const u = j / 40, y = g - 20 + u * (h + 20), led = 1 + 0.06 * (Math.floor((y + R) / 37) % 2);
        rings.push({ y, ox: lx * (y - g), oz: lz * (y - g), col: ROCK, r: (a) => rad(a, y, u) * led });
      }
      rings[40].dome = pointed ? 10 : 7;
      stack(x, z, rings, 1, ROCK, MOSS, 0, NR);
      const tx = x + lx * h, tz = z + lz * h, topR = R * (pointed ? 0.6 : 0.9);
      greenTop(tx, tz, g + h + 1, topR, 7 + Math.floor(R / 4), 6);
      for (let k = 0; k < 4 + R / 8; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * topR * 0.95; blob(tx + Math.cos(a) * d, g + h + 6, tz + Math.sin(a) * d, 6 + topR * (0.1 + r() * 0.16), 9 + r() * 10, leafCol(LEAF), 4, 7); }
      for (let k = 0, nk = 5 + Math.floor(R / 6); k < nk; k++) {   // shrubs and pines clinging up the walls
        const u = 0.08 + r() * 0.86, y = g + u * h, a = r() * 6.28, rr = rad(a, y, u), bs = 4 + r() * (6 + R * 0.12);
        bunch(x + lx * (y - g) + Math.cos(a) * rr, y, z + lz * (y - g) + Math.sin(a) * rr, Math.cos(a), Math.sin(a), bs);
      }
      this.feats.push({ kind: 'pillar', x: x + lx * h * 0.5, z: z + lz * h * 0.5, R: R * 1.08, top: g + h + 14 });
      return { tx, tz };
    };
    const pillar = (x, z, R, h, clearOfFloats = true) => {
      let g = gAround(x, z, R, Math.min) - 5;
      const fl = this.feats.find((f) => f.kind === 'float' && Math.hypot(f.x - x, f.z - z) < f.R * 1.1 + R + 20);
      if (fl && clearOfFloats) { h = Math.min(h, fl.tip - 90 - g); if (h < 180) return false; }
      column(x, z, R, h, g);
      const nx = r() < 0.55 ? 1 + Math.floor(r() * 2) : 0;   // grown together: one or two lower columns at its side
      for (let k = 0; k < nx; k++) { const a = r() * 6.28, d = R * (0.5 + r() * 0.35), R2 = R * (0.45 + r() * 0.3); column(x + Math.cos(a) * d, z + Math.sin(a) * d, R2, h * (0.5 + r() * 0.42), g); }
      for (let k = 0; k < 1 + R / 40; k++) { const a = r() * 6.28, s = 60 + r() * 90; this.mist.push([x + Math.cos(a) * (R + s * 0.3), g + h * (0.18 + r() * 0.5), z + Math.sin(a) * (R + s * 0.3), s, 1]); }
      return true;
    };
    // the Cascade: a great column on the north-east leg, a waterfall pouring off its lip beside the route,
    // its curtain bowed out from the wall so the route passes through the falling water and behind it
    {
      let best = 0, bd = 1e9; ROUTE.forEach((q, i) => { const d = Math.hypot(q[0] - 2850, q[1] + 3350); if (d < bd) { bd = d; best = i; } });
      const q0 = ROUTE[Math.max(0, best - 2)], q1 = ROUTE[Math.min(ROUTE.length - 1, best + 2)], F = ROUTE[best];
      let tx = q1[0] - q0[0], tz = q1[1] - q0[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const Rm = 210, nx = tz, nz = -tx, g = gAround(F[0] + nx * (Rm + 24), F[1] + nz * (Rm + 24), Rm, Math.min) - 5, hM = groundAt(F[0], F[1]) + 540 - g;
      const Mx = F[0] + nx * (Rm + 24), Mz = F[1] + nz * (Rm + 24);
      // a broad massif: one wide main column (its route-facing wall nearly flat), two lower shoulders behind
      const A1 = irr(r, 0.3), rings = [], wa = Math.atan2(-nz, -nx);
      const rad = (a, y, u) => { const face = Math.cos(a - wa); return Rm * (1.06 - 0.12 * u) * at(A1, A1, a, 0) * (1 + 0.07 * noise3(Math.cos(a) * 3, Math.sin(a) * 3, y * 0.012)) * (face > 0.8 ? 1 - 0.1 * (face - 0.8) / 0.2 : 1); };
      for (let j = 0; j <= 44; j++) { const u = j / 44, y = g - 20 + u * (hM + 20); rings.push({ y, col: ROCK, r: (a) => rad(a, y, u) }); }
      rings[44].dome = 10;
      stack(Mx, Mz, rings, 1, ROCK, MOSS, 0, 40);
      greenTop(Mx, Mz, g + hM + 1, Rm * 0.85, 40, 10);
      for (let k = 0; k < 9; k++) { const a = r() * 6.28, d = r() * Rm * 0.6; blob(Mx + Math.cos(a) * d, g + hM + 10, Mz + Math.sin(a) * d, 22 + r() * 16, 18, leafCol()); }
      for (let k = 0; k < 45; k++) { const u = 0.05 + r() * 0.9, y = g + u * hM, a = r() * 6.28, rr = rad(a, y, u), bs = 5 + r() * 12; if (Math.abs(Math.atan2(Math.sin(a - wa), Math.cos(a - wa))) < 0.35) continue; bunch(Mx + Math.cos(a) * rr, y, Mz + Math.sin(a) * rr, Math.cos(a), Math.sin(a), bs); }
      for (const s of [-1, 1]) column(Mx + nx * 50 + tx * s * 190, Mz + nz * 50 + tz * s * 190, 110, hM * (0.62 + r() * 0.15), g);
      this.feats.push({ kind: 'pillar', x: Mx, z: Mz, R: Rm * 0.97, top: g + hM + 16 });
      const lipR = rad(wa, g + hM, 1);
      this.falls.push({ x: Mx + Math.cos(wa) * lipR, z: Mz + Math.sin(wa) * lipR, nx: -nx, nz: -nz, top: g + hM - 2, drop: g + hM - gAround(F[0], F[1], 60, Math.min) + 4, w: 110, thin: 0, reach: Math.hypot(F[0] - Mx - Math.cos(wa) * lipR, F[1] - Mz - Math.sin(wa) * lipR) });
      for (let k = 0; k < 3; k++) { const s = (r() - 0.5) * 140; this.mist.push([Mx + Math.cos(wa) * (lipR + 30 + r() * 50) + tx * s, groundAt(F[0], F[1]) + 10 + r() * 60, Mz + Math.sin(wa) * (lipR + 30 + r() * 50) + tz * s, 50 + r() * 60, 2]); }
      for (let k = 0; k < 5; k++) { const s = (r() - 0.5) * 90; this.mist.push([Mx + Math.cos(wa) * (lipR + 24) + tx * s, groundAt(F[0], F[1]) + 540 * (0.2 + r() * 0.5), Mz + Math.sin(wa) * (lipR + 24) + tz * s, 40 + r() * 30, 2]); }
      this.cascade = { x: Mx, z: Mz, F };
    }
    // the great cluster in the west valley, then more scattered over the map
    {
      const centres = [[-2700, -3200], [-3500, -2300], [-2100, -2600], [-3800, -3700], [-1700, -3600], [-3000, -1700], [-4000, -1300]];
      let n = 0;
      for (let t = 0; t < 3000 && n < 44; t++) {
        const c = centres[Math.floor(r() * centres.length)], x = c[0] + (r() - 0.5) * 1200, z = c[1] + (r() - 0.5) * 1200;
        const R = 32 + Math.pow(r(), 1.4) * 58;
        if (!okSite(x, z, R, 90) || this.feats.some((f) => f.kind !== 'float' && Math.hypot(f.x - x, f.z - z) < (f.R || 0) + R + 25)) continue;
        if (pillar(x, z, R, 260 + r() * 340)) n++;
      }
      for (let t = 0, m = 0; t < 4000 && m < 36; t++) {
        const x = (r() - 0.5) * 8600, z = (r() - 0.5) * 8600, R = 30 + Math.pow(r(), 1.5) * 55;
        if (x < -1500 && z < -900) continue;                // the west cluster has its own
        if (!okSite(x, z, R, 150) || this.feats.some((f) => f.kind !== 'float' && Math.hypot(f.x - x, f.z - z) < (f.R || 0) + R + 60)) continue;
        if (pillar(x, z, R, 220 + r() * 330)) { m++; for (let k = 0; k < 1; k++) { const a = r() * 6.28, d = R + r() * 220, mx = x + Math.cos(a) * d, mz = z + Math.sin(a) * d; this.mist.push([mx, groundAt(mx, mz) + 30 + r() * 80, mz, 90 + r() * 110, 3]); } }
      }
      // morning cloud lying in the valleys among the columns
      for (let k = 0; k < 44; k++) { const c = centres[k % centres.length], x = c[0] + (r() - 0.5) * 1500, z = c[1] + (r() - 0.5) * 1500; this.mist.push([x, groundAt(x, z) + 40 + r() * 90, z, 110 + r() * 110, 3]); }
    }

    // ---- Tianmen: a mountain massif across the end of the route, with a natural window flown through:
    //      an irregular eroded opening, taller than wide, flaring at both mouths, its walls weathered
    {
      const e = ROUTE[ROUTE.length - 1], p = ROUTE[ROUTE.length - 5];
      const hx = e[0] - p[0], hz = e[1] - p[1], hl = Math.hypot(hx, hz), fx = hx / hl, fz = hz / hl, ax = -fz, az = fx;
      const G = { x: e[0] - fx * 260, z: e[1] - fz * 260 }, g0 = groundAt(G.x, G.z);
      const W2 = 640, D = 300, TOP = 580, HB = 140, HT = 350, HW = 62;       // half width, depth, height; window bottom/top, half width
      const HC = (HB + HT) / 2, HH = (HT - HB) / 2, sdg = r() * 100;
      const topAt = (s) => TOP * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s) / W2, 2.4)), 0.55) - 40;
      const hp = [0, 0, 0, 0, 0].map(() => r() * 6.28), HP = [];
      for (let i = 0; i < 90; i++) {
        const th = (i / 90) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
        const k = 1 + 0.09 * Math.sin(2 * th + hp[0]) + 0.07 * Math.sin(3 * th + hp[1]) + 0.05 * Math.sin(5 * th + hp[2]) + 0.03 * Math.sin(9 * th + hp[3]) + 0.04 * noise3(c * 3 + hp[4], sn * 3, 1.7);
        let hs = HW * Math.sign(c) * Math.pow(Math.abs(c), 0.8) * k, hy = HH * Math.sign(sn) * Math.pow(Math.abs(sn), 0.8) * k;
        if (hy < 0) hy = hy * 0.82 + hs * 0.12;          // a flatter floor, sloping across
        else hs += 0.2 * HW * Math.pow(hy / HH, 2);       // the top leans to one side
        HP.push([hs, HC + hy]);
      }
      // the opening's vertical extent at each offset across it (for flying through), 1 m steps
      const holeTab = [];
      for (let si = -2 * HW; si <= 2 * HW; si++) {
        const ys = [];
        for (let i = 0; i < HP.length; i++) { const a = HP[i], b = HP[(i + 1) % HP.length]; if (a[0] !== b[0] && (a[0] - si) * (b[0] - si) <= 0) ys.push(a[1] + (b[1] - a[1]) * (si - a[0]) / (b[0] - a[0])); }
        holeTab.push(ys.length >= 2 ? [Math.min(...ys), Math.max(...ys)] : null);
      }
      const holeAt = (s) => { const i = Math.round(s) + 2 * HW; return i < 0 || i >= holeTab.length ? null : holeTab[i]; };
      // displacement: lumpy bulging faces with vertical striations; near the window only outward, flaring to the mouths
      const disp = (s, y, q) => {
        const qe = q / (D / 2);
        let ds = noise3(s * 0.01 + sdg, y * 0.01, q * 0.01) * 24 + noise3(s * 0.04, y * 0.04 + sdg, q * 0.04) * 7;
        let dy = noise3(s * 0.01, y * 0.01 + 31, q * 0.01 + sdg) * 12;
        let dq = noise3(s * 0.004 + 9, y * 0.004, sdg) * 26 + qe * (noise3(s * 0.008, y * 0.008, 40 + sdg) * 18 + noise3(s * 0.03, y * 0.03, 70) * 8 + noise3(s * 0.05, y * 0.008, 5) * 4);
        const es = s / HW, ey = (y - HC) / HH, e2 = Math.hypot(es, ey), wh = Math.max(0, Math.min(1, (1.9 - e2) / 0.7));
        if (wh > 0) {
          const out = Math.abs(noise3(s * 0.06 + sdg, y * 0.06, q * 0.05)) * 9 + 28 * Math.pow(Math.abs(qe), 2.5), dl = Math.hypot(es * HW, ey * HH) || 1;
          ds = ds * (1 - wh) + wh * (es * HW / dl) * out;
          dy = dy * (1 - wh) + wh * (ey * HH / dl) * out;
          dq *= 1 - 0.5 * wh;
        }
        return [ds, dy, dq];
      };
      const shape = new THREE.Shape(); const NS = 70;
      shape.moveTo(-W2, -60);
      for (let i = 0; i <= NS; i++) { const s = -W2 + 2 * W2 * i / NS; shape.lineTo(s, Math.max(-60, topAt(s) + 22 * Math.sin(s * 0.03) * (1 - Math.abs(s) / W2) + 14 * noise3(s * 0.02, 3, sdg))); }
      shape.lineTo(W2, -60);
      const hole = new THREE.Path(); hole.moveTo(HP[0][0], HP[0][1]);
      for (let i = 1; i < HP.length; i++) hole.lineTo(HP[i][0], HP[i][1]);
      hole.closePath();
      shape.holes.push(hole);
      let geo = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: false, steps: 16, curveSegments: 8 });
      geo = new TessellateModifier(17, 10).modify(geo.toNonIndexed());
      geo.deleteAttribute('normal'); geo.deleteAttribute('uv');
      geo = mergeVertices(geo, 0.5);                    // shared vertices: smooth shading, one displacement per point
      const pa = geo.attributes.position, gi = geo.index, gb = P.length / 3;
      for (let i = 0; i < pa.count; i++) {
        const s = pa.getX(i), y = pa.getY(i), q = pa.getZ(i) - D / 2, [ds, dy, dq] = disp(s, y, q);
        const wx = G.x + ax * (s + ds) + fx * (q + dq), wy = g0 + y + dy, wz = G.z + az * (s + ds) + fz * (q + dq);
        const isTop = y > topAt(s) - 25, c = isTop ? MOSS : ROCK;
        P.push(wx, wy, wz); N.push(0, 1, 0); C.push(c[0], c[1], c[2]); K.push(isTop ? 1 : 0);
      }
      for (let i = 0; i < gi.count; i++) I.push(gb + gi.getX(i));
      const onFace = (s, y, side, out) => { const q = side * D / 2, [ds, dy, dq] = disp(s, y, q); return [G.x + ax * (s + ds) + fx * (q + dq + side * out), g0 + y + dy, G.z + az * (s + ds) + fz * (q + dq + side * out)]; };
      for (let i = 0; i < 60; i++) { const s = (r() - 0.5) * 2 * W2 * 0.85, q = (r() - 0.5) * D * 0.7, y = topAt(s), [ds, dy, dq] = disp(s, y, q); greenTop(G.x + ax * (s + ds) + fx * (q + dq), G.z + az * (s + ds) + fz * (q + dq), g0 + y + dy - 3, 1, 1); }
      for (let k = 0; k < 150; k++) {                    // shrubs and pines clinging to the faces
        const s = (r() - 0.5) * 2 * W2 * 0.9, y = 15 + r() * Math.max(0, topAt(s) - 50), side = r() < 0.5 ? -1 : 1, bs = 4 + r() * 9;
        if (Math.hypot(s / HW, (y - HC) / HH) < 1.45 || y > topAt(s) - 30) continue;
        const [bx, by, bz] = onFace(s, y, side, 0); bunch(bx, by, bz, fx * side, fz * side, bs);
      }
      for (let k = 0; k < 14; k++) {                     // plants hanging at the window's upper rim
        const pt = HP[Math.floor(r() * HP.length)]; if (pt[1] < HC + HH * 0.35) { k--; continue; }
        const side = r() < 0.5 ? -1 : 1, [bx, by, bz] = onFace(pt[0] * 1.08, pt[1] + 4, side, -3); blob(bx, by, bz, 4 + r() * 4, 6, leafCol());
      }
      this.gate = { x: G.x, z: G.z, g0, fx, fz, ax, az, W2, D, HB, HT, HW, HC, topAt, holeAt, outline: HP }; this.sunX = fx; this.sunZ = fz;
      this.feats.push({ kind: 'gate', x: G.x, z: G.z, R: W2 + D });
    }
    this.arches = [];

    // ---- the Giant Forest: giant sequoias with broad crowns that close over into a canopy (the floor
    //      below in deep shade), a wide lane left between the trunks along the route, sparser around;
    //      several kinds (classic, young, broken-topped, dead snag)
    const forestOn = (x, z) => x > 1900 && z < 700 && z > -2100 && !waterMask(x, z);
    const trees = [];
    for (let t = 0; t < 40000 && trees.length < 330; t++) {
      const near = trees.length < 225, x = near ? 2250 + r() * 1500 : 1900 + r() * 2900, z = near ? -1950 + r() * 2500 : -2100 + r() * 3000;
      if (!forestOn(x, z)) continue;
      const gq = groundAt(x, z);
      if (gq < Math.max(groundAt(x + 40, z), groundAt(x - 40, z), groundAt(x, z + 40), groundAt(x, z - 40)) - 25) continue;   // not down in the crack
      const type = r(), snag = type < 0.08, young = !snag && type < 0.24;
      const Rt = young ? 3 + r() * 1.5 : snag ? 3.5 + r() * 2 : 5.8 + r() * 3.4;
      const H = snag ? 60 + r() * 40 : young ? 65 + r() * 22 : 120 + r() * 50;
      const rd = routeDist(x, z); if (near ? rd > 270 || rd < 26 + Rt * 1.8 : rd < 220) continue;
      if (trees.some((q) => Math.hypot(q.x - x, q.z - z) < q.Rt + Rt + (near ? 34 : 22))) continue;
      trees.push({ x, z, H, Rt, type, snag, young, near });
    }
    const crowns = [];
    for (const T of trees) {
      const g = groundAt(T.x, T.z), A1 = irr(r, 0.1), sd = r() * 100, ph = r() * 6.28;
      const bark = T.snag ? [0.2 + r() * 0.05, 0.125 + r() * 0.025, 0.08 + r() * 0.015] : [0.4 + r() * 0.08, 0.22 + r() * 0.04, 0.14 + r() * 0.03];
      const broken = !T.snag && !T.young && T.type > 0.88;
      const lean = (r() - 0.5) * 0.025, lean2 = (r() - 0.5) * 0.025;
      const top = g + T.H * (broken ? 0.84 : 1), crownBot = T.snag ? top : g + T.H * (T.young ? 0.3 : 0.55 + r() * 0.1);
      const rings = [];
      for (let j = 0; j <= 12; j++) {                    // flared, buttressed, slowly tapering trunk
        const u = j / 12, y = g - 3 + u * (top - g + 3) * (T.snag ? 1 : 0.96), flare = 1 + 1.15 * Math.exp(-u * 13);
        rings.push({ y, ox: lean * (y - g), oz: lean2 * (y - g), col: bark, r: (a) => T.Rt * flare * (1 - 0.5 * u) * at(A1, A1, a, 0) * (1 + (0.09 * Math.exp(-u * 9) + 0.025) * Math.sin(a * 7 + ph + 0.8 * noise3(Math.cos(a), Math.sin(a), y * 0.02 + sd))) });
      }
      if (T.snag) { const b = irr(r, 0.9); rings[12].y -= T.H * 0.03; rings.push({ y: top + 5, ox: lean * T.H + T.Rt * 0.25, oz: lean2 * T.H, col: bark, r: (a) => T.Rt * 0.22 * at(b, b, a, 0), dome: 5 }); }   // a splintered top
      stack(T.x, T.z, rings, T.snag ? 3 : null, bark, bark, T.snag ? 3 : 2, 14);
      const tw = (y) => [T.x + lean * (y - g), T.z + lean2 * (y - g)];
      let Rc = T.Rt * 1.2;
      if (T.snag) {                                      // dead: a few broken branch stubs
        for (let k = 0, nk = 9 + Math.floor(r() * 7); k < nk; k++) {
          const y = g + T.H * (0.35 + r() * 0.6), a = r() * 6.28, [cx, cz] = tw(y), L = (5 + r() * r() * 22) * (1.2 - (y - g) / T.H * 0.6), up = r() * 0.7 - 0.2, a2 = a + (r() - 0.5) * 0.9;
          tube([[cx, y, cz], [cx + Math.cos(a) * L * 0.55, y + L * up * 0.4, cz + Math.sin(a) * L * 0.55], [cx + Math.cos(a) * L * 0.55 + Math.cos(a2) * L * 0.45, y + L * up, cz + Math.sin(a) * L * 0.55 + Math.sin(a2) * L * 0.45]], (s) => Math.max(0.18, T.Rt * 0.17 * (1 - 0.85 * s)), bark, 3, 5);
        }
      } else {                                           // a broad crown: clumps of foliage on stout spreading limbs
        const span = top - crownBot, big = !T.young, far = !T.near;
        // beside the lane, limbs reach out over it toward the light, so the canopy closes above the route
        let la = 0, lk = 0;
        if (T.near && big) { let bd = 1e9; for (const q of ROUTE) { const d = Math.hypot(q[0] - T.x, q[1] - T.z); if (d < bd) { bd = d; la = Math.atan2(q[1] - T.z, q[0] - T.x); } } lk = 1; }
        const nCl = T.young ? 10 : broken ? 14 : far ? 15 : 20 + Math.floor(r() * 6), kb = far ? 1.25 : 1;
        const sz = big ? T.Rt / 7 : 0.62, nB = Math.round((T.young ? 46 : broken ? 62 : far ? 52 : 92) * (0.85 + 0.3 * r())), tr = (y) => T.Rt * (1 - 0.5 * (y - g) / T.H); let ang = r() * 6.28;
        for (let k = 0; k < nB; k++) {                   // boughs all the way up the crown, long and drooping below, short and rising at the top
          const u = Math.pow((k + r()) / nB, 0.92), y = crownBot + span * u * 0.99; ang += 2.4 + (r() - 0.5) * 0.7; const [cx, cz] = tw(y), out = tr(y) * 0.6, L = (T.young ? 11 : 19) * sz * (1.08 - 0.72 * u) * (0.65 + 0.6 * r()), el = -0.12 + 0.75 * u * u + (r() - 0.5) * 0.35, ce = Math.cos(el);
          bough(cx + Math.cos(ang) * out, y, cz + Math.sin(ang) * out, L, Math.cos(ang) * ce, Math.sin(el), Math.sin(ang) * ce, 0.22 * (1 - 0.6 * u) + 0.08 * r()); Rc = Math.max(Rc, L * 0.8);
        }
        crowns.push([T.x, T.z, 8 + T.Rt * 1.7, crownBot]);
        for (let k = 0; k < (T.near ? 7 : 2); k++) { const y = g + T.H * (0.12 + 0.42 * r()), a = r() * 6.28, [cx, cz] = tw(y), out = tr(y) * 0.9; bough(cx + Math.cos(a) * out, y, cz + Math.sin(a) * out, 5 + r() * 7, Math.cos(a), 0.1 - 0.3 * r(), Math.sin(a), 0.25); }   // a few green shoots low on the trunk
        for (let k = 0; k < nCl; k++) {                  // great limbs with foliage gathered at their ends
          const toLane = lk && k % 3 !== 2 && k < nCl * 0.7, a = toLane ? la + (r() - 0.5) * 1.3 : r() * 6.28, u = Math.min(1, Math.pow((k + r() * 0.8) / nCl, 1.1)), y = crownBot + span * u;
          const reach = (big ? 6 + T.Rt * 2.0 : 2 + T.Rt * 0.8) * (1 - 0.55 * u) * (0.65 + 0.5 * r()) * (toLane ? 2.2 : 1), cr = (big ? 8 + T.Rt * 0.8 : 4) * (1 - 0.4 * u) * (0.75 + 0.45 * r()) * kb;
          const [cx, cz] = tw(y), bx = cx + Math.cos(a) * reach, bz = cz + Math.sin(a) * reach; if (!big || reach < T.Rt * 1.1) continue;
          tube([[cx, y - cr * 0.6, cz], [(cx + bx) / 2, y - cr * 0.2, (cz + bz) / 2], [bx, y, bz]], (s) => Math.max(0.3, T.Rt * 0.17 * (1 - 0.75 * s)), bark, 2, 5);
          for (let q = 0, n = far ? 4 : 7; q < n; q++) { const s = 0.35 + 0.65 * (q + r()) / n, b = a + (r() - 0.5) * 2.4, L = cr * (0.9 + 0.7 * r()); bough(cx + (bx - cx) * s, y - cr * 0.6 * (1 - s) * (1 - s) - 0.2, cz + (bz - cz) * s, L, Math.cos(b), 0.28 * (r() - 0.4), Math.sin(b), 0.24); }
          Rc = Math.max(Rc, reach + cr * 0.8); crowns.push([bx, bz, cr * 1.5, crownBot]);
        }
        const [cx, cz] = tw(top);
        if (!broken) for (let k = 0; k < 4; k++) bough(cx, top - 9 - k, cz, 13 + 2 * r(), (r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3, 0, null, 0.7);
        else stack(cx, cz, [{ y: top - 2, r: () => T.Rt * 0.4 }, { y: top + 14, r: () => 0.3 }], null, [0.2, 0.13, 0.085], null, 3, 6);
      }
      this.feats.push({ kind: 'tree', x: T.x + lean * 30, z: T.z + lean2 * 30, R: T.snag ? T.Rt * 1.2 : Rc * 0.92, trunk: T.Rt * 1.2, crownBot: T.snag ? top : crownBot - 6, top: top + 10 });
    }
    // the forest floor: young firs reaching for the light, giant ferns and shrubs, fallen trunks
    {
      const okAt = (x, z) => x > 1800 && z < 820 && z > -2250 && !waterMask(x, z) && Math.hypot(groundAt(x + 6, z) - groundAt(x - 6, z), groundAt(x, z + 6) - groundAt(x, z - 6)) < 13 && !trees.some((T) => Math.abs(T.x - x) < 14 && Math.abs(T.z - z) < 14 && Math.hypot(T.x - x, T.z - z) < T.Rt * 1.9);
      const RF = ROUTE.filter((q) => q[0] > 1750 && q[1] < 900 && q[1] > -2300), at2 = (reach) => { const q = RF[Math.floor(r() * RF.length)], a = r() * 6.28, d = Math.sqrt(r()) * reach; return [q[0] + Math.cos(a) * d, q[1] + Math.sin(a) * d]; };
      const lay = (n, reach, f) => { for (let t = 0, m = 0; t < n * 14 && m < n; t++) { const [x, z] = at2(reach); if (!okAt(x, z)) continue; const gv = noise3(x * 0.014, z * 0.014, 2.7); if (gv < -0.2 && r() < 0.7) continue; f(x, groundAt(x, z), z, gv); m++; } };
      lay(2300, 420, (x, y, z) => plant(x, y, z, 7 + r() * r() * 34, pick([[PL.firB, 2], [PL.firC, 2], [PL.yfirA, 3], [PL.yfirB, 3], [PL.yfirC, 2], [PL.small, 1]])));
      lay(30000, 290, (x, y, z, gv) => plant(x, y, z, 1.5 + r() * 2.2 + Math.max(0, gv) * 1.8, r() < 0.72 ? PL.fern : PL.shrub, 0, 0, 0.8 + r() * 0.5));
      lay(3000, 340, (x, y, z) => plant(x, y, z, 2.2 + r() * 3.6, pick([[PL.shrub, 3], [PL.bush, 2], [PL.islA, 1]]), 0, 0, 1.15));
      lay(46, 260, (x, y, z) => { const a = r() * 6.28, L = 26 + r() * 46, R = 1.6 + r() * 2.8, x2 = x + Math.cos(a) * L, z2 = z + Math.sin(a) * L; tube([0, 0.25, 0.5, 0.75, 1].map((u) => [x + (x2 - x) * u, groundAt(x + (x2 - x) * u, z + (z2 - z) * u) + R * 0.55, z + (z2 - z) * u]), (s) => R * (1 - 0.5 * s), [0.3, 0.2, 0.14], 2, 10);
        for (let k = 0; k < 7; k++) { const u = r(); plant(x + (x2 - x) * u, groundAt(x + (x2 - x) * u, z + (z2 - z) * u) + R * 1.1, z + (z2 - z) * u, 1 + r() * 1.6, r() < 0.6 ? PL.fern : PL.shrub); } });
      this.beamL = []; lay(420, 170, (x, y, z) => { const w = 9 + r() * 20, bx = this.sunX ?? 0.99, bz = -(this.sunZ ?? 0.05), hl = 1; for (const T of trees) { const dx = T.x - x, dz = T.z - z, t = Math.max(0, Math.min(150, dx * bx - dz * bz)); if (Math.hypot(dx - bx * t, dz + bz * t) < T.Rt * 1.6 + w * 0.8) return; } this.beamL.push([x, y, z, w, r()]); });
    }
    // the canopy's cover and base height on a 12 m grid (the ground and the trunks below it are shaded)
    {
      const CX0 = 1700, CZ0 = -2400, CW = 3300, CH = 3400, CS = 12, nx = Math.ceil(CW / CS), nz = Math.ceil(CH / CS);
      const cov = new Float32Array(nx * nz), bas = new Float32Array(nx * nz).fill(1e5);
      for (const [x, z, R, cb] of crowns) {
        const i0 = Math.max(0, Math.floor((x - R - CX0) / CS)), i1 = Math.min(nx - 1, Math.ceil((x + R - CX0) / CS)), j0 = Math.max(0, Math.floor((z - R - CZ0) / CS)), j1 = Math.min(nz - 1, Math.ceil((z + R - CZ0) / CS));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const d = Math.hypot(CX0 + (i + 0.5) * CS - x, CZ0 + (j + 0.5) * CS - z), c = 1 - sst(R * 0.75, R * 1.05, d);
          if (c > 0) { const k = j * nx + i; cov[k] = Math.min(1, cov[k] + c); bas[k] = Math.min(bas[k], cb); }
        }
      }
      const blur = (A) => { const B = new Float32Array(A.length); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let s = 0, n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < nx && jj < nz) { s += A[jj * nx + ii]; n++; } } B[j * nx + i] = s / n; } return B; };
      const cv = blur(blur(cov)), data = new Float32Array(nx * nz * 4);
      for (let k = 0; k < nx * nz; k++) { data[k * 4] = cv[k]; data[k * 4 + 1] = bas[k] > 9e4 ? -1e4 : bas[k]; data[k * 4 + 3] = 1; }
      { let wd = cv; for (let q = 0; q < 6; q++) wd = blur(wd); for (let k = 0; k < nx * nz; k++) data[k * 4 + 2] = Math.min(1, wd[k] * 1.8); }
      // cells with cover but no tree's own base (from the blur): borrow the nearest one
      for (let it = 0; it < 4; it++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (data[k * 4] > 0.01 && data[k * 4 + 1] < -9e3) { for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = (j + dj) * nx + i + di; if (i + di >= 0 && j + dj >= 0 && i + di < nx && j + dj < nz && data[q * 4 + 1] > -9e3) { data[k * 4 + 1] = data[q * 4 + 1]; break; } } } }
      const half = new Uint16Array(data.length); for (let k = 0; k < data.length; k++) half[k] = THREE.DataUtils.toHalfFloat(data[k]);
      const tex = new THREE.DataTexture(half, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType);     // half floats: filterable everywhere
      tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
      uniforms.uCanopy.value = tex; uniforms.uCanopyRect.value.set(CX0, CZ0, nx * CS, nz * CS); uniforms.uCanopyOn.value = 1;
      this.canopyAt = (x, z) => { const i = Math.floor((x - CX0) / CS), j = Math.floor((z - CZ0) / CS); return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : cv[j * nx + i]; };
    }

    // ---- rivers: an 8 m frame along each (position, direction, rapids, where the banks are) and the
    //      boulders in the stream; the water's foam and the 3D rocks come from the same boulder list
    this.riv = [];
    const BW = 96, BS = 34, BC = 12;                   // half width; boulder cells along / across
    RIVERS.forEach((rv, ri) => {
      const src = rv.pts, rows = [], seg = [];
      let len = 0; for (let i = 0; i < src.length - 1; i++) { const l = Math.hypot(src[i + 1][0] - src[i][0], src[i + 1][1] - src[i][1]); seg.push(l); len += l; }
      for (let s = 0, i = 0, s0 = 0; s <= len; s += 8) {
        while (i < seg.length - 1 && s0 + seg[i] < s) { s0 += seg[i]; i++; }
        const t = Math.min(1, (s - s0) / (seg[i] || 1)), a = src[i], b = src[i + 1];
        rows.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, s });
      }
      for (let i = 0; i < rows.length; i++) { const a = rows[Math.max(0, i - 3)], b = rows[Math.min(rows.length - 1, i + 3)]; let tx = b.x - a.x, tz = b.z - a.z; const tl = Math.hypot(tx, tz) || 1; rows[i].tx = tx / tl; rows[i].tz = tz / tl; }
      for (const R of rows) {
        R.rap = sst(0.56, 0.72, 0.5 + 0.5 * noise3(R.s * 0.006, ri * 7.1, 1.3));          // rapids reaches
        const f = []; for (let k = -BW; k <= BW; k += 2) f.push(groundAt(R.x - R.tz * k, R.z + R.tx * k) > rv.level + 0.4);
        R.bank = (o) => { const c = Math.max(0, Math.min(f.length - 1, Math.round((o + BW) / 2))), w = !f[c]; for (let e = 1; e < 30; e++) { if ((f[c + e] ?? true) === w || (f[c - e] ?? true) === w) return (w ? 1 : -1) * e * 2; } return w ? 60 : -60; };
      }
      const nAlong = Math.ceil(len / BS) + 1, cells = new Float32Array(nAlong * BC * 4);
      for (let ci = 0; ci < nAlong; ci++) for (let cj = 0; cj < BC; cj++) {
        // rocks lie in gardens and bars with open water between; most small, a few huge
        const sB = (ci + 0.5) * BS + (r() - 0.5) * BS * 0.85, oB = -BW + (cj + 0.5) * 16 + (r() - 0.5) * 14;
        const R = rows[Math.min(rows.length - 1, Math.max(0, Math.round(sB / 8)))], bar = noise3(sB * 0.011 + ri * 31, oB * 0.03, 6.6);
        const rad = 0.7 + 5.6 * Math.pow(r(), 2.6), bk = R.bank(oB);
        if (r() > 0.04 + 0.4 * R.rap + 0.75 * Math.max(0, bar) + (bk < 14 ? 0.15 : 0) || bk < rad * 0.6 + 1) continue;
        const wide = 0.65 + r() * 0.9;                     // its breadth across the current against along it
        cells.set([sB - (ci + 0.5) * BS, oB - (-BW + (cj + 0.5) * 16), rad, wide], (cj * nAlong + ci) * 4);
        // shapes: worn round, slabs lying low and tilted, angular blocks, tall fins
        const rock = (bx, bz, rad, shape, el, rot) => {
          const S = [{ h: 0.55, k: [0.95, 1, 0.94, 0.74, 0.42], n: 12, am: 0.28 }, { h: 0.26, k: [1, 1, 0.97, 0.9, 0.7], n: 9, am: 0.4 }, { h: 0.75, k: [1, 1, 0.95, 0.88, 0.62], n: 7, am: 0.42 }, { h: 1.15, k: [1, 0.95, 0.8, 0.52, 0.24], n: 8, am: 0.4 }][shape];
          const B1 = irr(r, S.am), B2 = irr(r, S.am), sd = r() * 50, rs = [], w = r(), col = [0.3 + w * 0.2 + r() * 0.05, 0.28 + w * 0.17, 0.25 + w * 0.13];
          const hT = 0.25 + rad * S.h * (0.75 + r() * 0.5), ty = [-3 - rad * 0.3, -0.4, hT * 0.35, hT * 0.68, hT * 0.92], lx = (r() - 0.5) * rad * 0.5, lz = (r() - 0.5) * rad * 0.5;
          ty.forEach((dy, j) => rs.push({ y: rv.level + dy, ox: lx * Math.max(0, j - 1) / 3, oz: lz * Math.max(0, j - 1) / 3, col, r: (a) => { const c = Math.cos(a - rot), s = Math.sin(a - rot) / el; return Math.max(0.2, rad / Math.hypot(c, s) * S.k[j] * at(B1, B2, a, j / 4) * (1 + 0.16 * noise3(Math.cos(a) * 2 + sd, Math.sin(a) * 2, j * 0.5))); } }));
          rs[4].dome = hT * 0.1;
          stack(bx, bz, rs, 5, col, col, 5, S.n);
        };
        const bx = R.x - R.tz * oB, bz = R.z + R.tx * oB, sh = r();
        rock(bx, bz, rad, sh < 0.4 ? 0 : sh < 0.65 ? 1 : sh < 0.88 ? 2 : 3, wide, Math.atan2(R.tz, R.tx));
        for (let k = 0, nk = Math.floor(r() * r() * 5); k < nk; k++) {   // rubble gathered round it
          const a = r() * 6.28, d = rad * (1 + r() * 1.1) + 0.5, r2 = 0.35 + rad * (0.12 + r() * 0.3); rock(bx + Math.cos(a) * d, bz + Math.sin(a) * d, r2, Math.floor(r() * 3), 0.6 + r() * 0.9, r() * 6.28);
        }
      }
      this.riv.push({ rv, ri, rows, len, nAlong, cells, ver: rv.name === 'Verdon' ? 1 : 0 });
    });
    this.BOULDER = { BW, BS, BC };

    this.P = P; this.N = N; this.C = C; this.K = K; this.I = I; this._stack = stack; this._tube = tube; this._blob = blob; this._leafCol = leafCol; this._bough = bough; this._plant = plant; this._pick = pick; this._greenTop = greenTop; this.ground = groundAt;
    this.base = base;
  }

  // second stage (needs the river lines from meta.json): tree arches, flowing water, then the meshes
  async finish(uniforms) {
    const rivers = RIVERS;
    const { P, N, C, K, I } = this, r = rng(99);
    const tube = this._tube, blob = this._blob, leafCol = this._leafCol;
    // tree arches: where the Verdon runs narrow along the route, find the walls either side and span them
    const ver = rivers.find((v) => v.name === 'Verdon');
    if (ver) {
      const L = ver.level, pts = ver.pts;
      for (const zT of [-3050, -3400, -3700]) {
        let best = null; for (const p of pts) if (!best || Math.abs(p[1] - zT) < Math.abs(best[1] - zT)) best = p;
        const i = pts.indexOf(best), a = pts[Math.max(0, i - 2)], b = pts[Math.min(pts.length - 1, i + 2)];
        let tx = b[0] - a[0], tz = b[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        const sx = -tz, sz = tx, side = (sg) => { for (let d = 20; d < 380; d += 6) { const x = best[0] + sx * d * sg, z = best[1] + sz * d * sg; if (groundAt(x, z) > L + 110) return [x, groundAt(x, z) - 6, z]; } return null; };
        const A = side(1), B = side(-1);
        if (!A || !B) continue;
        const apex = Math.max(A[1], B[1]) + 45, NP = 26, arc = [];
        for (let k = 0; k <= NP; k++) { const s = k / NP; arc.push([A[0] + (B[0] - A[0]) * s, A[1] + (B[1] - A[1]) * s + (apex - (A[1] + B[1]) / 2) * 4 * s * (1 - s), A[2] + (B[2] - A[2]) * s]); }
        for (let w = 0; w < 4; w++) {                    // intertwined trunks
          const ph = w * 1.57, rad0 = 3 + r() * 3;
          const strand = arc.map((p, k) => { const s = k / NP, tw = Math.sin(s * 9 + ph) * 5, tv = Math.cos(s * 9 + ph) * 5; return [p[0] + tx * tw, p[1] + tv, p[2] + tz * tw]; });
          tube(strand, (s) => rad0 * (1.6 - 0.8 * Math.sin(Math.PI * s)), [0.2 + r() * 0.05, 0.15, 0.1], 3);
        }
        for (let k = 2; k < NP - 1; k += 2) {           // leafy clumps on top, hanging vines with glowing tips
          const p = arc[k], lr = 6 + r() * 6;
          blob(p[0] + tx * (r() - 0.5) * 10, p[1] + 5 + lr * 0.5, p[2] + tz * (r() - 0.5) * 10, lr, lr * 1.3);
          for (let v = 0; v < 3; v++) {
            const vx = p[0] + tx * (r() - 0.5) * 16, vz = p[2] + tz * (r() - 0.5) * 16, len = 12 + r() * 30;
            this._bough(vx, p[1] - 2, vz, len, 0, -1, 0, 0, r() < 0.5 ? 6 : 7, 0.5);
          }
        }
        this.arches.push({ A, B, apex, tx, tz, NP, arc });
        this.feats.push({ kind: 'treearch', x: (A[0] + B[0]) / 2, z: (A[2] + B[2]) / 2, R: Math.hypot(B[0] - A[0], B[2] - A[2]) / 2 + 20, arch: this.arches.length - 1 });
      }
    }
    this.flora.scatter(this.plantL, 'plants', 500); this.flora.scatter(this.boughL, 'boughs', 400); this.plantCount = this.plantL.length; this.boughCount = this.boughL.length; this.plantL = this.boughL = null;
    this._build(uniforms); this._beams(uniforms);
    this._rivers(uniforms);
    this._cloudSea(uniforms);
    this._falls(uniforms);
    for (const F of this.falls) if (F.land > F.drop * 0.5 && F.land < F.drop - 1) { const q = Math.sqrt(2 * F.land / 9.8) * (F.thin ? 1.7 : F.reach / 9.04), n = F.thin ? 4 : 12; for (let k = 0; k < n; k++) { const s = (r() - 0.5) * F.w * 1.3, d = q + (r() - 0.4) * F.w * 0.7, x = F.x + F.nx * d - F.nz * s, z = F.z + F.nz * d + F.nx * s; this.mist.push([x, groundAt(x, z) + 6 + r() * 22, z, F.w * (0.24 + r() * 0.3), 2]); } }
    this._mist(uniforms); this._mistMap(uniforms);
    this._collide();
  }

  _tex(name, neutral, aniso = 8) { return loadTex(stamped(this.base + 'textures/' + name), { neutral, aniso }); }
  _build(uniforms) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    geo.setAttribute('aKind', new THREE.Float32BufferAttribute(this.K, 1));
    geo.setIndex(this.I); geo.computeVertexNormals();
    this.P = this.N = this.C = this.K = this.I = null;
    const detail = this._tex('detail_2k.jpg', [126, 127, 126], 2);      // (the ground uses the same one)
    const bark = this._tex('bark.webp', [70, 48, 36], 4), barkN = this._tex('barkn.webp', [128, 128, 128], 4), cliff = this._tex('cliff.webp', [88, 92, 80], 4);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...uniforms, tDetail: { value: detail }, tBark: { value: bark }, tBarkN: { value: barkN }, tCliff: { value: cliff } }, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute float aKind; attribute vec3 color; varying vec3 vW; varying vec3 vN; varying vec3 vC; varying float vK;
        void main(){ vW = position; vN = normal; vC = color; vK = aKind; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        ${BOUNCE}
        ${BNC}
        ${BNC_SUN}
        ${SHADOW}
        uniform vec3 uPhotoLight; uniform vec4 uBolt, uGateG; uniform float uStorm; uniform sampler2D tDetail, tBark, tBarkN, tCliff;
        uniform sampler2D uCanopy; uniform vec4 uCanopyRect; uniform float uCanopyOn;
        varying vec3 vW; varying vec3 vN; varying vec3 vC; varying float vK;
        // under the sequoias' canopy: deep shade, with flecks of sun
        float canopyShade(vec3 p){
          if (uCanopyOn < 0.5) return 1.0;
          vec2 uv = (p.xz - uCanopyRect.xy) / uCanopyRect.zw;
          if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
          vec4 c = texture2D(uCanopy, uv);
          float fleck = smoothstep(0.62, 0.75, vnoise(p.xz * 0.07 + p.y * 0.05) * 0.6 + vnoise(p.xz * 0.21 - p.y * 0.1) * 0.4);
          return mix(1.0, 0.5 + 0.5 * fleck, c.r * smoothstep(c.g + 8.0, c.g - 6.0, p.y));
        }
        vec3 dPx, dPy;                                 // screen-space slopes of position (set once: skipping planes breaks automatic ones)
        vec3 tri(vec3 p, vec3 w, float k){ vec3 r = vec3(0.0);
          if (w.x > 0.0) r += textureGrad(tDetail, p.zy, dPx.zy * k, dPy.zy * k).rgb * w.x; if (w.y > 0.0) r += textureGrad(tDetail, p.xz, dPx.xz * k, dPy.xz * k).rgb * w.y; if (w.z > 0.0) r += textureGrad(tDetail, p.xy, dPx.xy * k, dPy.xy * k).rgb * w.z; return r; }
        // triplanar value noise (scale p first; stretch one axis for streaks and fibres)
        float tn(vec3 p, vec3 w){ float r = 0.0; if (w.x > 0.0) r += vnoise(p.zy) * w.x; if (w.y > 0.0) r += vnoise(p.xz + 17.3) * w.y; if (w.z > 0.0) r += vnoise(p.xy + 41.7) * w.z; return r; }
        // the same, with each plane's coordinates turned (so stacked octaves don't line up on one square grid)
        float tr(vec3 p, vec3 w, mat2 m){ float r = 0.0; if (w.x > 0.0) r += vnoise(m * p.zy) * w.x; if (w.y > 0.0) r += vnoise(m * p.xz + 17.3) * w.y; if (w.z > 0.0) r += vnoise(m * p.xy + 41.7) * w.z; return r; }
        float tf(vec3 p, vec3 w){ return tr(p, w, mat2(0.8, -0.6, 0.6, 0.8)) * 0.55 + tr(p * 2.03 + 5.1, w, mat2(0.38, 0.92, -0.92, 0.38)) * 0.3 + tr(p * 4.1 + 9.7, w, mat2(-0.7, 0.71, -0.71, -0.7)) * 0.15; }
        void main(){
          vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 w = pow(abs(n), vec3(5.0)); w /= (w.x + w.y + w.z); w = max(w - 0.09, 0.0); w /= (w.x + w.y + w.z); dPx = dFdx(vW); dPy = dFdy(vW);
          float dist = length(cameraPosition - vW), near = 1.0 - smoothstep(350.0, 1100.0, dist);
          vec3 v = (cameraPosition - vW) / max(dist, 0.001);
          #ifdef LEAF
          vec3 d = vec3(0.5);
          #else
          vec3 d1 = dist < 700.0 ? tri(vW / 2.6, w, 1.0 / 2.6) : vec3(0.5), d2 = tri(vW / 9.1 + 0.37, w, 1.0 / 9.1), d3 = tri(vW / 37.0 + 0.71, w, 1.0 / 37.0);
          vec3 d = mix(d1, vec3(0.5), smoothstep(250.0, 700.0, dist)) * 0.5 + d2 * 0.3 + d3 * 0.2;
          #endif
          bool fine = dist < 1100.0;
          vec3 alb; float hgt = 0.0, bump = 0.0, dens = 1.0, cut = 0.0;
          #ifndef LEAF
          if (vK < 0.5) {
            // quartz sandstone: grey with ochre iron stains, pale lichen, dark rain streaks and vertical joints;
            // plants on the tops, along the bedding ledges and in patches up the walls
            float jt = tn((vW + vec3(1.0, 0.0, 1.0) * 22.0 * tn(vW * vec3(0.016, 0.022, 0.016) + 3.0, w)) * vec3(0.075, 0.005, 0.075), w);
            float wall = 1.0 - w.y;
            float joint = smoothstep(0.84, 0.96, 1.0 - abs(2.0 * jt - 1.0)) * smoothstep(0.3, 0.7, tn(vW * vec3(0.05, 0.02, 0.05) + 13.0, w)) * wall;
            float ledge = smoothstep(0.62, 0.78, vnoise(vec2((vW.y + 26.0 * tn(vW * 0.02 + 31.0, w)) * 0.11, (vW.x + vW.z) * 0.004)));
            float stain = tn(vW * vec3(0.018, 0.005, 0.018) + 1.7, w), wet = tn(vW * vec3(0.07, 0.0022, 0.07) + 4.1, w) * wall;
            vec3 rock = mix(vec3(0.37, 0.36, 0.33), vec3(0.5, 0.4, 0.29), smoothstep(0.45, 0.85, stain));
            rock = mix(rock, vec3(0.58, 0.57, 0.53), 0.4 * smoothstep(0.62, 0.86, tn(vW * 0.3 + 2.0, w)));
            { vec3 cl = vec3(0.0); float ks = 1.0 / 13.0; if (w.x > 0.0) cl += textureGrad(tCliff, vW.zy * ks, dPx.zy * ks, dPy.zy * ks).rgb * w.x; if (w.y > 0.0) cl += textureGrad(tCliff, vW.xz * ks, dPx.xz * ks, dPy.xz * ks).rgb * w.y; if (w.z > 0.0) cl += textureGrad(tCliff, vW.xy * ks, dPx.xy * ks, dPy.xy * ks).rgb * w.z;
              cl = pow(cl, vec3(2.2)) * 6.2; rock = mix(rock, rock * mix(vec3(dot(cl, vec3(0.33))), cl, 0.7), 0.85); }      // photographed lichened rock over the broad colours
            rock *= (1.0 - 0.5 * smoothstep(0.5, 0.85, wet)) * (1.0 - 0.4 * joint) * (0.6 + 0.8 * d.r);
            float g1 = tf(vW * vec3(0.04, 0.028, 0.04) + 6.3, w), g2 = fine ? tf(vW * 0.17 + 8.0, w) : tn(vW * 0.17 + 8.0, w), g3 = fine ? tf(vW * 0.6 + 3.0, w) : 0.5;
            float cov = smoothstep(0.15, 0.55, n.y + 0.35 * g1 - 0.1) + ledge * smoothstep(0.35, 0.55, g1 + 0.2 * g2) + smoothstep(0.5, 0.62, g1 * 0.7 + g2 * 0.3);
            float veg = clamp(cov, 0.0, 1.0) * (1.0 - 0.7 * joint) * smoothstep(0.22, 0.55, g3 + 0.3 * cov);
            vec3 vegC = mix(vec3(0.06, 0.12, 0.045), vec3(0.17, 0.25, 0.085), g3) * (0.6 + 0.7 * g2);
            alb = mix(rock, vegC, veg);
            hgt = mix(d1.r * 0.5 - joint * 0.6 + g2 * 0.8, 0.5 + g3 * 1.6, veg); bump = 0.85;
          } else if (vK < 1.5) {                     // moss and shrub mats
            float a1 = tn(vW * 0.5, w), a2 = tn(vW * 1.7 + 4.0, w), a3 = tn(vW * 0.06 + 2.0, w);
            alb = min(vC, vec3(0.2, 0.3, 0.13)) * 1.25 * (0.5 + 0.8 * a1) * (0.7 + 0.5 * a2);
            alb = mix(alb, alb * vec3(1.35, 1.2, 0.8), a3 * 0.5);
            hgt = a1 + a2 * 0.5; bump = 0.9;
          } else if (vK < 2.5) {                     // sequoia: deep vertical furrows, stringy ridges, lichen
            // photographed cedar bark on two scales, over the great furrows a trunk this size has
            vec2 ps = abs(n.x) > abs(n.z) ? vec2(vW.z, vW.y) : vec2(vW.x, vW.y), px = abs(n.x) > abs(n.z) ? vec2(dPx.z, dPx.y) : vec2(dPx.x, dPx.y), py = abs(n.x) > abs(n.z) ? vec2(dPy.z, dPy.y) : vec2(dPy.x, dPy.y);
            vec2 k1 = vec2(1.0 / 7.0, 1.0 / 14.0), k2 = vec2(1.0 / 2.3, 1.0 / 4.6); vec3 b1 = textureGrad(tBark, ps * k1, px * k1, py * k1).rgb, b2 = dist < 420.0 ? textureGrad(tBark, ps * k2 + 0.31, px * k2, py * k2).rgb : vec3(0.22); float h1 = textureGrad(tBarkN, ps * k1, px * k1, py * k1).b;
            float f0 = tn(vW * vec3(0.34, 0.012, 0.34) + 2.0, w), f1 = tn(vW * vec3(0.8, 0.03, 0.8), w), furrow = smoothstep(0.3, 0.62, f0 * 0.45 + f1 * 0.55);
            alb = pow(b1, vec3(2.0)) * (0.55 + 2.1 * b2.g) * mix(0.36, 1.25, furrow) * vec3(6.6, 6.1, 5.8) * (0.75 + 0.5 * vC.r);
            float moss = smoothstep(0.56, 0.75, tn(vW * vec3(0.12, 0.035, 0.12) + 12.0, w)) * (0.4 + 0.6 * h1); alb = mix(alb, vec3(0.09, 0.125, 0.045) * (0.6 + 1.2 * b2.g), moss * 0.55);
            hgt = furrow * 1.5 + h1 * 1.3; bump = 0.9;
          } else if (vK < 3.5) {
            // bare wood: long splits, twisted grain, charred hollows, a little weathered brown on the ridges
            float tw = vW.y * 0.12, k1 = tn(vec3(vW.x + sin(tw), vW.y * 0.035, vW.z + cos(tw)) * vec3(0.9, 1.0, 0.9), w), k2 = tn(vW * vec3(3.4, 0.09, 3.4) + 6.0, w), k3 = tn(vW * vec3(9.0, 0.25, 9.0), w);
            float grain = k1 * 0.4 + k2 * 0.4 + k3 * 0.2, split = smoothstep(0.8, 0.94, 1.0 - abs(2.0 * k1 - 1.0));
            alb = vC * (0.4 + 1.25 * grain) * (0.6 + 0.8 * d.b) * (1.0 - 0.75 * split);
            alb = mix(alb, vC * vec3(1.9, 1.75, 1.6), 0.35 * smoothstep(0.62, 0.8, k2));
            alb *= 1.0 - 0.6 * smoothstep(0.6, 0.78, tn(vW * vec3(0.13, 0.05, 0.13) + 15.0, w));
            hgt = grain * 1.9 - split * 0.9; bump = 0.85;
          }
          #else
          if (vK < 4.5) {                            // foliage: needle sprays, sunlit tips, ragged edges
            float l1 = tn(vW * 0.45, w), l2 = tn(vW * 1.5 + 3.0, w), l3 = tn(vW * 4.2 + 7.0, w);
            dens = l1 * 0.45 + l2 * 0.35 + l3 * 0.2;
            float sunny = clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
            alb = vC * (0.4 + 1.05 * dens) * (0.75 + 0.25 * n.y);
            alb = mix(alb, vec3(0.24, 0.32, 0.13), smoothstep(0.62, 0.85, l3) * sunny * 0.55);
            hgt = dens * 2.2; bump = 0.9;
            float edge = 1.0 - abs(dot(n, v));
            cut = (0.16 + 0.62 * edge * edge) * (1.0 - smoothstep(350.0, 950.0, dist));
          } else {                                   // river boulders: dark, wet, rounded, a little moss on top
            float m1 = tf(vW * 0.35 + 4.0, w);
            alb = vC * (0.45 + 0.9 * d.r) * (0.75 + 0.35 * m1);
            alb = mix(alb, vec3(0.14, 0.19, 0.08), smoothstep(0.55, 0.85, n.y) * smoothstep(0.55, 0.7, m1) * 0.7);
            hgt = d.r * 0.8 + m1; bump = 0.7;
          }
          #endif
          // bump: tilt the normal by the height field's screen-space slope (computed for every kind)
          vec3 dpx = dFdx(vW), dpy = dFdy(vW); float hx = dFdx(hgt), hy = dFdy(hgt);
          vec3 r1 = cross(dpy, n), r2 = cross(n, dpx); float det = dot(dpx, r1);
          vec3 nb = normalize(abs(det) * n - sign(det) * (hx * r1 + hy * r2) * bump * near);
          if (abs(det) > 1e-8) n = nb;
          #ifdef LEAF
          if (dens < cut) discard;
          #endif
          float shd = sunShadow(vW + normalize(vN) * (gl_FrontFacing ? 4.0 : -4.0), 0.0012);     // shade from the other mountains
          float sunL = max(dot(n, uSunDir), 0.0) * shd;
          vec3 light;
          if (vK > 3.5 && vK < 4.5) {
            sunL = clamp((dot(n, uSunDir) + 0.35) / 1.35, 0.0, 1.0) * (0.7 + 0.3 * dens) * shd;
            light = uSkyColor * (0.55 + 0.3 * n.y) + uSunColor * (0.75 * sunL + 0.3 * pow(max(dot(-v, uSunDir), 0.0), 4.0));
            light += uSkyColor * 0.3;
          } else light = uSkyColor * (1.0 + 0.35 * n.y) + uSunColor * (0.8 * sunL + 0.08);
          if (vK > 1.5 && vK < 2.5) light += (uHaze * 1.1 + uGold * (0.7 + 0.8 * max(dot(n, vec3(uSunDir.x, 0.0, uSunDir.z)), 0.0))) + uSunColor * 0.25 * pow(1.0 - abs(dot(n, v)), 3.0) * max(dot(-v, uSunDir), 0.0);   // the glowing air between the trunks lights them from all round
          light += bncSun(bounceAt(vW.xz), n);      // the forest and the water far below, seen in the undersides
          vec3 c = alb * light * (uPhotoLight.g / 2.05);
          if (vK > 4.5) c += uSunColor * pow(max(dot(reflect(-uSunDir, n), v), 0.0), 40.0) * 0.12;   // wet sheen
          c *= canopyShade(vW);
          if (vK < 1.5) {
            float gd = length((vW - uGateG.xyz) * vec3(1.0, 0.72, 1.0)); if (uGateG.w > 0.02 && gd < 420.0) { vec3 tg = normalize(uGateG.xyz + vec3(0.0, 10.0, 0.0) - vW); c += alb * vec3(1.0, 0.7, 0.38) * uGateG.w * (uPhotoLight.g / 2.4) * (4.2 * smoothstep(190.0, 60.0, gd) * (0.35 + 0.65 * max(dot(n, tg), 0.0)) + 0.55 * smoothstep(420.0, 120.0, gd)); }
            if (uStorm > 0.01) { float ve = abs(tn(vW * 0.035 + 7.0, w) - 0.5), vf = abs(tn(vW * 0.11 + 2.0, w) - 0.5), vein = smoothstep(0.035, 0.004, ve) + 0.5 * smoothstep(0.03, 0.004, vf) * smoothstep(0.14, 0.03, ve); float bd = length(vW - uBolt.xyz), hit = uBolt.w * exp(-bd / 420.0), pulse = 0.55 + 0.45 * sin(uTime * 1.7 + vW.y * 0.02 + vW.x * 0.01); float mk = smoothstep(0.5, 0.68, tn(vW * 0.013 + 3.0, w)); c += vec3(0.16, 0.5, 1.0) * vein * mk * uStorm * (0.1 * pulse + 3.0 * hit) + alb * vec3(0.5, 0.68, 1.0) * hit * 3.0; }
          }
          if (vK > 1.5 && vK < 3.5 && uWallOn > 0.5 && texture2D(uWallTex, (vW.xz - uWallRect.xy) / uWallRect.zw).r > 0.5 + 0.25 * hash12(gl_FragCoord.xy)) discard;      // trunks end where the cloud bank takes over
          if (lostInCloud(vW, gl_FragCoord.xy)) discard;
          vec3 hz = applyHaze(c, vW); float hi = smoothstep(520.0, 1000.0, vW.y) * smoothstep(900.0, 3200.0, dist); hz = mix(hz, c * 0.75 + mix(uSkyColor * 0.9, uHaze, 0.35) * 0.5, 0.62 * hi);      // up in the clear air the far islands keep their light and shade
          gl_FragColor = vec4(hz, 1.0);
        }`,
    });
    // one set of vertices, drawn in 800 m tiles so what is behind the camera costs nothing; the small
    // foliage of far tiles is left out (the sequoias' crowns are kept further)
    const ix = geo.index.array, pa = geo.attributes.position.array, ka = geo.attributes.aKind.array, T = new Map(), TS = 800;
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i], leaf = ka[a] > 3.5 && ka[a] < 4.5, small = leaf || ka[a] > 4.5, k = Math.floor(pa[a * 3] / TS) + ',' + Math.floor(pa[a * 3 + 2] / TS) + (small ? 's' : 'm');
      let t = T.get(k); if (!t) T.set(k, t = { small, idx: [], box: new THREE.Box3() });
      t.idx.push(a, ix[i + 1], ix[i + 2]);
      for (let q = 0; q < 3; q++) { const v = ix[i + q] * 3; t.box.expandByPoint(this._v3 = (this._v3 || new THREE.Vector3()).set(pa[v], pa[v + 1], pa[v + 2])); }
    }
    this.verts = pa.length / 3; this.tris = ix.length / 3; this.tiles = [];
    // tiles of small foliage and rocks get their own program: only it has holes, so the big rock can be hidden early
    this.leafMat = this.mat.clone(); this.leafMat.uniforms = this.mat.uniforms; this.leafMat.defines = { LEAF: '' };
    this.mesh = new THREE.Group(); this.mesh.name = 'wonders-rock'; this.mesh.geometry = geo;
    for (const t of T.values()) {
      const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color', 'aKind']) g.setAttribute(k, geo.attributes[k]);
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(t.idx), 1)); g.boundingBox = t.box; g.boundingSphere = t.box.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, t.small ? this.leafMat : this.mat), sc = g.boundingSphere.center.clone(); g.boundingSphere.center.set(0, 0, 0); m.position.copy(sc); m.matrixAutoUpdate = false; m.updateMatrix(); this.mesh.add(m); this.tiles.push({ m, small: t.small, c: sc, r: g.boundingSphere.radius, far: sc.x > 1600 && sc.z < 900 ? 3000 : 2100 });
    }
    this.scene.add(this.mesh);
  }

  _rivers(uniforms) {
    // wild water as a moving 3D surface: a grid every 8 m along each river (24 across) whose vertices
    // rise and fall with the waves (more in rapids, none at the banks), carrying the distance to the bank,
    // which river and how fast it runs. The fragment adds the fine chop, and the water piling up against
    // each boulder, the trough behind it and its trail of white water (boulders from this.riv's list).
    const pos = [], uv = [], dw = [], tg = [], idx = [], NC = 24, { BW, BS, BC } = this.BOULDER;
    for (const R of this.riv) {
      const y = R.rv.level + 0.35, b0 = pos.length / 3;
      for (const w of R.rows) for (let c = 0; c <= NC; c++) { const o = (c / NC * 2 - 1) * BW; pos.push(w.x - w.tz * o, y, w.z + w.tx * o); uv.push(w.s, o); dw.push(w.bank(o), R.ri * 2 + R.ver, w.rap); tg.push(w.tx, w.tz); }
      for (let i = 0; i < R.rows.length - 1; i++) for (let c = 0; c < NC; c++) { const a = b0 + i * (NC + 1) + c, b = a + NC + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    if (!pos.length) return;
    // the boulders, one texel per cell (cells along x; rivers stacked, BC cells across each)
    const W = Math.max(...this.riv.map((R) => R.nAlong)), Hh = BC * this.riv.length, bd = new Float32Array(W * Hh * 4);
    for (const R of this.riv) for (let cj = 0; cj < BC; cj++) for (let ci = 0; ci < R.nAlong; ci++) for (let q = 0; q < 4; q++) bd[((R.ri * BC + cj) * W + ci) * 4 + q] = R.cells[(cj * R.nAlong + ci) * 4 + q];
    const tB = new THREE.DataTexture(bd, W, Hh, THREE.RGBAFormat, THREE.FloatType); tB.magFilter = tB.minFilter = THREE.NearestFilter; tB.needsUpdate = true;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('aD', new THREE.Float32BufferAttribute(dw, 3)); geo.setAttribute('aT', new THREE.Float32BufferAttribute(tg, 2));
    const tW = this._tex('water.jpg', [0, 128, 128]); geo.setIndex(idx);
    // big waves (vertex and fragment share them); the water runs toward -s (down to the confluence and west)
    const WAVE = /* glsl */ `
      float ridge(float x){ return 1.0 - abs(2.0 * x - 1.0); }
      float waveH(float s, float o, float t, float rap){
        float sp = 2.2 + 5.5 * rap;
        return (ridge(vnoise(vec2((s + t * sp) * 0.05, o * 0.08))) - 0.55) * 1.1
             + (vnoise(vec2((s + t * sp * 1.3) * 0.11 + 5.0, o * 0.15 + t * 0.1)) - 0.5) * 0.7
             + (ridge(vnoise(vec2(s * 0.06 + 2.0, o * 0.1 + t * 0.04))) - 0.5) * 1.5 * rap;
      }`;
    this.riverMat = new THREE.ShaderMaterial({
      uniforms: { ...uniforms, tBoulder: { value: tB }, uB: { value: new THREE.Vector4(BS, 16, BW, W) }, tWater: { value: tW }, uOver: { value: this.photo.tex }, uOverRect: { value: this.photo.rect } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `${NOISE}
        uniform float uTime; attribute vec3 aD; attribute vec2 aT; varying vec3 vW; varying vec2 vUv; varying vec3 vD; varying vec2 vT;
        ${WAVE}
        void main(){
          vec3 p = position;
          p.y += waveH(uv.x, uv.y, uTime, aD.z) * (0.3 + 0.9 * aD.z) * smoothstep(1.0, 9.0, aD.x);
          vW = p; vUv = uv; vD = aD; vT = aT;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        uniform vec3 uPhotoLight; uniform sampler2D tBoulder; uniform sampler2D tWater; uniform sampler2D uOver; uniform vec4 uOverRect; uniform vec4 uB;
        varying vec3 vW; varying vec2 vUv; varying vec3 vD; varying vec2 vT;
        ${WAVE}
        void main(){
          float t = uTime, s = vUv.x, o = vUv.y, bank = vD.x, rap = clamp(vD.z, 0.0, 1.0), dist = length(cameraPosition - vW);
          if (bank < -4.0) discard;
          float big = waveH(s, o, t, rap) * (0.3 + 0.9 * rap) * smoothstep(1.0, 9.0, bank);
          // boulders round here (this cell and the one upstream, and either side): water heaps against the
          // upstream face, parts round the flanks, drops into a trough behind, and white water trails
          // downstream in a wavering, widening V
          vec2 q = vec2(s, o + uB.z); ivec2 ci = ivec2(floor(q / uB.xy));
          float pill = 0.0, hole = 0.0, wake = 0.0, ring = 0.0, part = 0.0;
          int row0 = int(floor(vD.y * 0.5 + 0.25)) * 12;
          for (int k = 0; k < 6; k++) {
            ivec2 c = ci + ivec2(k / 3, k - (k / 3) * 3 - 1);
            if (c.x < 0 || float(c.x) >= uB.w || c.y < 0 || c.y > 11) continue;
            vec4 b = texelFetch(tBoulder, ivec2(c.x, row0 + c.y), 0);
            if (b.w < 0.1) continue;
            vec2 db = q - ((vec2(c) + 0.5) * uB.xy + b.xy);
            float R = b.z, dn = -db.x, big1 = smoothstep(0.6, 2.4, R);
            db.y += sin(dn * 0.55 - t * 2.3 + b.x) * 0.12 * max(dn, 0.0);      // the tail swings
            float ay = abs(db.y) / b.w, d = length(vec2(db.x, db.y / b.w));
            ring = max(ring, (1.0 - smoothstep(R * 0.95, R * 1.5 + 0.4, d)) * step(R * 0.5, d) * (0.4 + 0.6 * big1));
            pill = max(pill, (1.0 - smoothstep(0.0, R * 1.5, length(vec2(db.x - R * 1.0, db.y / b.w)))) * big1);
            hole = max(hole, smoothstep(R * 0.5, R * 1.1, dn) * (1.0 - smoothstep(R * 1.4, R * 2.8, dn)) * (1.0 - smoothstep(R * 0.4, R * 0.9, ay)) * big1);
            float spread = R * 0.9 + max(dn, 0.0) * 0.3;
            wake = max(wake, smoothstep(R * 0.3, R * 1.2, dn) * (1.0 - smoothstep(R * 2.0, R * 5.0, dn)) * (1.0 - smoothstep(spread * 0.45, spread, ay)) * (0.35 + 0.65 * big1));
            part += sign(db.y) * R * 0.9 * exp(-d * d / (R * R * 3.0));
          }
          // the current: quick in mid-channel, slack along the banks, bent round the rocks, with slow eddies
          float eddy = vnoise(vec2(s * 0.03 + t * 0.05, o * 0.06)) - 0.5;
          vec2 vel = vec2(-(1.6 + 5.4 * rap) * (0.3 + 0.7 * smoothstep(0.0, 20.0, bank)) * (1.0 - 0.75 * hole), part * 0.5 + eddy * (1.2 + 2.0 * rap));
          // the surface is carried along it in two staggered phases that cross-fade (a flow map), so it
          // streams, shears and folds without ever sliding as one sheet or repeating
          const float PER = 3.6;
          float tc = t / PER + vnoise(vec2(s, o) * 0.02) * 0.6, p0 = fract(tc), p1 = fract(tc + 0.5), k1 = abs(2.0 * p0 - 1.0), k0 = 1.0 - k1;
          vec2 P = vec2(s, o - part * 0.6), A = P - vel * (p0 - 0.5) * PER + floor(tc) * vec2(17.3, 9.1), B = P - vel * (p1 - 0.5) * PER + floor(tc + 0.5) * vec2(17.3, 9.1) + 31.0;
          const mat2 M = mat2(0.8, 0.6, -0.6, 0.8);
          vec3 c1 = texture2D(tWater, A / vec2(52.0, 38.0)).rgb * k0 + texture2D(tWater, B / vec2(52.0, 38.0)).rgb * k1;
          vec3 c2 = texture2D(tWater, M * A / 14.0).rgb * k0 + texture2D(tWater, M * B / 14.0).rgb * k1;
          float still = inversesqrt(max(0.25, k0 * k0 + k1 * k1));                             // cross-fading flattens the pattern: restore it
          vec2 g1 = (c1.gb - 0.502) * still, g2 = (c2.gb - 0.502) * still; g2 = vec2(0.8 * g2.x + 0.6 * g2.y, -0.6 * g2.x + 0.8 * g2.y);
          float rough = (0.55 + 1.5 * rap + 0.8 * wake + 0.5 * pill) * smoothstep(0.0, 6.0, bank + 2.0);
          vec2 sl = (g1 * 1.5 + g2 * 1.1 * (1.0 - smoothstep(120.0, 500.0, dist))) * rough;
          // slopes of the big waves and of the water heaped against rocks
          float h = big + pill * 1.1 - hole * 0.9;
          vec3 dpx = dFdx(vW), dpy = dFdy(vW); float hx = dFdx(h), hy = dFdy(h);
          vec3 n0 = vec3(0.0, 1.0, 0.0), r1 = cross(dpy, n0), r2 = cross(n0, dpx); float det = dot(dpx, r1);
          vec3 nn = abs(det) > 1e-8 ? (abs(det) * n0 - sign(det) * (hx * r1 + hy * r2)) / abs(det) : n0;
          nn.xz -= vT * sl.x + vec2(-vT.y, vT.x) * sl.y; nn = normalize(nn);
          // foam: the lace covers exactly the share of water asked for (its values are evenly spread)
          float lace = clamp((c1.r * 0.55 + c2.r * 0.45 - 0.5) * 1.5 * still + 0.5, 0.0, 1.0);
          float edgeF = 1.0 - smoothstep(0.0, 5.0, bank + (c1.r - 0.5) * 5.0);
          float crest = smoothstep(0.25, 1.1, big);
          float cover = clamp(0.05 + rap * (0.24 + 0.5 * crest) + edgeF * 0.42 + ring * 0.65 + pill * 0.3 + wake * 0.62, 0.0, 0.94);
          float foam = smoothstep(1.0 - cover, 1.0 - cover + 0.32, lace), thin = smoothstep(1.0 - cover - 0.3, 1.0 - cover + 0.2, lace) * 0.35;   // solid foam, and milky aerated water round it
          vec3 v = normalize(cameraPosition - vW);
          float ver = step(0.5, mod(vD.y + 0.25, 2.0));
          vec3 deep = mix(vec3(0.045, 0.1, 0.07), vec3(0.012, 0.13, 0.125), ver), shal = mix(vec3(0.2, 0.22, 0.13), vec3(0.1, 0.34, 0.29), ver);
          float shallow = exp(-max(bank, 0.0) * 0.13);
          vec3 body = mix(deep, shal, clamp(shallow * 0.9 + thin * 0.9 + max(big, 0.0) * 0.16 + pill * 0.3, 0.0, 1.0)) * (1.0 - 0.4 * hole);
          vec3 amb = uSkyColor * 0.95 + uSunColor * 0.38 * (0.35 + max(uSunDir.y, 0.0));
          vec3 c = body * amb * 1.55;
          // what the water mirrors: the canyon walls (their own colours, from the aerial photo) low down, sky above
          float nv = max(dot(nn, v), 0.0), fres = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
          vec3 rd = reflect(-v, nn); rd.y = abs(rd.y); float hl = max(length(rd.xz), 0.05); vec2 rh = rd.xz / hl;
          float across = max(abs(dot(rh, vec2(-vT.y, vT.x))), 0.22), D = clamp((max(bank, 0.0) + 14.0) / across, 14.0, 260.0), hitY = D * rd.y / hl;
          vec3 wall = pow(texture2D(uOver, (vW.xz + rh * (D + hitY * 0.6) - uOverRect.xy) / uOverRect.zw, 2.0).rgb, vec3(2.2)) * uPhotoLight * 0.55;
          vec3 skyR = mix(uHaze * 1.05, uSkyColor * 0.95, pow(clamp(rd.y, 0.0, 1.0), 0.45));
          vec3 mir = mix(wall, skyR, smoothstep(60.0, 150.0, hitY));
          c = mix(c, mir, clamp(fres * 1.15 + 0.03, 0.0, 0.92) * (1.0 - foam * 0.85));
          c += uSunColor * (pow(max(dot(rd, uSunDir), 0.0), 220.0) * 1.1 + pow(max(dot(rd, uSunDir), 0.0), 24.0) * 0.05) * (1.0 - foam);
          vec3 lit = uSkyColor * 1.05 + uSunColor * 0.5 * (0.25 + 0.75 * max(dot(nn, uSunDir), 0.0));
          c = mix(c, vec3(0.74, 0.79, 0.78) * lit * (0.62 + 0.5 * c2.r), foam * 0.93);
          float a = mix(0.62 + 0.36 * (1.0 - shallow), 1.0, max(foam, fres)) * smoothstep(-3.5, 0.6, bank + (c2.r - 0.5) * 2.0);     // clear over the shallows: the bed shows through
          gl_FragColor = vec4(applyHaze(c * (uPhotoLight.g / 1.75 + 0.12), vW), a);
        }`,
    });
    this.river = new THREE.Mesh(geo, this.riverMat); this.river.frustumCulled = false; this.river.renderOrder = 2;
    this.scene.add(this.river);
  }

  _cloudSea(uniforms) {
    const geo = new THREE.PlaneGeometry(5200, 5600, 1, 1); geo.rotateX(-Math.PI / 2);
    this.cloudMat = new THREE.ShaderMaterial({
      uniforms: { ...uniforms }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        varying vec3 vW;
        void main(){
          vec2 p = vW.xz * 0.0016 + vec2(uTime * 0.004, uTime * 0.0013);
          float n = fbm3(p) * 0.65 + fbm3(p * 3.1 + 7.0) * 0.35;
          float zone = smoothstep(-900.0, -2100.0, vW.x) * smoothstep(-4900.0, -4300.0, vW.z) * smoothstep(-300.0, -1100.0, vW.z) * smoothstep(-4950.0, -4500.0, vW.x);
          float a = smoothstep(0.38, 0.72, n) * zone;
          float dc = length(cameraPosition - vW);
          a *= smoothstep(60.0, 420.0, dc) * 0.6;
          a *= smoothstep(0.03, 0.22, abs(cameraPosition.y - vW.y) / max(dc, 1.0));
          float gs = pow(max(dot(normalize(vW - cameraPosition), uSunDir), 0.0), 4.0); vec3 c = uSkyColor * 1.05 + uSunColor * 0.5 * max(uSunDir.y, 0.0) + uGold * (0.4 + 1.6 * gs) + 0.03;
          c *= 0.85 + 0.25 * n;
          gl_FragColor = vec4(applyHaze(c, vW), a);
        }`,
    });
    this.clouds = [128].map((y) => { const m = new THREE.Mesh(geo, this.cloudMat); m.position.set(-2600, y, -1700); m.renderOrder = 3; this.scene.add(m); return m; });
  }

  // ---- waterfalls. Water thrown off a lip falls freely, so everything is laid out in falling TIME: the
  // baked comet-shaped clumps (data/.../fall.jpg) stretch as they speed up, race each other and tear into
  // strands. Two or three sheets at different distances from the rock, loose drops thrown clear in front,
  // each column of water ending where it really meets the ground
  _falls(uniforms) {
    const pos = [], fa = [], fb = [], idx = [], NC = 30, NRr = 54, dp = [], dv = [], ds = [], r = rng(515);
    this.falls.forEach((F, fi) => {
      const layers = F.thin ? 2 : 3, sx = -F.nz, sz = F.nx, vOut = (k) => F.thin ? 1.7 : (F.reach - 18 + 34 * (1 - k * k)) / 9.04;
      const land = [];                                   // how far each column falls before it lands
      for (let i = 0; i <= NC; i++) { const k = i / NC * 2 - 1; let d = F.drop; for (let q = 20; q < F.drop; q += 6) { const o = vOut(k) * Math.sqrt(2 * q / 9.8); if (F.top - q < groundAt(F.x + F.nx * o + sx * k * F.w * 0.5, F.z + F.nz * o + sz * k * F.w * 0.5)) { d = q + 4; break; } } land.push(d); }
      F.land = land[NC >> 1];
      for (let l = 0; l < layers; l++) {
        const b0 = pos.length / 3;
        for (let j = 0; j <= NRr; j++) for (let i = 0; i <= NC; i++) {
          const k = i / NC * 2 - 1, v = Math.pow(j / NRr, 1.6), dy = land[i] * v, tau = Math.sqrt(2 * dy / 9.8);
          const off = (vOut(k) - l * (F.thin ? 0.3 : 0.95)) * tau + (F.thin ? 0.5 : 2.2 - l), hw = F.w * 0.5 * (1.06 - l * 0.1) * (1 + 0.5 * v), lip = j === 0 ? -16 : 0;
          pos.push(F.x + F.nx * (off + lip) + sx * k * hw, F.top - dy + (j === 0 ? 1.4 : 0), F.z + F.nz * (off + lip) + sz * k * hw);
          fa.push(k, v, tau, F.w); fb.push(F.thin ? 0 : 1, l, fi * 3.37 + l * 7.7);
        }
        for (let j = 0; j < NRr; j++) for (let i = 0; i < NC; i++) { const a = b0 + j * (NC + 1) + i, b = a + NC + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      }
      const nd = F.thin ? 160 : 4200, tMax = Math.sqrt(2 * F.land / 9.8);
      for (let q = 0; q < nd; q++) { const k = (r() * 2 - 1) * 1.04, v0 = vOut(k) + (r() - 0.25) * (F.thin ? 1.2 : 4.2); dp.push(F.x + sx * k * F.w * 0.5, F.top, F.z + sz * k * F.w * 0.5); dv.push(F.nx * v0 + sx * (r() - 0.5) * 2.4, F.nz * v0 + sz * (r() - 0.5) * 2.4, tMax); ds.push(r(), 0.16 + r() * r() * 0.6); }
    });
    if (!pos.length) return;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aF', new THREE.Float32BufferAttribute(fa, 4)); geo.setAttribute('aG', new THREE.Float32BufferAttribute(fb, 3)); geo.setIndex(idx);
    this.fallMat = new THREE.ShaderMaterial({
      uniforms: { ...uniforms, tFall: { value: this._tex('fall.jpg', [126, 86, 132]) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec4 aF; attribute vec3 aG; varying vec4 vF; varying vec3 vG; varying vec3 vW; uniform float uTime;
        void main(){ vF = aF; vG = aG; vec3 p = position; float s = aF.y * (aG.x > 0.5 ? 6.0 : 11.0), f = aF.z - uTime;      // pulses in the flow and the wind travel down with the water
          p.x += (sin(f * 0.9 + aF.x * 2.0) + 0.5 * sin(f * 2.3 + aF.x * 5.0 + aG.z)) * s * 0.35; p.z += (cos(f * 0.7 + aF.x) + 0.5 * cos(f * 1.9 + aG.z)) * s * 0.35;
          vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        uniform sampler2D tFall; varying vec4 vF; varying vec3 vG; varying vec3 vW;
        void main(){
          float w = vF.w, x = vF.x * w * 0.5, v = vF.y, f = uTime - vF.z, L = vG.y, big = vG.x, sd = vG.z;
          float wob = (vnoise(vec2(x * 0.045 + sd, -f * 0.4)) - 0.5) * (2.0 + 9.0 * v);              // sheets sway and lean as they fall
          float X = x + wob;
          float str = texture2D(tFall, vec2(X / 21.0 + sd, f * 0.31)).r, fine = texture2D(tFall, vec2(X / 7.3 + sd * 1.7, f * 0.62 + 0.37)).r;
          vec2 cu = vec2(X / 58.0 + sd * 0.61, f * 0.19 + sd);
          float cl0 = texture2D(tFall, cu).g, cl1 = texture2D(tFall, cu + vec2(0.012, 0.0)).g, cl2 = texture2D(tFall, vec2(X / 25.0 - sd, f * 0.27)).g;
          float mist = texture2D(tFall, vec2(x / 80.0 + sd, f * 0.09)).b;
          float clump = cl0 * 0.6 + cl2 * 0.5, body = clump * 0.75 + str * 0.42 + fine * 0.2;
          // whole at the lip, torn open on the way down (the back sheet stays fuller, the front one is ragged)
          float tear = mix(0.05, 0.62 + 0.1 * (1.0 - L), smoothstep(0.0, 0.55, v)) - (1.0 - big) * 0.12;
          float a = smoothstep(tear, tear + 0.42, body);
          float ed = abs(vF.x) + (cl2 - 0.45) * 0.55 + (str - 0.5) * 0.22; a *= 1.0 - smoothstep(0.62, 1.0, ed);
          a = max(a, (0.1 + 0.3 * mist) * smoothstep(0.12, 0.8, v) * (1.0 - smoothstep(0.55, 1.0, abs(vF.x) + mist * 0.3)) * (0.35 + 0.65 * clump));   // the veil of spray carried down with it
          a *= big > 0.5 ? 1.0 - smoothstep(0.9, 1.0, v) : 1.0 - smoothstep(0.35, 0.95, v + (cl0 - 0.4) * 0.3);
          a *= smoothstep(3.0, 26.0, length(cameraPosition - vW));
          // light: dense cores white, thin water blue-green and see-through, clumps rounded by side light
          float side = clamp((cl0 - cl1) * 5.0, -0.5, 0.5);
          vec3 lit = uSkyColor * 1.15 + uSunColor * (0.2 + 0.3 * max(uSunDir.y, 0.0));
          vec3 tint = mix(vec3(0.2, 0.42, 0.42), vec3(0.95, 0.98, 1.0), smoothstep(0.12, 0.75, body * (0.55 + 0.6 * smoothstep(0.0, 0.25, v))));
          vec3 c = tint * lit * (0.5 + 0.55 * clump + 0.22 * fine + side * 0.8) * (L > 0.5 ? 0.82 : 1.0);
          vec3 vd = normalize(vW - cameraPosition); c += uSunColor * 0.22 * pow(max(dot(vd, uSunDir), 0.0), 6.0) * (1.0 - clump);       // glows with the light behind it
          gl_FragColor = vec4(applyHaze(c, vW), clamp(a, 0.0, 1.0) * 0.94);
        }`,
    });
    this.fallMesh = new THREE.Mesh(geo, this.fallMat); this.fallMesh.frustumCulled = false; this.fallMesh.renderOrder = 4; this.scene.add(this.fallMesh);
    // loose drops thrown clear of the sheets
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setAttribute('aV', new THREE.Float32BufferAttribute(dv, 3)); dg.setAttribute('aS', new THREE.Float32BufferAttribute(ds, 2));
    this.dropMat = new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uScale: { value: 800 } }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `attribute vec3 aV; attribute vec2 aS; uniform float uTime; uniform float uScale; varying float vA; varying float vL; varying vec3 vW;
        void main(){ float u = fract(uTime / aV.z + aS.x), t = u * aV.z; vec3 p = position + vec3(aV.x * t, -4.9 * t * t, aV.y * t); vW = p; vec4 mv = viewMatrix * vec4(p, 1.0);
          float px = aS.y * uScale / -mv.z; vA = clamp(px / 1.6, 0.0, 1.0) * smoothstep(0.02, 0.2, u) * smoothstep(1.0, 0.85, u) * smoothstep(1400.0, 500.0, -mv.z); vL = 1.0 / (1.0 + t * 0.5);
          gl_PointSize = vA < 0.01 ? 0.0 : clamp(px * (1.0 + t * 0.35), 1.5, 12.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        varying float vA; varying float vL; varying vec3 vW;
        void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; q.x /= mix(0.28, 1.0, vL); float a = smoothstep(1.0, 0.1, dot(q, q)) * vA * 0.42; if (a < 0.01) discard; gl_FragColor = vec4(applyHaze(uSkyColor * 1.5 + uSunColor * 0.3, vW), a); }`,
    });
    this.dropMesh = new THREE.Points(dg, this.dropMat); this.dropMesh.frustumCulled = false; this.dropMesh.renderOrder = 4; this.scene.add(this.dropMesh);
  }

  // ---- cloud round the mountains and spray under the falls: soft puffs facing the camera, drifting slowly.
  // kinds: 0 under and round the floating mountains, 1 on the columns' flanks, 2 spray, 3 lying in the valleys
  _mist(uniforms) {
    const list = this.mist; if (!list.length) return;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iM', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((m) => m.slice(0, 4))), 4));
    g.setAttribute('iK', new THREE.InstancedBufferAttribute(new Float32Array(list.map((m) => m[4])), 1)); g.instanceCount = list.length;
    this.mistMat = new THREE.ShaderMaterial({
      uniforms: { ...uniforms }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec4 iM; attribute float iK; uniform float uTime; varying vec2 vP; varying vec3 vW; varying vec3 vS;
        void main(){
          float seed = fract(iM.x * 0.0137 + iM.z * 0.0071), S = iM.w; vec3 c = iM.xyz;
          c.x += sin(uTime * 0.03 + seed * 6.28) * S * 0.35; c.z += cos(uTime * 0.024 + seed * 9.0) * S * 0.35;
          if (iK > 1.5 && iK < 2.5) { float u = fract(uTime * 0.07 + seed); c.y += (u - 0.3) * S * 0.8; S *= 0.7 + 0.6 * u; vS.y = smoothstep(0.0, 0.25, u) * smoothstep(1.0, 0.6, u); } else vS.y = 1.0;
          float dist = length(cameraPosition - c);
          vS.x = seed; vS.z = (iK > 1.5 && iK < 2.5 ? smoothstep(S * 0.8, S * 3.2, dist) : smoothstep(S * 0.35, S * 1.3, dist)) * (1.0 - smoothstep(3600.0, 5200.0, dist)) * (iK > 1.5 && iK < 2.5 ? 0.8 : 0.85);
          vec3 f = normalize(c - cameraPosition), rt = normalize(cross(f, vec3(0.0, 1.0, 0.0))), up = cross(rt, f);
          float wide = iK > 1.5 && iK < 2.5 ? 1.0 : 1.7;
          vW = c + (rt * position.x * wide + up * position.y * (wide > 1.2 ? 0.75 : 1.0)) * S; vP = position.xy;
          gl_Position = vS.z < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        uniform vec4 uBolt; uniform float uStorm; varying vec2 vP; varying vec3 vW; varying vec3 vS;
        void main(){
          float rr = dot(vP, vP); if (rr > 1.0) discard;
          vec2 q = vP * 1.7 + vS.x * 37.0 + vec2(uTime * 0.02, 0.0);
          float n = vnoise(q) * 0.5 + vnoise(q * 2.3 + 4.0) * 0.3 + vnoise(q * 5.1 - 3.0) * 0.2;
          float a = smoothstep(0.2, 0.85, n + 0.55 * (1.0 - rr) - 0.28) * smoothstep(1.0, 0.45, rr) * vS.y * vS.z;
          if (a < 0.004) discard;
          float gs = pow(max(dot(normalize(vW - cameraPosition), uSunDir), 0.0), 4.0), top = 0.5 + 0.5 * vP.y; vec3 c = uSkyColor * 1.05 + uSunColor * (0.16 + 0.3 * top) * max(uSunDir.y + 0.25, 0.0) + uGold * (0.3 + 1.7 * gs) + 0.02;
          c *= 0.72 + 0.34 * top + 0.35 * (n - 0.5); c *= 1.0 - 0.45 * uStorm; c += vec3(0.5, 0.65, 1.0) * uBolt.w * 1.5 * exp(-length(vW - uBolt.xyz) / 520.0) * (0.4 + n);
          gl_FragColor = vec4(applyHaze(c, vW), a * 0.7);
        }`,
    });
    this.mistMesh = new THREE.Mesh(g, this.mistMat); this.mistMesh.frustumCulled = false; this.mistMesh.renderOrder = 5; this.scene.add(this.mistMesh);
  }

  // shafts of low sun between the trunks: soft strips along the sun's own direction, turned to the eye, dust drifting through them
  _beams(uniforms) {
    const L = this.beamL; if (!L || !L.length) return; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((q) => q.slice(0, 4))), 4)); g.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(L.map((q) => q[4])), 1)); g.instanceCount = L.length;
    this.beamMat = new THREE.ShaderMaterial({ uniforms: { ...uniforms }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute vec4 iB; attribute float iS; uniform vec3 uSunDir; varying vec2 vC; varying float vA, vS; varying vec3 vW;
        void main(){ vec3 s = normalize(vec3(uSunDir.x, max(uSunDir.y, 0.42), uSunDir.z)), b = iB.xyz - s * 6.0, m = b + s * 70.0, v = normalize(cameraPosition - m), x = normalize(cross(s, v)); float len = 150.0 + 60.0 * iS; vec3 w = b + s * position.y * len + x * position.x * iB.w * (0.7 + 0.5 * position.y);
          float d = length(cameraPosition - m); vA = smoothstep(18.0, 90.0, d) * (1.0 - smoothstep(520.0, 900.0, d)) * (0.45 + 0.55 * pow(max(dot(-v, normalize(uSunDir)), 0.0), 1.5)); vC = position.xy; vS = iS; vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: /* glsl */ `${NOISE}
        uniform vec3 uSunColor, uSunDir; uniform float uTime; varying vec2 vC; varying float vA, vS; varying vec3 vW;
        void main(){ float e = 1.0 - vC.x * vC.x, st = vnoise(vec2(vC.x * 1.5 + vS * 40.0, 3.0 + vS * 9.0)) * 0.75 + 0.25 * vnoise(vec2(vC.x * 4.0 + vS * 90.0, 1.0)), du = 0.7 + 0.6 * vnoise(vW.xz * 0.06 + vec2(uTime * 0.12, vW.y * 0.05)); float a = e * e * e * smoothstep(0.15, 0.9, st) * du * smoothstep(0.0, 0.12, vC.y) * smoothstep(1.0, 0.55, vC.y) * vA * smoothstep(-0.12, 0.05, uSunDir.y);
          gl_FragColor = vec4(uSunColor * vec3(1.0, 0.82, 0.55) * a * 0.24, 1.0); }` });
    this.beams = new THREE.Mesh(g, this.beamMat); this.beams.frustumCulled = false; this.beams.renderOrder = 6; this.scene.add(this.beams);
  }

  // where mist lies and how high: among the sequoias, along the rivers, between the western pillars, in every hollow
  _mistMap(uniforms) {
    const N = 200, S = 9000, C = S / N, X0 = -S / 2, D = new Float32Array(N * N * 4), g = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) g[j * N + i] = groundAt(X0 + (i + 0.5) * C, X0 + (j + 0.5) * C);
    const mean = (src, R) => { const T = new Float32Array(N * N), O = new Float32Array(N * N); for (let j = 0; j < N; j++) { let a = 0, n = 0; for (let i = -R; i < N; i++) { if (i + R < N) { a += src[j * N + i + R]; n++; } if (i - R - 1 >= 0) { a -= src[j * N + i - R - 1]; n--; } if (i >= 0) T[j * N + i] = a / n; } } for (let i = 0; i < N; i++) { let a = 0, n = 0; for (let j = -R; j < N; j++) { if (j + R < N) { a += T[(j + R) * N + i]; n++; } if (j - R - 1 >= 0) { a -= T[(j - R - 1) * N + i]; n--; } if (j >= 0) O[j * N + i] = a / n; } } return O; };
    const wide = mean(mean(g, 9), 9), near = mean(mean(g, 2), 2);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = X0 + (i + 0.5) * C, z = X0 + (j + 0.5) * C, hollow = sst(-20, 130, wide[k] - near[k]), wood = this.canopyAt ? this.canopyAt(x, z) : 0; let d = 0.2 * hollow, top = near[k] + 12 + 26 * hollow;
      const forest = sst(1700, 2100, x) * (1 - sst(500, 900, z)) * sst(-2500, -2100, z); d = Math.max(d, 0.42 * forest, 0.5 * wood); top += 34 * forest;
      const west = (1 - sst(-1900, -1200, x)) * (1 - sst(-1200, -500, z)); d = Math.max(d, 0.32 * west); top += 14 * west; d *= sst(4450, 3900, Math.max(Math.abs(x), Math.abs(z)));
      D[k * 4] = top; D[k * 4 + 1] = d; D[k * 4 + 3] = 1;
    }
    const half = new Uint16Array(D.length); for (let k = 0; k < D.length; k++) half[k] = THREE.DataUtils.toHalfFloat(D[k]); const t = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    uniforms.uMistTex.value = t; uniforms.uMistRect.value.set(X0, X0, S, S); uniforms.uMistOn.value = 1;
  }


  _collide() {
    const cells = new Map(), C2 = 250;
    for (const f of this.feats) {
      const rr = f.R + 20;
      for (let cx = Math.floor((f.x - rr) / C2); cx <= Math.floor((f.x + rr) / C2); cx++) for (let cz = Math.floor((f.z - rr) / C2); cz <= Math.floor((f.z + rr) / C2); cz++) {
        const k = (cx + 2000) * 8192 + cz; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(f);
      }
    }
    const none = []; this.near = (x, z) => cells.get((Math.floor(x / C2) + 2000) * 8192 + Math.floor(z / C2)) || none;
    // [top, under] in map metres over a feature (under: open air below it), or null
    const span = (f, x, z, y) => {
      if (f.sh) return this.shapeSpan(f, x, z, y);
      const d = Math.hypot(x - f.x, z - f.z);
      if (f.kind === 'pillar') return d < f.R ? [f.top, -1e9] : null;
      if (f.kind === 'float') { const u = d / f.R; return u < 0.97 ? [f.top, u < 0.9 ? f.tip + (f.wall - f.tip) * Math.pow(u / 0.9, 1.8) : f.wall] : null; }
      if (f.kind === 'tree') return d < f.trunk ? [f.top, -1e9] : d < f.R ? [f.top, f.crownBot] : null;
      if (f.kind === 'treearch') {
        const a = this.arches[f.arch], vx = a.B[0] - a.A[0], vz = a.B[2] - a.A[2], L2 = vx * vx + vz * vz;
        const s = ((x - a.A[0]) * vx + (z - a.A[2]) * vz) / L2; if (s < 0 || s > 1) return null;
        if (Math.hypot(x - a.A[0] - vx * s, z - a.A[2] - vz * s) > 14) return null;
        const y = a.A[1] + (a.B[1] - a.A[1]) * s + (a.apex - (a.A[1] + a.B[1]) / 2) * 4 * s * (1 - s);
        return [y + 12, y - 9];
      }
      const g = this.gate, dx = x - g.x, dz = z - g.z, s = dx * g.ax + dz * g.az, q = dx * g.fx + dz * g.fz;
      if (Math.abs(q) > g.D / 2 + 16 || Math.abs(s) > g.W2) return null;
      const top = g.g0 + g.topAt(s), ha = g.holeAt(s);
      if (ha && ha[1] - ha[0] > 30) return [top, g.g0 + ha[1] - 9];            // the window: open up to its top
      return [top, -1e9];
    };
    this.span = span;
    setBuildingHeight((x, z) => { let t = 0; for (const f of this.near(x, z)) { const v = span(f, x, z); if (v) t = Math.max(t, v[0] - groundAt(x, z)); } return t; });
    setUnderHeight((x, z) => { let u = 0; for (const f of this.near(x, z)) { const v = span(f, x, z); if (v && v[1] > -1e8) u = Math.max(u, v[1] - groundAt(x, z)); } return u > 0 ? u : 0; });
    setRockCollide((p) => {
      for (const f of this.near(p.x, p.z)) {
        const v = span(f, p.x, p.z, p.y);
        if (f.sh) {                                     // a carved mountain: out over the top, down below it, or sideways, whichever is nearest
          if (!v || p.y > v[0] + 4 || p.y < v[1] - 4) continue; const up = v[0] + 4 - p.y, dn = v[1] > -1e8 ? p.y - v[1] + 4 : 1e9; if (Math.min(up, dn) < 22) { p.y += up < dn ? up : -dn; continue; }
          const dx = p.x - f.x, dz = p.z - f.z, dl = Math.hypot(dx, dz) || 1, st = f.R1 * 0.06; for (let k = 0; k < 26; k++) { p.x += dx / dl * st; p.z += dz / dl * st; const w = span(f, p.x, p.z, p.y); if (!w || p.y > w[0] || p.y < w[1]) break; } continue;
        }
        if (f.kind === 'gate' && v) {                   // Tianmen: below the window's sill is rock too
          const g = this.gate, s = (p.x - g.x) * g.ax + (p.z - g.z) * g.az, ha = g.holeAt(s);
          if (ha && ha[1] - ha[0] > 30 && p.y < g.g0 + ha[0] + 8 && p.y > groundAt(p.x, p.z)) { p.y = g.g0 + ha[0] + 8; continue; }
        }
        if (!v || p.y > v[0] + 4 || p.y < v[1] - 4) continue;
        if (f.kind === 'pillar' || (f.kind === 'tree' && Math.hypot(p.x - f.x, p.z - f.z) < f.trunk)) {
          const R = f.kind === 'tree' ? f.trunk : f.R, dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz) || 1;
          p.x = f.x + dx / d * (R + 5); p.z = f.z + dz / d * (R + 5); continue;
        }
        if (f.kind === 'gate') {                        // out of the massif's face, back the way it came
          const g = this.gate, q = (p.x - g.x) * g.fx + (p.z - g.z) * g.fz, out = (q < 0 ? -1 : 1) * (g.D / 2 + 14) - q;
          p.x += g.fx * out; p.z += g.fz * out; continue;
        }
        if (v[1] > -1e8 && p.y - (v[1] - 4) < (v[0] + 4) - p.y) p.y = v[1] - 4; else p.y = v[0] + 4;
      }
    });
  }

  // the camera: slid out sideways of a column, trunk or cliff it would sit inside
  pushOut(p, m) {
    if (!this.near) return;
    for (const f of this.near(p.x, p.z)) {
      const v = this.span(f, p.x, p.z, p.y); if (!v || p.y > v[0] + m || p.y < v[1] - m) continue;
      if (f.sh) { const dx = p.x - f.x, dz = p.z - f.z, dl = Math.hypot(dx, dz) || 1, st = f.R1 * 0.06; for (let k = 0; k < 26; k++) { p.x += dx / dl * st; p.z += dz / dl * st; const w = this.span(f, p.x, p.z, p.y); if (!w || p.y > w[0] + m || p.y < w[1] - m) break; } p.x += dx / dl * m * 0.5; p.z += dz / dl * m * 0.5; continue; }
      const R = (f.kind === 'tree' ? (Math.hypot(p.x - f.x, p.z - f.z) < f.trunk ? f.trunk : 0) : f.kind === 'pillar' || f.kind === 'float' ? f.R : 0); if (!R) continue;
      const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz) || 1; if (d < R + m) { p.x = f.x + dx / d * (R + m); p.z = f.z + dz / d * (R + m); }
    }
  }

  // ---- the mountains' shadows: their depth seen from the light, redrawn only when the view has moved on
  // or the light has turned (they never move), read by the ground, the rock and the grass
  shadows(renderer, cam, u) {
    const S = this.shS || 2048, R = 1500, L = u.uSunDir.value;
    if (!this.shCam) {
      this.shCam = new THREE.OrthographicCamera(-R, R, R, -R, 10, 9000); this.shRT = new THREE.WebGLRenderTarget(S, S, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      this.shRT.depthTexture = new THREE.DepthTexture(S, S, THREE.UnsignedIntType);
      this.shMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'void main(){ gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }', colorWrite: false });
      this.shScene = new THREE.Scene(); this.shAt = new THREE.Vector3(1e9, 0, 0); this.shL = new THREE.Vector3(); this.shWait = 0;
    }
    if (!this.mesh || !this.tiles) return;
    // centred ahead of the camera, where the shadows are looked at
    const f = this._sf = (this._sf || new THREE.Vector3()); cam.getWorldDirection(f); f.y = 0; f.normalize();
    const cx = cam.position.x + f.x * R * 0.62, cz = cam.position.z + f.z * R * 0.62; this.shWait--;
    const grown = this.flora.meshes.length !== this.shN; if (grown) this.shOld = (this.shOld || 0) + 1;
    if (Math.hypot(cx - this.shAt.x, cz - this.shAt.z) < 260 && this.shL.dot(L) > 0.9995 && !(grown && this.shOld > 50)) return;
    if (this.shWait > 0) return; this.shWait = 12; this.shN = this.flora.meshes.length; this.shOld = 0;
    this.shAt.set(cx, 0, cz); this.shL.copy(L);
    const y = groundAt(cx, cz), C = this.shCam; C.position.set(cx + L.x * 4000, y + L.y * 4000, cz + L.z * 4000); C.up.set(0, 1, 0); C.lookAt(cx, y, cz); C.updateMatrixWorld(); C.updateProjectionMatrix();
    const vis = this.tiles.map((t) => t.m.visible); for (const t of this.tiles) t.m.visible = !t.small || Math.hypot(t.c.x - cx, t.c.z - cz) < 1500;
    const par = this.mesh.parent; this.shScene.add(this.mesh); this.shScene.overrideMaterial = this.shMat;
    const rt = renderer.getRenderTarget(); renderer.setRenderTarget(this.shRT); renderer.clear(); renderer.render(this.shScene, C);
    { const S2 = this.shPlants || (this.shPlants = new THREE.Scene()), au = renderer.autoClear; S2.children.length = 0; for (const q of this.flora.shades(cx, cz, 1450)) S2.children.push(q); renderer.autoClear = false; renderer.render(S2, C); renderer.autoClear = au; S2.children.length = 0; }      // and every tree
    renderer.setRenderTarget(rt);
    par.add(this.mesh); this.tiles.forEach((t, i) => { t.m.visible = vis[i]; });
    u.uShadowMap.value = this.shRT.depthTexture; u.uShadowTexel.value = 1.4 / S; u.uShadowOn.value = 1;
    u.uShadowMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(C.projectionMatrix).multiply(C.matrixWorldInverse);
  }

  // a gentle hand toward Tianmen's window in the last few hundred metres, when heading at it
  assist(A, dt) {
    const g = this.gate; if (!g) return;
    const dx = A.pos.x - g.x, dz = A.pos.z - g.z, q = dx * g.fx + dz * g.fz, s = dx * g.ax + dz * g.az;
    if (q > -40 || q < -650 || Math.abs(s) > 260) return;
    const yT = g.g0 + g.HC, k = (1 - Math.abs(s) / 260) * Math.min(1, (650 + q) / 200) * 0.9;
    A.pos.y += (yT - A.pos.y) * Math.min(1, dt * k);
    A.pos.x -= g.ax * s * Math.min(1, dt * k * 0.5); A.pos.z -= g.az * s * Math.min(1, dt * k * 0.5);
  }

  // ---- the canyon's start (the Grand Canyon reach near the route): where groves and grass grow --
  // dry ground, not too steep, near the route
  _green(x, z, reach = 1500) {
    if (Math.abs(x) > 4400 || Math.abs(z) > 4400 || waterMask(x, z) || (this.lakes && this.lakes.near(x, z))) return false;
    const lv = RIVERS.length ? RIVERS[0].level : -1e9, g = groundAt(x, z), start = x > -4300 && x < 2300 && z > -300;
    if (start && g < lv + 3) return false;
    const sl = Math.hypot(groundAt(x + 5, z) - groundAt(x - 5, z), groundAt(x, z + 5) - groundAt(x, z - 5)) / 10;
    if (sl > (start ? 1.25 : 1.05)) return false;
    return nearRoute(x, z, reach);
  }
  // more 3D trees for a 1 km photo tile: groves and clearings over the canyon's slopes and benches
  // (worked out a little at a time: see trees.js)
  *treeExtra(key) {
    const [E, N] = key.split('-').map(Number), x0 = E * 1000 - ORIGIN[0], z0 = ORIGIN[1] - (N + 1) * 1000;
    if (Math.abs(x0 + 500) > 5000 || Math.abs(z0 + 500) > 5000) return null;
    const r = rng(E * 7919 + N * 104729 + 5), out = [];
    for (let i = 0; i < 9000; i++) {
      if (i % 64 === 63) yield;
      const x = x0 + r() * 1000, z = z0 + r() * 1000, pn = noise3(x * 0.0035, z * 0.0035, 4.2), keep = r();
      const start = x > -4300 && x < 2300 && z > -300 && z < 4100; if (keep > (start ? 0.07 + 0.42 * Math.max(0, pn + 0.2) : 0.03 + 0.75 * Math.max(0, pn + 0.12)) || !this._green(x, z, start ? 1500 : 2600)) continue;
      out.push(x, z, 1.8 + r() * 2.6, 38 + r() * 25, 52 + r() * 28, 30 + r() * 15, 1);
    }
    return out;
  }
  // no tree standing in a river or at its waterline, or as a sapling under the sequoias' canopy
  ultra() { this.flora.draw = 4200; this.shS = 4096; this.grassR = 470; }
  treeReject(x, z) {
    if (this.lakes && this.lakes.near(x, z)) return true;
    if (this.glades) for (const q of this.glades) if (Math.hypot(q.x - x, q.z - z) < q.R) return true;
    for (const rv of RIVERS) if (Math.abs(groundAt(x, z) - rv.level) < 3 && segDist(x, z, rv.pts) < 140) return true;
    return !!(this.canopyAt && this.canopyAt(x, z) > 0.3);
  }
  // ---- grass: fresh green tussocks, built in 150 m blocks near the camera. Every blade of every clump
  // gets its own height, breadth, lean, curl and tint from a hash, so no two look alike; blades bend in
  // two segments up close and are single slivers further off
  _grassInit() {
    const make = (blades, seg) => {
      const P = [], T = [];                              // position: side (-1..1), height 0..1, blade number
      for (let b = 0; b < blades; b++) {
        if (seg === 2) { const v = [[-1, 0], [1, 0], [-0.75, 0.5], [0.75, 0.5], [0, 1]]; for (const i of [0, 1, 2, 1, 3, 2, 2, 3, 4]) { P.push(v[i][0], v[i][1], b); T.push(v[i][1]); } }
        else for (const v of [[-1, 0], [1, 0], [0, 1]]) { P.push(v[0], v[1], b); T.push(v[1]); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return g;
    };
    this.grassGeo = [make(8, 2), make(4, 1)]; this.grassBlocks = new Map();
    this.grassMat = new THREE.ShaderMaterial({
      uniforms: { ...this.u, uGrassR: { value: this.grassR || 280 } }, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec4 iP; uniform float uTime, uGrassR; varying vec3 vW; varying float vTip; varying vec3 vSeed;
        float hs(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec2 k = fract(iP.xz * 0.137) * 91.0; float b = position.z, y = position.y;
          float h1 = hs(k + b * 1.7), h2 = hs(k + b * 3.1 + 7.0), h3 = hs(k - b * 2.3 + 13.0), h4 = hs(k + b * 5.9 + 29.0), clump = hs(k + 51.0);
          vec4 pc = projectionMatrix * viewMatrix * vec4(iP.xyz, 1.0); if (pc.w < -4.0 || abs(pc.x) > pc.w + 12.0 || length(cameraPosition.xz - iP.xz) > uGrassR * 0.97) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float a = h1 * 6.2832, H = iP.w * mix(0.35, 1.25, h2 * h2 * 0.6 + h3 * 0.4) * mix(0.7, 1.2, clump);
          float wide = mix(0.025, 0.085, h4) * iP.w, bend = mix(0.12, 1.15, h3 * h3) * mix(0.6, 1.3, clump);
          vec2 dir = vec2(cos(a), sin(a)), side = vec2(-dir.y, dir.x);
          float fade = 1.0 - smoothstep(uGrassR * 0.68, uGrassR * 0.96, length(cameraPosition.xz - iP.xz));
          vec3 p;
          p.xz = dir * (0.05 + 0.5 * h4 * iP.w * 0.6) + side * position.x * wide * (1.0 - y * 0.6) + dir * bend * H * y * y * 0.8;
          p.y = H * (y - 0.35 * bend * y * y);
          float gust = sin(uTime * 1.6 + iP.x * 0.05 + iP.z * 0.03) * 0.5 + sin(uTime * 3.1 + h1 * 6.0 + iP.z * 0.2) * 0.25;
          p.xz += y * y * vec2(0.8, 0.5) * gust * 0.28 * H;
          p *= fade; vW = iP.xyz + p; vTip = y; vSeed = vec3(h2, clump, h4);
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `${NOISE}
        ${ATMOS}
        uniform vec3 uPhotoLight; varying vec3 vW; varying float vTip; varying vec3 vSeed;
        void main(){
          vec3 fresh = mix(vec3(0.13, 0.3, 0.05), vec3(0.27, 0.42, 0.09), vSeed.x);
          fresh = mix(fresh, vec3(0.08, 0.23, 0.07), 0.6 * smoothstep(0.5, 0.9, vSeed.y));
          fresh = mix(fresh, vec3(0.48, 0.44, 0.2), 0.7 * step(0.93, vSeed.z));          // the odd dry blade
          vec3 alb = mix(vec3(0.035, 0.08, 0.025), fresh, 0.15 + 0.85 * vTip) * (0.8 + 0.4 * vnoise(vW.xz * 0.05));
          vec3 v = normalize(vW - cameraPosition);
          vec3 light = uSkyColor * 0.8 + uSunColor * (0.7 * clamp(uSunDir.y + 0.3, 0.0, 1.0) * (0.5 + 0.5 * vTip) + 0.35 * vTip * pow(max(dot(v, uSunDir), 0.0), 3.0));
          gl_FragColor = vec4(applyHaze(alb * light * (uPhotoLight.g / 1.25), vW), 1.0);
        }`,
    });
  }
  // (a few tussocks at a time, so a new patch never holds up a frame)
  *_grassBlock(bi, bj) {
    const B = 150, r = rng(bi * 92821 + bj * 68917 + 11), list = [];
    for (let i = 0; i < 5200; i++) {
      if (i % 48 === 47) yield;
      const x = (bi + r()) * B, z = (bj + r()) * B, pn = noise3(x * 0.012, z * 0.012, 9.1), keep = r();
      if (keep > 0.08 + 2.2 * Math.max(0, pn + 0.05) || !this._green(x, z, 1200)) continue;
      list.push(x, groundAt(x, z) - 0.1, z, 0.8 + r() * r() * 2.4);
    }
    if (!list.length) return null;
    const iP = new THREE.InstancedBufferAttribute(new Float32Array(list), 4), bx = new THREE.Box3(); for (let i = 0; i < list.length; i += 4) bx.expandByPoint(_gv.set(list[i], list[i + 1], list[i + 2])); bx.expandByScalar(4); const ball = bx.getBoundingSphere(new THREE.Sphere());      // what lies behind you is not drawn
    const lod = this.grassGeo.map((G) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', G.attributes.position); g.setAttribute('iP', iP); g.instanceCount = list.length / 4; g.boundingSphere = ball; return g; });
    const m = new THREE.Mesh(lod[1], this.grassMat); m.userData.lod = lod; this.scene.add(m);
    return m;
  }
  _grass(cam) {
    if (!this.grassGeo) this._grassInit();
    const B = 150, R = this.grassR || 280, i0 = Math.floor((cam.x - R) / B), i1 = Math.floor((cam.x + R) / B), j0 = Math.floor((cam.z - R) / B), j1 = Math.floor((cam.z + R) / B);
    if (Math.abs(cam.x) > 4600 || Math.abs(cam.z) > 4600 || cam.y - groundAt(cam.x, cam.z) > 900) { for (const m of this.grassBlocks.values()) if (m) m.visible = false; return; }
    const t0 = performance.now(), J = () => {               // the nearest patch still missing
      let best = null, bd = 1e9; for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i + ',' + j, d = Math.hypot((i + 0.5) * B - cam.x, (j + 0.5) * B - cam.z); if (!this.grassBlocks.has(k) && d < bd) { bd = d; best = { k, g: this._grassBlock(i, j) }; } } return best; };
    do {
      if (!this.grassJob && !(this.grassJob = J())) break;
      const r = this.grassJob.g.next(); if (r.done) { this.grassBlocks.set(this.grassJob.k, r.value); this.grassJob = null; }
    } while (performance.now() - t0 < 1.6);
    for (const [k, m] of this.grassBlocks) {
      if (!m) continue;
      const [i, j] = k.split(',').map(Number), d = Math.hypot((i + 0.5) * B - cam.x, (j + 0.5) * B - cam.z);
      m.visible = d < R + 110; m.geometry = m.userData.lod[d < 150 ? 0 : 1];
      if (d > R + 900) { this.scene.remove(m); m.userData.lod.forEach((g) => g.dispose()); this.grassBlocks.delete(k); }
    }
  }

  update(night, ptScale, cam) {
    if (cam) this.flora.update(cam);
    if (cam) { this._grass(cam); if (this.tiles) for (const t of this.tiles) if (t.small) t.m.visible = Math.hypot(t.c.x - cam.x, t.c.z - cam.z) < t.far + 400; }
    if (this.dropMat) this.dropMat.uniforms.uScale.value = ptScale;
  }
}
