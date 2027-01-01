# The low coupe gets its rear wing: two swan necks, a curved blade and end plates.  hongkong_sport.py <street dir>   (changes only the coupe in vehicles.bin)
import json, sys, numpy as np
from hongkong_cars import car, sheet, box, pipe, BLACK
S = sys.argv[1]
def coupe(lod):
    m = car('sport', lod); z0, y0, n = -1.93, 1.27, (17, 9, 3)[lod]; x = np.linspace(-.80, .80, n); prof = [(.17, .000), (.10, .020), (.0, .024), (-.10, .044), (-.155, .075), (-.15, .064), (-.05, .016), (.08, -.004), (.17, .000)] if lod < 2 else [(.17, 0), (0, .03), (-.155, .075), (0, .0), (.17, 0)]
    sheet(m, np.array([[(a, y0 + dy - .030 * (abs(a) / .8) ** 2.5, z0 + dz) for a in x] for dz, dy in prof]), 0, (.018, .018, .020), 1., .25, out=np.array([0, y0 + .02, z0]))
    for sg in (1, -1):
        box(m, (sg * .805, y0 - .015, z0 + .01), (.016, .15, .38), (1, 1, 1) if lod < 2 else (.02, .02, .02), 1 if lod < 2 else 0, .3, .01)
        if lod < 2: pipe(m, [(sg * .42, .97, z0 + .10), (sg * .42, 1.10, z0 + .16), (sg * .42, 1.235, z0 + .09), (sg * .42, 1.292, z0 + .01)], .017, 6, 0, BLACK, .4)
    return m
J = json.load(open(S + 'vehicles.json')); B = np.fromfile(S + 'vehicles.bin', np.uint8); V0 = B[:J['verts'] * 20].reshape(-1, 20); X0 = B[J['verts'] * 20:J['verts'] * 20 + J['inds'] * 2].view(np.uint16)
def pack(m):
    P, N, C, K, I = [np.concatenate(q) for q in (m.P, m.N, m.C, m.K, m.I)]; q = P[I]; fn = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); I = I[np.linalg.norm(fn, axis=1) > 1e-9]; n = len(P); o = np.zeros((n, 20), np.uint8); p = np.zeros((n, 4), np.int16); p[:, :3] = np.round(P / 12 * 32767); p[:, 3] = K
    o[:, :8] = p.view(np.uint8).reshape(n, 8); o[:, 8:12] = np.round(np.clip(N, -1, 1) * 127).astype(np.int8).view(np.uint8); o[:, 12:16] = np.round(np.clip(C, 0, 1) * 255).astype(np.uint8); return o, I.reshape(-1).astype(np.uint16)
new = [pack(coupe(l)) for l in range(3)]; old = {tuple(e): i for i, e in enumerate(J['m']['sport'])}; E = sorted({tuple(e) for L in J['m'].values() for e in L}); V, X, nv, ni, M = [], [], 0, 0, {}
for e in E: v, x = new[old[e]] if e in old else (V0[e[0]:e[0] + e[1]], X0[e[2]:e[2] + e[3]]); M[e] = [nv, len(v), ni, len(x)]; V.append(v); X.append(x); nv += len(v); ni += len(x)
own = min((M[e] for e in E if e[0] >= J['own'][0]), key=lambda e: e[0]); J2 = dict(h={k: M[tuple(e)] for k, e in J['h'].items()}, verts=nv, inds=ni, m={k: [M[tuple(e)] for e in L] for k, L in J['m'].items()}, own=[own[0], own[2]]); V, X = np.concatenate(V), np.concatenate(X)
open(S + 'vehicles.bin', 'wb').write(V.tobytes() + X.tobytes()); json.dump(J2, open(S + 'vehicles.json', 'w'), separators=(',', ':')); print('coupe', [len(v) for v, _ in new], 'was', [e[1] for e in J['m']['sport']], nv, ni, own)
