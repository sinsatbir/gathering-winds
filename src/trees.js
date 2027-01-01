// 3D trees grown on the real tree crowns of the aerial photo. The 1 km photo tiles around the
// camera (the sharp 0.5 m ones where there are any, else the 2 m ones) are scanned in a background
// worker for crowns: one tree per local brightness peak of dark, textured green. Each crown gets a
// tree of a species that really grows there (by map, height above sea level and the crown's
// colour): Norway spruce, silver fir, larch, Swiss stone pine and broadleaves in the Bernese
// Oberland; ponderosa and lodgepole pine, mountain hemlock, Shasta red fir and whitebark pine at
// Crater Lake. Trees are built from branch sprays and needle tufts (textured cards) on a trunk,
// coloured from the photo, sway in the wind, turn in autumn and carry snow in winter. They dissolve
// in and out at the edge of the drawing distance instead of popping up.
import * as THREE from 'three';
import { NOISE_TEX as NOISE, ATMOS, WIND, BOUNCE, BNC } from './glsl.js';
import { FarWood } from './farwood.js';
import { CITY, ORIGIN, TREE_BLUE, TREE_CONIFER, BASE, CHAPTER, WATERS, waterMask } from './world.js';
// open sea (a water with a swell): dark patches in the photo there are not tree crowns
const SEA_IDS = new Set((WATERS || []).filter((w) => w.look && w.look.swell).map((w) => w.id));

const WORKER = /* js */`
// box mean from an integral image
function boxer(W) { const W1 = W + 1; return (I, x, y, r) => { const xa = Math.max(0, x - r), ya = Math.max(0, y - r), xb = Math.min(W, x + r + 1), yb = Math.min(W, y + r + 1);
  return (I[yb * W1 + xb] - I[ya * W1 + xb] - I[yb * W1 + xa] + I[ya * W1 + xa]) / ((xb - xa) * (yb - ya)); }; }
// separable running max / min over a (2r+1) square
function runFilter(A, W, r, isMax) {
  const T = new Float32Array(A.length), O = new Float32Array(A.length);
  for (let y = 0; y < W; y++) { const o = y * W; for (let x = 0; x < W; x++) { let v = A[o + x]; for (let k = Math.max(0, x - r), e = Math.min(W - 1, x + r); k <= e; k++) { const a = A[o + k]; if (isMax ? a > v : a < v) v = a; } T[o + x] = v; } }
  for (let x = 0; x < W; x++) for (let y = 0; y < W; y++) { let v = T[y * W + x]; for (let k = Math.max(0, y - r), e = Math.min(W - 1, y + r); k <= e; k++) { const a = T[k * W + x]; if (isMax ? a > v : a < v) v = a; } O[y * W + x] = v; }
  return O;
}
self.onmessage = async (ev) => {
  const { key, bmp, x0, z0, blue = 1.02, allConifer = false, low = false } = ev.data;
  // sharp tiles are read at 0.5 m a pixel, the 2 m ones at 1 m
  const W = low ? 1024 : 2048, m = W / 1000;
  const cv = new OffscreenCanvas(W, W), g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, W, W); bmp.close && bmp.close();
  const px = g.getImageData(0, 0, W, W).data, n = W * W;
  const L = new Float32Array(n), V = new Uint8Array(n), F = new Uint8Array(n);
  const lmax = low ? 96 : 135, bl = low ? blue : blue - 0.07;
  for (let i = 0; i < n; i++) {
    const r = px[i * 4], gg = px[i * 4 + 1], b = px[i * 4 + 2], l = 0.3 * r + 0.59 * gg + 0.11 * b;
    L[i] = l; V[i] = (gg > r * 0.98 && gg > b * bl && l < lmax && l > 14) ? 1 : 0;
    F[i] = (l > 8 && l < 75 && gg >= r && gg >= b * (low && allConifer ? 0.7 : 0.92)) ? 1 : 0;          // canopy in shade
  }
  const W1 = W + 1, IL = new Float64Array(W1 * W1), IQ = new Float64Array(W1 * W1), IV = new Float64Array(W1 * W1), IF = new Float64Array(W1 * W1);
  for (let y = 0; y < W; y++) { let sl = 0, sq = 0, sv = 0, sf = 0; for (let x = 0; x < W; x++) { const i = y * W + x; sl += L[i]; sq += L[i] * L[i]; sv += V[i]; sf += F[i];
    const o = (y + 1) * W1 + x + 1; IL[o] = IL[o - W1] + sl; IQ[o] = IQ[o - W1] + sq; IV[o] = IV[o - W1] + sv; IF[o] = IF[o - W1] + sf; } }
  const box = boxer(W);
  const S = new Float32Array(n);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) S[y * W + x] = box(IL, x, y, 1);
  const win = low ? 2 : 5, MX = runFilter(S, W, win, true), MN = runFilter(S, W, 3, false);
  const out = [], cs = Math.max(1, Math.round(3 * m)), CW = Math.ceil(W / cs) + 1, occ = new Uint8Array(CW * CW);
  const colourAt = (i) => { let r = 0, gg = 0, b = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const k = Math.min(n - 1, Math.max(0, i + dy * W + dx)) * 4; r += px[k]; gg += px[k + 1]; b += px[k + 2]; } return [r / 9, gg / 9, b / 9]; };
  // 1) sunlit crowns: local brightness peaks of textured green, each beside its own shadow
  for (let y = 3; y < W - 3; y++) for (let x = 3; x < W - 3; x++) {
    const i = y * W + x;
    if (!V[i]) continue;
    const s = S[i];
    if (s < MX[i]) continue;
    const mn = MN[i];
    if (s - mn < (low ? 1.5 : 4) || (!low && mn > 75)) continue;
    if (box(IV, x, y, 3) < 0.45) continue;
    const mu = box(IL, x, y, 3), sd = Math.sqrt(Math.max(0, box(IQ, x, y, 3) - mu * mu));
    if (sd < (low ? 5 : 12)) continue;
    const [r, gg, b] = colourAt(i);
    let rad = 1; while (rad < 5 && V[i + Math.round(rad * m)] && V[i - Math.round(rad * m)] && V[i + Math.round(rad * m) * W] && V[i - Math.round(rad * m) * W]) rad += 0.75;
    const conifer = allConifer || s < 78 || (b > r * 0.92 && s < 88) ? 1 : 0;
    const cx = Math.floor(x / cs), cy = Math.floor(y / cs); occ[cy * CW + cx] = 1;
    out.push(x0 + (x + 0.5) / m, z0 + (y + 0.5) / m, rad, r, gg, b, conifer);
  }
  // 2) trees standing in the shade of others (no sunlit peak to find): fill closed, shaded,
  // textured canopy on a jittered ~5 m grid wherever no crown was found
  if (!low || allConifer) {
    const step = (low ? 8 : 5) * m, rf = Math.round(4.5 * m), rs = Math.round(2.5 * m);
    let seed = (x0 * 7 + z0 * 13) | 0; const rnd = () => ((seed = (seed * 16807 + 12345) % 2147483647) / 2147483647);
    for (let yy = step / 2; yy < W - 1; yy += step) for (let xx = step / 2; xx < W - 1; xx += step) {
      const x = Math.min(W - 1, Math.max(0, Math.round(xx + (rnd() - 0.5) * step * 0.8))), y = Math.min(W - 1, Math.max(0, Math.round(yy + (rnd() - 0.5) * step * 0.8)));
      const cx = Math.floor(x / cs), cy = Math.floor(y / cs);
      if (occ[cy * CW + cx]) continue;
      if (box(IF, x, y, rf) < 0.75) continue;
      const mu = box(IL, x, y, rs), sd = Math.sqrt(Math.max(0, box(IQ, x, y, rs) - mu * mu));
      if (sd < (low ? 3 : 7)) continue;
      occ[cy * CW + cx] = 1;
      const [r, gg, b] = colourAt(y * W + x);
      out.push(x0 + (x + 0.5) / m, z0 + (y + 0.5) / m, 2 + rnd() * 1.5, r, gg, b, allConifer || b > r * 0.9 ? 1 : 0);
    }
  }
  const arr = new Float32Array(out);
  self.postMessage({ key, arr }, [arr.buffer]);
};`;
const BLOCK = 250;
// the minor species of the bocage are gathered over wider blocks, so the extra species cost few draw calls
const KBLOCK = { elm: 500, poplar: 1000, apple: 1000, willow: 1000, broadleaf: 1000 };
const blockOf = (kind) => (CHAPTER === 'normandy' && KBLOCK[kind]) || BLOCK;
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function rngOf(seed) { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- the species. cell: which foliage picture (0 fir/spruce spray, 1 pine needle tufts, 2 leaves,
// 3 fine drooping hemlock spray); tint: foliage colour; bark: bark colour; fall: 1 broadleaf, 2 larch
export const SPECIES_TREES = {
  broadleaf: { cell: 2, tint: [0.19, 0.27, 0.125], bark: [0.22, 0.2, 0.18], fall: 1, h: [8, 2.6] },        // beech, maple, ash
  spruce: { cell: 0, tint: [0.14, 0.23, 0.14], bark: [0.2, 0.14, 0.1], h: [12, 3.4] },                 // Norway / Engelmann spruce
  fir: { cell: 0, tint: [0.15, 0.22, 0.14], bark: [0.24, 0.2, 0.18], h: [14, 3.6] },                    // silver fir, Shasta red fir
  larch: { cell: 0, tint: [0.3, 0.42, 0.16], bark: [0.24, 0.15, 0.1], fall: 2, h: [12, 3.0] },         // European larch
  hemlock: { cell: 3, tint: [0.165, 0.235, 0.15], bark: [0.22, 0.15, 0.12], h: [10, 3.0] },                // mountain hemlock
  ponderosa: { cell: 1, tint: [0.2, 0.28, 0.12], bark: [0.36, 0.21, 0.12], h: [18, 3.4] },              // ponderosa pine
  lodgepole: { cell: 1, tint: [0.18, 0.26, 0.13], bark: [0.24, 0.19, 0.15], h: [12, 2.2] },              // lodgepole pine
  whitebark: { cell: 1, tint: [0.18, 0.27, 0.16], bark: [0.36, 0.35, 0.33], h: [5, 1.6] },               // whitebark pine (rim, Mt Scott)
  stonepine: { cell: 1, tint: [0.13, 0.22, 0.13], bark: [0.22, 0.18, 0.15], h: [7, 2.2] },               // Swiss stone pine (high Alps)
  // the Normandy bocage
  oak: { cell: 2, tint: [0.2, 0.28, 0.1], bark: [0.2, 0.18, 0.15], fall: 1, h: [9, 2.6] },              // pedunculate oak: broad, spreading
  elm: { cell: 2, tint: [0.23, 0.31, 0.11], bark: [0.2, 0.17, 0.14], fall: 1, h: [14, 2.8] },           // English elm: tall, a vase of limbs
  poplar: { cell: 2, tint: [0.25, 0.35, 0.13], bark: [0.3, 0.28, 0.24], fall: 1, h: [19, 2.0] },        // poplar rows by roads and streams
  apple: { cell: 2, tint: [0.26, 0.33, 0.12], bark: [0.23, 0.2, 0.17], fall: 1, h: [4.5, 1.2] },        // cider orchards round the farms
  willow: { cell: 2, tint: [0.3, 0.36, 0.22], bark: [0.25, 0.23, 0.19], fall: 1, h: [8, 2.0] },        // pollard willows by the wet meadows
};
const KINDS = Object.keys(SPECIES_TREES);

// ---- foliage pictures, painted once into a 2x2 atlas (alpha = foliage)
function paintAtlas() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S * 2;
  const g = c.getContext('2d'), r = rngOf(7);
  const shade = (k) => { const v = Math.round(120 + k * 135); return `rgb(${v * 0.92 | 0},${v},${v * 0.86 | 0})`; };
  const stroke = (x0, y0, x1, y1, w, k) => { g.strokeStyle = shade(k); g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  g.lineCap = 'round';
  // spray: a flat frond, a twig from the bottom (base) to the top (tip) with side shoots that are
  // longest near the base, every shoot densely set with needles
  const spray = (ox, oy, fine) => {
    const needles = (x0, y0, x1, y1, nl, w, per) => {
      const len = Math.hypot(x1 - x0, y1 - y0), steps = Math.max(4, Math.round(len / (fine ? 5 : 6)));
      const a = Math.atan2(x1 - x0, -(y1 - y0));
      for (let i = 0; i < steps; i++) {
        const t = i / steps, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t, l = nl * (1 - t * 0.5);
        for (const s of [-1, 1]) for (let j = 0; j < per; j++) {
          const na = a + s * (0.75 + r() * 0.55);
          stroke(px, py, px + Math.sin(na) * l, py - Math.cos(na) * l, w, 0.3 + r() * 0.7);
        }
      }
      stroke(x0, y0, x1, y1, w * 1.5, 0.2);
    };
    g.save(); g.translate(ox, oy);
    const bx = S / 2, by = S - 8, tipY = 14;
    // side shoots, alternating, longest low down
    for (let k = 0; k < 11; k++) {
      const t = 0.06 + k * 0.083, y = by - (by - tipY) * t, s = k % 2 ? 1 : -1;
      const L = (S * 0.47) * Math.pow(1 - t, 0.7), ang = s * (fine ? 1.15 : 1.0) + (r() - 0.5) * 0.15;
      const ex = bx + Math.sin(ang) * L, ey = y - Math.cos(ang) * L * (fine ? 0.35 : 0.55) + (fine ? L * 0.25 : 0);
      needles(bx, y, ex, ey, fine ? 13 : 18, fine ? 2.2 : 3.2, fine ? 3 : 2);
      // a second, shorter shoot off each side shoot
      const mx = bx + (ex - bx) * 0.45, my = y + (ey - y) * 0.45;
      needles(mx, my, mx + Math.sin(ang * 0.6) * L * 0.4, my - Math.cos(ang * 0.6) * L * 0.4, fine ? 10 : 14, fine ? 2 : 2.8, 2);
    }
    needles(bx, by, bx, tipY, fine ? 14 : 19, fine ? 2.4 : 3.4, 2);
    g.restore();
  };
  spray(0, 0, false);                    // cell 0: fir / spruce
  // cell 1: pine needle tufts: bundles of long needles fanning out of short twigs
  g.save(); g.translate(S, 0);
  stroke(S / 2, S - 10, S / 2, S * 0.35, 6, 0.2);
  for (let k = 0; k < 11; k++) {
    const cx = S * (0.25 + r() * 0.5), cy = S * (0.22 + r() * 0.5);
    stroke(S / 2, cy + 40, cx, cy, 3, 0.2);
    for (let i = 0; i < 140; i++) { const a = -Math.PI / 2 + (r() - 0.5) * 3.0, l = 55 + r() * 75; stroke(cx, cy, cx + Math.cos(a) * l, cy + Math.sin(a) * l * 0.9, 2.6, 0.3 + r() * 0.7); }
  }
  g.restore();
  // cell 2: a cluster of leaves
  g.save(); g.translate(0, S);
  for (let i = 0; i < 420; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * S * 0.42, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d * 0.9;
    g.save(); g.translate(x, y); g.rotate(r() * Math.PI * 2); g.fillStyle = shade(0.25 + r() * 0.75);
    g.beginPath(); g.ellipse(0, 0, 10 + r() * 6, 18 + r() * 8, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(60,70,50,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -14); g.lineTo(0, 14); g.stroke(); g.restore();
  }
  g.restore();
  spray(S, S, true);                     // cell 3: fine, soft hemlock spray
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
}

// ---- tree shapes (height 1, base at the origin). Each card: a textured quad; trunks: cylinders.
class Shape {
  constructor() { this.p = []; this.n = []; this.uv = []; this.k = []; }
  _v(p, n, u, v, cell, k) {
    this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.k.push(k);
    const cu = (cell % 2) * 0.5, cv = Math.floor(cell / 2) * 0.5;
    this.uv.push(cu + 0.004 + u * 0.492, 1 - (cv + 0.004 + (1 - v) * 0.492));
  }
  // foliage normal: out from the crown's axis, tilted up, so a crown shades like a volume
  _fn(p, cy) { return new THREE.Vector3(p.x, (p.y - cy) * 0.7 + 0.45, p.z).normalize(); }
  card(base, dir, side, len, w, cell, cy, droop = 0) {
    const tip = base.clone().addScaledVector(dir, len); tip.y -= droop * len;
    const s = side.clone().multiplyScalar(w / 2);
    const a = base.clone().sub(s), b = base.clone().add(s), c = tip.clone().add(s), d = tip.clone().sub(s);
    const q = [[a, 0, 0], [b, 1, 0], [c, 1, 1], [a, 0, 0], [c, 1, 1], [d, 0, 1]];
    for (const [p, u, v] of q) this._v(p, this._fn(p, cy), u, v, cell, 0);
  }
  tuft(c, size, cell, cy, rnd) {             // two crossed cards around a point
    for (let i = 0; i < 2; i++) {
      const a = rnd() * Math.PI * 2, up = new THREE.Vector3(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4).normalize();
      const side = new THREE.Vector3(-Math.sin(a + i * 1.57), 0, Math.cos(a + i * 1.57));
      this.card(c.clone().addScaledVector(up, -size / 2), up, side, size, size, cell, cy);
    }
  }
  trunk(x0, z0, y0, x1, z1, y1, r0, r1, seg = 6) {
    const A = new THREE.Vector3(x0, y0, z0), Bv = new THREE.Vector3(x1, y1, z1);
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const o = (a, r) => new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
      const p = [A.clone().add(o(a0, r0)), A.clone().add(o(a1, r0)), Bv.clone().add(o(a1, r1)), Bv.clone().add(o(a0, r1))];
      const n0 = o(a0, 1), n1 = o(a1, 1);
      for (const [q, n] of [[p[0], n0], [p[1], n1], [p[2], n1], [p[0], n0], [p[2], n1], [p[3], n0]]) this._v(q, n, 0, 0, 0, 1);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aTrunk', new THREE.Float32BufferAttribute(this.k, 1));
    return g;
  }
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
// branch whorls of a conifer: Lf(f) branch length at height fraction f, el: branch elevation,
// droop: tip sag, step: whorl spacing, nb: branches per whorl
function whorls(S, rnd, { y0 = 0.1, step = 0.045, Lf, el = 0, droop = 0, nb = 5, wk = 0.55, cell = 0, top = 0.97 }) {
  for (let y = y0; y < top; y += step * (0.85 + rnd() * 0.3)) {
    const f = (y - y0) / (1 - y0), L = Lf(f), n = Math.max(3, Math.round(nb * (1 - f * 0.35)));
    const a0 = rnd() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const az = a0 + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.6;
      const e = el + (rnd() - 0.5) * 0.15;
      const dir = V3(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e));
      const roll = (rnd() - 0.5) * 0.9;                        // cards tilted a little either way
      const side = V3(-Math.sin(az), 0, Math.cos(az)).applyAxisAngle(dir, roll);
      S.card(V3(0, y, 0), dir, side, L * (0.85 + rnd() * 0.3), Math.max(0.035, L * wk), cell, 0.5, droop);
    }
  }
}
function build(kind) {
  const S = new Shape(), rnd = rngOf(kind.length * 977 + kind.charCodeAt(0));
  switch (kind) {
    case 'spruce':
      S.trunk(0, 0, 0, 0, 0, 0.97, 0.02, 0.004);
      whorls(S, rnd, { Lf: (f) => 0.27 * Math.pow(1 - f, 0.95) + 0.025, el: -0.12, droop: 0.22, nb: 6, step: 0.042 });
      S.card(V3(0, 0.88, 0), V3(0, 1, 0), V3(1, 0, 0), 0.13, 0.06, 0, 0.5); S.card(V3(0, 0.88, 0), V3(0, 1, 0), V3(0, 0, 1), 0.13, 0.06, 0, 0.5);
      break;
    case 'fir':                                                  // narrow spire, flat level tiers
      S.trunk(0, 0, 0, 0, 0, 0.98, 0.022, 0.004);
      whorls(S, rnd, { y0: 0.12, Lf: (f) => 0.2 * Math.pow(1 - f, 0.85) + 0.02, el: 0.03, droop: 0.05, nb: 6, step: 0.034, wk: 0.75 });
      S.card(V3(0, 0.9, 0), V3(0, 1, 0), V3(1, 0, 0), 0.11, 0.05, 0, 0.5); S.card(V3(0, 0.9, 0), V3(0, 1, 0), V3(0, 0, 1), 0.11, 0.05, 0, 0.5);
      break;
    case 'larch':                                                // open, upswept, airy
      S.trunk(0, 0, 0, 0, 0, 0.98, 0.02, 0.004);
      whorls(S, rnd, { y0: 0.15, Lf: (f) => 0.24 * Math.pow(1 - f, 0.8) + 0.03, el: 0.1, droop: -0.1, nb: 6, step: 0.048, wk: 0.62 });
      break;
    case 'hemlock': {                                            // drooping branches and a nodding top
      S.trunk(0, 0, 0, 0, 0, 0.92, 0.02, 0.005);
      whorls(S, rnd, { Lf: (f) => 0.25 * Math.pow(1 - f, 0.85) + 0.03, el: -0.25, droop: 0.4, nb: 6, step: 0.044, cell: 3, top: 0.9 });
      const lean = V3(0.35, 1, 0).normalize();
      S.card(V3(0, 0.88, 0), lean, V3(0, 0, 1), 0.14, 0.07, 3, 0.5, 0.25); S.card(V3(0, 0.88, 0), lean, V3(0.7, 0, 0.7).normalize(), 0.14, 0.05, 3, 0.5, 0.25);
      break;
    }
    case 'ponderosa': {                                          // tall clear trunk, open clumpy crown
      S.trunk(0, 0, 0, 0, 0, 0.9, 0.032, 0.008, 7);
      for (let i = 0; i < 14; i++) {
        const y = 0.5 + rnd() * 0.42, az = rnd() * Math.PI * 2, L = 0.07 + 0.17 * Math.sin(Math.PI * (y - 0.42) / 0.6) * (0.7 + rnd() * 0.5);
        const end = V3(Math.cos(az) * L, y + 0.02 + rnd() * 0.04, Math.sin(az) * L);
        S.trunk(0, 0, y, end.x, end.z, end.y, 0.007, 0.003, 4);
        for (const t of [0.55, 0.85, 1.05]) S.tuft(V3(end.x * t, y + (end.y - y) * t + 0.02, end.z * t), 0.11 + rnd() * 0.04, 1, 0.75, rnd);
      }
      for (let i = 0; i < 5; i++) S.tuft(V3((rnd() - 0.5) * 0.08, 0.93 + rnd() * 0.06, (rnd() - 0.5) * 0.08), 0.1, 1, 0.75, rnd);
      break;
    }
    case 'lodgepole':                                            // slender pole, short narrow crown
      S.trunk(0, 0, 0, 0, 0, 0.98, 0.014, 0.004, 5);
      for (let i = 0; i < 34; i++) {
        const y = 0.45 + rnd() * 0.53, az = rnd() * Math.PI * 2, L = 0.02 + 0.08 * (1 - (y - 0.45) / 0.55) * (0.4 + rnd() * 0.6);
        S.tuft(V3(Math.cos(az) * L, y, Math.sin(az) * L), 0.1 + rnd() * 0.04, 1, 0.75, rnd);
      }
      break;
    case 'whitebark': case 'stonepine': {                        // short, several stems, dense rounded crown
      const stems = kind === 'whitebark' ? 3 : 1;
      for (let s = 0; s < stems; s++) {
        const az = (s / stems) * Math.PI * 2 + rnd(), lean = stems > 1 ? 0.12 : 0;
        S.trunk(0, 0, 0, Math.cos(az) * lean, Math.sin(az) * lean, 0.75, 0.035, 0.012, 5);
      }
      const cy = kind === 'whitebark' ? 0.62 : 0.55, rx = kind === 'whitebark' ? 0.36 : 0.22, ry = kind === 'whitebark' ? 0.3 : 0.42;
      for (let i = 0; i < 64; i++) {
        const a = rnd() * Math.PI * 2, u = Math.sqrt(rnd()), yy = (rnd() * 2 - 1);
        S.tuft(V3(Math.cos(a) * rx * u, cy + yy * ry * 0.9 * (1 - 0.3 * u), Math.sin(a) * rx * u), 0.17 + rnd() * 0.07, 1, cy, rnd);
      }
      break;
    }
    case 'oak': {                                                // short stout trunk, wide low dome of a crown
      S.trunk(0, 0, 0, 0.03, 0, 0.45, 0.05, 0.03, 7);
      for (let i = 0; i < 6; i++) { const az = i * 1.05 + rnd() * 0.5; S.trunk(0, 0, 0.38, Math.cos(az) * 0.32, Math.sin(az) * 0.32, 0.62 + rnd() * 0.08, 0.02, 0.008, 4); }
      for (let i = 0; i < 64; i++) { const a = rnd() * Math.PI * 2, e = Math.acos(rnd() * 1.7 - 0.7), r = 0.75 + rnd() * 0.3;
        S.tuft(V3(Math.cos(a) * Math.sin(e) * 0.5 * r, 0.62 + Math.cos(e) * 0.27 * r, Math.sin(a) * Math.sin(e) * 0.5 * r), 0.2 + rnd() * 0.09, 2, 0.6, rnd); }
      break;
    }
    case 'elm': {                                                // tall clear stem, limbs fanning up, billowing upper crown
      S.trunk(0, 0, 0, 0, 0, 0.6, 0.03, 0.016, 6);
      for (let i = 0; i < 5; i++) { const az = i * 1.26 + rnd(); S.trunk(0, 0, 0.45, Math.cos(az) * 0.2, Math.sin(az) * 0.2, 0.85, 0.013, 0.005, 4); }
      for (let i = 0; i < 52; i++) { const a = rnd() * Math.PI * 2, y = 0.5 + rnd() * 0.48, w = 0.1 + 0.22 * Math.sin(Math.PI * Math.min(1, (y - 0.42) / 0.62)), u = Math.sqrt(rnd());
        S.tuft(V3(Math.cos(a) * w * u, y, Math.sin(a) * w * u), 0.15 + rnd() * 0.06, 2, 0.75, rnd); }
      break;
    }
    case 'poplar': {                                             // a narrow column of leaves from near the ground to the top
      S.trunk(0, 0, 0, 0, 0, 0.96, 0.02, 0.006, 5);
      for (let i = 0; i < 46; i++) { const a = rnd() * Math.PI * 2, y = 0.12 + rnd() * 0.86, w = 0.085 * Math.sin(Math.PI * Math.min(1, (y - 0.05) / 0.98)) + 0.02, u = Math.sqrt(rnd());
        S.tuft(V3(Math.cos(a) * w * u, y, Math.sin(a) * w * u), 0.08 + rnd() * 0.03, 2, 0.55, rnd); }
      break;
    }
    case 'apple': {                                              // a crooked low trunk, a round, open, slightly lopsided crown
      S.trunk(0, 0, 0, 0.06, 0.02, 0.32, 0.06, 0.04, 6);
      for (let i = 0; i < 5; i++) { const az = i * 1.25 + rnd(); S.trunk(0.06, 0.02, 0.3, Math.cos(az) * 0.3, Math.sin(az) * 0.3, 0.5 + rnd() * 0.15, 0.025, 0.01, 4); }
      for (let i = 0; i < 40; i++) { const a = rnd() * Math.PI * 2, e = Math.acos(rnd() * 1.5 - 0.5), r = 0.7 + rnd() * 0.35;
        S.tuft(V3(0.05 + Math.cos(a) * Math.sin(e) * 0.42 * r, 0.56 + Math.cos(e) * 0.24 * r, Math.sin(a) * Math.sin(e) * 0.42 * r), 0.22 + rnd() * 0.08, 2, 0.5, rnd); }
      break;
    }
    case 'willow': {                                             // a pollard: thick bole, a knot of whippy shoots, a soft rounded head
      S.trunk(0, 0, 0, 0.02, 0, 0.35, 0.07, 0.06, 7);
      for (let i = 0; i < 9; i++) { const az = i * 0.7 + rnd(); S.trunk(0, 0, 0.33, Math.cos(az) * 0.22, Math.sin(az) * 0.22, 0.75 + rnd() * 0.15, 0.012, 0.004, 3); }
      for (let i = 0; i < 52; i++) { const a = rnd() * Math.PI * 2, e = Math.acos(rnd() * 1.8 - 0.8), r = 0.7 + rnd() * 0.35;
        S.tuft(V3(Math.cos(a) * Math.sin(e) * 0.38 * r, 0.6 + Math.cos(e) * 0.3 * r, Math.sin(a) * Math.sin(e) * 0.38 * r), 0.17 + rnd() * 0.06, 2, 0.45, rnd); }
      break;
    }
    default: {                                                   // broadleaf: trunk, limbs, leafy crown
      S.trunk(0, 0, 0, 0, 0, 0.55, 0.035, 0.022, 6);
      for (let i = 0; i < 4; i++) { const az = i * 1.57 + rnd(); S.trunk(0, 0, 0.42, Math.cos(az) * 0.2, Math.sin(az) * 0.2, 0.75, 0.016, 0.006, 4); }
      for (let i = 0; i < 46; i++) {
        const a = rnd() * Math.PI * 2, e = Math.acos(rnd() * 1.6 - 0.6), r = 0.75 + rnd() * 0.3;
        const p = V3(Math.cos(a) * Math.sin(e) * 0.36 * r, 0.66 + Math.cos(e) * 0.28 * r, Math.sin(a) * Math.sin(e) * 0.36 * r);
        S.tuft(p, 0.2 + rnd() * 0.08, 2, 0.66, rnd);
      }
    }
  }
  return S.geometry();
}

// a cheaper version of a tree for the distance: the trunk and every third card, the kept cards
// a little larger so the crown keeps its body
function liteOf(geo) {
  const P = geo.attributes.position.array, Nn = geo.attributes.normal.array, U = geo.attributes.uv.array, K = geo.attributes.aTrunk.array;
  const p = [], nn = [], uv = [], k = [];
  for (let q = 0, c = 0; q < K.length; q += 6) {
    const trunk = K[q] > 0.5;
    if (!trunk && (c++ % 3)) continue;
    let cx = 0, cy = 0, cz = 0; for (let v = 0; v < 6; v++) { cx += P[(q + v) * 3] / 6; cy += P[(q + v) * 3 + 1] / 6; cz += P[(q + v) * 3 + 2] / 6; }
    const sc = trunk ? 1 : 1.45;
    for (let v = q; v < q + 6; v++) {
      p.push(cx + (P[v * 3] - cx) * sc, cy + (P[v * 3 + 1] - cy) * sc, cz + (P[v * 3 + 2] - cz) * sc);
      nn.push(Nn[v * 3], Nn[v * 3 + 1], Nn[v * 3 + 2]); uv.push(U[v * 2], U[v * 2 + 1]); k.push(K[v]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aTrunk', new THREE.Float32BufferAttribute(k, 1));
  return g;
}

// which tree grows here. Each species has its elevation band (the map's real forest zones) and a
// look in the photo: how light the crown is, how yellow or blue its green, how big it is. Trees of
// a kind grow in stands, so a slowly varying "stand" value is mixed into the choice.
const valueNoise = (x, z) => { const h = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), w = zf * zf * (3 - 2 * zf);
  return (h(xi, zi) * (1 - u) + h(xi + 1, zi) * u) * (1 - w) + (h(xi, zi + 1) * (1 - u) + h(xi + 1, zi + 1) * u) * w; };
const band = (asl, lo, hi, soft = 150) => smooth(lo - soft, lo + soft, asl) * (1 - smooth(hi - soft, hi + soft, asl));
// look: [lightness, yellow (g - b), crown size] preferences, each 0..1 (0.5 = no preference)
const LOOK = {
  ponderosa: [0.75, 0.75, 0.8], lodgepole: [0.6, 0.6, 0.3], fir: [0.35, 0.35, 0.6], hemlock: [0.25, 0.3, 0.5],
  whitebark: [0.7, 0.45, 0.35], spruce: [0.3, 0.4, 0.55], larch: [0.85, 0.85, 0.5], stonepine: [0.4, 0.45, 0.4], broadleaf: [0.7, 0.75, 0.6],
};
function pickKind(asl, conifer, r, g, b, rad, x, z, u) {
  const lum = (0.3 * r + 0.59 * g + 0.11 * b) / 255, yel = (g - b) / 255;
  const f = [smooth(0.08, 0.35, lum), smooth(-0.02, 0.18, yel), smooth(1, 4.5, rad)];
  let zones;
  if (CHAPTER === 'crater') {
    // Crater Lake (NPS): ponderosa below ~1520 m, lodgepole to ~1830 m (and on the pumice flats),
    // mountain hemlock with Shasta red fir above, whitebark pine on the rim and Mount Scott
    zones = { ponderosa: band(asl, 1000, 1560), lodgepole: band(asl, 1350, 1950) * 0.9, fir: band(asl, 1500, 2250) * 0.8,
      hemlock: band(asl, 1750, 2450), whitebark: band(asl, 2150, 3000) * 0.9 };
  } else if (CHAPTER === 'normandy') {
    // the bocage: oak and elm on the hedge banks, poplar rows, cider orchards (small round crowns in
    // groups), pollard willows on the low wet ground; stands vary slowly across the land
    const st = (k) => valueNoise(x / 180 + k * 13.1, z / 180 - k * 7.7);
    if (asl < 5.6 && u < 0.65) return 'willow';                   // within ~3 m of the flood (+2.8 m): wet meadow
    if (rad < 2.2 && st(1) > 0.55) return 'apple';
    if (st(2) > 0.72 && u < 0.7) return 'poplar';
    if (u < 0.12) return 'broadleaf';
    return st(3) + u * 0.4 > 0.75 ? 'elm' : 'oak';
  } else {
    if (!conifer) return 'broadleaf';
    // Bernese Oberland: spruce dominant, silver fir lower, larch and Swiss stone pine high up
    zones = { spruce: band(asl, 500, 2050), fir: band(asl, 500, 1500) * 0.6, larch: band(asl, 1100, 2300) * 0.55, stonepine: band(asl, 1700, 2500) * 0.5 };
  }
  // stands: every species gets its own slowly varying patchiness (about 150-300 m across)
  let best = null, bs = -1, k = 0;
  for (const kind in zones) {
    const zw = zones[kind]; if (zw <= 0.001) { k++; continue; }
    const L = LOOK[kind];
    const look = Math.exp(-((f[0] - L[0]) ** 2 + (f[1] - L[1]) ** 2 * 0.8 + (f[2] - L[2]) ** 2 * 0.5) * 4);
    const stand = 0.35 + valueNoise(x / 230 + k * 17.3, z / 230 - k * 9.1) * 1.3;
    const sc = zw * (0.25 + look) * stand * (0.75 + 0.5 * ((u * (k + 3) * 7.13) % 1));
    if (sc > bs) { bs = sc; best = kind; }
    k++;
  }
  return best || (CHAPTER === 'crater' ? 'hemlock' : 'spruce');
}
const TREELINE = CHAPTER === 'crater' ? 2650 : 2250;

export class Trees {
  // src: { hiBase, hiUrl(key), tileBlob(key) }: where to get each 1 km photo tile to look for crowns in
  constructor(scene, uniforms, groundAt, src = {}) {
    Object.assign(this, { scene, u: uniforms, groundAt, src });
    this.group = new THREE.Group(); this.group.name = 'trees'; scene.add(this.group);
    this.tiles = new Map(); this.draw = 900; this.reach = 900; this.near = 200; this.fullTo = src.phone ? 0 : 380; this.pending = 0; this.tick = 0;
    this.uDraw = { value: this.draw };
    this.atlas = paintAtlas();
    this.geo = {}; this.mat = {};
    this.lite = {};
    if (!src.flora) for (const k of KINDS) { this.geo[k] = build(k); this.lite[k] = liteOf(this.geo[k]); this.mat[k] = this._material(k); }
    this.wood = src.flora ? null : new FarWood(this.group, uniforms, SPECIES_TREES, CHAPTER === 'crater' || CHAPTER === 'normandy' ? CHAPTER : 'alps', src.phone && !src.plus);      // the real-looking trees (farwood.js); the plain ones above only cast the shadows, and stand in if those can't be loaded
    this.hiKeys = null;
    if (src.hiBase) fetch(`${src.hiBase}list.json`).then((r) => (r.ok ? r.json() : [])).then((k) => { this.hiKeys = new Set(k); }).catch(() => { this.hiKeys = new Set(); });
    else this.hiKeys = new Set();
    // two background workers, so the forest ahead is found well before it comes into view
    try {
      const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
      this.workers = (src.phone ? [0] : [0, 1]).map(() => { const w = new Worker(url); w.onmessage = (e) => { this.pending = Math.max(0, this.pending - 1); this._grow(e.data.key, e.data.arr); }; return w; });
      this.worker = this.workers[0]; this.wi = 0;
    } catch (e) { this.worker = null; }
  }
  // the old streaming hooks (kept so older callers still work)
  onHi() {} onHiDrop() {}

  // look for crowns in the tiles around the camera, out a little past the drawing distance
  _stream(cam) {
    if (!this.worker || !this.hiKeys || (this.wood && !this.wood.settled())) return;
    const reach = this.src.flora ? this.src.flora.draw + 500 : this.reach + 900;              // look for trees well beyond where they are drawn
    const e0 = Math.floor((cam.x - reach + ORIGIN[0]) / 1000), e1 = Math.floor((cam.x + reach + ORIGIN[0]) / 1000);
    const n0 = Math.floor((ORIGIN[1] - cam.z - reach) / 1000), n1 = Math.floor((ORIGIN[1] - cam.z + reach) / 1000);
    const want = [];
    for (let E = e0; E <= e1; E++) for (let N = n0; N <= n1; N++) {
      const key = `${E}-${N}`, cx = E * 1000 + 500 - ORIGIN[0], cz = ORIGIN[1] - N * 1000 - 500;
      const d = Math.max(0, Math.hypot(cx - cam.x, cz - cam.z) - 700);
      if (d < reach && !this.tiles.has(key)) want.push([d, key]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, key] of want) { if (this.pending >= 3) break; this._load(key); }
    // forget tiles far behind
    for (const [key, t] of this.tiles) {
      const [E, N] = key.split('-').map(Number), cx = E * 1000 + 500 - ORIGIN[0], cz = ORIGIN[1] - N * 1000 - 500;
      if (Math.hypot(cx - cam.x, cz - cam.z) > (this.src.flora ? this.src.flora.draw + 2800 : this.reach + 2100)) { if (t.crowns) this.wood.drop(t.crowns); for (const m of t.blocks) { if (this.src.flora) { this.src.flora.remove(m); continue; } this.group.remove(m, m.userData.far); m.geometry.dispose(); m.userData.far.geometry.dispose(); } this.tiles.delete(key); }
    }
  }
  _list() { return this.listed || (this.listed = typeof DecompressionStream === 'undefined' ? Promise.resolve(null) : fetch(this.src.crowns + 'index.json?v=3').then((r) => (r.ok ? r.json() : null)).then((j) => j && { h: j.h && new Set(j.h), l: j.l && new Set(j.l), w: j.w }).catch(() => null)); }
  async _crowns(url, x0, z0) {
    const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), w = ((await this.listed) || {}).w || 8, n = b.byteLength / w, X = new Uint16Array(b, 0, n), Z = new Uint16Array(b, n * 2, n), C = new Uint8Array(b, n * 4), a = new Float32Array(n * 7);
    for (let i = 0, j = 0; i < n; i++, j += 7) { a[j] = x0 + X[i] / 64; a[j + 1] = z0 + Z[i] / 64; a[j + 2] = (C[i] & 127) / 24; a[j + 3] = C[n + i]; a[j + 4] = C[2 * n + i]; a[j + 5] = C[3 * n + i]; a[j + 6] = (C[i] >> 7) + (w > 8 ? C[4 * n + i] / 800 : 0); } return a;      // (conifer or not; behind the point the measured height, where a laser has measured it: metres / 200)
  }
  async _load(key) {
    this.tiles.set(key, { blocks: [] }); this.pending++;
    const [E, N] = key.split('-').map(Number);
    // the crowns of this tile, found ahead of time (tools/trees/crowns.py); looked for in the photo, as below, only where that list is missing
    const X = this.src.crowns && await this._list(), set = this.src.phone ? 'l' : 'h';
    if (X && X[set]) {
      if (!X[set].has(key)) { this.pending--; const t = this.tiles.get(key); if (t) t.count = 0; return; }
      const arr = await this._crowns(`${this.src.crowns}${set}/${key}.bin${X.w ? '?w=' + X.w : ''}`, E * 1000 - ORIGIN[0], ORIGIN[1] - (N + 1) * 1000).catch(() => null); if (arr) { this.pending--; this._grow(key, arr); return; }
    }
    try {
      let blob = null, low = false;
      if (this.hiKeys.has(key)) {
        const url = this.src.hiUrl ? this.src.hiUrl(key) : `${this.src.hiBase}${key}.webp`;
        if (url) blob = await fetch(url).then((r) => (r.ok ? r.blob() : null)).catch(() => undefined);
        if (blob === undefined) { this.tiles.delete(key); this.pending--; return; }      // the connection failed: try again later
      }
      if (!blob && this.src.tileBlob) { blob = await this.src.tileBlob(key); low = true; }
      if (blob === undefined) { this.tiles.delete(key); this.pending--; return; }       // photo bundle still loading: try again later
      if (!blob) { this.pending--; this.tiles.get(key).count = 0; return; }             // no photo here (outside the map)
      const bmp = await createImageBitmap(blob);
      (this.workers[(this.wi = (this.wi + 1) % this.workers.length)]).postMessage({ key, bmp, x0: E * 1000 - ORIGIN[0], z0: ORIGIN[1] - (N + 1) * 1000, blue: TREE_BLUE, allConifer: TREE_CONIFER, low }, [bmp]);
    } catch (e) { this.pending--; const t = this.tiles.get(key); if (t) t.count = 0; }
  }

  _grow(key, arr) {
    const t = this.tiles.get(key);
    if (!t) return;
    t.busy = true; (this.jobs = this.jobs || []).push({ key, t, g: this.src.flora ? this._growSlow(key, t, arr) : this._plant(key, t, arr) });
  }
  // (a few thousand trees at a time, spread over many frames, long before they are near enough to be seen)
  *_plant(key, t, arr) {
    // a map's own extra trees for this tile (same 7 numbers per tree), and places kept clear (rivers)
    if (this.extra) { const ex = this.extra(key); if (ex && ex.length) { const a2 = new Float32Array(arr.length + ex.length); a2.set(arr); a2.set(ex, arr.length); arr = a2; } }
    const buckets = new Map(), kinds = new Uint8Array(arr.length / 7);
    for (let i = 0, j = 0; i < arr.length; i += 7, j++) {
      if ((j & 255) === 255) yield;
      const x = arr[i], z = arr[i + 1];
      const u = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
      const wm = waterMask(x, z);
      if (wm && (SEA_IDS.has(wm) || (CHAPTER === 'normandy' && u > 0.1))) { kinds[j] = 255; continue; }   // no trees in the sea; only the odd one standing in the flooded marsh
      if (this.reject && this.reject(x, z)) { kinds[j] = 255; continue; }
      const kind = pickKind(this.groundAt(x, z) + BASE, arr[i + 6] > 0.5, arr[i + 3], arr[i + 4], arr[i + 5], arr[i + 2], x, z, u);
      kinds[j] = KINDS.indexOf(kind);
      const B = blockOf(kind), k = `${Math.floor(x / B)},${Math.floor(z / B)},${kind}`;
      (buckets.get(k) || buckets.set(k, []).get(k)).push(i);
    }
    const born = this.u.uTime.value, L = [];
    const made = [];
    for (const [k, list] of buckets) {
      yield;
      const [bi, bj, kind] = k.split(','), BLOCK = blockOf(kind);
      const sp = SPECIES_TREES[kind];
      const pos = new Float32Array(list.length * 4), col = new Float32Array(list.length * 4);
      let ymin = Infinity, ymax = -Infinity;
      for (let a = list.length - 1; a > 0; a--) { const b2 = Math.floor((Math.abs(Math.sin(a * 91.7 + +bi * 13.1 + +bj * 7.3) * 43758.5) % 1) * (a + 1)); [list[a], list[b2]] = [list[b2], list[a]]; }
      list.forEach((i, j) => {
        const x = arr[i], z = arr[i + 1], rad = arr[i + 2];
        const seed = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
        const g0 = this.groundAt(x, z), asl = g0 + BASE;
        const stunt = 1 - 0.55 * smooth(TREELINE - 500, TREELINE, asl);               // smaller towards the tree line
        const real = (arr[i + 6] - (arr[i + 6] > 0.5 ? 1 : 0)) * 200, h = real > 1 ? real : (sp.h[0] + rad * sp.h[1]) * (0.85 + 0.3 * seed) * stunt;      // (as tall as it really is; guessed from the crown where nobody has measured)
        const y = g0 - 0.3;
        pos.set([x, y, z, h], j * 4);
        col.set([arr[i + 3] / 255, arr[i + 4] / 255, arr[i + 5] / 255, seed], j * 4);
        ymin = Math.min(ymin, y); ymax = Math.max(ymax, y + h); L.push(x, y, z, h, arr[i + 3] / 255, arr[i + 4] / 255, arr[i + 5] / 255, seed, KINDS.indexOf(kind), (j + 0.5) / list.length);
      });
      const meta = new Float32Array(list.length * 2);
      // a patch found while still out of sight simply is there when it comes into view; only one
      // found right in front of the camera (a sudden jump, the first moments) dissolves in
      const cxb = (+bi + 0.5) * BLOCK, czb = (+bj + 0.5) * BLOCK;
      const unseen = !this.cam || Math.hypot(cxb - this.cam.x, czb - this.cam.z) > this.reach + BLOCK;
      for (let j = 0; j < list.length; j++) { meta[j * 2] = (j + 0.5) / list.length; meta[j * 2 + 1] = unseen ? -1e4 : born + Math.random() * 0.8; }
      const iPos = new THREE.InstancedBufferAttribute(pos, 4), iCol = new THREE.InstancedBufferAttribute(col, 4), iMeta = new THREE.InstancedBufferAttribute(meta, 2);
      const cx = (+bi + 0.5) * BLOCK, cz = (+bj + 0.5) * BLOCK;
      const sphere = new THREE.Sphere(new THREE.Vector3(cx, (ymin + ymax) / 2, cz), Math.hypot(BLOCK * 0.75, (ymax - ymin) / 2 + 20));
      // full trees near, the lighter version further out (same trees, same places)
      const mk = (base) => {
        const g = new THREE.InstancedBufferGeometry();
        for (const a of ['position', 'normal', 'uv', 'aTrunk']) g.setAttribute(a, base.attributes[a]);
        g.setAttribute('iPos', iPos); g.setAttribute('iCol', iCol); g.setAttribute('iMeta', iMeta);
        g.instanceCount = list.length; g.boundingSphere = sphere;
        return new THREE.Mesh(g, this.mat[kind]);
      };
      const m = mk(this.geo[kind]), far = mk(this.lite[kind]); m.userData.places = { iPos, iCol };
      m.userData.id = (this.ids = (this.ids || 0) + 1); m.userData.c = [cx, cz]; m.userData.top = ymax; m.userData.B = BLOCK; m.userData.n = list.length; m.userData.kind = kind; m.userData.far = far;
      m.visible = far.visible = false; made.push(m);
    }
    const crowns = []; yield* this.wood.add(L, crowns); if (this.tiles.get(key) !== t) { this.wood.drop(crowns); return; }
    for (const m of made) { this.group.add(m, m.userData.far); t.blocks.push(m); } t.crowns = crowns; t.count = arr.length / 7;
  }

  // the same trees as photographed ones (flora.js): spires and pines on the slopes, mixed groves lower down
  // (spread over many frames: a tile holds thousands of trees)
  *_growSlow(key, t, arr) {
    if (this.extra) { const ex = yield* this.extra(key); if (ex && ex.length) { const a2 = new Float32Array(arr.length + ex.length); a2.set(arr); a2.set(ex, arr.length); arr = a2; } }
    yield* this._growReal(t, arr);
  }
  _work() {
    const J = this.jobs, t0 = performance.now(), ms = this.loading ? 24 : this.src.flora || !J || !J.length ? 1.8 : J[0].near ? 7 : 2;      // (sooner when the place is close: after a jump, or on a fast flight)
    if (!this.src.flora && J && J.length && (this.tick & 7) === 0) { const c = this.cam; for (const j of J) { const [E, N] = j.key.split('-').map(Number); j.d = Math.hypot(E * 1000 + 500 - ORIGIN[0] - c.x, ORIGIN[1] - N * 1000 - 500 - c.z); j.near = j.d - 700 < this.reach; } if (!J[0].on) J.sort((a, b) => a.d - b.d); if (J.length) J[0].on = true; }
    while (J && J.length && performance.now() - t0 < ms) if (this.tiles.get(J[0].key) !== J[0].t || J[0].g.next().done) { J[0].t.busy = false; J.shift(); }
  }
  *_growReal(t, arr) {
    const F = this.src.flora, M = new Map(), K = F.kinds, vn = valueNoise;
    for (let i = 0; i < arr.length; i += 7) {
      if (i % 224 === 217) yield;
      const x = arr[i], z = arr[i + 1], rad = arr[i + 2]; if (this.reject && this.reject(x, z)) continue; if (waterMask(x, z)) continue;
      const u = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1, u2 = (u * 91.7) % 1, u3 = (u * 517.3) % 1, gv = vn(x * 0.006, z * 0.006), y = this.groundAt(x, z);
      const k = u2 < 0.3 ? (u3 < 0.5 ? K.firA : K.firB) : u2 < 0.36 ? K.firC : u2 < 0.7 ? [K.yfirA, K.yfirB, K.yfirC][Math.floor(u3 * 3)] : u2 < 0.86 ? (u3 < 0.5 ? K.pineA : K.pineB) : u2 < 0.93 ? K.small : gv > 0.55 && u3 < 0.35 ? K.jaca : K.islA;
      const h = (k === K.islA ? 6 : k === K.small ? 7 : k === K.jaca ? 11 : k <= K.firC ? 15 : 10) + rad * (k <= K.firC ? 3.2 : 2) + u3 * 6, key = `${Math.floor(x / 500)},${Math.floor(z / 500)}`;
      const L = M.get(key) || M.set(key, []).get(key); L.push([x, y - 0.3, z, h * (0.75 + 0.5 * u), k, u * 6.28, u, (u2 - 0.5) * 0.08, (u3 - 0.5) * 0.08, 0.9 + 0.3 * u3]);
      for (let q = 0; q < 2; q++) { const a = (u * 37 + q * 2.4) % 6.28, d = 4 + ((u3 * 53 + q * 0.37) % 1) * 15, x2 = x + Math.cos(a) * d, z2 = z + Math.sin(a) * d; if (waterMask(x2, z2)) continue; L.push([x2, this.groundAt(x2, z2) - 0.2, z2, 1.6 + 3.2 * ((u2 * 19 + q * 0.5) % 1), q ? K.bush : K.shrub, a, (u * 71 + q * 0.31) % 1, 0, 0, 1.25]); }      // scrub gathered round each tree
    }
    for (const l of M.values()) { const m = F.plants(l); if (m) { m.userData.n = l.length; m.userData.kind = 'real'; t.blocks.push(m); } yield; } t.count = arr.length / 7;
  }

  update(cam) {
    this.cam = cam; if (this.src.flora) { this._work(); if ((this.tick = (this.tick + 1) % 15) === 0) this._stream(cam); return; }
    this._work(); this.draw = this.wood.ready ? Math.min(this.near, this.reach) : Math.min(this.reach, 800); this.uDraw.value = this.draw;
    if ((this.tick = (this.tick + 1) % 15) === 0) this._stream(cam);
    for (const t of this.tiles.values()) for (const m of t.blocks) {
      const d = Math.hypot(m.userData.c[0] - cam.x, m.userData.c[1] - cam.z), far = m.userData.far;
      const B = m.userData.B || BLOCK, shown = !this.wood.ready && d < this.draw + B * 0.75, near = d < this.fullTo + (B - BLOCK) * 0.6;
      m.visible = shown && near; far.visible = shown && !near;
      const dn = Math.max(0, d - B * 0.72);
      const dens = dn < 260 ? 1 : Math.max(0.3, 1 - 0.7 * (dn - 260) / Math.max(1, Math.max(this.draw, 550) - 260));
      far.geometry.instanceCount = m.geometry.instanceCount = Math.max(1, Math.min(m.userData.n, Math.ceil(m.userData.n * (dens + 0.08))));
    }
    for (const t of this.tiles.values()) if (t.crowns) this.wood.update(cam, this.reach, t.crowns);
    if (this.dir) this.wood.close(cam, this.dir, this.near, this.most, this.tiles);
  }
  // the same trees as the sun sees them (lightfx.js): the plain shapes, the crowns' gaps cut out
  shades(x, z, R) {
    if (this.src.flora) return []; const L = [];
    if (!this.dark) this.dark = new THREE.ShaderMaterial({ side: THREE.DoubleSide, colorWrite: false, uniforms: { uAtlas: { value: this.atlas } },
      vertexShader: 'attribute vec4 iPos, iCol; attribute float aTrunk; varying vec2 vUv; varying float vT; void main(){ float h = iPos.w, s = iCol.w, a = s * 6.2831; mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a)); vec3 p = position; p.xz = R * p.xz; p *= vec3(h * (0.88 + 0.24 * s), h, h * (0.88 + 0.24 * fract(s * 7.0))); vUv = uv; vT = aTrunk; gl_Position = projectionMatrix * viewMatrix * vec4(iPos.xyz + p, 1.0); }',
      fragmentShader: 'uniform sampler2D uAtlas; varying vec2 vUv; varying float vT; void main(){ if (vT < 0.5 && texture2D(uAtlas, vUv).a < 0.35) discard; gl_FragColor = vec4(1.0); }' });
    for (const t of this.tiles.values()) for (const m of t.blocks) { const u = m.userData; if (!u.far || Math.abs(u.c[0] - x) > R + u.B * 0.5 || Math.abs(u.c[1] - z) > R + u.B * 0.5 || (this.cam && Math.hypot(u.c[0] - this.cam.x, u.c[1] - this.cam.z) > Math.max(this.draw, Math.min(550, this.reach)))) continue; const q = u.dark || (u.dark = new THREE.Mesh(u.far.geometry, this.dark)); q.frustumCulled = false; L.push(q); }
    return L;
  }
  // are the trees within the drawing distance all found? (the loading screen waits for this)
  readyNear(cam) {
    if (!this.hiKeys) return false;
    if (this.wood && !this.wood.ready && !this.wood.failed) return false; const r = this.reach + 150;
    for (let E = Math.floor((cam.x - r + ORIGIN[0]) / 1000); E <= Math.floor((cam.x + r + ORIGIN[0]) / 1000); E++)
      for (let N = Math.floor((ORIGIN[1] - cam.z - r) / 1000); N <= Math.floor((ORIGIN[1] - cam.z + r) / 1000); N++) {
        const t = this.tiles.get(`${E}-${N}`), cx = E * 1000 + 500 - ORIGIN[0], cz = ORIGIN[1] - N * 1000 - 500;
        if (Math.hypot(cx - cam.x, cz - cam.z) - 700 > r) continue;
        if (!t || t.count === undefined || t.busy) return false;
      }
    return true;
  }
  // what has to be made ready before the flight (main.js, warmUp)
  *warm() { const W = this.wood; if (W && W.ready) { for (const k in W.models) yield [W.models[k], W.nearMat[k]]; yield [this.geo.spruce, W.mat]; } else for (const k in this.mat) yield [this.geo[k], this.mat[k]]; }
  // how many trees of each kind are loaded (for the settings readout and tests)
  census() { const c = {}; for (const t of this.tiles.values()) for (const m of t.blocks) c[m.userData.kind] = (c[m.userData.kind] || 0) + m.userData.n; return c; }

  _material(kind) {
    const u = this.u, sp = SPECIES_TREES[kind];
    const v3 = (a) => `vec3(${a.map((x) => x.toFixed(3)).join(', ')})`;
    return new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: u.uSunDir, uSunColor: u.uSunColor, uSkyColor: u.uSkyColor, uHaze: u.uHaze, uWallTex: u.uWallTex, uWallRect: u.uWallRect, uWallOn: u.uWallOn, uGold: u.uGold, uMistTex: u.uMistTex, uMistRect: u.uMistRect, uMistOn: u.uMistOn, uFogDensity: u.uFogDensity, uDamp: u.uDamp, uLandTex: u.uLandTex, uLandRect: u.uLandRect, uLandOn: u.uLandOn, uBncTex: u.uBncTex, uBncRect: u.uBncRect, uBncOn: u.uBncOn,
        uNoiseTex: u.uNoiseTex, uTime: u.uTime, uCloudWind: u.uCloudWind, uCloudCover: u.uCloudCover, uPhotoLight: u.uPhotoLight, uNight: u.uNight,
        uSeason: u.uSeason, uWet: u.uWet, uSnowLine: u.uSnowLine, uFlash: u.uFlash, uDraw: this.uDraw, uAtlas: { value: this.atlas },
      },
      side: THREE.DoubleSide,
      defines: { FALL: sp.fall || 0 },
      vertexShader: /* glsl */`
        attribute vec4 iPos; attribute vec4 iCol; attribute float aTrunk; attribute vec2 iMeta;
        uniform float uDraw;
        ${NOISE}
        ${ATMOS}
        ${WIND}
        ${BOUNCE}
        varying vec4 vB; varying vec3 vW; varying vec3 vN; varying vec4 vCol; varying float vTrunk; varying float vY; varying vec2 vUv; varying float vFade; varying float vCs; varying float vLs;
        void main() {
          float h = iPos.w, seed = iCol.w;
          float d = length(iPos.xz - cameraPosition.xz);
          // fade (dissolve, not shrink) towards the edge of the drawn area, when thinned out with
          // distance, and when a new patch of forest first appears
          float edge = 1.0 - smoothstep(uDraw * 0.72, uDraw, d + seed * 60.0);
          float dens = d < 260.0 ? 1.0 : max(0.3, 1.0 - 0.7 * (d - 260.0) / max(1.0, uDraw - 260.0));
          float thin = 1.0 - smoothstep(dens - 0.12, dens, iMeta.x);
          float born = smoothstep(0.0, 1.8, uTime - iMeta.y);
          vFade = edge * thin * born;
          // fully faded (thinned out, beyond the drawn area): no triangles at all, rather than
          // drawing the whole tree and dissolving every pixel of it
          if (vFade <= 0.001) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
          vCs = cloudShadow(iPos.xz);                         // cloud shadows are hundreds of metres across: once per tree
          vLs = landSun(iPos.xz); vB = bounceAt(iPos.xz);
          float ang = seed * 6.2831;
          mat2 R = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
          vec3 p = position; p.xz = R * p.xz;
          vec3 local = p * vec3(h * (0.88 + 0.24 * seed), h, h * (0.88 + 0.24 * fract(seed * 7.0)));
          local.xz += treeWind(iPos.xz, h, seed, gust(iPos.xz), 0.8) * position.y * position.y;
          vec3 w = iPos.xyz + local;
          vW = w; vY = position.y; vTrunk = aTrunk; vCol = iCol; vUv = uv;
          vec3 nn = normal; nn.xz = R * nn.xz; vN = nn;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */`
        ${NOISE}
        ${ATMOS}
        uniform vec3 uPhotoLight; uniform vec4 uSeason; uniform float uWet, uNight; uniform float uSnowLine; uniform float uFlash; uniform sampler2D uAtlas;
        varying vec3 vW; varying vec3 vN; varying vec4 vCol; varying float vTrunk; varying float vY; varying vec2 vUv; varying float vFade; varying float vCs; varying float vLs;
        varying vec4 vB;
        ${BNC}
        float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
        void main() {
          if (vFade < 0.999 && dither(gl_FragCoord.xy) > vFade) discard;
          float seed = vCol.a;
          vec4 tx = vTrunk > 0.5 ? vec4(1.0) : texture2D(uAtlas, vUv);
          // foliage keeps its body in the distance (mipmapped alpha would thin the crowns)
          float lod = log2(max(max(fwidth(vUv.x), fwidth(vUv.y)) * 1024.0, 1.0));
          float a = tx.a * (1.0 + lod * 0.45);
          #if FALL > 0
          float bare = uSeason.y;                                 // winter: leaves (or larch needles) gone
          a *= 1.0 - bare * 0.85;
          #endif
          if (vTrunk < 0.5 && a < 0.5) discard;
          vec3 n = normalize(vN);
          if (!gl_FrontFacing && vTrunk < 0.5) n = -n * 0.3 + normalize(vN) * 0.7;
          // colour: the species' own foliage, nudged towards the crown's colour in the photo
          vec3 tint = pow(${v3(sp.tint)}, vec3(2.2));
          vec3 photo = pow(clamp(vCol.rgb * 1.05, 0.0, 1.0), vec3(2.2));
          float green = smoothstep(0.005, 0.04, vCol.g - max(vCol.r, vCol.b) * 0.97);
          float pl = dot(photo, vec3(0.3, 0.59, 0.11)), tl = dot(tint, vec3(0.3, 0.59, 0.11));
          vec3 own = photo * clamp(tl / max(pl, 1e-4), 0.6, 2.2);
          vec3 base = mix(tint, own, green * 0.5) * (0.95 + 0.3 * seed);
          float lumT = dot(tx.rgb, vec3(0.33));
          vec3 col = base * (0.55 + 0.9 * lumT);
          col *= mix(0.62, 1.0, smoothstep(0.05, 0.85, vY));     // lower branches in the crown's own shade
          #if FALL == 1
          vec3 autumn = mix(pow(vec3(0.66, 0.4, 0.1), vec3(2.2)), pow(vec3(0.58, 0.2, 0.06), vec3(2.2)), step(0.6, seed)) * (0.6 + 0.7 * lumT);
          col = mix(col, autumn, uSeason.x * 0.85);
          #elif FALL == 2
          col = mix(col, pow(vec3(0.78, 0.55, 0.16), vec3(2.2)) * (0.6 + 0.7 * lumT), uSeason.x * 0.9);   // larch turns gold
          #endif
          #if FALL > 0
          // bare in winter: what remains of the crown is fine twigs, grey-brown, not green
          col = mix(col, pow(vec3(0.36, 0.31, 0.27), vec3(2.2)) * (0.7 + 0.6 * lumT), uSeason.y);
          #endif
          if (vTrunk > 0.5) col = pow(${v3(sp.bark)}, vec3(2.2)) * (0.45 + 0.3 * vnoise(vec2(atan(vN.z, vN.x) * 3.0, vW.y * 1.7)));   // in the crown's shade
          // snow on the upper sides of the branches
          float fresh = uSeason.w * smoothstep(uSnowLine - 120.0, uSnowLine + 120.0, vW.y);
          // only the top of each spray holds snow, in clumps: the dark needles still show between
          float clump = smoothstep(0.35, 0.7, vnoise(vUv * 9.0 + seed * 13.0));
          float snow = max(uSeason.y * 0.55, fresh * 0.75) * smoothstep(0.62, 0.95, n.y + lumT * 0.2) * mix(0.35, 1.0, clump) * (1.0 - vTrunk);
          col = mix(col, pow(vec3(0.78, 0.81, 0.87), vec3(2.2)), clamp(snow, 0.0, 1.0));
          col *= 1.0 - 0.15 * uWet;
          float sun = max(dot(n, uSunDir), 0.0);
          float cs = vCs;
          vec3 light = uPhotoLight * ((0.32 + 0.12 * n.y) * bncSky(vB, n) + 0.6 * sun * vLs * (1.0 - 0.6 * cs)) * (1.0 - 0.15 * cs) * mix(vec3(0.72, 0.8, 0.95), vec3(1.0), vLs) + uPhotoLight * bncLight(vB, n);
          light += vec3(1.5, 1.6, 2.0) * uFlash;${CITY ? ` light = light * 1.2 + vec3(1.5, 1.05, 0.60) * uNight * (0.35 + 0.65 * smoothstep(0.6, -0.8, n.y));` : ''}
          vec3 c = applyHaze(col * light, vW);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }
}
