// Radar (top right): heading-up map of the flock's surroundings. Shows lone birds
// waiting to join, thermals, wind streams, the route, and an arrow to the stage goal.
import { DRAFTS } from './world.js';
import { LONE_SPOTS, THERMALS, LANE_LINES, ROUTE, GOAL, groundAt, waterLevelAt, MAP } from './world.js';
import { FALLS, LANDMARKS } from './places.js';

const RANGE = 2200; // metres from centre to rim

// Terrain under the radar: shaded relief with contour lines every 100 m (bolder every 500 m)
// and lakes in blue, for a square of ground around the flock. Built a few rows per frame so it
// never stalls the game, and rebuilt when the flock has moved well away from its centre.
const TER_HALF = RANGE * 1.45, TER_N = 150;
class TerrainTile {
  constructor() { this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = TER_N * 2; this.ready = null; this.job = null; }
  update(x, z) {
    if (!this.job && (!this.ready || Math.hypot(x - this.ready.x, z - this.ready.z) > TER_HALF * 0.35)) {
      this.job = { x, z, row: 0, h: new Float32Array(TER_N * TER_N), w: new Uint8Array(TER_N * TER_N) };
    }
    const J = this.job; if (!J) return;
    const step = (2 * TER_HALF) / (TER_N - 1), t0 = performance.now();
    while (J.row < TER_N && performance.now() - t0 < 3) {
      const z = J.z - TER_HALF + J.row * step;
      for (let i = 0; i < TER_N; i++) {
        const x = J.x - TER_HALF + i * step, g = groundAt(x, z), k = J.row * TER_N + i;
        const out = MAP && (x < MAP.x0 || x > MAP.x1 || z > MAP.z0 || z < MAP.z1);
        J.h[k] = g; J.w[k] = out ? 2 : waterLevelAt(x, z) >= g - 0.5 ? 1 : 0;
      }
      J.row++;
    }
    if (J.row >= TER_N) { this._paint(J); this.ready = { x: J.x, z: J.z }; this.job = null; }
  }
  _paint(J) {
    const N = TER_N, g = this.cv.getContext('2d'), sc = this.cv.width / N, H = J.h;
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k < H.length; k++) { if (J.w[k]) continue; lo = Math.min(lo, H[k]); hi = Math.max(hi, H[k]); }
    if (!isFinite(lo)) { lo = 0; hi = 1; }
    const img = g.createImageData(N, N), d = img.data;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, o = k * 4;
      if (J.w[k] === 2) { d[o + 3] = 0; continue; }
      if (J.w[k]) { d[o] = 40; d[o + 1] = 110; d[o + 2] = 160; d[o + 3] = 150; continue; }
      // hillshade from the north-west, tinted low (green-grey) to high (pale)
      const hx = H[j * N + Math.min(N - 1, i + 1)] - H[j * N + Math.max(0, i - 1)], hz = H[Math.min(N - 1, j + 1) * N + i] - H[Math.max(0, j - 1) * N + i];
      const shade = Math.max(-1, Math.min(1, (-hx - hz) / 160));
      const t = (H[k] - lo) / Math.max(1, hi - lo);
      d[o] = 70 + t * 110 + shade * 35; d[o + 1] = 84 + t * 100 + shade * 35; d[o + 2] = 78 + t * 100 + shade * 35; d[o + 3] = 95;
    }
    const tmp = document.createElement('canvas'); tmp.width = tmp.height = N; tmp.getContext('2d').putImageData(img, 0, 0);
    g.clearRect(0, 0, this.cv.width, this.cv.height);
    g.imageSmoothingEnabled = true; g.drawImage(tmp, 0, 0, this.cv.width, this.cv.height);
    // contour lines (marching squares on the height grid)
    for (const [every, alpha, lw] of [[100, 0.22, 0.8], [500, 0.5, 1.4]]) {
      g.beginPath();
      for (let lev = Math.ceil(lo / every) * every; lev <= hi; lev += every) {
        for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
          const a = H[j * N + i], b = H[j * N + i + 1], c = H[(j + 1) * N + i + 1], e = H[(j + 1) * N + i];
          const m = (a > lev) | ((b > lev) << 1) | ((c > lev) << 2) | ((e > lev) << 3);
          if (m === 0 || m === 15 || J.w[j * N + i] === 2 || J.w[(j + 1) * N + i + 1] === 2) continue;
          const pts = [];
          const ed = (p, q, x0, y0, x1, y1) => { if ((p > lev) !== (q > lev)) { const f = (lev - p) / (q - p); pts.push([(x0 + (x1 - x0) * f + 0.5) * sc, (y0 + (y1 - y0) * f + 0.5) * sc]); } };
          ed(a, b, i, j, i + 1, j); ed(b, c, i + 1, j, i + 1, j + 1); ed(c, e, i + 1, j + 1, i, j + 1); ed(e, a, i, j + 1, i, j);
          for (let q = 0; q + 1 < pts.length; q += 2) { g.moveTo(pts[q][0], pts[q][1]); g.lineTo(pts[q + 1][0], pts[q + 1][1]); }
        }
      }
      g.strokeStyle = `rgba(255, 244, 220, ${alpha})`; g.lineWidth = lw; g.stroke();
    }
  }
}

export class Radar {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d');
    this.size = 0; this.ter = new TerrainTile();
  }

  _fit() {
    if (!this.size || (this.tick = (this.tick || 0) + 1) % 40 === 0) this.css = this.cv.clientWidth || 150;      // asking the page for sizes is slow
    const css = this.css, dpr = Math.min(2, devicePixelRatio || 1);
    if (this.size !== css * dpr) { this.size = css * dpr; this.cv.width = this.cv.height = this.size; }
    return dpr;
  }

  draw(A, yaw, birds, t, ex = {}) {
    const dpr = this._fit(), g = this.g, S = this.size, R = S / 2 - 3 * dpr, C = S / 2;
    const k = R / RANGE;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    // world -> radar: forward (heading) is up
    const P = (x, z) => {
      const dx = x - A.pos.x, dz = z - A.pos.z;
      const right = dx * cy + dz * sy, fwd = dx * sy - dz * cy;
      return [C + right * k, C - fwd * k, Math.hypot(right, fwd)];
    };
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath(); g.arc(C, C, R, 0, Math.PI * 2);
    g.fillStyle = 'rgba(14, 22, 30, 0.42)'; g.fill();
    g.lineWidth = 1 * dpr; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.stroke();
    g.clip();
    // terrain: the world-aligned relief tile, turned so the flock's heading is up
    this.ter.update(A.pos.x, A.pos.z);
    if (this.ter.ready) {
      const T = this.ter.ready;
      g.save();
      g.setTransform(cy * k, -sy * k, sy * k, cy * k, C, C);
      g.drawImage(this.ter.cv, T.x - TER_HALF - A.pos.x, T.z - TER_HALF - A.pos.z, 2 * TER_HALF, 2 * TER_HALF);
      g.restore();
    }
    // range rings
    g.strokeStyle = 'rgba(255,255,255,0.1)';
    for (const r of [0.33, 0.66]) { g.beginPath(); g.arc(C, C, R * r, 0, Math.PI * 2); g.stroke(); }

    // route
    if (ROUTE) {
      g.beginPath(); let first = true;
      for (let i = 0; i < ROUTE.length; i += 2) {
        const [x, y, d] = P(ROUTE[i][0], ROUTE[i][1]);
        if (d > RANGE * 1.6) { first = true; continue; }
        if (first) g.moveTo(x, y); else g.lineTo(x, y); first = false;
      }
      g.strokeStyle = 'rgba(255, 236, 190, 0.28)'; g.lineWidth = 2 * dpr; g.setLineDash([4 * dpr, 4 * dpr]); g.stroke(); g.setLineDash([]);
    }
    // wind streams
    g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(170, 215, 255, 0.4)'; g.lineCap = 'round';
    for (const L of LANE_LINES) {
      g.beginPath(); let first = true, on = false;
      for (const p of L.pts) {
        const [x, y, d] = P(p[0], p[1]);
        if (d > RANGE * 1.3) { first = true; continue; }
        if (first) g.moveTo(x, y); else g.lineTo(x, y); first = false; on = true;
      }
      if (on) g.stroke();
      // flow arrow mid-lane
      const m = Math.floor(L.pts.length / 2), a = L.pts[m - 1], b = L.pts[m + 1];
      if (a && b) {
        const [x0, y0, d] = P(a[0], a[1]), [x1, y1] = P(b[0], b[1]);
        if (d < RANGE) { const an = Math.atan2(y1 - y0, x1 - x0); arrow(g, (x0 + x1) / 2, (y0 + y1) / 2, an, 5 * dpr, 'rgba(190,225,255,0.75)'); }
      }
    }
    // the winds down the side streets: thin
    g.lineWidth = 1.2 * dpr; g.strokeStyle = 'rgba(190, 225, 255, 0.34)';
    for (const D of DRAFTS) {
      if (!D.side) continue; g.beginPath(); let first = true, on = false;
      for (let k = 0; k < D.pts.length; k += 4) { const [x, y, d] = P(D.pts[k][0], D.pts[k][1]); if (d > RANGE) { first = true; continue; } if (first) g.moveTo(x, y); else g.lineTo(x, y); first = false; on = true; }
      if (on) g.stroke();
    }
    // canyon drafts: warm gold, with the flow arrow near the mouth
    g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(255, 214, 140, 0.7)';
    for (const D of DRAFTS) {
      if (D.side) continue;
      g.beginPath(); let first = true, on = false;
      for (let k = 0; k < D.pts.length; k += 3) {
        const [x, y, d] = P(D.pts[k][0], D.pts[k][1]);
        if (d > RANGE * 1.3) { first = true; continue; }
        if (first) g.moveTo(x, y); else g.lineTo(x, y); first = false; on = true;
      }
      if (on) g.stroke();
      const a = D.pts[6], b = D.pts[12];
      if (a && b) {
        const [x0, y0, d] = P(a[0], a[1]), [x1, y1] = P(b[0], b[1]);
        if (d < RANGE) arrow(g, (x0 + x1) / 2, (y0 + y1) / 2, Math.atan2(y1 - y0, x1 - x0), 6 * dpr, 'rgba(255, 225, 160, 0.95)');
      }
    }
    // thermals
    for (const th of THERMALS) {
      const [x, y, d] = P(th.x, th.z);
      if (d > RANGE * 1.05) continue;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + th.x);
      g.beginPath(); g.arc(x, y, Math.max(4 * dpr, th.r * k), 0, Math.PI * 2);
      g.fillStyle = `rgba(255, 170, 80, ${0.18 + pulse * 0.12})`; g.fill();
      g.strokeStyle = 'rgba(255, 190, 110, 0.85)'; g.lineWidth = 1.3 * dpr; g.stroke();
      g.beginPath(); g.moveTo(x, y + 3 * dpr); g.lineTo(x, y - 3 * dpr); g.moveTo(x - 2.4 * dpr, y - 0.6 * dpr); g.lineTo(x, y - 3 * dpr); g.lineTo(x + 2.4 * dpr, y - 0.6 * dpr); g.stroke();
    }
    // waterfalls and landmarks in range (small icons; names are on the big map)
    for (const f of FALLS) {
      const [x, y, d] = P(f.x, f.z);
      if (d < RANGE * 0.97) fallIcon(g, x, y, 5.5 * dpr);
    }
    for (const L of LANDMARKS) {
      if (['village', 'lake', 'area', 'water', 'street'].includes(L.type) || L.from) continue;
      const [x, y, d] = P(L.x, L.z);
      if (d < RANGE * 0.97) placeIcon(g, x, y, L.type, 4.5 * dpr);
    }
    // hunting grounds found so far: faint red discs
    for (const z of ex.zones || []) {
      const [x, y, d] = P(z.x, z.z);
      if (d > RANGE + z.r) continue;
      g.beginPath(); g.arc(x, y, z.r * k, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255, 70, 50, 0.13)'; g.fill(); g.strokeStyle = 'rgba(255, 90, 70, 0.6)'; g.lineWidth = 1.2 * dpr; g.setLineDash([3 * dpr, 3 * dpr]); g.stroke(); g.setLineDash([]);
    }
    // weather balloons: small grey circles
    for (const b of ex.balloons || []) {
      const [x, y, d] = P(b.x, b.z);
      if (d > RANGE * 0.97) continue;
      g.beginPath(); g.arc(x, y, 2.6 * dpr, 0, Math.PI * 2); g.strokeStyle = 'rgba(225,230,235,0.8)'; g.lineWidth = 1.2 * dpr; g.stroke();
    }
    // ships offshore (Normandy): small grey hulls
    for (const s of ex.ships || []) {
      const [x, y, d] = P(s.x, s.z); if (d > RANGE * 0.97) continue;
      g.save(); g.translate(x, y); g.rotate(s.heading - yaw - Math.PI / 2); g.fillStyle = 'rgba(190, 200, 210, 0.55)';
      const L = Math.max(2.2, s.len * k * 0.5) , W = Math.max(0.9, L * 0.2); g.beginPath(); g.moveTo(L, 0); g.lineTo(L * 0.4, -W); g.lineTo(-L, -W); g.lineTo(-L, W); g.lineTo(L * 0.4, W); g.closePath(); g.fill(); g.restore();
    }
    // the war in the air (Normandy): Allied aircraft pale blue-white, German red, bombers bigger
    for (const a of ex.planes || []) {
      const [x, y, d] = P(a.x, a.z); if (d > RANGE * 0.97) continue;
      plane(g, x, y, a.heading - yaw - Math.PI / 2, (a.big ? 6 : 4.6) * dpr, a.side === 'axis' ? 'rgba(255, 96, 80, 0.95)' : 'rgba(200, 228, 255, 0.92)');
    }
    // an aircraft passing
    if (ex.plane) {
      const [x, y, d] = P(ex.plane.x, ex.plane.z);
      if (d < RANGE) { const an = ex.plane.heading - yaw - Math.PI / 2; plane(g, x, y, an, 6 * dpr); }
    }
    g.restore();
    // the predator: a red marker (pulsing when it's after you)
    if (ex.hunter) {
      const [x, y, d] = P(ex.hunter.x, ex.hunter.z);
      const hot = ex.hunter.state === 'stalk' || ex.hunter.state === 'attack';
      if (d < RANGE) {
        const pr = hot ? 0.5 + 0.5 * Math.sin(t * 10) : 0;
        g.beginPath(); g.arc(x, y, (3.5 + pr * 2) * dpr, 0, Math.PI * 2); g.fillStyle = hot ? '#ff5040' : 'rgba(255,110,90,0.8)'; g.fill();
        if (hot) { g.beginPath(); g.arc(x, y, (7 + pr * 3) * dpr, 0, Math.PI * 2); g.strokeStyle = 'rgba(255,80,60,0.6)'; g.lineWidth = 1.2 * dpr; g.stroke(); }
      } else if (hot) {
        const an = Math.atan2(y - C, x - C);
        arrow(g, C + Math.cos(an) * (R - 8 * dpr), C + Math.sin(an) * (R - 8 * dpr), an, 7 * dpr, '#ff5040', true);
      }
    }

    // lone birds: dots inside range, small ticks on the rim when further away (nearest few)
    const lone = birds.filter((b) => b.kind === 'lone').map((b) => ({ b, p: P(b.pos.x, b.pos.z) })).sort((a, b) => a.p[2] - b.p[2]);
    lone.forEach(({ p }, i) => {
      const [x, y, d] = p;
      const pulse = 0.6 + 0.4 * Math.sin(t * 3 + i);
      if (d < RANGE) {
        g.beginPath(); g.arc(x, y, 3.2 * dpr, 0, Math.PI * 2); g.fillStyle = `rgba(255,255,255,${0.75 + 0.25 * pulse})`; g.fill();
        g.beginPath(); g.arc(x, y, (5 + pulse * 2.5) * dpr, 0, Math.PI * 2); g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 1 * dpr; g.stroke();
      } else if (i < 3) {
        const an = Math.atan2(y - C, x - C);
        g.beginPath(); g.arc(C + Math.cos(an) * (R - 4 * dpr), C + Math.sin(an) * (R - 4 * dpr), 2.2 * dpr, 0, Math.PI * 2);
        g.fillStyle = 'rgba(255,255,255,0.6)'; g.fill();
      }
    });

    // goal arrow on the rim
    const [gx, gy, gd] = P(GOAL.x, GOAL.z);
    if (gd < RANGE) { star(g, gx, gy, 6 * dpr); }
    else {
      const an = Math.atan2(gy - C, gx - C);
      arrow(g, C + Math.cos(an) * (R - 9 * dpr), C + Math.sin(an) * (R - 9 * dpr), an, 9 * dpr, '#ffd46b', true);
    }
    // north tick
    const [nx, ny] = P(A.pos.x, A.pos.z - 1e6);
    const na = Math.atan2(ny - C, nx - C);
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = `${9 * dpr}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', C + Math.cos(na) * (R - 8 * dpr), C + Math.sin(na) * (R - 8 * dpr));
    // the flock
    arrow(g, C, C, -Math.PI / 2, 7 * dpr, '#ffffff', true);
  }
}

function arrow(g, x, y, an, s, col, solid) {
  g.save(); g.translate(x, y); g.rotate(an);
  g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.7, s * 0.6); g.lineTo(-s * 0.35, 0); g.lineTo(-s * 0.7, -s * 0.6); g.closePath();
  g.fillStyle = col; g.fill();
  if (solid) { g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.stroke(); }
  g.restore();
}
function star(g, x, y, s) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.45 : s, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  g.closePath(); g.fillStyle = '#ffd46b'; g.fill();
}

// a waterfall: three short blue-white falling lines over a little splash
export function fallIcon(g, x, y, s) {
  g.save(); g.lineCap = 'round';
  g.beginPath(); g.arc(x, y, s * 1.05, 0, Math.PI * 2); g.fillStyle = 'rgba(20, 60, 90, 0.75)'; g.fill();
  g.strokeStyle = '#bfe8ff'; g.lineWidth = s * 0.26;
  for (const o of [-0.45, 0, 0.45]) { g.beginPath(); g.moveTo(x + o * s, y - s * 0.6); g.lineTo(x + o * s, y + s * 0.25); g.stroke(); }
  g.beginPath(); g.moveTo(x - s * 0.7, y + s * 0.55); g.quadraticCurveTo(x, y + s * 0.2, x + s * 0.7, y + s * 0.55); g.stroke();
  g.restore();
}
export function placeIcon(g, x, y, type, s) {
  g.save();
  g.fillStyle = { castle: '#e8c9a0', peak: '#f2f2f2', lake: '#7fd3ff', village: '#ffe2a8', rock: '#c9b49a', tower: '#cfe3f2', park: '#9fe0a0', landmark: '#ffd59a', river: '#7fd3ff', whale: '#bfe8ff', rail: '#ffb08f' }[type] || '#fff';
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1;
  g.beginPath();
  if (type === 'peak') { g.moveTo(x, y - s); g.lineTo(x + s, y + s * 0.7); g.lineTo(x - s, y + s * 0.7); }
  else if (type === 'tower') { g.rect(x - s * 0.35, y - s * 1.1, s * 0.7, s * 2.0); }
  else if (type === 'castle') { g.rect(x - s * 0.8, y - s * 0.4, s * 1.6, s * 1.1); g.rect(x - s * 0.8, y - s, s * 0.45, s * 0.6); g.rect(x + s * 0.35, y - s, s * 0.45, s * 0.6); }
  else if (type === 'whale') {
    // a whale's tail rising from the water
    g.moveTo(x, y + s * 0.9); g.quadraticCurveTo(x + s * 0.1, y, x + s * 1.1, y - s * 0.8); g.quadraticCurveTo(x + s * 0.5, y - s * 0.35, x, y - s * 0.25);
    g.quadraticCurveTo(x - s * 0.5, y - s * 0.35, x - s * 1.1, y - s * 0.8); g.quadraticCurveTo(x - s * 0.1, y, x, y + s * 0.9);
  }
  else { g.arc(x, y, s * 0.75, 0, Math.PI * 2); }
  g.fill(); g.stroke();
  g.restore();
}

function plane(g, x, y, an, s, col = 'rgba(255,255,255,0.85)') {
  g.save(); g.translate(x, y); g.rotate(an); g.fillStyle = col;
  g.beginPath(); g.moveTo(s, 0); g.lineTo(-s, -0.18 * s); g.lineTo(-s, 0.18 * s); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(0.15 * s, 0); g.lineTo(-0.3 * s, -0.95 * s); g.lineTo(-0.45 * s, -0.95 * s); g.lineTo(-0.25 * s, 0); g.lineTo(-0.45 * s, 0.95 * s); g.lineTo(-0.3 * s, 0.95 * s); g.closePath(); g.fill();
  g.restore();
}
