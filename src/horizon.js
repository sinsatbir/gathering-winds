// What stands behind what: from a street most of the city is hidden by the first row of houses. A skyline is worked out all round the camera
// from the height grid (city/solid.png), at a row of distances; whatever stays below it further away need not be drawn at all.
const A = 1024, D = []; for (let d = 6; d < 2600; d = d * 1.09 + 1.2) D.push(d); const N = D.length, TAU = Math.PI * 2;
// for everything else that stands about in the city: is a thing at x, y (its foot), z with radius r and height h out of sight?
let H0 = null; export const setHorizon = (h) => { H0 = h; };
export const outOfSight = (x, y, z, r, h) => !!H0 && H0.ready && !H0.off && H0.hides(x, y + h / 2, z, r * 0.7, h / 2, r * 0.7);
export class Horizon {
  // top: the height of what stands in each cell of 2 m (0: nothing), low: air below it
  constructor(top, low, n, calm) { this.n = n; this.part = calm ? 8 : 4;      // (phones: an eighth of the round with every picture)
    this.set(top, low); this.H = new Float32Array(A * N).fill(-9); this.a = 0; this.ready = false; this.x = this.y = this.z = 0; this.sin = new Float32Array(A); this.cos = new Float32Array(A); for (let i = 0; i < A; i++) { const a = (i + 0.5) / A * TAU; this.sin[i] = Math.sin(a); this.cos[i] = Math.cos(a); } }
  // (a cell only hides what is behind it if all round it stands as high too: the grid is coarse, and a house must not hide what shows past its corner)
  set(top, low) { const n = this.n, t = this.top || (this.top = new Uint16Array(n * n)); for (let j = 1; j < n - 1; j++) for (let i = 1, o = j * n + 1; i < n - 1; i++, o++) { let m = top[o]; if (!m || low[o]) { t[o] = 0; continue; } for (const q of [o - 1, o + 1, o - n, o + n, o - n - 1, o - n + 1, o + n - 1, o + n + 1]) { if (low[q]) { m = 0; break; } if (top[q] < m) m = top[q]; } t[o] = m * 10; } }
  // each call does a quarter of the round (all of it after a jump)
  update(x, y, z) {
    const jump = Math.hypot(x - this.x, y - this.y, z - this.z) > 25; this.x = x; this.y = y; this.z = z; const T = this.top, n = this.n, H = this.H, c = jump || !this.ready ? A : A / this.part;
    for (let q = 0; q < c; q++) {
      const a = this.a; this.a = (a + 1) % A; const sx = this.sin[a], sz = this.cos[a]; let m = -9, prev = 0;
      for (let k = 0; k < N; k++) {
        const d = D[k]; let s = prev + 2; if (d - s > 14) s = d - 14;      // (steps of at most two cells near by; far away a sample every few metres is enough for whole blocks)
        for (; s <= d; s += d < 260 ? 2.2 : 5) { const i = (x + sx * s + 3000) >> 1, j = (z + sz * s + 3000) >> 1; if (i < 0 || j < 0 || i >= n || j >= n) break; const o = j * n + i, t = T[o]; if (t > 0) { const e = (t * 0.1 - 1.2 - y) / s; if (e > m) m = e; } }
        prev = d; H[a * N + k] = m;
      }
    }
    this.ready = true;
  }
  // is a box (centre, half sizes) hidden? Allows for the few metres flown since that side was looked at
  hides(cx, cy, cz, hx, hy, hz) {
    const dx = cx - this.x, dz = cz - this.z, r = Math.hypot(hx, hz), d = Math.hypot(dx, dz), near = d - r - 6; if (near < 14) return false;
    let k = 0, b = N - 1; while (k < b) { const m = (k + b + 1) >> 1; if (D[m] <= near) k = m; else b = m - 1; } if (D[k] > near) return false;
    const up = cy + hy + 1.5 - this.y, e = up / (up > 0 ? near : d + r) + 0.012, a = Math.atan2(dx, dz) / TAU, w = Math.asin(Math.min(1, (r + 3) / d)) / TAU + 1.5 / A; let i0 = Math.floor((a - w) * A), i1 = Math.ceil((a + w) * A); const H = this.H;
    for (let i = i0; i <= i1; i++) if (H[((i % A + A) % A) * N + k] < e) return false; return true;
  }
}
