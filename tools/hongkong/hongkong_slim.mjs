// Hong Kong: the scanned parts (streets, ground, odds and ends) carry far more triangles than they need. Fewer, nowhere more than `err` metres off; houses only where flat
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';
import fs from 'node:fs';
const D = process.argv[2]; await S.ready; const J = JSON.parse(fs.readFileSync(D + '/city.json')), B = fs.readFileSync(D + '/geo.bin'), buf = B.buffer.slice(B.byteOffset, B.byteOffset + B.length), o2 = J.verts * 16, vb = [], ib = []; let vo = 0, io = 0, t0 = 0, t1 = 0; const by = {};
J.parts = J.parts.filter((p) => p.k !== 2);      // (scan leftovers: broken lumps of cars, awnings and stalls)
for (const p of J.parts) {
  const V = new Uint8Array(buf, p.v[0] * 16, p.v[1] * 16), U = new Uint16Array(buf, p.v[0] * 16, p.v[1] * 8), I = new Uint32Array(buf, o2 + p.i[0] * 4, p.i[1]), P = new Float32Array(p.v[1] * 3); for (let i = 0; i < p.v[1]; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = U[i * 8 + k] / 65535 * p.s[k];
  const err = (process.env.ERR ? JSON.parse(process.env.ERR) : [0.03, 0.09, 0.30, 0.18])[p.k], [R] = p.i[1] > 300 ? S.simplify(I, P, 3, 0, err, ['ErrorAbsolute', 'LockBorder'].slice(0, p.k === 0 ? 2 : 1)) : [I]; const map = new Int32Array(p.v[1]).fill(-1), out = []; let n = 0; const Q = new Uint32Array(R.length); for (let i = 0; i < R.length; i++) { let m = map[R[i]]; if (m < 0) { m = map[R[i]] = n++; out.push(R[i]); } Q[i] = m; }
  const W = new Uint8Array(n * 16); out.forEach((v, i) => W.set(V.subarray(v * 16, v * 16 + 16), i * 16)); t0 += I.length / 3; t1 += Q.length / 3; const b = by[p.k] || (by[p.k] = [0, 0]); b[0] += I.length / 3; b[1] += Q.length / 3; p.v = [vo, n]; p.i = [io, Q.length]; vo += n; io += Q.length; vb.push(Buffer.from(W.buffer)); ib.push(Buffer.from(Q.buffer));
}
const used = new Set(J.parts.map((p) => p.t)); J.pics.forEach((p, i) => { if (!used.has(i)) { for (const l of 'abc') fs.rmSync(`${D}/${l}/${i}.webp`, { force: true }); J.pics[i] = {}; } });
J.verts = vo; J.inds = io; fs.writeFileSync(D + '/geo.bin', Buffer.concat([...vb, ...ib])); fs.writeFileSync(D + '/city.json', JSON.stringify(J)); console.log('triangles', t0, '->', t1, by, (vo * 16 + io * 4) / 1e6, 'MB');
