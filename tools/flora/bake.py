# photograph the scanned plants (Poly Haven, CC0). usage: bake.py <models dir> <out dir>
#   plants.webp / plantsd.webp   4 x 4 plants, each a sheet of 8 directions x 3 heights (4, 34, 64 degrees), 128 x 208 a picture
#   sprays.webp / spraysd.webp   4 x 2 cards of 1024 x 1536: conifer branches (root at the bottom), hanging vines (root at the top)
#   the second of each pair: R,G surface direction (right, up), B outline. sizes go to plants.json
import sys, os, json, ctypes, numpy as np, cv2
sys.path.insert(0, os.path.dirname(__file__)); from gltf import load
SRC, OUT = sys.argv[1:3]; L = ctypes.CDLL(SRC + '/ras.so'); F = lambda a: a.ctypes.data_as(ctypes.POINTER(ctypes.c_float))
def shoot(objs, right, up, c, w, h, W, H, SS=3, tint=(1, 1, 1), cut=.42):
    r, u = np.array(right, float), np.array(up, float); M = np.float32([r, u, np.cross(r, u)]).ravel(); B = np.zeros((H * SS, W * SS, 8), np.float32); B[..., 0] = -1e9; t = np.float32(tint)
    M = np.ascontiguousarray(M, np.float32)
    for o in objs: L.raster(F(o['P']), F(o['N']), F(o['UV']), o['I'].ctypes.data_as(ctypes.POINTER(ctypes.c_uint32)), ctypes.c_long(len(o['I']) // 3), o['px'].ctypes.data_as(ctypes.POINTER(ctypes.c_uint8)), o['px'].shape[1], o['px'].shape[0], F(M), *(ctypes.c_float(v) for v in (*c, W * SS / w, H * SS / h)), W * SS, H * SS, F(B), ctypes.c_float(cut if o['alpha'] != 'OPAQUE' else 0), F(t))
    hit = B[..., 0] > -1e8; a = hit.astype(np.float32); z = np.where(hit, B[..., 0], 0)
    # shade inside the crown: how far behind the crown's own front surface each spot lies
    s = SS * W * .06; bl = lambda x: cv2.GaussianBlur(x, (0, 0), s); front = bl(z * a) / np.maximum(bl(a), 1e-3); near = np.clip((front - z) / (w * .16) + .12, -1, 1); ao = np.clip(1 - .62 * np.maximum(near, 0) , .3, 1) * np.where(near < 0, 1 + .12 * -near, 1)
    q = B[..., 1:7] * a[..., None]; q[..., :3] *= ao[..., None]
    d = lambda x: cv2.resize(x, (W, H), interpolation=cv2.INTER_AREA); A = d(a); q = d(q); e = np.maximum(A, 1e-4)[..., None]; rgb = q[..., :3] / e; n = q[..., 3:6] / e; n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-6
    # carry colour and direction outward past the outline, so distance never brings in a dark rim
    m = A > .08; C = np.dstack([rgb, n * 127 + 128]) * m[..., None]; W0 = m.astype(np.float32)
    for k in (1.2, 3, 8, 24, 80): g = lambda x: cv2.GaussianBlur(x, (0, 0), k); f = g(W0); fill = np.dstack([g(C[..., i]) for i in range(6)]) / np.maximum(f, 1e-6)[..., None]; new = (W0 < .5) & (f > 1e-4); C[new] = fill[new]; W0 = np.where(new, 1, W0)
    if (W0 < .5).any(): C[W0 < .5] = C[W0 >= .5].mean(0) if (W0 >= .5).any() else 128
    return C[..., :3], np.dstack([C[..., 3], C[..., 4], np.clip(A * 1.15, 0, 1) * 255])
def put(o, s=1, ry=0, t=(0, 0, 0), rot=None):
    c, k = np.cos(ry), np.sin(ry); R = np.float32([[c, 0, k], [0, 1, 0], [-k, 0, c]]); R = R if rot is None else np.float32(rot) @ R; return {**o, 'P': np.ascontiguousarray(o['P'] @ R.T * s + np.float32(t), np.float32), 'N': np.ascontiguousarray(o['N'] @ R.T, np.float32)}
def home(objs):
    lo = np.min([o['P'].min(0) for o in objs], 0); hi = np.max([o['P'].max(0) for o in objs], 0); low = np.concatenate([o['P'][o['P'][:, 1] < lo[1] + (hi[1] - lo[1]) * .06][::7] for o in objs] or [np.zeros((1, 3))]); c = low.mean(0); return [put(o, 1, 0, (-c[0], 0, -c[2])) for o in objs]
G = lambda m, *w: load(f'{SRC}/{m}/{m}.gltf', w or None); rnd = np.random.default_rng(4)
def ferns():
    P = [G('fern_02', f'fern_02_{k}') for k in 'abcd']; P = [home(p) for p in P]; out = []
    for i in range(15): r, a = .78 * np.sqrt(rnd.random()), rnd.random() * 6.28; out += [put(o, rnd.uniform(.8, 1.35), rnd.random() * 6.28, (r * np.cos(a), 0, r * np.sin(a))) for o in P[i % 4]]
    return out
def tuft():                                            # a low green shrub: leafy stems fanned out from one root
    P = [home(G('shrub_03', f'shrub_03_{k}')) for k in 'abcd']; N4 = home(G('nettle_plant', '_tall_a')); out = []
    for i in range(120):
        t, a = np.sqrt(rnd.random()) * 1.15, rnd.random() * 6.28; c, k = np.cos(t), np.sin(t); q = P[i % 4] if i % 3 else N4; s = rnd.uniform(.8, 1.5) * (1 if i % 3 else 1.7); b = rnd.uniform(0, .32)
        d = np.array([np.sin(t) * np.cos(a), np.cos(t), np.sin(t) * np.sin(a)]); x = np.cross(d, [0, 0, 1.]); x /= np.linalg.norm(x); out += [put(o, s, rnd.random() * 6.28, d * b, np.c_[x, d, np.cross(x, d)]) for o in q]
    return out
SET = [('fir A', lambda: G('fir_tree_01', '_a_')), ('fir B', lambda: G('fir_tree_01', '_b_')), ('fir C', lambda: G('fir_tree_01', '_c_')), ('young fir A', lambda: G('fir_sapling_medium', '_a_')), ('young fir B', lambda: G('fir_sapling_medium', '_b_')), ('young fir C', lambda: G('fir_sapling_medium', '_c_')),
       ('pine A', lambda: G('pine_sapling_medium', '_a_')), ('pine B', lambda: G('pine_sapling_medium', '_b_')), ('island A', lambda: G('island_tree_01')), ('island B', lambda: G('island_tree_02')), ('island C', lambda: G('island_tree_03')), ('small tree', lambda: G('tree_small_02')), ('jacaranda', lambda: G('jacaranda_tree')),
       ('bush', lambda: G('searsia_burchellii', '_large_')), ('shrub', lambda: tuft()), ('ferns', ferns)]
TINT = {'pine A': (1.25, 1.55, 1.15), 'pine B': (1.25, 1.55, 1.15), 'bush': (1.35, 1.75, 1.2), 'shrub': (.85, 1.3, .8), 'small tree': (1.1, 1.2, 1.0)}
CW, CH, NA, EL = 128, 208, 8, (4, 34, 64); SW, SH = CW * NA, CH * 3; col = np.zeros((SH * 4, SW * 4, 3), np.float32); dat = np.zeros_like(col); meta = []; ONLY = len(sys.argv) > 3
for v, (name, f) in enumerate([] if ONLY else SET):
    O = home(f()); P = np.concatenate([o['P'][::5] for o in O]); ht = float(np.percentile(P[:, 1], 99.98)); rad = float(np.percentile(np.hypot(P[:, 0], P[:, 2]), 99.9)); meta.append(dict(name=name, h=round(ht, 3), r=round(rad, 3))); y0, x0 = (v // 4) * SH, (v % 4) * SW
    for e, el in enumerate(EL):
        E = np.radians(el); w = 2 * rad * 1.06; h = (ht * np.cos(E) + 2 * rad * np.sin(E)) * 1.05
        for k in range(NA):
            a = k * 2 * np.pi / NA; to = np.array([np.sin(a) * np.cos(E), np.sin(E), np.cos(a) * np.cos(E)]); right = np.array([np.cos(a), 0, -np.sin(a)]); up = np.cross(to, right)
            C, D = shoot(O, right, up, (0, ht / 2, 0), w, h, CW, CH, tint=TINT.get(name, (1, 1, 1))); col[y0 + e * CH:y0 + (e + 1) * CH, x0 + k * CW:x0 + (k + 1) * CW] = C; dat[y0 + e * CH:y0 + (e + 1) * CH, x0 + k * CW:x0 + (k + 1) * CW] = D
    print(name, meta[-1], flush=True); del O
save = lambda n, a, q=90: cv2.imwrite(f'{OUT}/{n}.webp', np.clip(a[..., ::-1], 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
if not ONLY: save('plants', col, 88); save('plantsd', dat, 86); json.dump(dict(cw=CW, ch=CH, na=NA, el=EL, set=meta), open(f'{OUT}/plants.json', 'w'))
S = [home(G('fir_sapling', f'fir_sapling_{k}')) for k in 'abc']; SW, SH = 1024, 1536; col = np.zeros((SH * 2, SW * 4, 3), np.float32); dat = np.zeros_like(col)
V = [home(G('shrub_03', f'shrub_03_{k}')) for k in 'abcd']
def vine(seed):
    r = np.random.default_rng(seed); out = []
    for s in range(13):
        x0 = r.uniform(-.55, .55); L0 = r.uniform(1.2, 2.9); ph = r.random() * 6; y = 0
        while y < L0: t = y / 3; x = x0 + .09 * np.sin(y * 2.6 + ph); a = r.normal(0, .55); c, k = np.cos(np.pi + a), np.sin(np.pi + a); out += [put(o, r.uniform(.8, 1.35) * (1.1 - .45 * y / L0), r.random() * 6.28, (x, -y, r.uniform(-.1, .1)), [[c, -k, 0], [k, c, 0], [0, 0, 1]]) for o in V[int(r.integers(4))]]; y += r.uniform(.07, .15)
    return out
for i in range(8):
    if i < 6:
        T = np.random.default_rng(40 + i); O = list(S[i % 3])
        for k in range(9):                               # a full bough: side shoots along the leader
            a = T.uniform(.45, 1.0) * (1 if k % 2 else -1); c0, s0 = np.cos(a), np.sin(a); O += [put(o, T.uniform(.42, .8), T.random() * 6.28, (0, T.uniform(.08, .78), T.uniform(-.08, .08)), [[c0, s0, 0], [-s0, c0, 0], [0, 0, 1]]) for o in S[int(T.integers(3))]]
        P = np.concatenate([o['P'][::5] for o in O]); h = P[:, 1].max() * 1.03; w = np.abs(P[:, [0, 2]]).max() * 2.05; a = (0, 0, 0, 1.6, 1.6, 1.6)[i]; C, D = shoot(O, (np.cos(a), 0, -np.sin(a)), (0, 1, 0), (0, h * .485, 0), w, h, SW, SH, 2); meta.append(dict(name=f'spray{i}', w=round(float(w / h), 3)))
    else: C, D = shoot(vine(i), (1, 0, 0), (0, 1, 0), (0, -1.55, 0), 1.75, 3.2, SW, SH, 2, tint=(.62, 1.05, .6))
    y0, x0 = (i // 4) * SH, (i % 4) * SW; col[y0:y0 + SH, x0:x0 + SW] = C; dat[y0:y0 + SH, x0:x0 + SW] = D
save('sprays', col, 82); save('spraysd', dat, 80)
