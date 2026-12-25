// The Canyon of Wonders' own traffic, in place of aircraft: three kinds of spaceship, and two old flyers.
//   scouts        three fast craft that burst from behind, over your bird, and weave away ahead
//   cruiser       a long ship with a turning ring that drops out of a flash of light and crosses in front
//   ark           a ship over a kilometre long that sinks out of the clouds and passes above you
//   archaeopteryx a flock rising from below to fly beside yours
//   pterosaurs    toothed, crested pterodactyls, eleven times an eagle's wingspan, stooping past from above
// Each entrance is staged in a frame that travels with the flock, so it always happens where you can see
// it, and for a few seconds the camera drops low behind your bird to frame it (visitors.cine, used by
// main.js). Same interface as Aircraft. The designs are this game's own. One mesh per kind.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE_TEX as NOISE, ATMOS } from './glsl.js';
import { groundAt } from './world.js';
import { loadTex, stamped } from './teximg.js';
import { Beat, WING } from './wingbeat.js';
import { wing, glowTex, engineSound } from './aircraft.js';

const V3 = THREE.Vector3;
function rng(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------ building blocks
// every part carries a kind per vertex (what the shader paints) and texture coordinates in repeats of the
// surface picture: hulls and tubes are wrapped lengthwise, everything else is laid flat on each face.
// On ships x runs along the hull and lettering reads the right way up from either side; on the old
// flyers y runs from head to tail, the way feathers and fur lie.
let TILE = 1, BEAST = false;
const part = (g, kind, extra = [0, 0, 0], own = null) => {
  if (own && g.attributes.uv) { const u = g.attributes.uv, q = new Float32Array(u.count * 2); for (let i = 0; i < u.count; i++) { q[i * 2] = u.getX(i) * Math.max(1, Math.round(own[0] / TILE)); q[i * 2 + 1] = u.getY(i) * Math.max(1, Math.round(own[1] / TILE)); } g.setAttribute('aU', new THREE.BufferAttribute(q, 2)); }
  g = g.index ? g.toNonIndexed() : g; const P = g.attributes.position, n = P.count, k = new Float32Array(n * 4); let U = g.attributes.aU && g.attributes.aU.array;
  for (let i = 0; i < n; i++) { k[i * 4] = kind; k[i * 4 + 1] = extra[0]; k[i * 4 + 2] = extra[1]; k[i * 4 + 3] = extra[2]; }
  if (U && !BEAST && !own) for (let i = 0; i < n; i += 3) if (P.getX(i) + P.getX(i + 1) + P.getX(i + 2) < 0) for (let j = i * 2; j < i * 2 + 6; j++) U[j] = -U[j];
  if (!U) { U = new Float32Array(n * 2); const a = new V3(), b = new V3(), c = new V3(), w = new V3();
    for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); w.subVectors(b, a).cross(c.clone().sub(a)); const x = Math.abs(w.x), y = Math.abs(w.y), z = Math.abs(w.z);
      [a, b, c].forEach((q, j) => { let u, v; if (BEAST) { u = x > y ? q.y : q.x; v = z > Math.max(x, y) ? q.y : q.z; } else if (y >= x && y >= z) { u = -q.z; v = w.y > 0 ? q.x : -q.x; } else if (x >= z) { u = w.x > 0 ? -q.z : q.z; v = -q.y; } else { u = w.z > 0 ? q.x : -q.x; v = -q.y; } U[(i + j) * 2] = u / TILE; U[(i + j) * 2 + 1] = v / TILE; }); } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', P); o.setAttribute('normal', g.attributes.normal); o.setAttribute('aK', new THREE.BufferAttribute(k, 4)); o.setAttribute('aU', new THREE.BufferAttribute(U, 2)); return o;
};
const wrapUV = (g, rows, seg, round, along) => {      // round: share of the way round for each column; along: distance of each row; repeats are whole, so there is no seam
  const q = [], n = Math.max(1, Math.round(round[seg + 1] / TILE)); for (let r = 0; r < rows; r++) for (let k = 0; k <= seg; k++) { if (BEAST) q.push(round[k] * n, along[r] / TILE); else q.push(-along[r] / TILE, -round[k] * n); } g.setAttribute('aU', new THREE.Float32BufferAttribute(q, 2)); return g;
};
// a hull lofted through stations [z, half-width, half-height, y, squareness]; the nose is at -z
function hull(S, seg = 32, sub = 5) {
  const P = [], I = [], Z = []; let rows = 0, best = 0, round = null;
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < sub + (i === S.length - 2 ? 1 : 0); j++) {
    const t = j / sub, a = S[Math.max(0, i - 1)], b = S[i], c = S[i + 1], d = S[Math.min(S.length - 1, i + 2)], q = [0, 1, 2, 3, 4].map((k) => cr(a[k], b[k], c[k], d[k], t)), L = [0]; let px, py;
    for (let k = 0; k <= seg; k++) { const an = k / seg * Math.PI * 2, cs = Math.cos(an), sn = Math.sin(an), e = 2 / Math.max(1.6, q[4]), x = Math.sign(cs) * Math.pow(Math.abs(cs), e) * Math.max(1e-4, q[1]), y = Math.sign(sn) * Math.pow(Math.abs(sn), e) * Math.max(1e-4, q[2]); P.push(x, q[3] + y, q[0]); if (k) L.push(L[k - 1] + Math.hypot(x - px, y - py)); px = x; py = y; }
    if (L[seg] > best) { best = L[seg]; round = [...L.map((v) => v / L[seg]), L[seg]]; } Z.push(q[0]); rows++;
  }
  for (let r = 0; r < rows - 1; r++) for (let k = 0; k < seg; k++) { const a = r * (seg + 1) + k, b = a + seg + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal; for (let r = 0; r < rows; r++) { const a = r * (seg + 1), b = a + seg, v = new V3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  return wrapUV(g, rows, seg, round, Z);
}
const box = (w, h, d, x, y, z, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
const both = (f) => [f(1), f(-1)];
function tubeAlong(pts, rad, seg = 8) {
  const P = [], I = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], t = new V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new V3(0, 1, 0); if (Math.abs(t.y) > 0.9) u.set(1, 0, 0); u.cross(t).normalize(); const v = t.clone().cross(u), r = rad(i / (n - 1));
    for (let k = 0; k <= seg; k++) { const q = k / seg * 6.2832; P.push(pts[i][0] + (u.x * Math.cos(q) + v.x * Math.sin(q)) * r, pts[i][1] + (u.y * Math.cos(q) + v.y * Math.sin(q)) * r, pts[i][2] + (u.z * Math.cos(q) + v.z * Math.sin(q)) * r); }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = i * (seg + 1) + k, b = a + seg + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const al = [0]; for (let i = 1; i < n; i++) al.push(al[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2])); return wrapUV(g, n, seg, [...Array.from({ length: seg + 1 }, (_, k) => k / seg), 6.2832 * rad(0.3)], al);
}

// ------------------------------------------------------------------ the ships. kinds: 0 hull, 1 dark metal, 2 glass, 3 engine fire, 4 light strip, 5 pale accent hull
function engineBell(r, len, x, y, z) {               // opens to +z (astern), fire inside
  const bell = new THREE.LatheGeometry([[0.62, 0], [0.8, 0.12], [0.86, 0.4], [1, 0.8], [1.04, 1], [0.95, 1], [0.8, 0.62], [0.5, 0.42]].map(([a, b]) => new THREE.Vector2(a * r, b * len)), 24); bell.rotateX(Math.PI / 2); bell.translate(x, y, z);
  const fire = new THREE.CircleGeometry(r * 0.83, 24); fire.translate(x, y, z + len * 0.66);
  return [part(bell, 1, [0, 0, 0], [r * 6, len]), part(fire, 3)];
}
function scout() {
  TILE = 15; BEAST = false; const r = rng(17), p = [part(hull([[-13, 0.1, 0.1, 0, 2], [-10.5, 0.7, 0.5, 0.05, 2.2], [-6, 1.45, 1.0, 0.15, 2.6], [0, 1.9, 1.25, 0.2, 3], [6, 1.6, 1.05, 0.25, 3], [9.5, 1.1, 0.75, 0.3, 3], [10.2, 0.9, 0.55, 0.3, 3]], 44, 8), 0)];
  p.push(part(hull([[-8.4, 0.05, 0.05, 0.72, 2], [-6.8, 0.62, 0.5, 0.86, 2], [-4, 0.85, 0.72, 1.0, 2], [-1.4, 0.6, 0.5, 1.12, 2], [0.4, 0.1, 0.1, 1.2, 2]], 30, 8), 2));
  for (const [z, w, y] of [[-6.6, 0.72, 1.36], [-4.2, 0.95, 1.7], [-2.0, 0.78, 1.72]]) p.push(part(tubeAlong(Array.from({ length: 13 }, (_, i) => { const a = Math.PI * i / 12; return [Math.cos(a) * w, (y - 0.72) * Math.sin(a) + 0.74, z]; }), () => 0.045, 6), 1));   // canopy frames
  p.push(part(tubeAlong([[0, 0.42, -11.6], [0, 0.3, -13], [0, 0.26, -14.6]], (t) => 0.05 * (1 - 0.8 * t), 6), 1), part(box(0.16, 0.5, 9.2, 0, 1.34, 5.0), 6), part(box(0.5, 0.22, 3.4, 0, -1.12, -3.2), 1));
  for (const s of [1, -1]) {
    // swept main wings with a crank, drooping to blade tips; short canards; twin canted fins
    const w = wing(7.5, 7.2, 3.2, 4.2, 0.42); w.scale(s, 1, 1); w.rotateZ(s * -0.1); w.translate(s * 1.4, 0.1, -1.5);
    const t = wing(5.2, 3.2, 0.7, -3.4, 0.22); t.scale(s, 1, 1); t.rotateZ(s * -0.42); t.translate(s * 8.85, -0.66, 2.7);
    const c = wing(2.6, 2.0, 0.8, 1.3, 0.16); c.scale(s, 1, 1); c.rotateZ(s * 0.12); c.translate(s * 0.9, 0.15, -8.6);
    const f = wing(3.4, 3.0, 1.2, 2.4, 0.2); f.rotateZ(Math.PI / 2 - 0.42 * s); f.translate(s * 1.5, 0.9, 5.4);
    for (const g of [w, t, c, f]) { g.computeVertexNormals(); }
    p.push(part(w, 0), part(t, 6), part(c, 5), part(f, 6));
    const fl = wing(5.4, 1.5, 1.1, 0.35, 0.2); fl.scale(s, 1, 1); fl.computeVertexNormals(); fl.rotateZ(s * -0.1); fl.translate(s * 2.6, -0.1, 5.35); p.push(part(fl, 5));
    for (const [x, y, z, l] of [[8.2, -1.12, 3.4, 5.2], [5.6, -0.9, 2.6, 3.8]]) p.push(part(box(0.1, 0.42, 1.5, s * x, y + 0.3, z + 0.2), 1), part(hull([[z - l * 0.5, 0.04, 0.04, y, 2], [z - l * 0.36, 0.17, 0.17, y, 2], [z + l * 0.3, 0.19, 0.19, y, 2], [z + l * 0.5, 0.1, 0.1, y, 2]], 14, 4).translate(s * x, 0, 0), 1));
    p.push(part(hull([[-4.5, 0.55, 0.45, -0.1, 3.4], [-3, 0.95, 0.8, -0.1, 3], [2, 1.05, 0.95, -0.1, 2.4], [7, 0.95, 0.9, -0.1, 2]], 36, 7).translate(s * 3.6, 0, 1.2), 0));
    p.push(part(box(0.9, 0.62, 0.2, s * 3.6, -0.1, -3.35), 1), ...engineBell(0.95, 1.6, s * 3.6, -0.1, 7.9));
    p.push(part(box(0.09, 0.09, 6.2, s * 2.05, 0.5, 0.5), 4), part(box(0.14, 0.1, 2.0, s * 12.2, -1.95, 1.2, s * -0.1), 4));
    p.push(part(box(0.12, 0.12, 3.6, s * 2.6, -0.35, -8.2, s * 0.02), 1));
    greebles(p, r, 26, (q) => { const z = -1.6 + q() * 7.6; return [s * (3.6 + (q() - 0.5) * 1.1), 0.78 - Math.abs(z - 2.6) * 0.02, z, 1]; }, 0.2, 1); greebles(p, r, 22, (q) => [s * (0.7 + q() * 0.8), 1.12 - q() * 0.12, 1.2 + q() * 6.4, 1], 0.17, 0); greebles(p, r, 24, (q) => [s * q() * 1.3, -1.0, -2 + q() * 9, -1], 0.24, 1);
  }
  return mergeGeometries(p);
}
function greebles(p, r, n, at, sc, kind = 0) { for (let i = 0; i < n; i++) { const [x, y, z, up] = at(r), w = sc * (0.3 + r() * r() * 2.4), d = sc * (0.4 + r() * r() * 3.4), h = sc * (0.15 + r() * r() * 1.1); p.push(part(box(w, h, d, x, y + up * h * 0.3, z), r() < 0.22 ? 1 : kind)); } }
function cruiser() {
  TILE = 78; BEAST = false; const r = rng(71), p = [];
  // command hull forward, long spine, tank clusters, drive block aft
  p.push(part(hull([[-165, 2, 1.5, 0, 2], [-158, 11, 6, 0, 2.4], [-140, 20, 10, 1, 3], [-112, 23, 12, 1, 3.4], [-92, 15, 10, 0, 3.2], [-84, 7, 7, 0, 3]], 36), 0));
  p.push(part(hull([[-134, 6, 2, 11, 3], [-122, 10, 5, 13, 3.4], [-108, 9, 5, 14, 3.4], [-99, 4, 3, 13, 3]], 24), 5), part(box(15, 1.6, 0.8, 0, 14.6, -122.6), 2));
  p.push(part(hull([[-88, 5.5, 5.5, 0, 3], [-40, 5, 5, 0, 3], [40, 5, 5, 0, 3], [92, 7, 7, 0, 3]], 20, 3), 1));
  for (let z = -78; z < 84; z += 13) p.push(part(new THREE.TorusGeometry(7.4, 0.7, 10, 32).translate(0, 0, z), 0));
  for (const z of [22, 52]) for (let k = 0; k < 6; k++) { const a = k * 1.0472 + 0.5; const g = new THREE.CapsuleGeometry(5.6, 14, 10, 28); g.rotateX(Math.PI / 2); g.translate(Math.cos(a) * 13.4, Math.sin(a) * 13.4, z); p.push(part(g, k % 3 ? 0 : 5)); for (const q of [-5, 5]) { const b = new THREE.TorusGeometry(5.75, 0.3, 6, 28); b.translate(Math.cos(a) * 13.4, Math.sin(a) * 13.4, z + q); p.push(part(b, 1)); } }
  p.push(part(hull([[78, 9, 9, 0, 3], [92, 21, 15, 0, 3.6], [122, 25, 17, 0, 3.6], [146, 22, 15, 0, 3.4], [151, 18, 12, 0, 3]], 36), 0));
  for (const [x, y, q] of [[0, 0, 7.6], [15, 6, 4.8], [-15, 6, 4.8], [15, -6, 4.8], [-15, -6, 4.8]]) p.push(...engineBell(q, q * 1.9, x, y, 148));
  for (const s of [1, -1]) {                         // radiator vanes, edged with light
    const v = wing(46, 44, 26, 16, 1.0); v.scale(s, 1, 1); v.computeVertexNormals(); v.rotateZ(s * 0.32); v.translate(s * 20, 2, 96); p.push(part(v, 5)); p.push(part(box(0.5, 0.5, 26, s * 63.8, 16.6, 125), 4)); for (let q = 0; q < 9; q++) { const b = box(38, 0.5, 0.7, s * 21, 1.3 - q * 0.05, 17 + q * 3.0); b.rotateZ(s * 0.32); b.translate(s * 20, 2, 96); p.push(part(b, 1)); }
    p.push(part(box(0.35, 0.8, 58, s * 21.8, 1.2, -124), 4));
  }
  greebles(p, r, 130, (q) => { const z = -152 + q() * 58, u = q() < 0.5 ? 1 : -1; return [(q() - 0.5) * 26, 1 + u * (9.4 - Math.abs(z + 120) * 0.05), z, u]; }, 2.6);
  greebles(p, r, 110, (q) => { const u = q() < 0.5 ? 1 : -1; return [(q() - 0.5) * 34, u * 15.6, 94 + q() * 50, u]; }, 3);
  return mergeGeometries(p);
}
function cruiserRing() {                              // the turning ring: people live here, so it is all windows
  TILE = 78; BEAST = false; const p = [], R = 52, gr = rng(9);
  const g = new THREE.TorusGeometry(R, 6.4, 24, 160); const pa = g.attributes.position; for (let i = 0; i < pa.count; i++) pa.setZ(i, pa.getZ(i) * 1.7); g.computeVertexNormals(); p.push(part(g, 0, [0, 0, 0], [6.2832 * R, 54]));
  greebles(p, gr, 150, (q) => { const a = q() * 6.2832, d = R + (q() < 0.5 ? 6.3 : -6.3); return [Math.cos(a) * d, Math.sin(a) * d, (q() - 0.5) * 9, 1]; }, 1.1);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, s = new THREE.CylinderGeometry(2.1, 2.6, R - 8, 12); s.translate(0, (R - 8) / 2 + 6, 0); s.rotateZ(a); p.push(part(s, 1)); const e = box(9, 5, 17, 0, R + 5.5, 0); e.rotateZ(a); p.push(part(e, 5)); }
  for (const s of [1, -1]) p.push(part(new THREE.TorusGeometry(R + 0.5, 0.55, 6, 96).translate(0, 0, s * 10.6), 4));
  const hub = new THREE.CylinderGeometry(9.5, 9.5, 15, 28); hub.rotateX(Math.PI / 2); p.push(part(hub, 1, [0, 0, 0], [60, 15])); return mergeGeometries(p);
}
const ARK = 2.2;                                      // metres per unit: 2.8 km from bow to drives
function ark() {
  TILE = 300; BEAST = false; const r = rng(303), p = [];
  // a whale-backed hull over a keel split by a lit trench; terraces of city on its back; a crown of drives
  p.push(part(hull([[-640, 6, 4, 0, 2], [-610, 70, 24, 0, 2.3], [-520, 150, 52, 4, 2.5], [-340, 230, 78, 8, 2.7], [-60, 268, 90, 8, 2.9], [240, 250, 86, 6, 3], [480, 190, 68, 4, 3.2], [600, 150, 54, 2, 3.4], [622, 135, 46, 2, 3.4]], 112, 9), 0));
  for (const s of [1, -1]) {
    p.push(part(hull([[-470, 8, 6, -44, 3], [-420, 52, 20, -56, 3.4], [-100, 78, 30, -78, 3.6], [260, 74, 30, -76, 3.6], [470, 44, 20, -56, 3.4], [500, 10, 8, -46, 3]], 30, 5).translate(s * 104, 0, 0), 5));
    p.push(part(box(2.6, 2.6, 520, s * 262, 6, -20, 0), 4));
    const f = wing(190, 260, 120, 150, 10); f.scale(s, 1, 1); f.computeVertexNormals(); f.rotateZ(s * -0.16); f.translate(s * 236, -6, 190); p.push(part(f, 0)); p.push(part(box(2.4, 2.4, 118, s * 423, -36, 400), 4));
  }
  p.push(part(box(56, 10, 800, 0, -80, 40), 1));
  for (const [z0, z1, w, h, y] of [[-380, 420, 150, 30, 84], [-250, 330, 104, 34, 106], [-120, 240, 62, 40, 132], [0, 130, 30, 46, 164]]) p.push(part(hull([[z0, w * 0.1, h * 0.2, y - 14, 3], [z0 + 50, w * 0.8, h * 0.8, y - 6, 3.6], [(z0 + z1) / 2, w, h, y, 4], [z1 - 50, w * 0.85, h * 0.8, y - 6, 3.6], [z1, w * 0.2, h * 0.2, y - 14, 3]], 40, 5), 5));
  for (let i = 0; i < 60; i++) { const z = -230 + r() * 480, x = (r() - 0.5) * 120 * (1 - Math.abs(z) / 420), h = 18 + r() * r() * 90, w = 4 + r() * 9; p.push(part(box(w, h, w * (0.8 + r()), x, 122 + h / 2 - Math.abs(x) * 0.28, z), r() < 0.5 ? 5 : 0)); }
  greebles(p, r, 420, (q) => { const z = -470 + q() * 960, k = 1 - Math.pow(Math.abs(z) / 640, 2.4), x = (q() - 0.5) * 430 * k; return [x, 8 + 88 * k * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(x) / (268 * k + 1), 2.9))), z, 1]; }, 13);
  greebles(p, r, 380, (q) => { const z = -440 + q() * 900, s = q() < 0.5 ? 1 : -1, x = 104 * s + (q() - 0.5) * 96; return [x, -104 + Math.abs(z) * 0.05 + Math.pow(Math.abs(x - 104 * s) / 60, 3) * 14, z, -1]; }, 11);
  for (const [x, y, q] of [[0, 4, 36], [74, 6, 26], [-74, 6, 26], [124, 2, 14], [-124, 2, 14], [40, 34, 13], [-40, 34, 13], [40, -30, 13], [-40, -30, 13]]) p.push(...engineBell(q, q * 1.7, x, y, 606));
  // the hangar: a lit hall from one flank to the other (kind 7 walls and deck, 8 lamps; the hull is cut away in front of it)
  const X = 256, Y0 = -36, Y1 = 42, Z = 74, wall = (w, h, d, x, y, z, k = 7) => p.push(part(box(w, h, d, x, y, z), k));
  wall(X * 2, 3, Z * 2 + 6, 0, Y0 - 1.5, 0); wall(X * 2, 3, Z * 2 + 6, 0, Y1 + 1.5, 0); for (const s of [1, -1]) { wall(X * 2, Y1 - Y0, 3, 0, (Y0 + Y1) / 2, s * (Z + 1.5));
    for (let k = -5; k <= 5; k++) { wall(7, Y1 - Y0, 7, k * 48, (Y0 + Y1) / 2, s * (Z - 3.4)); wall(2.2, Y1 - Y0 - 14, 1, k * 48, (Y0 + Y1) / 2, s * (Z - 7.4), 8); wall(30, 9, 9, k * 48 + 24, Y0 + 4.5, s * (Z - 6)); if (k % 2) wall(15, 7, 10, k * 48 + 20, Y0 + 12.5, s * (Z - 7)); wall(26, 1.2, 1, k * 48 + 24, Y1 - 12, s * (Z - 0.6), 8); }
    wall(X * 2 - 8, 1, 2, 0, Y0 + 0.4, s * 36, 8); wall(X * 2 - 8, 2, 14, 0, Y0 + 34, s * (Z - 7)); for (const e of [1, -1]) { wall(8, Y1 - Y0 + 14, 9, e * (X - 1), (Y0 + Y1) / 2, s * (Z + 4)); wall(2, Y1 - Y0, 2.4, e * (X + 3.4), (Y0 + Y1) / 2, s * (Z + 1), 8); } }
  for (const e of [1, -1]) { wall(8, 9, Z * 2 + 16, e * (X - 1), Y1 + 5, 0); wall(8, 9, Z * 2 + 16, e * (X - 1), Y0 - 6, 0); wall(2, 2.4, Z * 2, e * (X + 3.4), Y1 + 1, 0, 8); wall(2, 2.4, Z * 2, e * (X + 3.4), Y0 - 1.6, 0, 8); }
  for (let k = -5; k <= 5; k++) { wall(6, 6, Z * 2, k * 48, Y1 - 3, 0); wall(3, 1, Z * 1.5, k * 48 + 24, Y1 - 0.4, 0, 8); } for (const [x, s] of [[-150, 1], [-52, -1], [60, 1], [165, -1]]) p.push(part(hull([[-15, 0.6, 0.5, 0, 2], [-9, 2.4, 1.6, 0.2, 2.4], [2, 4, 2.4, 0.5, 2.6], [12, 3, 2, 0.4, 3], [15, 1.4, 1.2, 0.2, 3]], 16, 3).translate(x, Y0 + 5, s * 50), 6), part(box(30, 0.9, 11, x, Y0 + 4.6, s * 52), 1));
  return mergeGeometries(p);
}

// ------------------------------------------------------------------ the old flyers. aK = kind, across (0..1 along a wing), chord, seed
// kinds: 0 fuzz / body plumage, 1 wing membrane, 2 horn (beak, claws), 3 crest, 4 feather, 5 eye, 6 flesh (mouth),
// 7 tooth. In kinds 2, 6 and 7 a second value of 2 marks the lower jaw, which opens when it roars
const stamp = (g, f) => { const P = g.attributes.position, K = g.attributes.aK; for (let i = 0; i < P.count; i++) { const e = f(P.getX(i), P.getY(i), P.getZ(i), i); if (e) K.setXYZ ? K.setXYZ(i, K.getX(i), e[0], e[1]) : 0; if (e) { K.setY(i, e[0]); K.setZ(i, e[1]); } } return g; };
const JAW = [2, 0, 0];
// teeth along both edges of a jaw. at(z) gives [half-width, y]; dir -1 hangs down, 1 stands up
function teeth(p, z0, z1, n, at, dir, len, r, flag) {
  for (const s of [1, -1]) for (let k = 0; k < n; k++) {
    const t = k / (n - 1), z = lerp(z0, z1, t) + (r() - 0.5) * 0.004, [w, y] = at(z), l = len * (0.55 + 0.75 * r()) * (1 - 0.35 * t) * (k % 3 === 1 ? 1.35 : 1), g = new THREE.ConeGeometry(l * 0.2, l, 6, 2), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const h = P.getY(i) / l + 0.5; P.setZ(i, P.getZ(i) + 0.32 * l * h * h); }                    // curved back, to hold what it catches
    if (dir < 0) g.rotateX(Math.PI); if (dir < 0) for (let i = 0; i < P.count; i++) P.setZ(i, -P.getZ(i)); g.rotateZ(dir * s * -0.24); g.translate(s * w, y + dir * l * 0.42, z); g.computeVertexNormals(); p.push(part(g, 7, flag));
  }
}
function pterosaur() {                                 // wingspan 2 (tip to tip), nose at -z
  TILE = 0.12; BEAST = true; const p = [], rt = rng(8);
  for (const s of [1, -1]) {
    const NS = 64, NC = 16, P = [], I = [], K = [], Q = [];
    const le = (u) => u < 0.4 ? lerp(-0.03, -0.17, sst(0, 0.4, u)) : -0.17 + 0.36 * Math.pow((u - 0.4) / 0.6, 1.5), te = (u) => lerp(0.4, 0.2, Math.pow(u, 0.7)) - 0.15 * Math.sin(Math.PI * Math.min(1, u * 1.02)) + 0.012 * Math.sin(u * 30);
    for (let i = 0; i <= NS; i++) for (let j = 0; j <= NC; j++) { const u = i / NS, c = j / NC, a = le(u), b = Math.max(a + 0.004, te(u)); P.push(s * (0.05 + 0.95 * u), 0.05 * Math.sin(Math.PI * Math.pow(c, 0.7)) * (1 - u * 0.6) + 0.012 * u, a + (b - a) * c); K.push(1, u, c, 0); Q.push(u, c); }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NC; j++) { const a = i * (NC + 1) + j, b = a + NC + 1; if (s > 0) I.push(a, a + 1, b, b, a + 1, b + 1); else I.push(a, b, a + 1, a + 1, b, b + 1); }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); g.setAttribute('aU', new THREE.Float32BufferAttribute(Q, 2)); g.setIndex(I); g.computeVertexNormals(); g = g.toNonIndexed(); p.push(g);
    const arm = []; for (let i = 0; i <= 44; i++) { const u = i / 44; arm.push([s * (0.05 + 0.95 * u), 0.004 + 0.012 * u, le(u) - 0.002]); }
    p.push(stamp(part(tubeAlong(arm, (t) => (t < 0.4 ? lerp(0.026, 0.015, t / 0.4) : lerp(0.014, 0.0025, (t - 0.4) / 0.6)) + 0.007 * Math.exp(-Math.pow((t - 0.4) * 28, 2)) + 0.005 * Math.exp(-Math.pow((t - 0.19) * 30, 2)), 14), 0), (x) => [(Math.abs(x) - 0.05) / 0.95, 0]));
    for (let k = 0; k < 3; k++) p.push(stamp(part(tubeAlong([[s * 0.43, 0.006, -0.17], [s * (0.44 + 0.008 * k), 0.0, -0.2 - 0.004 * k], [s * (0.436 + 0.012 * k), -0.016, -0.212]], (t) => 0.0075 * (1 - t * 0.9), 7), 2), () => [0.4, 0]));
    p.push(part(tubeAlong([[s * 0.035, -0.02, 0.16], [s * 0.06, -0.03, 0.27], [s * 0.062, -0.015, 0.37], [s * 0.06, -0.012, 0.42]], (t) => 0.021 * (1 - 0.72 * t), 12), 0));
    for (let k = 0; k < 3; k++) p.push(part(tubeAlong([[s * 0.06, -0.012, 0.415], [s * (0.052 + 0.009 * k), -0.018, 0.46]], (t) => 0.004 * (1 - 0.8 * t), 4), 2));
  }
  p.push(part(hull([[-0.15, 0.03, 0.035, 0.02, 2], [-0.08, 0.062, 0.062, 0, 2], [0.02, 0.07, 0.068, -0.012, 2], [0.12, 0.05, 0.048, -0.012, 2], [0.2, 0.024, 0.024, -0.006, 2], [0.24, 0.006, 0.006, 0, 2]], 32, 7), 0));
  p.push(part(tubeAlong([[0, 0.012, -0.12], [0, 0.03, -0.19], [0, 0.046, -0.25], [0, 0.05, -0.3]], (t) => lerp(0.038, 0.026, t), 18), 0));
  p.push(part(hull([[-0.255, 0.012, 0.016, 0.058, 2], [-0.29, 0.029, 0.036, 0.054, 2], [-0.335, 0.029, 0.031, 0.05, 2.2], [-0.37, 0.022, 0.019, 0.048, 2.2]], 26, 7), 0));
  // a long armed beak: ridged upper jaw, the lower one hinged, a red throat and tongue between them
  const up = (z) => { const t = (-0.35 - z) / 0.35; return [lerp(0.021, 0.0035, Math.pow(t, 0.8)), lerp(0.032, 0.008, t)]; }, lo = (z) => { const t = (-0.35 - z) / 0.33; return [lerp(0.018, 0.003, Math.pow(t, 0.8)), lerp(0.028, 0.006, t)]; };
  p.push(part(hull([[-0.345, 0.024, 0.02, 0.05, 2.4], [-0.42, 0.0185, 0.0145, 0.043, 2.4], [-0.52, 0.0125, 0.0095, 0.032, 2.3], [-0.62, 0.007, 0.0065, 0.021, 2.1], [-0.69, 0.0032, 0.0045, 0.012, 2], [-0.706, 0.0006, 0.001, 0.004, 2]], 22, 6), 2));
  p.push(part(hull([[-0.335, 0.021, 0.011, 0.02, 2.4], [-0.42, 0.016, 0.0095, 0.0145, 2.4], [-0.52, 0.0105, 0.007, 0.0085, 2.3], [-0.62, 0.0055, 0.005, 0.004, 2.1], [-0.675, 0.0012, 0.0015, 0.004, 2]], 20, 6), 2, JAW));
  p.push(part(hull([[-0.3, 0.012, 0.008, 0.036, 2], [-0.4, 0.0145, 0.004, 0.0315, 2], [-0.55, 0.008, 0.003, 0.0185, 2], [-0.66, 0.002, 0.001, 0.011, 2]], 12, 5), 6), part(hull([[-0.33, 0.014, 0.005, 0.0275, 2], [-0.42, 0.0095, 0.0048, 0.0245, 2], [-0.5, 0.0065, 0.004, 0.018, 2], [-0.555, 0.0012, 0.0012, 0.0145, 2]], 12, 5), 6, JAW));
  teeth(p, -0.385, -0.685, 15, (z) => { const [w, y] = up(z); return [w * 0.86, y]; }, -1, 0.017, rt, [0, 0, 0]); teeth(p, -0.395, -0.66, 14, (z) => { const [w, y] = lo(z); return [w * 0.82, y - 0.002]; }, 1, 0.015, rt, JAW);
  p.push(part(hull([[-0.5, 0.0015, 0.002, 0.042, 2], [-0.4, 0.0055, 0.013, 0.066, 2], [-0.31, 0.0085, 0.027, 0.09, 2], [-0.22, 0.007, 0.036, 0.125, 2], [-0.12, 0.0045, 0.024, 0.168, 2], [-0.02, 0.0012, 0.004, 0.205, 2]], 18, 7), 3));
  for (const s of [1, -1]) { p.push(part(new THREE.SphereGeometry(0.0085, 14, 10).translate(s * 0.0255, 0.0625, -0.325), 5), part(hull([[-0.365, 0.002, 0.002, 0.07, 2], [-0.335, 0.0075, 0.0065, 0.0745, 2], [-0.305, 0.0065, 0.006, 0.0765, 2], [-0.275, 0.0015, 0.002, 0.075, 2]], 12, 5).translate(s * 0.0235, 0, 0), 0)); }   // heavy brows
  for (let k = 0; k < 13; k++) { const t = k / 12, z = lerp(-0.23, 0.17, t), l = 0.03 * Math.sin(Math.PI * (0.18 + 0.75 * t)); const g = new THREE.ConeGeometry(0.006, l, 6); g.rotateX(0.75); g.translate(0, z < -0.1 ? lerp(0.066, 0.052, (z + 0.23) / 0.13) : lerp(0.055, 0.03, (z + 0.1) / 0.27), z); p.push(part(g, 2)); }   // a row of spines down the back
  return mergeGeometries(p);
}
// a vane: root point, direction (unit), length, width, slight droop; uv-like (across, along) kept for the shader
function feather(root, dir, up, len, w, u, seed, curve = 0) {
  const side = new V3().crossVectors(dir, up).normalize(), P = [], K = [], I = [], Q = [], N = 9;
  for (let i = 0; i <= N; i++) { const t = i / N, ww = w * Math.pow(Math.sin(Math.PI * Math.min(0.999, 0.1 + t * 0.86)), 0.55) * (t > 0.9 ? 0.72 : 1), c = root.clone().addScaledVector(dir, len * t).addScaledVector(side, curve * t * t * len).addScaledVector(up, -0.05 * len * t * t);
    for (const s of [-1, 0, 1]) { const q = c.clone().addScaledVector(side, s * ww * (s < 0 ? 0.62 : 1)).addScaledVector(up, s ? -0.1 * ww : 0); P.push(q.x, q.y, q.z); K.push(4, u, t, seed + (s + 1) * 0.5 * 0.9); Q.push(s * 0.5 + 0.5, 0.02 + t * 0.96); } }
  for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k, b = a + 3; I.push(a, b, a + 1, a + 1, b, b + 1); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); g.setAttribute('aU', new THREE.Float32BufferAttribute(Q, 2)); g.setIndex(I); g.computeVertexNormals(); return g.toNonIndexed();
}
function archaeopteryx() {                             // wingspan 2
  TILE = 0.17; BEAST = true; const p = [], r = rng(5), Y = new V3(0, 1, 0);
  for (const s of [1, -1]) {
    const le = (u) => u < 0.38 ? lerp(-0.02, -0.1, sst(0, 0.38, u)) : lerp(-0.1, 0.03, Math.pow((u - 0.38) / 0.3, 1.3));
    // twelve primaries fanning from the hand, fourteen secondaries along the arm, two rows of coverts above
    for (let k = 0; k < 12; k++) { const t = k / 11, u = lerp(0.4, 0.66, t), a = lerp(0.12, 1.24, Math.pow(t, 1.2)); p.push(feather(new V3(s * u, 0.004 + k * 0.0012, le(Math.min(0.66, u)) + 0.02), new V3(s * Math.sin(a), 0, Math.cos(a)).normalize(), Y, lerp(0.42, 0.5, Math.sin(Math.PI * (0.25 + t * 0.55))), 0.036, u, k, s * 0.06)); }
    for (let k = 0; k < 14; k++) { const t = k / 13, u = lerp(0.07, 0.4, t); p.push(feather(new V3(s * u, 0.002, le(u) + 0.03), new V3(s * lerp(-0.05, 0.13, t), 0, 1).normalize(), Y, lerp(0.3, 0.4, t), 0.034, u, 20 + k)); }
    for (let row = 0; row < 2; row++) for (let k = 0; k < 17; k++) { const t = k / 16, u = lerp(0.06, 0.62, t), a = t > 0.6 ? (t - 0.6) * 1.9 : 0; p.push(feather(new V3(s * u, 0.016 + row * 0.008, le(u) + 0.012), new V3(s * Math.sin(a), 0, Math.cos(a)), Y, row ? 0.1 : 0.19, 0.027, u, 40 + row * 20 + k)); }
    const arm = []; for (let i = 0; i <= 16; i++) { const u = i / 16 * 0.67; arm.push([s * Math.max(0.03, u), 0.008, le(u) + 0.004]); }
    p.push(stamp(part(tubeAlong(arm, (t) => lerp(0.028, 0.008, t), 14), 0), (x) => [Math.abs(x), 0]));
    for (let k = 0; k < 3; k++) p.push(stamp(part(tubeAlong([[s * (0.4 + k * 0.025), 0.008, -0.095], [s * (0.415 + k * 0.03), 0.0, -0.14], [s * (0.41 + k * 0.032), -0.018, -0.155]], (t) => 0.0095 * (1 - 0.9 * t), 8), 2), () => [0.4, 0]));
    // feathered thighs, scaled shins and the raised second toe
    p.push(part(hull([[0.1, 0.03, 0.04, -0.04, 2], [0.17, 0.03, 0.034, -0.055, 2], [0.25, 0.012, 0.014, -0.05, 2]], 10).translate(s * 0.045, 0, 0), 0), part(tubeAlong([[s * 0.045, -0.05, 0.24], [s * 0.045, -0.035, 0.34]], () => 0.0065, 6), 2));
    for (let k = 0; k < 3; k++) p.push(part(tubeAlong([[s * 0.045, -0.035, 0.335], [s * (0.033 + k * 0.012), -0.042, 0.375], [s * (0.033 + k * 0.012), -0.055, 0.388]], (t) => 0.0065 * (1 - 0.8 * t), 7), 2));
    p.push(part(new THREE.SphereGeometry(0.0092, 14, 10).translate(s * 0.0245, 0.067, -0.332), 5), part(hull([[-0.365, 0.002, 0.002, 0.073, 2], [-0.34, 0.0075, 0.006, 0.078, 2], [-0.31, 0.0065, 0.0055, 0.08, 2], [-0.285, 0.0015, 0.002, 0.079, 2]], 12, 5).translate(s * 0.0235, 0, 0), 0));
  }
  p.push(part(hull([[-0.2, 0.03, 0.034, 0.03, 2], [-0.12, 0.062, 0.066, 0.006, 2], [0, 0.074, 0.076, -0.008, 2], [0.12, 0.052, 0.054, -0.006, 2], [0.22, 0.022, 0.024, 0, 2], [0.32, 0.009, 0.009, 0, 2]], 34, 7), 0));
  p.push(part(tubeAlong([[0, 0.02, -0.16], [0, 0.042, -0.23], [0, 0.056, -0.29]], (t) => lerp(0.043, 0.03, t), 22), 0));
  p.push(part(hull([[-0.26, 0.022, 0.024, 0.06, 2], [-0.31, 0.032, 0.033, 0.06, 2], [-0.35, 0.026, 0.025, 0.0585, 2.1], [-0.385, 0.018, 0.0155, 0.0565, 2.2]], 28, 7), 0));
  // a snout full of teeth, not a beak
  p.push(part(hull([[-0.355, 0.0225, 0.0165, 0.0575, 2.4], [-0.41, 0.0155, 0.0125, 0.0545, 2.4], [-0.46, 0.0105, 0.0095, 0.0515, 2.3], [-0.495, 0.0045, 0.006, 0.049, 2], [-0.503, 0.001, 0.002, 0.047, 2]], 22, 6), 2), part(hull([[-0.335, 0.0205, 0.0095, 0.034, 2.4], [-0.41, 0.0135, 0.0075, 0.0335, 2.4], [-0.46, 0.009, 0.0058, 0.0335, 2.3], [-0.49, 0.002, 0.0025, 0.035, 2]], 20, 6), 2, JAW));
  p.push(part(hull([[-0.31, 0.014, 0.007, 0.045, 2], [-0.4, 0.0125, 0.0032, 0.0445, 2], [-0.485, 0.002, 0.001, 0.0445, 2]], 12, 5), 6), part(hull([[-0.33, 0.013, 0.0045, 0.042, 2], [-0.4, 0.0085, 0.004, 0.0405, 2], [-0.452, 0.0012, 0.0012, 0.0395, 2]], 12, 5), 6, JAW));
  teeth(p, -0.375, -0.488, 11, (z) => [lerp(0.018, 0.004, Math.pow((-0.37 - z) / 0.12, 1.3)), 0.0445], -1, 0.0115, r, [0, 0, 0]); teeth(p, -0.378, -0.478, 10, (z) => [lerp(0.0155, 0.004, Math.pow((-0.37 - z) / 0.11, 1.3)), 0.0395], 1, 0.0105, r, JAW);
  p.push(part(tubeAlong([[0, 0, 0.26], [0, -0.004, 0.5], [0, 0.0, 0.78]], (t) => lerp(0.013, 0.003, t), 12), 0));   // the long bony tail, a pair of feathers at every joint
  for (let k = 0; k < 17; k++) for (const s of [1, -1]) { const t = k / 16, a = lerp(0.95, 0.26, t); p.push(feather(new V3(s * 0.004, 0.001 + t * 0.002, lerp(0.27, 0.77, t)), new V3(s * Math.sin(a), 0, Math.cos(a)), Y, lerp(0.11, 0.2, Math.sin(Math.PI * (0.15 + 0.7 * t))), 0.022, 0, 90 + k)); }
  return mergeGeometries(p);
}

// ------------------------------------------------------------------ shaders
// the surface's own slopes come from a picture; the frame they lie in from how the picture runs over the surface
const FRAME = /* glsl */ `vec3 relief(vec3 n, vec2 s, float k){ vec3 px = dFdx(vW), py = dFdy(vW); vec2 tx = dFdx(vU), ty = dFdy(vU); vec3 a = cross(py, n), b = cross(n, px), T = a * tx.x + b * ty.x, B = a * tx.y + b * ty.y; float m = max(dot(T, T), dot(B, B)); if (m <= 0.0) return n; float d = dot(px, a); float g = d < 0.0 ? -1.0 : 1.0; T *= g / sqrt(max(dot(T, T), 1e-30)); B *= g / sqrt(max(dot(B, B), 1e-30)); return normalize(n - (T * s.x + B * s.y) * k); }
`;
function shipMaterial(U, tex, scale, defines = {}) {
  return new THREE.ShaderMaterial({ defines,
    uniforms: { ...U, tHull: { value: tex[0] }, tHullN: { value: tex[1] }, uFire: { value: 1 }, uDim: { value: 1 }, uTile: { value: 1 / scale } }, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute vec4 aK; attribute vec2 aU; varying vec3 vW; varying vec3 vN; varying vec3 vO; varying vec2 vU; varying float vK;
      void main(){ vO = position; vU = aU; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; vK = aK.x; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `${NOISE}
      ${ATMOS}
      uniform sampler2D tHull, tHullN; uniform float uFire, uDim, uTile; varying vec3 vW; varying vec3 vN; varying vec3 vO; varying vec2 vU; varying float vK;
      ${HAZE}
      ${FRAME}
      // what polished plate mirrors: sky, a band of cloud, the darker land below
      vec3 envAt(vec3 d, float rough){ float h = d.y; vec3 c = mix(uHaze * 1.15, uSkyColor * 1.05, smoothstep(0.0, 0.7, h)); float cl = smoothstep(0.45, 0.8, vnoise(d.xz / (abs(h) + 0.25) * 1.6 + 3.0)) * smoothstep(0.0, 0.25, h); c = mix(c, uHaze * 1.5 + uSunColor * 0.12, cl * 0.6 * (1.0 - rough)); return mix(c, uHaze * vec3(0.36, 0.33, 0.31), smoothstep(0.05 + rough * 0.3, -0.12 - rough * 0.3, h)); }
      void main(){
        #ifdef HANGAR
        if (vK < 6.5 && abs(vO.z) < 74.0 && vO.y > -36.0 && vO.y < 42.0 && (abs(vO.x) > 196.0 || abs(vO.z) > 60.0 && vO.y > -20.0)) discard;
        #endif
        vec3 n0 = normalize(vN); if (!gl_FrontFacing) n0 = -n0; vec3 v = normalize(cameraPosition - vW), n = n0, em = vec3(0.0), alb;
        vec3 t = texture2D(tHull, vU).rgb, s = texture2D(tHullN, vU).rgb; float mic = texture2D(tHull, vU * 6.3 + 0.37).r - 0.5, big = texture2D(tHull, vU * 0.31 + 0.13).r;
        float plate = t.r * (1.0 + 0.22 * mic) * (0.74 + 0.52 * big), metal = 0.62, rough = clamp(t.g * 0.82 + 0.16 * mic, 0.12, 0.9), ao = s.b;
        bool skin = vK < 1.5 || (vK > 4.5 && vK < 7.5);
        alb = vec3(0.30, 0.325, 0.37) * (0.12 + 1.5 * plate * plate + 0.35 * plate);
        if (vK > 7.5) { em = vec3(1.0, 0.86, 0.6) * 2.6; alb = vec3(0.1); }
        else if (vK > 6.5) { alb = vec3(0.34, 0.35, 0.37) * (0.12 + 1.5 * plate); metal = 0.35; }
        else if (vK > 5.5) { vec3 paint = vec3(0.5, 0.115, 0.035) * (0.25 + 1.25 * plate); alb = mix(paint, vec3(0.42) * plate, smoothstep(0.62, 0.76, t.r + 0.25 * mic)); metal = 0.22; rough = mix(rough, 0.42, 0.5); }      // enamel, worn to the metal
        else if (vK > 4.5) { alb = vec3(0.60, 0.57, 0.52) * (0.1 + 1.45 * plate); metal = 0.3; }
        else if (vK > 3.5) { em = vec3(0.35, 0.85, 1.0) * 2.4; alb = vec3(0.1); }
        else if (vK > 2.5) { float p = vnoise(vO.xy * uTile * 40.0 + uTime * 7.0); em = mix(vec3(0.25, 0.6, 1.0), vec3(0.9, 0.97, 1.0), 0.45 + 0.4 * p) * 5.0 * uFire; alb = vec3(0.0); }
        else if (vK > 1.5) { alb = vec3(0.012, 0.02, 0.028); rough = 0.05; metal = 0.0; ao = 1.0; }
        else if (vK > 0.5) { alb = vec3(0.17, 0.175, 0.185) * (0.12 + 1.5 * plate); metal = 0.85; }
        if (skin) { n = relief(n0, s.rg * 2.0 - 1.0, 0.85); float id = hash12(floor(vU * vec2(107.8, 41.0)));
          em += t.b * t.b * mix(vec3(1.0, 0.66, 0.32), vec3(0.62, 0.86, 1.0), step(0.78, id)) * (vK > 5.5 ? 0.0 : 2.1);
          #ifdef HANGAR
          if (vK > 6.5 || (abs(vO.x) < 240.0 && abs(vO.z) < 74.0 && vO.y > -37.0 && vO.y < 42.0)) { float bay = abs(fract(vO.x / 48.0 + 0.5) - 0.5) * 2.0, up = (vO.y + 36.0) / 78.0; em += alb * vec3(1.0, 0.86, 0.62) * (0.55 + 0.9 * bay * bay * smoothstep(40.0, 74.0, abs(vO.z)) + 0.8 * (1.0 - up) * smoothstep(20.0, 0.0, abs(abs(vO.z) - 36.0)) + 0.35 * up) * ao; }
          #endif
          }
        vec3 L = uSunDir, H = normalize(L + v); float nl = max(dot(n, L), 0.0), nv = max(dot(n, v), 0.02), nh = max(dot(n, H), 0.0), r4 = max(rough * rough * rough * rough, 0.0004), dd = nh * nh * (r4 - 1.0) + 1.0;
        vec3 f0 = mix(vec3(0.04), alb, metal), F = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0) * (1.0 - rough * 0.7) * (0.35 + 0.65 * smoothstep(-0.1, 0.35, dot(n0, v)));
        float spec = r4 / (3.1416 * dd * dd) / (4.0 * mix(nv, 1.0, rough) * mix(max(nl, 0.05), 1.0, rough));
        vec3 amb = mix(uHaze * vec3(0.4, 0.37, 0.35), uSkyColor * 1.25, 0.5 + 0.5 * n.y);
        vec3 c = alb * (1.0 - metal * 0.8) * (amb * ao + uSunColor * 0.95 * nl * (0.5 + 0.5 * ao)) + uSunColor * nl * F * min(spec, 14.0) * ao + envAt(reflect(-v, n), rough) * F * (1.25 - 0.5 * rough) * ao;
        gl_FragColor = vec4(airOnly(c * uDim + em, vW), 1.0);
      }`,
  });
}
function flyerMaterial(U, kind, tex) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, ...Object.fromEntries(Object.entries(tex).map(([k, value]) => [k, { value }])) }, side: THREE.DoubleSide, defines: kind === 'ptero' ? { PTERO: '' } : {},
    vertexShader: /* glsl */ `attribute vec4 aK; attribute vec2 aU; attribute vec4 aFlap; attribute float aJaw; uniform float uTime; varying vec3 vW; varying vec3 vN; varying vec4 vK; varying vec3 vO; varying vec2 vU; varying float vS;
      ${WING}
      void main(){
        vec3 p = position, n = normal; 
        #ifdef PTERO
        const vec2 HG = vec2(0.034, -0.34);
        #else
        const vec2 HG = vec2(0.045, -0.335);
        #endif
        if (p.z < -0.24) {                                                                        // the roar: the lower jaw drops, the skull tips back
          bool low = aK.y > 1.5 && (aK.x > 5.5 || (aK.x > 1.5 && aK.x < 2.5)); float th = low ? -aJaw * 0.78 : aJaw * 0.3 * smoothstep(-0.24, -0.33, p.z), cs = cos(th), sn = sin(th); vec2 d = p.yz - HG; float f = -d.y; p.y = HG.x + d.x * cs + f * sn; p.z = HG.y - (f * cs - d.x * sn); f = -n.z; n = vec3(n.x, n.y * cs + f * sn, -(f * cs - n.y * sn)); }
        wing(p, n, aK.x, aK, uTime + aFlap.w * 40.0);
        // the body rises and tips against the stroke; the neck takes it up so the head keeps still; the tail follows late
        float hd = smoothstep(-0.12, -0.3, p.z), tl = smoothstep(0.15, 0.8, p.z), pt = aC.w * (1.0 - hd); p.y += aB.w * (1.0 - 0.85 * hd) - p.z * pt; n = normalize(vec3(n.x, n.y + n.z * pt, n.z - n.y * pt));
        p.y -= tl * tl * (aFlap.x * 0.9); p.x += tl * tl * aFlap.y; if (p.z < -0.16) { float q = -0.16 - p.z; p.x += aFlap.z * q * smoothstep(0.0, 0.14, q); }
        vO = position; vK = aK; vU = aU; vS = aFlap.w; vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0); vW = wp.xyz; vN = mat3(modelMatrix) * mat3(instanceMatrix) * n; gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `${NOISE}
      ${ATMOS}
      varying vec3 vW; varying vec3 vN; varying vec4 vK; varying vec3 vO; varying vec2 vU; varying float vS;
      uniform sampler2D tSkin, tCoat, tWing, tWingN, tFeather;
      ${HAZE}
      ${FRAME}
      void main(){
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 v = normalize(cameraPosition - vW); float k = vK.x, thru = 0.0, gl = 0.1, ro = 24.0, ao = 1.0; vec3 a, em = vec3(0.0);
        vec2 dA = dFdx(vU), dB = dFdy(vU); vec3 sk = vec3(0.5), ct = vec3(0.5); vec2 slope = vec2(0.0); float str = 0.75, patchy = vnoise(vO.xz * 17.0 + vS * 9.0);
        #define PIC(T, S) textureGrad(T, vU * (S), dA * (S), dB * (S))
        bool skinny = k < 0.5 || (k > 1.5 && k < 3.5) || (k > 5.5);                              // (wing skin and feathers, most of the picture, never look the others up)
        if (skinny) sk = PIC(tSkin, vec2(1.0, 0.8)).rgb; if (k < 0.5) { ct = PIC(tCoat, vec2(1.0)).rgb; slope = ct.gb * 2.0 - 1.0; }
        #ifdef PTERO
        // coarse dark fur over the back and shoulders, thinning to scaly hide on face, throat and limbs
        if (k < 0.5) {
        float bareK = clamp(smoothstep(-0.2, -0.29, vO.z) + smoothstep(0.17, 0.3, vO.z) + smoothstep(0.09, 0.2, abs(vO.x)), 0.0, 1.0); bareK = smoothstep(0.25, 0.75, bareK + (ct.r - 0.5) * 0.9);
        vec3 fur = mix(vec3(0.028, 0.017, 0.012), vec3(0.30, 0.175, 0.09), ct.r * ct.r * 1.5) * (0.6 + 0.8 * patchy); fur = mix(fur, vec3(0.42, 0.33, 0.22) * (0.35 + 1.1 * ct.r), 0.65 * smoothstep(-0.005, -0.045, vO.y));
        vec3 hide = mix(vec3(0.035, 0.022, 0.018), vec3(0.27, 0.155, 0.095), sk.r * sk.r * 1.6) * (0.65 + 0.7 * patchy); hide = mix(hide, vec3(0.26, 0.035, 0.02) * (0.4 + sk.r), 0.75 * smoothstep(-0.24, -0.3, vO.z) * smoothstep(0.035, 0.075, vO.y + 0.02 * patchy)); hide = mix(hide, vec3(0.02, 0.014, 0.014), 0.8 * smoothstep(0.014, 0.004, abs(vO.y - 0.058) - 0.004) * smoothstep(-0.27, -0.31, vO.z));
        a = mix(fur, hide, bareK); slope = mix(slope, sk.gb * 2.0 - 1.0, bareK); str = mix(0.7, 0.95, bareK); gl = mix(0.05, 0.3, bareK); ro = mix(10.0, 26.0, bareK); ao = mix(0.45 + 0.75 * ct.r, 0.4 + 0.9 * sk.r, bareK);
        } else if (k < 1.5) {                                                                // membrane: the painted picture, lit through
          vec4 w = PIC(tWingN, vec2(1.0)); if (w.b < 0.13) discard;
          a = pow(PIC(tWing, vec2(1.0)).rgb, vec3(2.0)) * (0.8 + 0.4 * patchy); float grain = PIC(tSkin, vec2(9.0, 4.0)).r; a *= 0.78 + 0.44 * grain; slope = w.rg * 2.0 - 1.0; str = 0.55; thru = w.b; gl = 0.22; ro = 18.0; ao = 1.0;
        } else if (k > 2.5 && k < 3.5) { float st = vnoise(vec2(vO.z * 38.0 + 2.0 * vO.y * 40.0, vO.y * 9.0)); a = mix(vec3(0.42, 0.035, 0.012), vec3(0.75, 0.27, 0.03), smoothstep(0.07, 0.19, vO.y + 0.05 * patchy)); a = mix(a, vec3(0.022, 0.014, 0.016), smoothstep(0.46, 0.6, st) * 0.9); a *= 0.35 + 1.15 * sk.r; slope = sk.gb * 2.0 - 1.0; str = 0.9; gl = 0.4; ro = 30.0; thru = 0.12; }
        else if (k > 1.5 && k < 2.5) { float ridge = vnoise(vec2(vO.z * 26.0, atan(vO.y, vO.x) * 7.0)) * 0.5 + 0.5 * vnoise(vec2(vO.z * 9.0, vO.y * 700.0)); a = mix(vec3(0.30, 0.19, 0.10), vec3(0.028, 0.02, 0.018), smoothstep(-0.42, -0.66, vO.z + 0.09 * patchy)); if (vO.z > -0.3) a = vec3(0.045, 0.034, 0.028); a *= 0.45 + 0.95 * ridge; a *= 0.72 + 0.5 * sk.r; slope = (sk.gb * 2.0 - 1.0); str = 0.45; gl = 0.6; ro = 46.0; ao = 0.7 + 0.4 * sk.r; }
        #else
        float sheen = 0.0;
        if (k < 0.5) {
        float bareK = smoothstep(0.3, 0.7, smoothstep(-0.3, -0.36, vO.z) + (ct.r - 0.5) * 0.6), belly = smoothstep(-0.012, -0.05, vO.y) * smoothstep(0.24, 0.0, vO.z);
        vec3 dark = vec3(0.02, 0.022, 0.03), rust = vec3(0.24, 0.062, 0.018), coat = mix(dark, rust, smoothstep(-0.06, -0.22, vO.z + 0.05 * patchy)); coat = mix(coat, vec3(0.45, 0.35, 0.235), 0.75 * belly); coat = mix(coat, dark, 0.75 * smoothstep(0.4, 0.62, vnoise(vec2(vO.z * 44.0, vO.x * 9.0 + vS))) * smoothstep(-0.02, -0.2, vO.z)); coat *= 0.3 + 1.35 * ct.r;
        vec3 hide = mix(vec3(0.03, 0.022, 0.022), vec3(0.23, 0.13, 0.09), sk.r * sk.r * 1.5); hide = mix(hide, vec3(0.3, 0.03, 0.015) * (0.4 + sk.r), 0.8 * smoothstep(0.02, 0.008, length(vec2(vO.y - 0.067, (vO.z + 0.332) * 0.8)) - 0.006));
        a = mix(coat, hide, bareK); slope = mix(slope, sk.gb * 2.0 - 1.0, bareK); str = 0.85; gl = mix(0.22, 0.3, bareK); ro = mix(14.0, 26.0, bareK); ao = mix(0.5 + 0.7 * ct.r, 0.4 + 0.9 * sk.r, bareK);
        sheen = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.0); a += vec3(0.008, 0.045, 0.085) * sheen * (1.0 - bareK) * (1.0 - belly) * smoothstep(-0.2, 0.0, vO.z);
        } else if (k > 3.5 && k < 4.5) {                                                                // feathers: every barb drawn, frayed where the vane has come unzipped; pale inner vanes, black tips, barred tail
          float id = floor(vK.w), ac = fract(vK.w) / 0.9 * 2.0 - 1.0, t = vK.z; vec2 fu = vec2(mod(id, 2.0) < 0.5 ? vU.x : 1.0 - vU.x, vU.y * (0.86 + 0.14 * fract(id * 0.37))); vec3 fe = textureGrad(tFeather, fu, dA, dB).rgb; if (fe.b < 0.42) discard;
          float tip = smoothstep(0.6, 0.74, t + 0.05 * sin(id * 7.0) + 0.1 * (fe.r - 0.45)), bar = smoothstep(0.42, 0.6, vnoise(vec2(t * 8.0 + abs(ac) * -1.4, id * 3.1))); vec3 dark = vec3(0.02, 0.022, 0.03), ink = mix(vec3(0.017, 0.021, 0.034), vec3(0.03, 0.026, 0.028), fract(id * 0.61));
          if (id < 34.5) { vec3 pale = mix(vec3(0.44, 0.36, 0.26), vec3(0.12, 0.075, 0.05), bar * 0.75); a = mix(mix(pale, ink, smoothstep(-0.15, 0.3, ac)), ink, tip); } else if (id > 89.5) a = mix(mix(vec3(0.38, 0.26, 0.15), ink, 0.92 * bar), ink, tip);
          else a = mix(ink, vec3(0.2, 0.06, 0.022), 0.75 * smoothstep(0.6, 0.95, t + 0.12 * (fe.r - 0.45)));
          a *= 0.22 + 1.75 * fe.r; slope = vec2((fe.g * 2.0 - 1.0) * (mod(id, 2.0) < 0.5 ? 1.0 : -1.0), 0.0); str = 0.6; thru = 0.4; gl = 0.35; ro = 20.0; ao = 0.8 + 0.3 * smoothstep(0.0, 0.3, t);
          sheen = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 1.6); a += mix(vec3(0.008, 0.05, 0.095), vec3(0.032, 0.012, 0.07), smoothstep(0.35, 0.8, sheen)) * sheen * step(id, 89.0) * (0.5 + fe.r) * 0.85;
        } else if (k > 1.5 && k < 2.5) { a = vO.z < -0.3 ? mix(vec3(0.12, 0.075, 0.05), vec3(0.03, 0.022, 0.02), smoothstep(-0.4, -0.48, vO.z)) : vO.y < -0.02 ? vec3(0.34, 0.2, 0.07) : vec3(0.05, 0.038, 0.03); a *= 0.35 + 1.15 * sk.r; slope = sk.gb * 2.0 - 1.0; str = 0.7; gl = 0.5; ro = 40.0; ao = 0.6 + 0.5 * sk.r; }
        #endif
        if (k > 6.5) { a = mix(vec3(0.62, 0.53, 0.36), vec3(0.22, 0.13, 0.07), smoothstep(0.6, 0.2, sk.r)); str = 0.15; gl = 0.9; ro = 60.0; ao = 1.0; }                                     // stained ivory
        else if (k > 5.5) { a = mix(vec3(0.28, 0.022, 0.018), vec3(0.09, 0.006, 0.01), smoothstep(-0.42, -0.33, vO.z)); a *= 0.6 + 0.7 * sk.r; str = 0.5; gl = 1.1; ro = 34.0; ao = 0.8; }                                               // wet mouth
        else if (k > 4.5) {                                                                      // a slit pupil in amber
          #ifdef PTERO
          vec2 e = (vO.zy - vec2(-0.325, 0.0625)) / 0.0085;
          #else
          vec2 e = (vO.zy - vec2(-0.332, 0.067)) / 0.0092;
          #endif
          float d = length(e), slit = smoothstep(0.13, 0.2, abs(e.x) + 0.12 * e.y * e.y), iris = 0.6 + 0.4 * vnoise(vec2(atan(e.y, e.x) * 7.0, d * 3.0)); a = mix(vec3(0.95, 0.42, 0.03), vec3(0.55, 0.07, 0.01), smoothstep(0.2, 0.75, d)) * iris * slit; a *= smoothstep(0.92, 0.74, d); em = a * 0.55; str = 0.0; gl = 2.2; ro = 260.0; ao = 1.0;
        }
        n = relief(n, slope, str); ao = clamp(ao, 0.25, 1.1);
        float nl = max(dot(n, uSunDir), 0.0), back = max(dot(-n, uSunDir), 0.0), nv = max(dot(n, v), 0.0), glow = pow(max(dot(-v, uSunDir), 0.0), 3.0);
        vec3 c = a * (mix(uHaze * vec3(0.42, 0.39, 0.36), uSkyColor * 1.45, 0.5 + 0.5 * n.y) * ao + uSunColor * (0.95 * nl * ao + thru * (back + 0.6 * glow) * vec3(1.12, 0.7, 0.44))) + uSunColor * gl * ao * pow(max(dot(reflect(-uSunDir, n), v), 0.0), ro) + uSkyColor * a * pow(1.0 - nv, 3.0) * 1.4 + uSkyColor * (0.03 + 0.06 * gl) * pow(1.0 - nv, 4.0) * ao + em;
        gl_FragColor = vec4(airOnly(c, vW), 1.0);
      }`,
  });
}

// ------------------------------------------------------------------ the entrances
// keys: [seconds, right, up, ahead] of the flock, in metres. size: drawn length or wingspan
export const VISITORS = {
  scouts: { name: 'Scout ships', n: 3, life: 17, cine: 6.2, sound: 'fighter', loud: 0.42, w: 1, key: [[0, -34, 120, -560], [1.6, -14, 46, -70], [2.6, 0, 26, 120], [4.4, 46, 14, 300], [6.6, 130, 44, 430], [9, 10, 70, 380], [11.5, -150, 96, 560], [14, -120, 240, 1500], [17, 260, 900, 5200]] },
  cruiser: { name: 'Cruiser', n: 1, life: 26, cine: 8, sound: 'jet', loud: 0.3, w: 0.8, warp: 1.1, key: [[0, -2600, 700, 5200], [1.1, -470, 250, 1180], [3, -420, 215, 1040], [9, -170, 170, 860], [16, 210, 190, 900], [21, 520, 300, 1300], [23.6, 700, 420, 1900], [26, 2600, 1500, 7600]] },
  ark: { name: 'The Ark', n: 1, life: 44, cine: 9, sound: 'jet', loud: 0.5, w: 0.5, key: [[0, 60, 2300, 6400], [4, 50, 1350, 4700], [10, 30, 960, 3100], [20, 0, 800, 1100], [27, 0, 770, -300], [35, -40, 1050, -2300], [44, -160, 2700, -5400]] },
  archaeopteryx: { name: 'Archaeopteryx', n: 5, life: 34, cine: 8, voice: ['archaeo1', 'archaeo2', 'archaeo3'], first: 1.5, beast: 1, w: 0.4, key: [[0, -290, -110, 380], [2.2, -160, -30, 225], [4.4, -86, 12, 150], [9, -92, 24, 138], [15, 88, 42, 185], [21, 136, 62, 240], [27, 320, 130, 430], [34, 960, 330, 1350]] },
  pterosaurs: { name: 'Pterodactyls', n: 3, life: 36, cine: 9.5, voice: ['ptero1', 'ptero2', 'ptero3'], first: 0.9, beast: 1, w: 0.4, key: [[0, 230, 430, -560], [1.9, 74, 170, -110], [3.1, 16, 78, 150], [6.6, -72, 34, 320], [11, -70, 26, 260], [16, 20, 20, 190], [21, 60, 26, 210], [25, 200, 100, 480], [30, 190, 330, 1200], [36, -620, 800, 3200]] },
};
VISITORS.hangar = { name: 'The Ark opens its hangar: fly through', n: 1, life: 125, cine: 9, sound: 'jet', loud: 0.42, w: 0.7, key: VISITORS.ark.key };
export const SUMMON = ['scouts', 'cruiser', 'ark', 'archaeopteryx', 'pterosaurs', 'hangar'];

const HAZE = 'vec3 airOnly(vec3 c, vec3 w){ float d = length(w - cameraPosition), f = 1.0 - exp(-pow(d * uFogDensity * 0.75, 1.35)); return mix(c, uHaze, min(f, 0.82)); }\n';   // distance haze, without the map edge\'s cloud bank
const _p = new V3(), _q = new V3(), _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _qt = new THREE.Quaternion(), _s = new V3();
export class Visitors {
  constructor(scene, uniforms, base, seed, pushOut) {
    this.fresh = new Set();                                // pictures that have arrived but are not on the graphics chip yet (main.js sends them over one at a time)
    this.scene = scene; this.u = uniforms; this.base = base; this.rng = rng(seed); this.enabled = true; this.cur = null; this.wait = 55 + this.rng() * 30; this.made = {}; this.cine = 0; this.shake = 0; this.pushOut = pushOut; this.focus = new V3(); this.last = '';
  }
  _tex(n, neutral, wrap = true) { return loadTex(stamped(`${this.base}textures/${n}.jpg`), { neutral, flipY: false, wrap, aniso: 4, onLoad: (t) => { this.fresh.add(t); } }); }
  // a recorded voice, shaped by where it comes from: distance dulls it, the side it is on places it
  _voice(ctx, name) {
    const V = this.voices || (this.voices = {}); if (V[name]) return V[name].length ? V[name] : null; V[name] = []; const u = new URL(`${this.base}sounds/${name}.mp3`, document.baseURI);
    fetch(u).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(name)))).then((b) => ctx.decodeAudioData(b)).then((b) => { V[name] = b; }).catch(() => { setTimeout(() => { delete V[name]; }, 8000); }); return null;
  }
  _say(audio, cam, name, at, vol, rate, ref) {
    const ctx = audio && audio.ctx; if (!ctx || audio.muted) return false; const b = this._voice(ctx, name); if (!b) return false;
    const d = at.distanceTo(cam.position), t = ctx.currentTime + 0.01, src = ctx.createBufferSource(), g = ctx.createGain(), lp = ctx.createBiquadFilter(); src.buffer = b; src.playbackRate.value = rate;
    g.gain.value = vol * Math.pow(Math.min(1, ref / Math.max(ref * 0.4, d)), 1.1); lp.type = 'lowpass'; lp.frequency.value = Math.max(700, 15000 * Math.exp(-d / 700)); src.connect(lp); lp.connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); _q.copy(at).applyMatrix4(cam.matrixWorldInverse); p.pan.value = Math.max(-0.85, Math.min(0.85, _q.x / Math.max(30, _q.length()) * 1.1)); g.connect(p).connect(audio.fx); } else g.connect(audio.fx);
    src.start(t); return true;
  }
  _make(type) {
    if (type === 'hangar') type = 'ark';
    if (this.made[type]) return this.made[type];
    const g = new THREE.Group(), u = this.u; let o = { g, craft: [], glows: [] };
    if (type === 'archaeopteryx' || type === 'pterosaurs') {
      const N = VISITORS[type].n, geo = type === 'pterosaurs' ? pterosaur() : archaeopteryx(), m = new THREE.InstancedMesh(geo, flyerMaterial(u, type === 'pterosaurs' ? 'ptero' : 'arch', type === 'pterosaurs' ? { tSkin: this._tex('skin', [110, 128, 128]), tCoat: this._tex('fur', [100, 128, 128]), tWing: this._tex('wing', [120, 72, 46], false), tWingN: this._tex('wingn', [128, 128, 170], false) } : { tSkin: this._tex('skin', [110, 128, 128]), tCoat: this._tex('plume', [110, 128, 128]), tFeather: this._tex('feather', [112, 128, 255], false) }), N);
      o.flap = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); geo.setAttribute('aFlap', o.flap); m.frustumCulled = false; g.add(m); o.inst = m; o.size = type === 'pterosaurs' ? 96 : 42;      // half the wingspan: an eagle is drawn 17.6 m across, these 84 and 192 m
      o.jaw = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); geo.setAttribute('aJaw', o.jaw); o.wing = ['aA', 'aB', 'aC'].map((k) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); geo.setAttribute(k, q); return q; });
    } else {
      if (!this.hull) this.hull = [this._tex('hull', [128, 120, 8]), this._tex('hulln', [128, 128, 230])];
      const D = { scouts: [scout, 17, 2.1, [[3.6, -0.1, 9.8, 7], [-3.6, -0.1, 9.8, 7]]], cruiser: [cruiser, 78, 1.25, [[0, 0, 163, 46], [15, 6, 157, 26], [-15, 6, 157, 26], [15, -6, 157, 26], [-15, -6, 157, 26]]], ark: [ark, 180, ARK, [[0, 4, 650, 210], [74, 6, 640, 150], [-74, 6, 640, 150], [124, 2, 630, 80], [-124, 2, 630, 80]]] }[type];
      const geo = D[0](), mat = shipMaterial(u, this.hull, D[1], type === 'ark' ? { HANGAR: '' } : {}); o.mat = mat;
      for (let i = 0; i < VISITORS[type].n; i++) {
        const c = new THREE.Group(), m = new THREE.Mesh(geo, mat); m.frustumCulled = false; c.add(m); c.scale.setScalar(D[2]);
        if (type === 'cruiser') { const r = new THREE.Mesh(cruiserRing(), mat); r.position.z = -28; r.frustumCulled = false; c.add(r); o.ring = r; }
        for (const [x, y, z, s] of D[3]) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x6fb4ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); sp.position.set(x, y, z); sp.scale.setScalar(s); sp.userData.s = s; c.add(sp); o.glows.push(sp); }
        g.add(c); o.craft.push(c);
      }
      // the flash of an arrival out of nowhere, and its streak
      o.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xbfe2ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); o.streak = o.flash.clone(); o.streak.material = o.flash.material.clone(); g.add(o.flash, o.streak);
    }
    return (this.made[type] = o);
  }
  // another flock of the same flyers, moved by somebody else (marvels.js): shapes and pictures are shared
  flyerSet(type, n) {
    const B = this._make(type), src = B.inst.geometry, g = new THREE.BufferGeometry(); for (const k of Object.keys(src.attributes)) if (!src.attributes[k].isInstancedBufferAttribute) g.setAttribute(k, src.attributes[k]);
    const at = (k, s) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); g.setAttribute(k, q); return q; }, o = { type, size: B.size, flap: at('aFlap', 4), jaw: at('aJaw', 1), wing: ['aA', 'aB', 'aC'].map((k) => at(k, 4)) }; o.inst = new THREE.InstancedMesh(g, B.inst.material, n); o.inst.frustumCulled = false;
    o.st = Array.from({ length: n }, () => ({ p: null, v: new V3(), yaw: 0, pitch: 0, bank: 0, ph: this.rng() * 6.28, beat: new Beat(type === 'pterosaurs' ? 'ptero' : 'arch', this.rng), tail: 0, tailX: 0, look: 0, roar: 99, len: 1, jaw: 0, turn: 0, r: [this.rng(), this.rng(), this.rng()] })); return o;
  }
  flyerPose(o, i, dt, t, s) {
    const big = o.type === 'pterosaurs', B = s.beat; B.update(dt, s.sit ? 0 : s.v.y / (big ? 2.2 : 1.4), s.turn * 0.9, s.roar < s.len * 0.8); B.pose(); B.a[2] = Math.max(-0.42, Math.min(0.42, B.a[2])); B.b[2] = Math.max(-0.8, Math.min(0.8, B.b[2])); if (s.sit) { B.a[0] = -0.12; B.a[1] = -0.1; B.a[2] = -0.16; B.a[3] = 1.08; B.b[0] = 0.02; B.b[1] = -0.05; B.b[2] = 0; B.b[3] = 0; B.c.fill(0); }
    o.wing[0].array.set(B.a, i * 4); o.wing[1].array.set(B.b, i * 4); o.wing[2].array.set(B.c, i * 4); s.tail += (B.heave - s.tail) * Math.min(1, dt * 3); s.roar += dt; const q = s.roar, j = q < s.len ? sst(0, 0.16, q) * (1 - sst(s.len * 0.62, s.len, q)) * (0.86 + 0.14 * Math.sin(q * 37 + s.ph)) : 0.05 + 0.04 * Math.sin(t * 0.8 + s.r[0] * 9); s.jaw += (j - s.jaw) * Math.min(1, dt * 16); o.jaw.setX(i, s.jaw);
    _e.set(s.pitch, -s.yaw, s.bank); _qt.setFromEuler(_e); _m.compose(s.p, _qt, _s.setScalar(o.size * (0.88 + 0.24 * s.r[1]))); o.inst.setMatrixAt(i, _m); s.look += ((Math.sin(t * 0.37 + s.r[0] * 9) > 0.6 ? 0.3 * (s.r[2] > 0.5 ? 1 : -1) : 0) - s.look) * Math.min(1, dt * 2.2); o.flap.setXYZW(i, s.tail, 0, s.look, s.r[2]);
  }
  flyerDone(o) { o.inst.instanceMatrix.needsUpdate = o.flap.needsUpdate = o.jaw.needsUpdate = true; for (const w of o.wing) w.needsUpdate = true; }
  // draw it once, too small to see, so its shader and shapes are on the graphics chip before it is summoned
  warm(type, camera) {
    const o = this._make(type); if (this.cur) return; o.g.position.copy(camera.position).add(camera.getWorldDirection(new V3()).multiplyScalar(40)); o.g.scale.setScalar(1e-5); this.scene.add(o.g);
    setTimeout(() => { if (!this.cur || this.cur.o !== o) this.scene.remove(o.g); }, 260); o.warm = true;
  }
  prepare() { for (const t of SUMMON) this._make(t); }
  prepareVoices(ctx) { if (ctx && !this.voiced) { this.voiced = true; for (const t of SUMMON) for (const v of VISITORS[t].voice || []) this._voice(ctx, v); this._voice(ctx, 'wingbeat'); } }
  summon(type) { if (!VISITORS[type]) return false; if (this.cur) this._end(); this.want = type; this.wait = 0; return true; }
  _launch(A) {
    let type = this.want;
    if (!type) { const L = SUMMON.filter((t) => t !== this.last && !(VISITORS[t].beast && this.quiet > 0));  /* the old flyers: a rare sight, minutes apart */ let s = L.reduce((q, t) => q + VISITORS[t].w, 0) * this.rng(); type = L[0]; for (const t of L) { s -= VISITORS[t].w; if (s <= 0) { type = t; break; } } }
    if (VISITORS[type].beast) this.quiet = 420;
    const T = VISITORS[type], o = this._make(type); o.g.position.set(0, 0, 0); o.g.scale.setScalar(1); this.scene.add(o.g); this.last = type;
    this.cur = { type, T, o, t: 0, yaw: A.heading, base: A.pos.clone(), mir: this.rng() < 0.5 ? -1 : 1, st: Array.from({ length: T.n }, (_, i) => ({ p: null, v: new V3(), yaw: 0, pitch: 0, bank: 0, ph: this.rng() * 6.28, beat: o.inst ? new Beat(type === 'pterosaurs' ? 'ptero' : 'arch', this.rng) : null, tail: 0, tailX: 0, look: 0, roar: 9, len: 3, jaw: 0, fl: null, r: [this.rng(), this.rng(), this.rng()], amp: 1 })), summoned: !!this.want, snd: null };
    this.onArrive && this.onArrive(T.name, !!this.want); this.want = null; return this.cur;
  }
  _path(K, t, out) { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[Math.max(0, i - 1)], b = K[i], c = K[i + 1], d = K[Math.min(K.length - 1, i + 2)], h = c[0] - b[0], u = Math.max(0, Math.min(1, (t - b[0]) / h));
    const q = [1, 2, 3].map((k) => { const m0 = (c[k] - a[k]) / Math.max(0.01, c[0] - a[0]) * h, m1 = (d[k] - b[k]) / Math.max(0.01, d[0] - b[0]) * h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * c[k] + (u3 - u2) * m1; }); return out.set(q[0], q[1], q[2]); }
  update(dt, t, A, cam, audio) {
    if (!this.enabled || this.hold) { if (this.cur) this._end(); return; }
    if (audio) this.prepareVoices(audio.ctx);
    this.quiet = (this.quiet ?? 150) - dt;
    if (!this.cur) { this.wait -= dt; this.cine = Math.max(0, this.cine - dt); this.shake = 0; if (this.wait > 0) return; this._launch(A); this.wait = 130 + this.rng() * 100; }
    const c = this.cur, T = c.T, o = c.o, K = T.key; c.t += dt; if (c.t > T.life) { this._end(); return; }
    // the travelling frame: with the flock, turning after it unhurriedly (the slower the bigger they are)
    let d = A.heading - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += d * (1 - Math.exp(-dt * (c.type === 'ark' ? 0.06 : c.type === 'cruiser' ? 0.25 : c.type === 'pterosaurs' ? 0.4 : 0.9))); c.base.y += (A.pos.y - c.base.y) * (1 - Math.exp(-dt * 1.5));
    if (c.type === 'hangar') { this._hangar(dt, t, A, cam, audio); return; }
    const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = Math.sin(c.yaw), big = c.type === 'ark' ? 1 : c.type === 'cruiser' ? 0.4 : 0;
    for (let i = 0; i < T.n; i++) {
      const s = c.st[i], flyer = !!o.inst, lag = flyer ? i * 0.35 : i * 0.22; this._path(K, Math.max(0, c.t - lag), _p); _p.x *= c.mir; if (c.type === 'pterosaurs' && c.t > 8) { if (i === 0) c.off = Math.max(-260, Math.min(260, (c.off || 0) * (1 - dt * 0.1) - A.vel.dot(_s.set(rx, 0, rz)) * dt)); _p.x += c.off || 0; }
      if (T.n > 1) { // formation: each keeps its own station, breathing a little
        const side = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2), q = flyer ? (c.type === 'pterosaurs' ? 205 : 76) : 58;
        _p.x += side * q * (0.8 + 0.4 * s.r[0]) + Math.sin(t * 0.5 + s.ph) * q * 0.14; _p.z -= Math.abs(side) * q * (flyer ? 0.7 * s.r[1] + 0.35 : 0.9); _p.y += (s.r[2] - 0.5) * q * 0.7 + Math.sin(t * 0.7 + s.ph * 2) * q * 0.08; }
      _q.set(A.pos.x + rx * _p.x + fx * _p.z, c.base.y + _p.y, A.pos.z + rz * _p.x + fz * _p.z);
      let floor = groundAt(_q.x, _q.z) + (flyer ? o.size * 0.42 : 34);
      if (flyer) {                                         // wings this wide have to clear the canyon's sides as well
        const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), w = o.size; for (const [a, b] of [[0.75, 0], [-0.75, 0], [0.35, -0.8], [-0.35, -0.8]]) floor = Math.max(floor, groundAt(_q.x + (cy * a - sy * b) * w, _q.z + (sy * a + cy * b) * w) + w * 0.16); s.fl = s.fl === null ? floor : s.fl + (floor - s.fl) * Math.min(1, dt * (floor > s.fl ? 2.6 : 0.8)); floor = Math.max(s.fl, groundAt(_q.x, _q.z) + w * 0.3);
      } if (big) for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) floor = Math.max(floor, groundAt(_q.x + a * 300 * big, _q.z + b * 300 * big) + (big > 0.9 ? 330 : 130));
      if (_q.y < floor) _q.y = floor; if (!big && this.pushOut) this.pushOut(_q, flyer ? o.size * 0.45 : 26);
      if (!big) { const R = flyer ? o.size * 0.6 + 26 : 62, dx = _q.x - A.pos.x, dy = _q.y - A.pos.y, dz = _q.z - A.pos.z, d = Math.hypot(dx, dy, dz) || 1; if (d < R) { const u = (R - d), ny = Math.max(0.45, dy / d); _q.x += dx / d * u; _q.z += dz / d * u; _q.y += ny * u * 1.3; } }      if (flyer) { const R = o.size * 1.05 + 20, dx = _q.x - cam.position.x, dy = _q.y - cam.position.y, dz = _q.z - cam.position.z, d = Math.hypot(dx, dy, dz) || 1; if (d < R) { _q.x += dx / d * (R - d); _q.z += dz / d * (R - d); _q.y += (R - d) * 0.6; } }      // they give way to the flock, and never sweep through the lens
      if (!s.p) { s.p = _q.clone(); s.yaw = c.yaw; }
      const kk = Math.min(1, dt * (flyer ? 6 : big ? 30 : 12)); _s.copy(s.p); s.p.lerp(_q, kk); _s.subVectors(s.p, _s).divideScalar(Math.max(dt, 1e-3)); s.v.lerp(_s, Math.min(1, dt * 5));
      // it points where it goes; turning banks it
      const sp = Math.hypot(s.v.x, s.v.z); let ty = Math.atan2(s.v.x, -s.v.z); if (sp < 4) ty = s.yaw; if (c.type === 'cruiser') ty = c.yaw + c.mir * (0.95 - 0.35 * sst(9, 20, c.t)); if (c.type === 'ark') ty = c.yaw + Math.PI;
      let dy = Math.atan2(Math.sin(ty - s.yaw), Math.cos(ty - s.yaw)); const rate = big ? 0.8 : flyer ? 3 : 4, step = dy * Math.min(1, dt * rate); s.yaw += step;
      const pt = big ? 0 : Math.atan2(s.v.y, Math.max(12, sp)) * (flyer ? 0.7 : 0.85); s.pitch += (Math.max(-0.9, Math.min(0.9, pt)) - s.pitch) * Math.min(1, dt * 3.5); s.bank += (Math.max(-1.1, Math.min(1.1, -step / Math.max(dt, 1e-3) * (flyer ? 0.55 : 0.8))) - s.bank) * Math.min(1, dt * 3);
      if (flyer) {
        const big2 = c.type === 'pterosaurs', B = s.beat, began = B.update(dt, s.v.y / (big2 ? 2.2 : 1.4), step / Math.max(dt, 1e-3) * 1.1, s.roar < s.len * 0.8); B.pose();
        o.wing[0].array.set(B.a, i * 4); o.wing[1].array.set(B.b, i * 4); o.wing[2].array.set(B.c, i * 4);
        if (began && audio && s.p.distanceTo(cam.position) < o.size * 5) this._say(audio, cam, 'wingbeat', s.p, (big2 ? 0.55 : 0.2) * B.strong, (big2 ? 0.72 : 1.35) * (0.94 + 0.12 * this.rng()), o.size * 1.6);
        s.tail += (B.heave - s.tail) * Math.min(1, dt * 3); s.tailX += (Math.max(-0.12, Math.min(0.12, step / Math.max(dt, 1e-3) * -0.12)) - s.tailX) * Math.min(1, dt * 1.5);
        s.roar += dt; const q = s.roar, j = q < s.len ? sst(0, 0.16, q) * (1 - sst(s.len * 0.62, s.len, q)) * (0.86 + 0.14 * Math.sin(q * 37 + s.ph)) : 0.05 + 0.04 * Math.sin(t * 0.8 + s.r[0] * 9); s.jaw += (j - s.jaw) * Math.min(1, dt * 16); o.jaw.setX(i, s.jaw);
        _e.set(s.pitch, -s.yaw, s.bank); _qt.setFromEuler(_e); _m.compose(s.p, _qt, _s.setScalar(o.size * (0.88 + 0.24 * s.r[1]))); o.inst.setMatrixAt(i, _m); s.look += ((Math.sin(t * 0.37 + s.r[0] * 9) + 0.6 * Math.sin(t * 0.83 + s.r[1] * 7) > 0.7 ? 0.32 * (s.r[2] > 0.5 ? 1 : -1) : 0) - s.look) * Math.min(1, dt * 2.2); o.flap.setXYZW(i, s.tail, s.tailX, s.look, s.r[2]);
      } else { const m = o.craft[i]; m.position.copy(s.p); m.rotation.set(s.pitch, -s.yaw, s.bank + (big ? 0.03 * Math.sin(t * 0.2) : 0), 'YXZ'); }
    }
    if (o.inst) { o.inst.instanceMatrix.needsUpdate = true; o.flap.needsUpdate = true; o.jaw.needsUpdate = true; for (const w of o.wing) w.needsUpdate = true; }
    if (o.ring) o.ring.rotation.z += dt * 0.16;
    const lead = c.st[0].p, push = c.type === 'scouts' ? 1 + 1.2 * (1 - sst(0, 3, c.t)) + 1.6 * sst(12, 14, c.t) : 1 + 1.4 * sst(T.life - 6, T.life - 2, c.t);
    if (o.mat) { o.mat.uniforms.uFire.value = push * (0.9 + 0.1 * Math.sin(t * 31)); for (const g of o.glows) g.scale.setScalar(g.userData.s * (0.75 + 0.35 * push) * (0.96 + 0.08 * Math.sin(t * 43 + g.id))); }
    if (o.flash) {                                        // out of nowhere: a streak, a burst of light, and there it is
      const w = T.warp, f = w ? Math.max(0, 1 - Math.abs(c.t - w) / (c.t > w ? 1.3 : 0.25)) : 0, x = w && c.t > T.life - 2.6 ? sst(T.life - 2.6, T.life - 1.6, c.t) * (1 - sst(T.life - 1.4, T.life - 0.4, c.t)) : 0; const k = Math.max(f, x);
      for (const q of [o.flash, o.streak]) { q.visible = k > 0.001; q.position.copy(lead); q.material.opacity = Math.min(1, k * k * 1.4); } o.flash.scale.setScalar(300 + 900 * k); o.streak.scale.set(5200 * k + 200, 34 + 60 * k, 1);
      o.craft.forEach((m) => { m.visible = !w || c.t > w - 0.12; });
      this.shake = Math.max(f * 1.2, c.type === 'ark' ? 0.35 * Math.exp(-Math.pow(lead.distanceTo(A.pos) / 1500, 2)) : c.type === 'scouts' ? 1.1 * Math.exp(-Math.pow((c.t - 1.9) * 2.2, 2)) : 0);
    } else { const q = c.st[0], d = lead.distanceTo(cam.position); this.shake = q.roar < q.len ? (c.type === 'pterosaurs' ? 1.5 : 0.5) * q.jaw * Math.exp(-Math.pow(d / (o.size * 5), 2)) : 0; }      // you feel the roar
    // the camera's part: full for the entrance, easing out as you get the view back
    this.cine = sst(0, 1.1, c.t) * (1 - sst(T.cine - 1.8, T.cine, c.t)); this.focus.copy(lead);
    if (c.type === 'scouts' && c.t < 2.2) this.focus.lerp(_q.set(A.pos.x + fx * 260, A.pos.y + 30, A.pos.z + fz * 260), 1 - sst(1.4, 2.2, c.t));
    // sound
    if (audio && audio.ctx && !audio.muted) {
      const dd = lead.distanceTo(cam.position);
      if (T.sound) { if (!c.snd) c.snd = engineSound(audio.ctx, audio.fx, T.sound); const ref = c.type === 'ark' ? 1900 : c.type === 'cruiser' ? 600 : 260; c.snd.set(Math.pow(Math.min(1, ref / Math.max(ref * 0.3, dd)), 1.2) * T.loud * Math.min(1, c.t, (T.life - c.t) / 2), c.type === 'ark' ? 0.5 : c.type === 'cruiser' ? 0.62 : 1.1, Math.max(-1, Math.min(1, ((lead.x - cam.position.x) * rx + (lead.z - cam.position.z) * rz) / 500))); if (T.warp && !c.boom && c.t > T.warp - 0.05) { c.boom = 1; thump(audio.ctx, audio.fx, 0.5); } }
    }
    // the leader announces them; after that they answer one another
    if (T.voice) {
      c.cryT = (c.cryT ?? T.first) - dt;
      if (c.cryT <= 0) {
        const n = c.calls || 0, i = n === 0 ? 0 : n % 3 === 1 ? 1 + Math.floor(this.rng() * (T.n - 1)) : Math.floor(this.rng() * T.n), s = c.st[i], k = n === 0 ? 0 : (c.lastV + 1 + Math.floor(this.rng() * 2)) % 3, rate = (0.9 + 0.16 * this.rng()) * (n === 0 ? 0.94 : 1); c.calls = n + 1; c.lastV = k; c.cryT = c.calls >= 3 ? 1e9 : 9 + this.rng() * 6;      // a call as they come, an answer or two, then only wings
        s.roar = 0; s.len = (c.type === 'pterosaurs' ? [3.2, 2.3, 3.7] : [2.2, 1.6, 2.0])[k] / rate; this._say(audio, cam, T.voice[k], s.p, (c.type === 'pterosaurs' ? 1.15 : 0.85) * (n === 0 ? 1 : 0.55), rate, o.size * 4);
      }
    }
  }
  _end() { const c = this.cur; if (!c) return; this.scene.remove(c.o.g); if (c.snd) c.snd.stop(); this.cur = null; this.shake = 0; this.cine = 0; }
  // the Ark comes down across your way and holds still, its hangar open from side to side; a light hand keeps you on the line
  _hangar(dt, t, A, cam, audio) {
    const c = this.cur, o = c.o, T = c.T, m = o.craft[0], K = ARK, YC = 3 * K; if (o.flash) o.flash.visible = o.streak.visible = false; m.visible = true;
    if (!c.at) { const D = Math.max(2700, A.speed * 40), f = A.heading, x = A.pos.x + Math.sin(f) * D, z = A.pos.z - Math.cos(f) * D; let g = -1e9; for (let i = -6; i <= 6; i++) for (let j = -3; j <= 3; j++) g = Math.max(g, groundAt(x + Math.cos(f) * i * 230 + Math.sin(f) * j * 210, z + Math.sin(f) * i * 230 - Math.cos(f) * j * 210)); c.at = { x, z, f, y: Math.max(g + 330, A.pos.y + 20) }; if (this.clear) { let k = 0; while (k < 18 && this.clear(x, c.at.y, z, 1150)) { c.at.y += 60; k++; } } c.out = 1e9; }
    const Q = c.at, fx = Math.sin(Q.f), fz = -Math.cos(Q.f), dx = A.pos.x - Q.x, dz = A.pos.z - Q.z, q = dx * fx + dz * fz, s = dx * -fz + dz * fx, half = 262 * K; if (q > half + 60 && c.out > 1e8) { c.out = c.t; if (c.in) this.onThrough && this.onThrough(); }
    const come = 1 - Math.pow(1 - Math.min(1, c.t / 12), 3), go = c.t > c.out + 5 ? c.t - c.out - 5 : c.t > 100 && Math.abs(q) > half + 80 ? c.t - 100 : 0; if (go > 14) { this._end(); return; }
    m.position.set(Q.x, Q.y + (1 - come) * 2200 + go * go * 26 + 2 * Math.sin(t * 0.25), Q.z); m.rotation.set(0, -(Q.f + Math.PI / 2), 0, 'YXZ'); c.st[0].p = m.position; c.st[0].yaw = Q.f + Math.PI / 2;
    const yc = m.position.y + YC, inside = Math.abs(q) < half && Math.abs(s) < 74 * K && Math.abs(A.pos.y - yc) < 110; if (inside) c.in = true; this.inside = inside && !go;
    // the last kilometre: eased toward the opening; within the hall, kept off walls, deck and ceiling
    if (!go && c.t > 5 && q < half + 40 && q > -2000 && Math.abs(s) < 760) { const k = Math.min(1, dt * (0.25 + 1.5 * sst(-1900, -half - 60, q))), lim = 80; if (Math.abs(s) > lim * 0.4 || q < -half) { A.pos.x -= -fz * s * k * 0.8; A.pos.z -= fx * s * k * 0.8; } A.pos.y += (yc - A.pos.y) * k * (Math.abs(q) < half ? 1.2 : 1); const da = Math.atan2(Math.sin(Q.f - A.heading), Math.cos(Q.f - A.heading)); if (Math.abs(da) < 1.2) A.heading += da * k * 0.9; if (q > -half - 40) { const sx = Math.max(-lim, Math.min(lim, s)) - s; A.pos.x += -fz * sx * 0.3; A.pos.z += fx * sx * 0.3; A.vy *= 1 - Math.min(1, dt * 4); } }
    if (o.mat) { o.mat.uniforms.uFire.value = 0.5 + 0.1 * go; for (const g of o.glows) g.scale.setScalar(g.userData.s * (0.6 + 0.05 * go) * (0.96 + 0.08 * Math.sin(t * 43 + g.id))); }
    this.cine = sst(0, 1.1, c.t) * (1 - sst(6.5, 9, c.t)); this.focus.copy(m.position); this.shake = 0.3 * Math.exp(-Math.pow(m.position.distanceTo(A.pos) / 1300, 2));
    if (audio && audio.ctx && !audio.muted) { if (!c.snd) c.snd = engineSound(audio.ctx, audio.fx, 'jet'); const dd = Math.max(0, m.position.distanceTo(cam.position) - 500); c.snd.set(Math.pow(Math.min(1, 700 / Math.max(210, dd)), 1.2) * T.loud * Math.min(1, c.t) * Math.max(0, 1 - go / 14), inside ? 0.38 : 0.5, 0); }
  }
  near(A, range) { const c = this.cur; if (!c || !c.st[0].p) return null; const p = c.st[0].p; return Math.hypot(p.x - A.pos.x, p.z - A.pos.z) > range ? null : { x: p.x, z: p.z, heading: c.st[0].yaw }; }
}
// the thump of a ship dropping out of nowhere
function thump(ctx, out, vol) {
  const t = ctx.currentTime, g = ctx.createGain(), o = ctx.createOscillator(); g.gain.setValueAtTime(0, t); g.connect(out); o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(26, t + 1.5); o.connect(g);
  g.gain.linearRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 1.9); o.start(t); o.stop(t + 2);
}
