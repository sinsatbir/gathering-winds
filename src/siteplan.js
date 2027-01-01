// How a well kept building site is laid out: a loop road inside the hoarding, a plot for the tower and one for the next foundations, a concrete yard for
// containers, marked bays for pipes, bars, girders and timber, bins for sand and gravel, offices by the gate. The same plan paints the ground (city.js).
import * as THREE from 'three';

const T2 = 1.5708;
export function planWest(polys) {
  const P = [], G = []; polys.forEach((q, k) => {
    const [A, B, , D] = q, W = Math.hypot(B[0] - A[0], B[1] - A[1]), H = Math.hypot(D[0] - A[0], D[1] - A[1]) - 6, ex = [(B[0] - A[0]) / W, (B[1] - A[1]) / W], ez = [(D[0] - A[0]) / H, (D[1] - A[1]) / H], flip = k % 2;
    const at = (a, b) => { const u = flip ? W - a : a; return [A[0] + ex[0] * u + ez[0] * b, A[1] + ex[1] * u + ez[1] * b]; }, ang = Math.atan2(ex[0], ex[1]), dir = (d) => ang + d, m = H * 0.55, S = { k, poly: q, ang, frames: [], cranes: [], diggers: [], offices: [], boxes: [], heaps: [], stacks: [], silos: [], loos: [], lights: [], crew: [], bins: [], rafts: [] };
    const box = (a0, b0, a1, b1, how) => G.push({ how, p: [at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)], w: a1 - a0, h: b1 - b0 });
    G.push({ how: 'earth', p: q }); const r0 = 9, wr = 9; G.push({ how: 'road', line: [at(r0, r0), at(W - r0, r0), at(W - r0, H - r0), at(r0, H - r0), at(r0, r0)], wide: wr }, { how: 'road', line: [at(r0, m), at(W - r0, m)], wide: wr });
    // the tower going up, on its raft, with a crane at each end
    const n0 = 18, n1 = m - 9, mid = (n0 + n1) / 2, half = W * 0.5; box(18, n0, half - 4, n1, 'slab'); S.frames.push([...at((18 + half - 4) / 2, mid), dir(flip ? 0 : 0)]); S.cranes.push([...at(25, n0 + 7), 58 + 6 * k, 42], [...at(half - 11, n1 - 7), 47 + 4 * k, 36]);
    // the next foundations: a raft with its bars, column heads in rows, one drilling rig and one digger at work
    box(half + 4, n0, W - 18, n1, 'raft'); S.rafts.push({ at: (a, b) => at(half + 4 + a, n0 + b), w: W - 22 - half, h: n1 - n0 }); S.diggers.push([...at(W - 26, n1 - 12), k % 2, true, dir(2.2)], [...at(half + 14, n0 + 12), 0, false, dir(0.7)]);
    // south: containers in rows, three high at the back
    const s0 = m + 9, s1 = H - 18, yard = 18 + 46; box(18, s0, yard, s1, 'yard'); let n = 0; for (let r = 0; r < Math.min(4, Math.floor((s1 - s0 - 6) / 11)); r++) for (let c = 0; c < 6; c++) { const hi = r === 0 ? 3 : r === 1 ? 2 : (c + r + k) % 3 ? 1 : 2; if (r > 1 && (c * 3 + r + k) % 5 === 0) continue; S.boxes.push([...at(23.5 + c * 7, s0 + 8 + r * 11), dir(T2), hi, n++]); }
    // bays with yellow lines
    const b0 = yard + 8, b1 = Math.min(W - 18, b0 + 44); let t = 0; for (let r = 0; r < Math.min(4, Math.floor((s1 - s0) / 13)); r++) for (let c = 0; c < 3; c++) { const a = b0 + c * 14.5, b = s0 + 1 + r * 13; box(a, b, a + 12.5, b + 10, 'bay'); S.stacks.push([...at(a + 3.4, b + 5), dir(T2), t % 4]); if (t % 3) S.stacks.push([...at(a + 8.9, b + 5), dir(T2), t % 4]); t++; }
    // offices, bins and silos by the gate
    const o0 = b1 + 7; if (W - 18 - o0 > 14) { box(o0, s0, W - 18, s1, 'yard'); const oc = (o0 + W - 18) / 2; S.offices.push([...at(oc, s0 + 9), dir(T2)]); for (let i = 0; i < 3; i++) S.bins.push([...at(o0 + 5 + i * 8, s1 - 5), dir(0), i]); S.silos.push([...at(oc, s0 + 26), dir(T2)]); for (let i = 0; i < 3; i++) S.loos.push([...at(o0 + 2.5 + i * 1.5, s0 + 18), dir(0), i]); }
    else { S.offices.push([...at(W - 28, s0 + 6), dir(T2)]); }
    for (const [a, b] of [[15.5, 15.5], [W - 15.5, 15.5], [W - 15.5, H - 15.5], [15.5, H - 15.5], [half, m - 6]]) S.lights.push([...at(a, b), Math.atan2(at(half, m)[0] - at(a, b)[0], at(half, m)[1] - at(a, b)[1])]);
    for (let i = 0; i < 5; i++) S.crew.push(at(half + 12 + i * 9, n0 + 14 + (i % 3) * 12), at(b0 + 6 + i * 7, s0 + 12 + (i % 2) * 13), at(24 + i * 6, n1 - 2.5));
    P.push(S);
  }); return { P, G };
}
// the older site by the wheel is no rectangle: the same things, set in rows along its axis wherever a row fits into the outline
export function planOld(polys, ang) {
  const inside = (p, x, z) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
  const c = Math.cos(ang), s = Math.sin(ang), G = [], P = [], used = []; polys.forEach((q, k) => {
    const S = { k, poly: q, ang, frames: [], cranes: [], diggers: [], offices: [], boxes: [], heaps: [], stacks: [], silos: [], loos: [], lights: [], crew: [], bins: [], rafts: [] }; G.push({ how: 'earth', p: q });
    const cx = q.reduce((a, p) => a + p[0], 0) / q.length, cz = q.reduce((a, p) => a + p[1], 0) / q.length, W = (a, b) => [cx + c * a + s * b, cz - s * a + c * b];
    // a block of cells n across and m along, each w × l, as near to the wish as it fits; it brings its own ground
    const block = (n, m, w, l, near, how) => { let best = null, bd = 1e9; for (let a = -70; a <= 70; a += 4) for (let b = -110; b <= 110; b += 4) { const w0 = n * w / 2 + 2, l0 = m * l / 2 + 2; let ok = true; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) { const [x, z] = W(a + i * w0, b + j * l0); if (!inside(q, x, z)) { ok = false; break; } } if (!ok) continue; const [x, z] = W(a, b); if (used.some((u) => Math.abs((x - u[0]) * c - (z - u[1]) * s) < u[2] + w0 && Math.abs((x - u[0]) * s + (z - u[1]) * c) < u[3] + l0)) continue; const d = Math.hypot(x - near[0], z - near[1]); if (d < bd) { bd = d; best = [a, b, w0, l0]; } } if (!best) return []; const [a, b, w0, l0] = best; used.push([...W(a, b), w0, l0]); if (how) G.push({ how, p: [W(a - w0, b - l0), W(a + w0, b - l0), W(a + w0, b + l0), W(a - w0, b + l0)], w: w0 * 2, h: l0 * 2 }); const o = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) o.push(W(a + (i - (n - 1) / 2) * w, b + (j - (m - 1) / 2) * l)); return o; };
    if (k === 0) { for (const p of block(1, 1, 24, 33, [-322, -590], 'slab')) S.frames.push([...p, ang]); for (const p of block(1, 1, 8, 8, [-300, -632], 'yard')) S.cranes.push([...p, 58, 42]); for (const p of block(1, 1, 8, 8, [-300, -565], 'yard')) S.cranes.push([...p, 47, 36]); }
    if (k === 1) { for (const p of block(1, 1, 8, 8, [-262, -566], 'yard')) S.cranes.push([...p, 66, 44]); for (const p of block(1, 1, 8, 10, [-240, -515], 'yard')) S.offices.push([...p, ang]); }
    if (k === 2) for (const p of block(1, 1, 8, 8, [-238, -680], 'yard')) S.cranes.push([...p, 44, 34]);
    if (k === 3) for (const p of block(1, 1, 8, 10, [-300, -460], 'yard')) S.offices.push([...p, ang]);
    block(k === 3 ? 6 : k === 0 ? 5 : 4, k === 0 ? 2 : 1, 3.6, 8, k === 3 ? [-280, -458] : [cx, cz + 20], 'yard').forEach((p, i) => S.boxes.push([...p, ang, i % 3 ? 1 : 2, i + k * 7]));
    if (k < 2) block(3, 1, 5, 11, [cx, cz - 30], 'bay').forEach((p, i) => S.stacks.push([...p, ang, i % 4])); if (k < 3) block(1, 1, 9, 9, [cx + 8, cz - 40], null).forEach((p) => S.diggers.push([...p, k % 2, false, ang + 1]));
    block(1, 1, 3, 3, [cx - 12, cz], null).forEach((p) => S.lights.push([...p, 0.6 + k])); for (let i = 0; i < 6; i++) { const p = W(((i * 37) % 30) - 15, ((i * 53) % 60) - 30); if (inside(q, ...p)) S.crew.push(p); } P.push(S);
  }); return { P, G };
}

// ---- the ground of both, drawn from above. r: which part of the picture shows which part of the map
export const PLAN = { w: 2048, h: 1536, A: [-376, -2582, 716, 250], a: [0, 0, 2048, 716], B: [-386, -756, 190, 326], b: [0, 720, 474, 814] };
export function paintPlan(west, old) {
  const cv = document.createElement('canvas'); cv.width = PLAN.w; cv.height = PLAN.h; const g = cv.getContext('2d'); let sd = 5; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647; g.lineJoin = 'round';
  for (const [G, M, t] of [[west, PLAN.A, PLAN.a], [old, PLAN.B, PLAN.b]]) {
    if (!G) continue; const k = t[2] / M[2], X = (p) => t[0] + (p[0] - M[0]) * k, Y = (p) => t[1] + (p[1] - M[1]) * k; g.save(); g.beginPath(); g.rect(t[0], t[1], t[2], t[3]); g.clip();
    const path = (P) => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p)))); }, box = (o, u, v) => { const [a, b, c, d] = o.p; return [a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v + (a[0] - b[0] + c[0] - d[0]) * u * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v + (a[1] - b[1] + c[1] - d[1]) * u * v]; };
    const seg = (p, q) => { g.beginPath(); g.moveTo(X(p), Y(p)); g.lineTo(X(q), Y(q)); g.stroke(); };
    for (const how of ['earth', 'road', 'yard', 'slab', 'raft', 'bay']) for (const o of G) {
      if (o.how !== how) continue;
      if (how === 'earth') { path(o.p); g.closePath(); g.save(); g.clip(); g.fillStyle = '#978b76'; g.fill(); for (let i = 0; i < 500; i++) { const p = o.p[i % o.p.length], q = o.p[(i * 3 + 1) % o.p.length], u = R(), v = R(), x = X(p) * u + X(q) * (1 - u), y = Y(p) * v + Y(q) * (1 - v), r = (2 + R() * 9) * k; const h = g.createRadialGradient(x, y, 0, x, y, r), c = R() < 0.5 ? '142,128,106' : '186,174,152'; h.addColorStop(0, `rgba(${c},0.30)`); h.addColorStop(1, `rgba(${c},0)`); g.fillStyle = h; g.fillRect(x - r, y - r, 2 * r, 2 * r); } g.restore(); }
      else if (how === 'road') { path(o.line); g.strokeStyle = '#7d786c'; g.lineWidth = (o.wide + 1.6) * k; g.stroke(); g.strokeStyle = '#6d6b67'; g.lineWidth = o.wide * k; g.stroke(); for (const e of [-0.27, -0.13, 0.13, 0.27]) { g.save(); g.strokeStyle = 'rgba(96,92,84,0.55)'; g.lineWidth = 0.55 * k; for (let i = 0; i + 1 < o.line.length; i++) { const a = o.line[i], b = o.line[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * e * o.wide, nz = (b[0] - a[0]) / l * e * o.wide; seg([a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz]); } g.restore(); } }
      else {
        path(o.p); g.closePath(); g.fillStyle = how === 'yard' ? '#97958e' : how === 'slab' ? '#a19f98' : how === 'raft' ? '#8f8d86' : '#9b9890'; g.fill(); const nu = Math.max(1, Math.round(o.w / 6)), nv = Math.max(1, Math.round(o.h / 6));
        if (how !== 'bay') { for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = box(o, i / nu, j / nv), b = box(o, (i + 1) / nu, j / nv), c = box(o, (i + 1) / nu, (j + 1) / nv), d = box(o, i / nu, (j + 1) / nv); path([a, b, c, d]); g.closePath(); g.fillStyle = R() < 0.5 ? `rgba(255,255,250,${0.10 * R()})` : `rgba(60,56,50,${0.12 * R()})`; g.fill(); } g.strokeStyle = 'rgba(92,89,82,0.75)'; g.lineWidth = Math.max(0.8, 0.12 * k); for (let i = 0; i <= nu; i++) seg(box(o, i / nu, 0), box(o, i / nu, 1)); for (let j = 0; j <= nv; j++) seg(box(o, 0, j / nv), box(o, 1, j / nv)); }
        if (how === 'raft') { g.strokeStyle = 'rgba(112,74,46,0.85)'; g.lineWidth = Math.max(0.7, 0.16 * k); const a = Math.round(o.w / 0.9), b = Math.round(o.h / 0.9); for (let i = 0; i <= a * 0.62; i++) seg(box(o, i / a, 0.03), box(o, i / a, 0.97)); for (let j = 0; j <= b; j++) seg(box(o, 0.0, j / b), box(o, 0.62, j / b)); }
        if (how === 'bay' || how === 'yard') { g.strokeStyle = how === 'bay' ? '#d9b23a' : 'rgba(214,180,70,0.8)'; g.lineWidth = Math.max(1, 0.22 * k); path(o.p); g.closePath(); g.stroke(); }
      }
    }
    g.restore();
  }
  const tx = new THREE.CanvasTexture(cv); tx.flipY = false; tx.colorSpace = THREE.NoColorSpace; tx.anisotropy = 8; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.generateMipmaps = true; return tx;
}
// painted on the boxes: invented shipping lines, numbers, the doors
export const LINES = [['HARBOURLINE', [0.200, 0.030, 0.022]], ['NORDVIKA', [0.018, 0.046, 0.125]], ['PEARLWAY', [0.020, 0.085, 0.050]], ['SUNDARA', [0.270, 0.080, 0.014]], ['MERIDIA', [0.235, 0.240, 0.235]], ['KESTRELINE', [0.026, 0.105, 0.140]], ['OCTAVIA SEA', [0.105, 0.026, 0.040]], ['TYPHOON BAY', [0.290, 0.190, 0.030]]];
export function boxPrint() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#fff'; g.textBaseline = 'middle';
  LINES.forEach(([n], i) => { const y = i * 128 + 64; g.textAlign = 'center'; let s = 104; do { g.font = `900 ${s}px Arial, Helvetica, sans-serif`; s -= 4; } while (g.measureText(n).width > 740); g.fillText(n, 384, y + 4); g.textAlign = 'left'; g.font = '700 34px Arial, Helvetica, sans-serif'; const c = (n.replace(/[^A-Z]/g, '') + 'XX').slice(0, 3) + 'U'; g.fillText(`${c} ${(i * 48271 + 310245) % 900000 + 100000} ${i}`, 780, y - 38); g.fillText('22G1', 780, y - 2); g.font = '700 20px Arial, Helvetica, sans-serif'; g.fillText('MAX. GR. 30.480 KG', 780, y + 28); g.fillText('TARE 2.230 KG', 780, y + 50); });
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
