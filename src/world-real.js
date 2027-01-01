// Real-terrain chapter: Oeschinensee -> Kandersteg -> Kander valley -> Frutigen.
// Built from swisstopo data: swissALTI3D 2025 elevation (2 m, served at 8 m) and
// SWISSIMAGE 2024 aerial photos (1 m around Oeschinensee, 2 m elsewhere).
// Terrain and imagery (c) swisstopo.
//
// Game coordinates: x = east - 2'619'500 m, z = 1'154'500 - north (north is -z).
// 1 unit = 1 metre; heights are relative to the lowest point of the map.

import { placed } from './chapter.js';
import { fetchBlob } from './teximg.js';

let DIR = 'data/kander/';

async function fetchData(name, kind) {
  if (globalThis.__gwLoad) return globalThis.__gwLoad(name, kind); // test harness hook
  let b; try { b = await fetchBlob(new URL(DIR + name, document.baseURI).href, 8); } catch (e) { throw new Error(`Could not load ${name} (${e.status || e.message})`); }
  return kind === 'json' ? JSON.parse(await b.text()) : b;
}

async function decodeTerrain(cols, rows, step = 100, url = null) {
  if (globalThis.__gwLoad) return globalThis.__gwLoad('terrain', 'raw'); // { raw, lake } in tests
  // (on the published page the height map can live in the asset store too, so it is kept on this computer)
  const bmp = await createImageBitmap(url ? await fetchBlob(url, 8) : await fetchData('terrain.png?v=2', 'blob'), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const cv = document.createElement('canvas'); cv.width = cols; cv.height = rows;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  const px = g.getImageData(0, 0, cols, rows).data;
  const raw = new Uint16Array(cols * rows), lake = new Uint8Array(cols * rows);
  for (let i = 0; i < cols * rows; i++) { raw[i] = (px[i * 4] << 8) | px[i * 4 + 1]; lake[i] = Math.round(px[i * 4 + 2] / step); } // B: 0 = land, step = lake 1, 2 step = lake 2 ...
  return { raw, lake };
}

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// over: another route and name on the same land (First Flight)
export async function load(chapter = 'kander', over = null) {
  DIR = placed(`data/${chapter}/`);
  const meta = await fetchData('meta.json', 'json'); if (over) Object.assign(meta, over);
  // on the published page, big photo files live in the artifact's asset store: blobs.json maps them
  let blobs = null;
  try { const r = await fetch(new URL(DIR + 'blobs.json', document.baseURI)); if (r.ok) blobs = await r.json(); } catch (e) { /* none: plain files */ }
  // the finer pictures of the full version (meta.hq, not in the online artifact), for computers with a graphics card of their own
  const HQ = !!meta.hq && ((() => { try { const gl = document.createElement('canvas').getContext('webgl2'), x = gl.getExtension('WEBGL_debug_renderer_info'), r = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : '', big = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 16384, lc = gl.getExtension('WEBGL_lose_context'); if (lc) lc.loseContext(); return big && !/Intel(?!.*Arc)|Radeon\(TM\) Graphics|Radeon Graphics|Vega \d|Mali|Adreno|PowerVR|swiftshader|llvmpipe|basic render|software/i.test(r) && !matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } })());
  const { cols, rows, cell } = meta;
  const { raw, lake } = await decodeTerrain(cols, rows, meta.lakeStep || 100, blobs && blobs.terrain ? new URL(blobs.terrain, document.baseURI).href : null);
  const H = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) H[i] = (raw[i] / 65534) * meta.range;

  const X0 = meta.x0, Z0 = meta.z0; // north-west corner in game units
  const WATER_Y = meta.water;
  const height = (x, z) => {
    let c = (x - X0) / cell, r = (z - Z0) / cell;
    c = Math.min(cols - 1.001, Math.max(0, c)); r = Math.min(rows - 1.001, Math.max(0, r));
    const c0 = Math.floor(c), r0 = Math.floor(r), fc = c - c0, fr = r - r0;
    const i = r0 * cols + c0;
    return (H[i] * (1 - fc) + H[i + 1] * fc) * (1 - fr) + (H[i + cols] * (1 - fc) + H[i + cols + 1] * fc) * fr;
  };
  // lake mask, dilated so the shoreline comes from the terrain dipping under water
  const wet = new Uint8Array(lake.length);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const id = lake[r * cols + c];
    if (!id) continue;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && cc >= 0 && rr < rows && cc < cols) wet[rr * cols + cc] = id;
    }
  }
  const waterMask = (x, z) => {
    const c = Math.round((x - X0) / cell), r = Math.round((z - Z0) / cell);
    return c < 0 || r < 0 || c >= cols || r >= rows ? 0 : wet[r * cols + c];
  };

  const lakes = meta.lakes || [{ ...meta.lake, level: meta.water }];
  const WATERS = lakes.map((L, k) => ({
    id: k + 1, level: L.level, name: L.name, look: L.look, fleet: L.fleet, path: L.path || null, berths: L.berths || null,
    lake: { x: X0 + L.c * cell, z: Z0 + L.r * cell, rx: Math.max(L.c1 - L.c, L.c - L.c0) * cell, rz: Math.max(L.r1 - L.r, L.r - L.r0) * cell },   // reaches the far shore even when the centre is off-middle
  }));
  const LAKE = WATERS[0].lake;
  const MAP = { x0: X0, x1: X0 + meta.tilesX * 1000, z0: Z0 + meta.tilesZ * 1000, z1: Z0 };
  const headingOf = (vx, vz) => Math.atan2(vx, -vz);

  // ---- the route: the line the chapter follows, from the cirque to Frutigen
  const R = meta.route;
  const cum = [0];
  for (let i = 1; i < R.length; i++) cum.push(cum[i - 1] + Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]));
  const LENGTH = cum[cum.length - 1];
  function nearest(x, z) {
    let best = 1e18, bi = 0, bt = 0;
    for (let i = 0; i < R.length - 1; i++) {
      const ax = R[i][0], az = R[i][1], dx = R[i + 1][0] - ax, dz = R[i + 1][1] - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const qx = ax + dx * t - x, qz = az + dz * t - z, d2 = qx * qx + qz * qz;
      if (d2 < best) { best = d2; bi = i; bt = t; }
    }
    const dx = R[bi + 1][0] - R[bi][0], dz = R[bi + 1][1] - R[bi][1], l = Math.hypot(dx, dz) || 1;
    return { d: Math.sqrt(best), s: cum[bi] + bt * l, tx: dx / l, tz: dz / l, px: R[bi][0] + dx * bt, pz: R[bi][1] + dz * bt };
  }
  function at(s) {
    s = Math.max(0, Math.min(LENGTH, s));
    let i = 0; while (i < R.length - 2 && cum[i + 1] < s) i++;
    const u = (s - cum[i]) / (cum[i + 1] - cum[i] || 1);
    const dx = R[i + 1][0] - R[i][0], dz = R[i + 1][1] - R[i][1], l = Math.hypot(dx, dz) || 1;
    return { x: R[i][0] + dx * u, z: R[i][1] + dz * u, tx: dx / l, tz: dz / l };
  }
  const progress = (x, z) => nearest(x, z).s / LENGTH;

  const s0 = at(0);
  const START = { x: s0.x, z: s0.z, heading: headingOf(s0.tx, s0.tz) };
  const end = at(LENGTH);
  const GOAL = { x: end.x, z: end.z, name: meta.goalName || 'Frutigen' };
  const valleyDir = (z, x) => { if (x === undefined) return [s0.tx, s0.tz]; const n = nearest(x, z); return [n.tx, n.tz]; };

  const rng = mulberry(91);
  const side = (k) => (k % 2 ? -1 : 1);
  // lanes: stretches of the route, offset to one side so the player steers into them
  const LANE_LINES = [];
  for (let s = 400, k = 0; s < LENGTH - 600; s += 1700, k++) {
    const off = side(k) * (120 + rng() * 200), pts = [];
    const len = k % 3 === 1 ? 2800 : 1300;
    for (let u = s; u <= Math.min(LENGTH, s + len); u += 100) { const p = at(u); pts.push([p.x - p.tz * off, p.z + p.tx * off]); }
    LANE_LINES.push({ pts, w: 120, s: 28 + rng() * 6 });
  }
  const THERMALS = [];
  for (let s = 900, k = 0; s < LENGTH - 500; s += 1250, k++) {
    const p = at(s), off = side(k + 1) * (300 + rng() * 200);
    THERMALS.push({ x: p.x - p.tz * off, z: p.z + p.tx * off, r: 110, top: k % 3 === 0 ? 1100 : 380 });
  }
  // extra thermals scattered around the whole map (sunny slopes, meadows), not only on the route
  {
    const rr = mulberry(57);
    let tries = 0; const base = THERMALS.length;
    while (THERMALS.length < base + 20 && tries++ < 4000) {
      const x = X0 + 300 + rr() * (meta.tilesX * 1000 - 600), z = Z0 + 300 + rr() * (meta.tilesZ * 1000 - 600);
      if (waterMask(x, z)) continue;
      const g = height(x, z), gx = height(x + 30, z) - g, gz = height(x, z + 30) - g;
      if (Math.hypot(gx, gz) / 30 > 0.6) continue;                       // not on cliffs
      if (THERMALS.some((t) => Math.hypot(t.x - x, t.z - z) < 700)) continue;
      THERMALS.push({ x, z, r: 90 + rr() * 60, top: rr() < 0.35 ? 900 + rr() * 500 : 380 + rr() * 200 });
    }
  }
  if (meta.warm) { THERMALS.length = 0; meta.warm.forEach((s, k) => { const p = at(s), off = side(k) * 45; THERMALS.push({ x: p.x - p.tz * off, z: p.z + p.tx * off, r: 130, top: 520 }); }); }      // First Flight: columns of warm air right on the way
  const LONE_SPOTS = [], LINE = meta.line || null;      // line: the way itself with its heights, [x, z, y, how low over a street: 1, open air: 0] every few metres (Hong Kong, tools/hongkong_route.py)
  if (LINE) for (let k = 30, n = 0; k < LINE.length - 45; k += Math.round(520 / (LENGTH / LINE.length)), n++) { const p = LINE[k], q = LINE[k + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, o = side(n) * (p[3] ? 3 : 14); LONE_SPOTS.push({ x: p[0] - (q[1] - p[1]) / l * o, z: p[1] + (q[0] - p[0]) / l * o, y: p[2] + (p[3] ? 3 : 6), r: p[3] ? 4 : 18 }); }
  else
  for (let s = 350, k = 0; s < LENGTH - 300; s += 640, k++) {
    const p = at(s);
    const g0 = height(p.x, p.z);
    let off = k === 0 ? 140 : side(k) * (90 + rng() * 260);
    for (let t = 0; t < 6 && height(p.x - p.tz * off, p.z + p.tx * off) > g0 + 350; t++) off *= 0.6;
    LONE_SPOTS.push({ x: p.x - p.tz * off, z: p.z + p.tx * off });
  }

  // free roam: the valley wind only nudges you back beyond ~3 km from the route; a map with a set
  // flying area (meta.corridor) turns the flock firmly back at its edge, where the fog closes in
  const COR = meta.corridor || 0;
  const HALF = COR ? COR - 250 : 3000;
  const LINE_ = !!meta.line;
  function boundsPush(x, z) {
    const n = nearest(x, z);
    const kRoute = COR ? smooth(HALF, COR + 50, n.d) : meta.free ? 0 : smooth(HALF, HALF + 700, n.d) * 0.7;
    const e0 = LINE_ ? 190 : 450, e1 = LINE_ ? 90 : 250, kEdge = Math.max(smooth(MAP.x1 - e0, MAP.x1 - e1, x), smooth(MAP.x0 + e0, MAP.x0 + e1, x),
      smooth(MAP.z0 - e0, MAP.z0 - e1, z), smooth(MAP.z1 + e0, MAP.z1 + e1, z));
    const ahead = at(n.s + (COR ? 150 : 400));
    return { k: Math.max(kRoute, kEdge), heading: Math.atan2(ahead.x - x, -(ahead.z - z)) };
  }
  const nearRoute = (x, z) => nearest(x, z).d < 3400;
  const inArea = (x, z) => !COR || nearest(x, z).d < COR - 60;      // inside a map's flying area

  return {
    NAME: meta.title || 'Oeschinensee to Frutigen', CREDIT: meta.credit, WATER_Y, WATERS, MAP, START, LAKE, GOAL, FALL: null,
    height, waterMask, valleyDir, headingOf, cx: () => 0,
    DRAFTS: (meta.drafts || []).map((d) => {
      const cum = [0];
      for (let i = 1; i < d.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(d.pts[i][0] - d.pts[i - 1][0], d.pts[i][1] - d.pts[i - 1][1]));
      return { name: d.name, pts: d.pts, cum, len: cum[cum.length - 1] };
    }),
    LANE_LINES, THERMALS, LONE_SPOTS, boundsPush, inArea, FREE: !!meta.free, CORRIDOR: COR, CLOUD_WALL: meta.wall || null, EDGE_FOG: !!meta.edgeFog, progress, ROUTE_LENGTH: LENGTH, nearRoute, ROUTE: R, LIVING: !meta.features || !!meta.features.living,
    LINE, WINDS: meta.winds || null, SIGHTS: meta.sights || null, RIVERS: meta.rivers || [], FEATURES: meta.features || null, ORIGIN: meta.origin || [2619500, 1159500], BASE: meta.base, AT: at, TREE_BLUE: meta.treeBlue, TREE_CONIFER: meta.treeConifer,
    CEIL: meta.ceil || meta.range + 1200, CORE: meta.core || null, OWN_LAND: meta.land || null, SUN: [0.35, 0.75, 0.56], ARRIVE_GATE: 0, FLOW: 'lake',
    PHOTO: {
      x0: X0, z0: Z0, w: meta.tilesX * 1000, h: meta.tilesZ * 1000, hq: HQ, overview: blobs && blobs.overview ? blobs.overview : DIR + (HQ ? 'hq/' : '') + meta.overview,
      groundA: blobs && blobs.groundA ? blobs.groundA : DIR + (HQ ? 'hq/' : '') + 'ground_a.webp', hiBase: DIR + 'tiles_hi/', prefetch: !!meta.prefetch, hedgesUrl: blobs && blobs.hedges ? blobs.hedges : DIR + 'hedges.bin', defencesUrl: DIR + 'defences.json', sceneUrl: DIR + 'scene.json', light: meta.photoLight || 1,
      hiUrl: blobs && blobs.hi ? (k) => blobs.hi[k] || null : null,
      packUrl: blobs && blobs.packs ? (i) => blobs.packs[i] : null,
      ultraBase: meta.ultra ? DIR + 'tiles_ultra/' : null,
      ultraUrl: blobs && blobs.ultra ? (k) => blobs.ultra[k] || null : null,
      tileUrl: (tx, tz) => { const k = `${meta.e0 + tx}-${meta.n1 - 1 - tz}`; return meta.tiles.includes(k) ? `${DIR}tiles/${k}.jpg` : null; },
    },
    CLOUD_ZONE: (r) => { const p = at(r() * LENGTH); const o = (r() - 0.5) * 1600; return [p.x - p.tz * o, p.z + p.tx * o]; },
  };
}
