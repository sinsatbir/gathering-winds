// World facade: picks the chapter (?chapter=crater or normandy; default = Oeschinensee from
// real swisstopo data) and exposes one interface used by flight, effects and rendering.
import { CHAPTER, DATA_CHAPTER } from './chapter.js';
export { CHAPTER };
if (globalThis.__gwProgress) globalThis.__gwProgress(0.3);
const W = await (await import('./world-real.js')).load(['crater', 'normandy', 'wonders', 'lapland', 'hongkong'].includes(CHAPTER) ? CHAPTER : 'kander', CHAPTER === 'school' ? { title: 'First Flight', goalName: 'Spiez Castle', route: [[1500, -10900], [2100, -10560], [2700, -10180], [3250, -9760], [3700, -9270], [3950, -8760], [3850, -8260], [3400, -7980], [2850, -8020], [2400, -8250], [2080, -7680], [1700, -7100], [1180, -6620], [560, -6380], [-120, -6470], [-680, -6900], [-980, -7500], [-980, -8150], [-740, -8780], [-430, -9400], [-220, -10050], [-250, -10700], [-377, -11300]], warm: [4100, 4700, 5500, 6300, 7100, 7900, 8700] } : null);

export const {
  NAME, CREDIT, WATER_Y, MAP, START, LAKE, FALL, height, waterMask, valleyDir, headingOf, cx,
  LANE_LINES, THERMALS, LONE_SPOTS, boundsPush, CEIL, SUN, PHOTO, ARRIVE_GATE, FLOW, CLOUD_ZONE,
  GOAL, progress, nearRoute, ROUTE_LENGTH,
} = W;
export const ROUTE = W.ROUTE || null;
export const RIVERS = W.RIVERS || [];      // river lines (Canyon of Wonders): { name, level, pts }
export const CORRIDOR = W.CORRIDOR || 0;
export const EDGE_FOG = !!W.EDGE_FOG;     // free-roam maps: haze thickens toward the map's edge
export const inArea = W.inArea || (() => true);
export const CLOUD_WALL = W.CLOUD_WALL || null;   // its outline, a little outside the edge: a bank of cloud stands there          // a map's flying area: this far either side of the route
export const LIVING = !!W.LIVING;
export const CHAPTER_FREE = !!W.FREE;     // free to roam: nothing nudges the flock back to the route
// which extra layers this map has (Kander: villages, boats, buildings, waterfalls, rivers, live photos)
export const FEATURES = W.FEATURES || { living: LIVING, boats: LIVING, buildings: LIVING, falls: LIVING, rivers: LIVING, live: LIVING, trees: LIVING };
// the map's grid origin in its own projection (x = E - ORIGIN[0], z = ORIGIN[1] - N) and its lowest point (m)
export const ORIGIN = W.ORIGIN || [2619500, 1159500];
// how blue a canopy may be and still count as trees (the US aerial photos are bluer than the Swiss ones)
export const TREE_BLUE = W.TREE_BLUE || 1.02;
export const TREE_CONIFER = !!W.TREE_CONIFER;     // Crater Lake: hemlock, fir and pine forest, no broadleaf trees
export const BASE = W.BASE !== undefined ? W.BASE : 440;
export const AT = W.AT || null, LINE = W.LINE || null, SIGHTS = W.SIGHTS || null, WINDS = W.WINDS || null;
// canyon drafts (city maps): 3D streams that carry the flock through a street canyon and lift it out
export const DRAFTS = W.DRAFTS || [];
export function draftAt(D, s) {
  const c = D.cum, p = D.pts; s = Math.max(0, Math.min(D.len, s));
  let lo = 0, hi = c.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
  const u = (s - c[lo]) / (c[hi] - c[lo] || 1), a = p[lo], b = p[hi];
  const l = c[hi] - c[lo] || 1;
  return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, y: a[2] + (b[2] - a[2]) * u,
    tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l, ty: (b[2] - a[2]) / l };
}          // point on the route at a distance (m) from its start

// lakes: each has an id (the value waterMask returns) and its own surface level
export const WATERS = W.WATERS || [{ id: 1, level: WATER_Y, lake: LAKE }];
export const waterLevelAt = (x, z) => { const id = waterMask(x, z); return id ? WATERS[id - 1].level : -Infinity; };
export const isWater = (x, z) => height(x, z) < waterLevelAt(x, z);
export const groundAt = (x, z) => Math.max(height(x, z), waterLevelAt(x, z));

// a city map: buildings are solid. The city sets buildingH (metres above the ground at x, z, 0 where
// there is no building) once its obstacle map has loaded; solidAt is the ground or the roof, whichever
// is higher, for whatever must not fly through buildings (the flock, the camera, aircraft).
export const OWN_LAND = W.OWN_LAND || [];      // and round them, where the city draws the land itself (city.js); only the sea bed is left to terrain.js
export const CORE = W.CORE || [];      // the photographed parts of a city, which bring their own ground: [x0, z0, x1, z1] each
export const CITY = !!(W.FEATURES && W.FEATURES.city);
let _bh = () => 0;
export function setBuildingHeight(fn) { _bh = fn; }
export const buildingH = (x, z) => _bh(x, z);
export const solidAt = (x, z) => groundAt(x, z) + _bh(x, z);
// bridges and flyovers: below a deck there is open air. underAt = the height (map metres) up to
// which it is open here, or -Infinity where the building/deck goes down to the ground
let _uh = () => 0;
export function setUnderHeight(fn) { _uh = fn; }
export const underAt = (x, z) => { const u = _uh(x, z); return u > 0 ? groundAt(x, z) + u : -Infinity; };
// what is solid at this height: under a deck (with a couple of metres to spare) only the water or
// the road below, else the top of whatever stands here
// sculpted rock (Canyon of Wonders): pushes a point out of pillars and arches
let _rc = null;
export function setRockCollide(fn) { _rc = fn; }
export const rockCollide = (p) => { if (_rc) _rc(p); };
export const ROCKS = !!(W.FEATURES && W.FEATURES.rocks);
// ships (Hong Kong): how high a ship stands at this place, and a push out of its hull
let _st = null, _sp = null;
export function setShips(top, push) { _st = top; _sp = push; }
export const shipPush = (p, r) => (_sp ? _sp(p, r) : false);
export const solidFor = (x, z, y) => { const g = groundAt(x, z), u = _uh(x, z); if (u > 0 && y < g + u - (CITY ? 1.2 : 2)) return g + (CITY ? 0 : 2); const h = g + _bh(x, z); return _st && g < 12.2 ? Math.max(h, _st(x, z)) : h; };      // (ships: only where there is water)

// thin things and things that stand in the air: lamp posts, trunks, the crowns of trees. Is there one within m of this point; and how high does it reach?
let _po = null, _pt = null;
export function setPosts(hit, top) { _po = hit; _pt = top || null; }
export const postAt = (x, z, y, m = 1) => (_po ? _po(x, z, y, m) : false);
export const postTop = (x, z, y) => (_pt ? _pt(x, z, y) : -Infinity);

// Local ground under a small footprint (no look-ahead: the flock may fly low between ridges).
export function flightFloor(x, z) {
  return Math.max(groundAt(x, z), groundAt(x + 22, z), groundAt(x - 22, z), groundAt(x, z + 22), groundAt(x, z - 22));
}

// ---- wind: gentle breeze + jet-stream lanes defined as polylines ------------------
function nearestOnLane(L, x, z) {
  let best = 1e18, tx = 0, tz = -1;
  const p = L.pts;
  for (let i = 0; i < p.length - 1; i++) {
    const ax = p[i][0], az = p[i][1], bx = p[i + 1][0], bz = p[i + 1][1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const qx = ax + dx * t - x, qz = az + dz * t - z;
    const d2 = qx * qx + qz * qz;
    if (d2 < best) { best = d2; const l = Math.sqrt(l2); tx = dx / l; tz = dz / l; }
  }
  return [best, tx, tz];
}
export function laneStrength(L, x, z) {
  const [d2] = nearestOnLane(L, x, z);
  return Math.exp(-d2 / (2 * L.w * L.w));
}
// Returns [wx, wz, laneFactor 0..1]
export function windAt(x, z) {
  const [vx, vz] = valleyDir(z, x);
  let wx = vx * 6, wz = vz * 6, lane = 0;
  for (const L of LANE_LINES) {
    const [d2, tx, tz] = nearestOnLane(L, x, z);
    const k = Math.exp(-d2 / (2 * L.w * L.w));
    if (k < 0.01) continue;
    wx += tx * L.s * k; wz += tz * L.s * k; lane = Math.max(lane, k);
  }
  return [wx, wz, lane];
}
// a point along a lane, for spawning wind streaks
export function lanePoint(L, t) {
  const p = L.pts, f = t * (p.length - 1), i = Math.min(p.length - 2, Math.floor(f)), u = f - i;
  return [p[i][0] + (p[i + 1][0] - p[i][0]) * u, p[i][1] + (p[i + 1][1] - p[i][1]) * u];
}

export function thermalLift(x, z) {
  let l = 0;
  for (const t of THERMALS) {
    const dx = x - t.x, dz = z - t.z;
    l = Math.max(l, Math.exp(-(dx * dx + dz * dz) / (2 * t.r * t.r)) * (t.top > 400 ? 1.4 : 1)); // tall columns lift harder
  }
  return l;
}
