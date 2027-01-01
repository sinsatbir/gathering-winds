// Hong Kong for phones: a third of the memory. Houses beside the route keep nearly all they have, the others start with the plainer shape they have from a
// little way off; corners no shape uses any more are gone; the photo sheets are half as wide.
//   node hongkong_phone.mjs <city dir>   after all the other steps -> ph/city.json, ph/geo/N.bin   (then hongkong_phone_sheets.py)
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';
import fs from 'node:fs';
await S.ready; const D = process.argv[2], J = JSON.parse(fs.readFileSync(D + '/city.json')), M = JSON.parse(fs.readFileSync(D + '/../meta.json')), CH = 33554432, all = new Uint8Array(J.verts * 16 + J.inds * 4);
for (let i = 0; i < J.geo; i++) all.set(fs.readFileSync(`${D}/geo/${i}.bin`), i * CH);
const O = J.verts * 16, IX = new Uint32Array(all.buffer, O, J.inds), R = M.route, vb = [], ib = [], parts = []; let vo = 0, io = 0, near = 0, nn = 0;
const routeDist = (p) => { const b = p.b || [[0, 0, 0], [1, 1, 1]], x0 = p.lo[0] + b[0][0] * p.s[0], x1 = p.lo[0] + b[1][0] * p.s[0], z0 = p.lo[2] + b[0][2] * p.s[2], z1 = p.lo[2] + b[1][2] * p.s[2]; let d = 1e9; for (let k = 0; k + 1 < R.length; k++) { const L = Math.max(1, Math.ceil(Math.hypot(R[k + 1][0] - R[k][0], R[k + 1][1] - R[k][1]) / 12)); for (let e = 0; e <= L; e++) { const x = R[k][0] + (R[k + 1][0] - R[k][0]) * e / L, z = R[k][1] + (R[k + 1][1] - R[k][1]) * e / L; d = Math.min(d, Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1))); } } return d; };
for (const p of J.parts) {
  const V = all.subarray(p.v[0] * 16, (p.v[0] + p.v[1]) * 16).slice(), U = new Uint16Array(V.buffer), n = p.v[1], get = (r) => r && IX.slice(r[0], r[0] + r[1]), d = routeDist(p); let I = get(p.i), L = get(p.l), F = get(p.f);
  const P = new Float32Array(n * 3), A = new Float32Array(n * 2); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = U[i * 8 + k] / 65535 * p.s[k]; A[i * 2] = U[i * 8 + 5] / 65535 * p.us; A[i * 2 + 1] = U[i * 8 + 6] / 65535 * p.us; }
  const less = (X, e, w = 12) => { const [q] = S.simplifyWithAttributes(X, P, 3, A, 2, [w, w], null, 0, e, p.k === 3 || p.k === 1 ? ['ErrorAbsolute', 'LockBorder', 'Permissive'] : ['ErrorAbsolute', 'Prune', 'Permissive']); return q.length ? q : X; };
  const m0 = I.length; near += m0; if (d < 55) { I = less(I, 0.12); nn++; } else if (d < 110) I = less(I, 0.35, 6); else if (L) { I = L; L = null; } else I = less(I, 0.8, 4);
  if (L && L.length > I.length * 0.75) L = null; if (F && F.length > (L || I).length * 0.75) F = null;
  const map = new Int32Array(n).fill(-1), out = [], put = (X) => { if (!X) return null; const Q = new Uint32Array(X.length); for (let i = 0; i < X.length; i++) { let m = map[X[i]]; if (m < 0) { m = map[X[i]] = out.length; out.push(X[i]); } Q[i] = m; } const r = [io, Q.length]; io += Q.length; ib.push(Buffer.from(Q.buffer)); return r; };
  const q = { ...p }; delete q.l; delete q.f; q.i = put(I); const l = put(L), f = put(F); if (l) q.l = l; if (f) q.f = f; const W = new Uint8Array(out.length * 16); out.forEach((v, i) => W.set(V.subarray(v * 16, v * 16 + 16), i * 16)); q.v = [vo, out.length]; vo += out.length; vb.push(Buffer.from(W.buffer)); parts.push(q);
}
J.parts = parts; J.verts = vo; J.inds = io; delete J.bc1; const B = Buffer.concat([...vb, ...ib]), G = Math.ceil(B.length / CH); J.geo = G; fs.rmSync(D + '/ph/geo', { recursive: true, force: true }); fs.mkdirSync(D + '/ph/geo', { recursive: true });
for (let i = 0; i < G; i++) fs.writeFileSync(`${D}/ph/geo/${i}.bin`, B.subarray(i * CH, (i + 1) * CH)); fs.writeFileSync(D + '/ph/city.json', JSON.stringify(J)); console.log('corners', vo, 'indices', io, 'MB', B.length / 1e6, 'beside the route', nn, 'of', parts.length);
