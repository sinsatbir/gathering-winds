// The Auto camera: it looks at where the flock is and picks the view that shows the place best. Straight down on turquoise
// water and patterned fields, from behind and above over open country, low behind the birds where mountains fill the sky, and
// through the bird's own eyes down gorges and between trees. Known places have a view of their own (PLAN); everywhere else
// it is worked out from the land around. It changes seldom, never in the middle of a turn, and always by a glide.
import { CHAPTER, AT, ROUTE_LENGTH, progress, groundAt, waterMask } from './world.js';

// [from, to (share of the way), view]
export const PLAN = {
  school: [[0, 1.01, 'horizon']],
  hongkong: [[0, 1.01, 'horizon']],
  kander: [[0, 0.022, 'horizon'], [0.022, 0.07, 'top'], [0.07, 0.135, 'horizon'], [0.135, 0.18, 'fpv'], [0.18, 0.24, 'overhead'], [0.24, 0.29, 'horizon'], [0.29, 0.345, 'top'], [0.345, 0.41, 'fpv'], [0.41, 0.48, 'horizon'], [0.48, 0.535, 'overhead'], [0.535, 0.6, 'horizon'], [0.6, 0.66, 'top'], [0.66, 0.72, 'horizon'], [0.72, 0.77, 'overhead'], [0.77, 0.83, 'fpv'], [0.83, 0.89, 'top'], [0.89, 1.01, 'horizon']],
  crater: [[0, 0.13, 'horizon'], [0.13, 0.19, 'fpv'], [0.19, 0.245, 'horizon'], [0.245, 0.3, 'overhead'], [0.3, 0.375, 'horizon'], [0.375, 0.47, 'top'], [0.47, 0.545, 'horizon'], [0.545, 0.62, 'top'], [0.62, 0.7, 'fpv'], [0.7, 0.8, 'horizon'], [0.8, 0.85, 'overhead'], [0.85, 1.01, 'horizon']],
  normandy: [[0, 0.2, 'horizon'], [0.2, 0.3, 'overhead'], [0.3, 0.4, 'horizon'], [0.4, 0.47, 'overhead'], [0.47, 0.58, 'horizon'], [0.58, 0.66, 'fpv'], [0.66, 0.75, 'overhead'], [0.75, 0.86, 'horizon'], [0.86, 0.92, 'fpv'], [0.92, 1.01, 'horizon']],
  wonders: [[0, 0.05, 'horizon'], [0.05, 0.13, 'top'], [0.13, 0.17, 'horizon'], [0.17, 0.25, 'fpv'], [0.25, 0.35, 'horizon'], [0.35, 0.41, 'fpv'], [0.41, 0.485, 'horizon'], [0.485, 0.54, 'overhead'], [0.54, 0.6, 'fpv'], [0.6, 0.69, 'horizon'], [0.69, 0.75, 'overhead'], [0.75, 0.82, 'horizon'], [0.82, 0.89, 'fpv'], [0.89, 1.01, 'horizon']],
  lapland: [[0, 0.07, 'horizon'], [0.07, 0.13, 'overhead'], [0.13, 0.27, 'horizon'], [0.27, 0.34, 'fpv'], [0.34, 0.42, 'horizon'], [0.42, 0.48, 'top'], [0.48, 0.62, 'horizon'], [0.62, 0.69, 'fpv'], [0.69, 0.75, 'overhead'], [0.75, 0.81, 'top'], [0.81, 1.01, 'horizon']],
};
const HOLD = 15;

export class AutoCam {
  constructor() { this.view = 'horizon'; this.reset(); }
  reset() { this.t = HOLD; this.look = 0; this.want = null; const P = PLAN[CHAPTER]; if (P) this.view = P[0][2]; }
  // off the route, or on a map without a plan: what the land says
  read(A, sun) {
    const X = A.pos.x, Z = A.pos.z, Y = A.pos.y, hx = Math.sin(A.heading), hz = -Math.cos(A.heading), g0 = groundAt(X, Z), agl = Y - g0; let sky = -1, wet = 0, n = 0, L = 1e9, R = 1e9, low = 1e9, high = -1e9;
    for (const d of [500, 900, 1500, 2400, 3600]) for (const a of [-0.35, 0, 0.35]) { const x = X + (hx * Math.cos(a) - hz * Math.sin(a)) * d, z = Z + (hz * Math.cos(a) + hx * Math.sin(a)) * d, g = groundAt(x, z); sky = Math.max(sky, (g - Y) / d); low = Math.min(low, g); high = Math.max(high, g); }
    for (const d of [0, 200, 450, 700]) for (const o of [-180, 0, 180]) { n++; if (waterMask(X + hx * d - hz * o, Z + hz * d + hx * o)) wet++; }
    for (const d of [110, 180, 260]) { L = Math.min(L, Y - groundAt(X + hz * d, Z - hx * d)); R = Math.min(R, Y - groundAt(X - hz * d, Z + hx * d)); }
    const S = { horizon: 0.35 + Math.max(0, sky + 0.04) * 5 + (sun && sun.y < 0.35 && sun.x * hx + sun.z * hz > 0.5 ? 0.4 : 0), top: (wet / n) * 1.1 * Math.min(1, agl / 130), overhead: 0.55 + Math.min(0.35, (high - low) / 2500), fpv: L < -15 && R < -15 ? 1.2 : agl < 85 ? 0.7 : 0.1 };
    S[this.view] += 0.22; return Object.keys(S).reduce((a, b) => (S[b] > S[a] ? b : a));
  }
  // steady: the player is not steering or being hunted; returns the view to show
  update(dt, A, steady, sun) {
    this.t += dt; if ((this.look -= dt) > 0) return this.view; this.look = 0.5;
    const u = progress(A.pos.x, A.pos.z), c = AT(u * ROUTE_LENGTH), near = Math.hypot(c.x - A.pos.x, c.z - A.pos.z) < 1100, P = near && PLAN[CHAPTER], row = P && P.find((r) => u >= r[0] && u < r[1]);
    let v = row ? row[2] : this.read(A, sun); if (v === 'top' && A.pos.y - groundAt(A.pos.x, A.pos.z) < 60) v = 'overhead';
    if (v !== this.view && this.t > HOLD && (steady || this.t > HOLD + 12)) { this.view = v; this.t = 0; } return this.view;
  }
}
