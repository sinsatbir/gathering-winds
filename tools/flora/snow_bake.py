# Snow-laden trees for the Lapland map: the scanned firs and pines (Poly Haven, CC0) are given a real snow load,
# then photographed from 8 directions and 3 heights like the Canyon's plants (bake.py).
#   The load is grown, not painted: snow falls straight down on a fine grid of the tree, stays where branches catch it
#   and the sky is open above, piles up and creeps together, and is then skinned into one smooth, heavy mass.
# usage: snow_bake.py <models dir> <out dir> [scale 1|2] [only kind for a preview]
import sys, os, json, ctypes, numpy as np, cv2
from scipy import ndimage as nd
from skimage.measure import marching_cubes
sys.path.insert(0, os.path.dirname(__file__)); from gltf import load
SRC, OUT = sys.argv[1:3]; SCL = int(sys.argv[3]) if len(sys.argv) > 3 else 1; ONLY = sys.argv[4] if len(sys.argv) > 4 else None
L = ctypes.CDLL(SRC + '/ras.so'); F = lambda a: a.ctypes.data_as(ctypes.POINTER(ctypes.c_float)); U8 = ctypes.POINTER(ctypes.c_uint8); U32 = ctypes.POINTER(ctypes.c_uint32); cf = ctypes.c_float
def raster(o, M, c, sx, sy, W, H, B, cut=.42, tint=(1, 1, 1)):
    t = np.float32(tint); L.raster(F(o['P']), F(o['N']), F(o['UV']), o['I'].ctypes.data_as(U32), ctypes.c_long(len(o['I']) // 3), o['px'].ctypes.data_as(U8), o['px'].shape[1], o['px'].shape[0], F(M), cf(c[0]), cf(c[1]), cf(c[2]), cf(sx), cf(sy), W, H, F(B), cf(cut), F(t))
def move(o, S, ry=0, t=(0, 0, 0)):
    S = np.float32(S); c, k = np.cos(ry), np.sin(ry); R = np.float32([[c, 0, k], [0, 1, 0], [-k, 0, c]]); P = o['P'] @ R.T * S + np.float32(t); N = o['N'] @ R.T / S; return {**o, 'P': np.ascontiguousarray(P, np.float32), 'N': np.ascontiguousarray(N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9), np.float32)}
def home(O):
    lo = min(o['P'][:, 1].min() for o in O); hi = max(o['P'][:, 1].max() for o in O); low = np.concatenate([o['P'][o['P'][:, 1] < lo + (hi - lo) * .06][::7] for o in O]); c = low.mean(0); return [move(o, 1, 0, (-c[0], -lo, -c[2])) for o in O]
def droop(O, k):                                        # the weight bows every branch down, more the further out
    out = []
    for o in O: P = o['P'].copy(); r = np.hypot(P[:, 0], P[:, 2]); P[:, 1] = np.maximum(P[:, 1] - k * r ** 1.35, .02 * P[:, 1]); out.append({**o, 'P': P})
    return out
def points(O, n, rnd):
    """points spread over the leaf cards, only where the picture is solid"""
    A = []; out = []
    for o in O: T = o['P'][o['I'].reshape(-1, 3)]; A.append(np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2)
    tot = sum(a.sum() for a in A)
    for o, a in zip(O, A):
        m = int(n * a.sum() / tot) + 1; i = rnd.choice(len(a), m, p=a / a.sum()); u = rnd.random((m, 2)); f = u.sum(1) > 1; u[f] = 1 - u[f]; b = np.stack([1 - u.sum(1), u[:, 0], u[:, 1]], 1).astype(np.float32); I = o['I'].reshape(-1, 3)[i]
        uv = (o['UV'][I] * b[..., None]).sum(1) % 1; h, w = o['px'].shape[:2]; ok = o['px'][np.minimum((uv[:, 1] * h).astype(int), h - 1), np.minimum((uv[:, 0] * w).astype(int), w - 1), 3] > 107; out.append((o['P'][I] * b[..., None]).sum(1)[ok])
    return np.concatenate(out)
def pads(B, H, amount, rnd, cells=430):
    """snow lying along each bough: B = list of (points along it, half width at each). Soft lumps on a fine grid, melted into one skin"""
    Q = np.concatenate([b[0] for b in B]); e = Q.max(0) - Q.min(0) + .1 * H; cells = min(cells, int((7e7 * H ** 3 / np.prod(e)) ** (1 / 3))); cell = H / cells; lo = Q.min(0) - .05 * H; lo[1] = -.012 * H; D = np.ceil((Q.max(0) + .06 * H - lo) / cell).astype(int); V = np.zeros(D, np.float32)
    def blob(c, rx, ry, g):
        r = np.array([rx, ry, rx]) * 1.9; i0 = np.maximum(((c - r - lo) / cell).astype(int), 0); i1 = np.minimum(((c + r - lo) / cell).astype(int) + 2, D)
        if (i1 <= i0).any(): return
        X, Y, Z = [np.arange(i0[k], i1[k]) * cell + lo[k] - c[k] for k in range(3)]; V[i0[0]:i1[0], i0[1]:i1[1], i0[2]:i1[2]] += g * np.exp(-(X[:, None, None] ** 2 + Z[None, None, :] ** 2) / rx ** 2 - np.where(Y > 0, Y / ry, Y / (ry * .7))[None, :, None] ** 2)
    for P, wd in B:
        k0 = rnd.uniform(.72, 1.25)
        for i in range(len(P)):
            if rnd.random() < .16 / max(amount, .4): continue                    # here and there a load has slipped off
            w = wd[i] * rnd.uniform(.75, 1.2); t = w * .52 * amount ** .6 * k0 * rnd.uniform(.7, 1.3); c = P[i] + np.array([rnd.normal(0, .18 * w), t * .55, rnd.normal(0, .18 * w)]); blob(c, max(w, 1.8 * cell), max(t, 1.5 * cell), 1.0)
    V = nd.gaussian_filter(V, .8); v, f, _, _ = marching_cubes(V, .52); G = nd.gaussian_filter(V, 1.3); g = np.stack(np.gradient(G), 0); n = -np.stack([nd.map_coordinates(g[k], v.T, order=1) for k in range(3)], 1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    return dict(name='snow', P=np.ascontiguousarray(v * cell + lo, np.float32), N=np.ascontiguousarray(n, np.float32), UV=np.zeros((len(v), 2), np.float32), I=np.ascontiguousarray(f.ravel(), np.uint32), px=np.full((4, 4, 4), 255, np.uint8))
TW = {}
def twig(k):
    if k not in TW:
        O = home(load(f'{SRC}/fir_sapling/fir_sapling.gltf', [f'fir_sapling_{k}'])); h = max(o['P'][:, 1].max() for o in O); TW[k] = [move(o, (1 / h,) * 3) for o in O]
    return TW[k]
def spruce(seed, H=12.0, rad=.1, sag=.5, lean=0, gap=1.0, tip=.02):
    """a northern spruce: a thin spire hung with short boughs from the ground up, each bowed by its load. Returns the tree and its boughs"""
    r = np.random.default_rng(seed); O = []; B = []; bark = np.uint8(np.clip(r.normal(0, 14, (64, 16, 4)) + [86, 72, 62, 255], 0, 255)); bark[..., 3] = 255; bark = np.ascontiguousarray(bark)
    ax = lambda y: np.array([lean * H * (y / H) ** 2.2 + .006 * H * np.sin(y / H * 9 + seed), y, .006 * H * np.cos(y / H * 7 + seed)]); V = []; N = []; I = []; m = 9
    for j in range(13):
        y = H * .985 * j / 12; R = H * .0125 * (1 - y / H) ** .8 + .012
        for i in range(m): a = i / m * 6.283; V.append(ax(y) + [np.cos(a) * R, 0, np.sin(a) * R]); N.append([np.cos(a), 0, np.sin(a)])
    for j in range(12):
        for i in range(m): p, q = j * m + i, j * m + (i + 1) % m; I += [p, p + m, q, q, p + m, q + m]
    O.append(dict(name='trunk', P=np.float32(V), N=np.float32(N), UV=np.float32([[i % m / m, i // m] for i in range(len(V))]), I=np.uint32(I), px=bark)); y = .025 * H; ph = r.random() * 6
    while y < H * .975:
        t = y / H; prof = rad * H * (min(1, .62 + 2.2 * t) * (1 - t) ** .72 + tip) * (1 + .07 * np.sin(y * 1.7 + ph) + .06 * np.sin(y * 4.1)); nb = int(r.integers(4, 6)) if t < .93 else 3
        for k in range(nb):
            a = ph + k / nb * 6.283 + r.normal(0, .3); l = max(.10, prof * r.uniform(.6, 1.25) * (1.25 if r.random() < .12 else 1)); el = np.interp(t, [0, .5, .85, 1], [-.35 - sag, -.15 - sag, .15 - sag * .7, .85]) + r.normal(0, .1)
            d = np.array([np.cos(a) * np.cos(el), np.sin(el), np.sin(a) * np.cos(el)]); side = np.cross([0, 1, 0], d); side /= np.linalg.norm(side); nrm = np.cross(d, side); R3 = np.float32(np.stack([side, d, nrm], 1)); p0 = ax(min(H * .985, max(.02 * H, y + r.normal(0, .010 * H)))); L = l * 1.15
            for o in twig('abc'[int(r.integers(3))]):
                P = o['P'] * np.float32([L * 1.05, L, L * .55]); bow = P[:, 1] / L; Q = P @ R3.T; Q[:, 1] -= sag * .28 * L * bow ** 2; Q = Q + np.float32(p0); O.append({**o, 'P': np.ascontiguousarray(Q, np.float32), 'N': np.ascontiguousarray(o['N'] @ R3.T, np.float32)})
            s = np.linspace(.22, 1.0, max(4, int(l / (H * .008)))); c = p0 + d * (s * L)[:, None]; c[:, 1] -= sag * .28 * L * s ** 2; B.append((c, L * .155 * np.sin(np.clip(s * .8 + .2, 0, 1) * np.pi) ** .7 + .0022 * H))
            for sg in (1, -1):                                                    # the side shoots carry their own
                q = p0 + d * (.45 * L) + np.linspace(.12, .85, 4)[:, None] * (side * sg * .42 * L + d * .28 * L); q[:, 1] -= sag * .28 * L * .5; B.append((q, np.full(4, L * .085)))
        y += H * gap * (.0235 + .010 * t) * r.uniform(.8, 1.2) * (1 - .35 * t)
    B.append((np.stack([ax(H * u) for u in np.linspace(.93, 1.0, 6)]), np.full(6, H * .0085))); return O, B
def fused(objs):
    """one list per picture, so the rasterizer is called a few times and not a thousand"""
    G_ = {}
    for o in objs: G_.setdefault(id(o['px']), []).append(o)
    out = []
    for g in G_.values():
        k = np.cumsum([0] + [len(o['P']) for o in g[:-1]]); out.append({**g[0], 'P': np.ascontiguousarray(np.concatenate([o['P'] for o in g])), 'N': np.ascontiguousarray(np.concatenate([o['N'] for o in g])), 'UV': np.ascontiguousarray(np.concatenate([o['UV'] for o in g])), 'I': np.ascontiguousarray(np.concatenate([o['I'] + np.uint32(j) for o, j in zip(g, k)]))})
    return out
def crust(O, amount, rnd, H):
    """snow on scanned trees and bushes: small lumps wherever their own leaves face the open sky"""
    P = points(O, 60000, rnd); P = P[np.argsort(-P[:, 1])]; c = H / 58; K = {}; keep = []
    for p in P:
        k = (int(p[0] // c), int(p[2] // c)); y = K.get(k, 1e9)
        if y - p[1] > H * .13 or y > 1e8: K[k] = p[1]; keep.append(p)
    return [(np.float32([p]), np.array([H * .0105 * amount])) for p in keep]
def shoot(O, snow, right, up, c, w, h, W, H, SS=4, tint=(1, 1, 1), frost=0):
    M = np.ascontiguousarray(np.float32([right, up, np.cross(right, up)]).ravel()); B = np.zeros((H * SS, W * SS, 8), np.float32); B[..., 0] = -1e9
    for o in O: raster(o, M, c, W * SS / w, H * SS / h, W * SS, H * SS, B, .42, tint)
    if frost: hit = B[..., 0] > -1e8; g = B[..., 1:4]; B[..., 1:4] = np.where(hit[..., None], g * (1 - frost) + np.float32([225, 232, 240]) * frost, g)
    Bs = np.zeros_like(B); Bs[..., 0] = -1e9
    if snow is not None: raster(snow, M, c, W * SS / w, H * SS / h, W * SS, H * SS, Bs, .1); s = Bs[..., 0] > B[..., 0] - .015 * w; Bs[..., 1:4] = np.float32([236, 240, 247]); B[s & (Bs[..., 0] > -1e8)] = Bs[s & (Bs[..., 0] > -1e8)]
    hit = B[..., 0] > -1e8; a = hit.astype(np.float32); z = np.where(hit, B[..., 0], 0)
    ao = np.ones_like(z)
    for k, amt in ((.012, .30), (.03, .44), (.09, .55)): s = SS * W * k; bl = lambda x: cv2.GaussianBlur(x, (0, 0), s); fr = bl(z * a) / np.maximum(bl(a), 1e-3); ao *= np.clip(1 - amt * np.clip((fr - z) / (w * k * 1.6), 0, 1), .22, 1)
    q = B[..., 1:7] * a[..., None]; q[..., :3] *= np.stack([ao ** 1.12, ao, ao ** .82], 2)
    d = lambda x: cv2.resize(x, (W, H), interpolation=cv2.INTER_AREA); A = d(a); q = d(q); e = np.maximum(A, 1e-4)[..., None]; rgb = q[..., :3] / e; n = q[..., 3:6] / e; n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-6
    m = A > .08; C = np.dstack([rgb, n * 127 + 128]) * m[..., None]; W0 = m.astype(np.float32)
    for k in (1.2, 3, 8, 24, 80): g = lambda x: cv2.GaussianBlur(x, (0, 0), k); f = g(W0); fill = np.dstack([g(C[..., i]) for i in range(6)]) / np.maximum(f, 1e-6)[..., None]; new = (W0 < .5) & (f > 1e-4); C[new] = fill[new]; W0 = np.where(new, 1, W0)
    if (W0 < .5).any(): C[W0 < .5] = C[W0 >= .5].mean(0) if (W0 >= .5).any() else 128
    return C[..., :3], np.dstack([C[..., 3], C[..., 4], np.clip(A * 1.12, 0, 1) * 255])
def trunk(ax, H, r, R0=.0125, m=11, snow=.35):
    """a stem with rough bark; the weather side is plastered with snow"""
    V = []; N = []; UV = []; I = []; J = 26; h, w = 512, 64; b = nd.gaussian_filter(r.normal(0, 1, (h, w)), (5, .8), mode='wrap'); b /= b.std(); side = np.cos((np.arange(w) / w - .3) * 6.283); pl = nd.gaussian_filter(r.normal(0, 1, (h, w)), (3.5, 2.2), mode='wrap'); pl /= pl.std()
    k = np.clip((side * 1.1 + pl * .75 - (1.15 - 1.3 * snow)) * 2.2, 0, 1)[..., None]; c = np.float32([66, 56, 50]) * (1 + .30 * b[..., None]); c[: h // 2] *= np.float32([1.18, .98, .84]); px = np.dstack([np.clip(c * (1 - k) + np.float32([224, 230, 240]) * k, 0, 255), np.full((h, w), 255)]).astype(np.uint8)
    for j in range(J):
        y = H * .985 * j / (J - 1); R = H * R0 * (1 - y / H) ** .75 + .012 + H * R0 * .5 * np.exp(-y / (H * .015))
        for i in range(m + 1): a = i / m * 6.283; V.append(ax(y) + [np.cos(a) * R, 0, np.sin(a) * R]); N.append([np.cos(a), 0, np.sin(a)]); UV.append([i / m * .999, 1 - j / (J - 1) * .998 - .001])
    for j in range(J - 1):
        for i in range(m): p, q = j * (m + 1) + i, j * (m + 1) + i + 1; I += [p, p + m + 1, q, q, p + m + 1, q + m + 1]
    return dict(name='trunk', P=np.float32(V), N=np.float32(N), UV=np.float32(UV), I=np.uint32(I), px=np.ascontiguousarray(px))
def tubes(S, px):
    """thin bare branches: S = list of (points, radius at the root, radius at the tip)"""
    V = []; N = []; I = []; k0 = 0; n = 5
    for P, r0, r1 in S:
        d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; u = np.cross(d, [.31, .1, .94]); u /= np.linalg.norm(u, axis=1, keepdims=True) + 1e-9; w = np.cross(d, u); R = np.linspace(r0, r1, len(P))[:, None]
        for i in range(n): q = u * np.cos(i / n * 6.283) + w * np.sin(i / n * 6.283); V.append(P + q * R); N.append(q)
        m = len(P)
        for i in range(n):
            j = (i + 1) % n
            for t in range(m - 1): a, b, c, e = k0 + i * m + t, k0 + j * m + t, k0 + i * m + t + 1, k0 + j * m + t + 1; I += [a, b, c, b, e, c]
        k0 += n * m
    return dict(name='wood', P=np.ascontiguousarray(np.concatenate(V), np.float32), N=np.ascontiguousarray(np.concatenate(N), np.float32), UV=np.zeros((k0, 2), np.float32), I=np.uint32(I), px=np.tile(np.uint8([*px, 255]), (4, 4, 1)).copy())
def lumps(B, H, rnd, cells=330, rough=.55):
    """the load as it really lies: round, knobbly lumps the size of a pillow that run together along a bough and hang over its end. B = (points, radii)"""
    Q = np.concatenate([b[0] for b in B]); R = np.concatenate([b[1] for b in B]); e = Q.max(0) - Q.min(0) + .12 * H; cells = min(cells, int((7e7 * H ** 3 / np.prod(e)) ** (1 / 3))); cell = H / cells; lo = Q.min(0) - .05 * H; lo[1] = -.012 * H; D = np.ceil((Q.max(0) + .06 * H - lo) / cell).astype(int); V = np.zeros(D, np.float32)
    for c, r in zip(Q, R):
        r = max(r, 1.5 * cell); rx, rz, ry = r * rnd.uniform(.8, 1.3), r * rnd.uniform(.8, 1.3), r * rnd.uniform(.72, 1.05); w = np.array([rx, ry, rz]) * 1.8; i0 = np.maximum(((c - w - lo) / cell).astype(int), 0); i1 = np.minimum(((c + w - lo) / cell).astype(int) + 2, D)
        if (i1 <= i0).any(): continue
        X, Y, Z = [np.arange(i0[k], i1[k]) * cell + lo[k] - c[k] for k in range(3)]; g = np.exp(-(X[:, None, None] / rx) ** 2 - (Z[None, None, :] / rz) ** 2 - np.where(Y > 0, Y / ry, Y / (ry * .8))[None, :, None] ** 2); S = V[i0[0]:i1[0], i0[1]:i1[1], i0[2]:i1[2]]; np.maximum(S * .82 + g * .82, np.maximum(S, g), out=S)
    n = np.zeros(D, np.float32)
    for f, a in ((.018, .55), (.008, .6), (max(.0042, 1.6 / cells), .4)):
        q = tuple(int(np.ceil(d * cell / (f * H))) + 3 for d in D); g = rnd.normal(0, 1, q).astype(np.float32); z = nd.zoom(g, [(d + 1) / (k - 2) for d, k in zip(D, q)], order=1); n += a * z[:D[0], :D[1], :D[2]]
    V *= 1 + rough * n; V = nd.gaussian_filter(V, .7); v, f, _, _ = marching_cubes(V, .50); G = nd.gaussian_filter(V, 1.0); g = np.stack(np.gradient(G), 0); n = -np.stack([nd.map_coordinates(g[k], v.T, order=1) for k in range(3)], 1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; n += rnd.normal(0, .22, n.shape); n /= np.linalg.norm(n, axis=1, keepdims=True)
    return dict(name='snow', P=np.ascontiguousarray(v * cell + lo, np.float32), N=np.ascontiguousarray(n, np.float32), UV=np.zeros((len(v), 2), np.float32), I=np.ascontiguousarray(f.ravel(), np.uint32), px=np.full((4, 4, 4), 255, np.uint8))
CARD = {}
def spray(k, white=0):
    """one spray of needles as a light picture on a bowed sheet (the model itself is far too heavy to hang a thousand times)"""
    if (k, white) not in CARD and white:
        o = spray(k); px = o['px'].copy(); c = px[..., :3].astype(np.float32); lum = c.mean(2, keepdims=True); f = np.clip(.42 + lum / 170, 0, .93); px[..., :3] = np.clip(c * (1 - f) + np.float32([226, 232, 242]) * f, 0, 255); CARD[k, white] = {**o, 'name': 'rime', 'px': np.ascontiguousarray(px)}
    if (k, white) not in CARD:
        T_ = twig(k); W, H = 320, 512; hw = max(np.abs(o['P'][:, 0]).max() for o in T_) * 1.02; B = np.zeros((H, W, 8), np.float32); B[..., 0] = -1e9; M = np.ascontiguousarray(np.float32([[1, 0, 0], [0, 1, 0], [0, 0, 1]]).ravel())
        for o in T_: raster(o, M, (0, .5, 0), W / (2 * hw), H / 1.02, W, H, B)
        a = B[..., 0] > -1e8; c = B[..., 1:4].copy(); f = cv2.GaussianBlur(c * a[..., None], (0, 0), 6) / np.maximum(cv2.GaussianBlur(a.astype(np.float32), (0, 0), 6), 1e-3)[..., None]; c = np.where(a[..., None], c, f); px = np.dstack([np.clip(c, 0, 255), a * 255.]).astype(np.uint8); V = []; UV = []; N = []; I = []
        for t in (0, 1):                                                                                     # two sheets, crossed a little, each folded along its stem
            for j in range(5):
                v = j / 4
                for x in (-1, 0, 1): z = -.20 * v * v + (.10 if t else -.10) * abs(x) ; V.append([x * hw, v * 1.02 - .01, z * hw * 2]); UV.append([(x + 1) / 2 * .996 + .002, 1 - v * .996 - .002]); q = np.array([x * (.35 if t else -.35), .15, 1.]); N.append(q / np.linalg.norm(q))
            for j in range(4):
                for i in range(2): p_ = t * 15 + j * 3 + i; I += [p_, p_ + 3, p_ + 1, p_ + 1, p_ + 3, p_ + 4]
        c = px[..., :3] * np.float32([.50, .66, .66]) * .94 + np.float32([225, 232, 240]) * .06; px[..., :3] = c.astype(np.uint8); CARD[k, 0] = dict(name='spray', P=np.float32(V), N=np.float32(N), UV=np.float32(UV), I=np.uint32(I), px=np.ascontiguousarray(px))
    return CARD[k, white]
def laden(seed, H=16., rad=.10, bare=.0, load=1., lean=0., hang=.8, dens=1., bend=0., pine=0., big=1., rime=.6):
    """a laden northern conifer. bare = share of the stem without green boughs, hang = how far the boughs are bowed (radians),
    load = how much snow, pine = 0 spruce .. 1 pine (open crown on long level limbs), bend = top bowed over by its load"""
    r = np.random.default_rng(seed); O = []; B = []; W = []; ph = r.random() * 6
    ax = lambda y: np.array([lean * H * (y / H) ** 2 + bend * H * max(0, y / H - .62) ** 2 * 3 + .006 * H * np.sin(y / H * 8 + seed), y - bend * H * max(0, y / H - .75) ** 2 * 1.6, .007 * H * np.cos(y / H * 6 + seed)])
    O.append(trunk(ax, H, r, .0085 + .002 * pine)); y = max(.02, bare * r.uniform(.96, 1.04)) * H
    for _ in range(int((10 + 26 * bare) * (bare > .05))):                                  # dead limbs low on the stem, each with its line of snow
        a = r.random() * 6.283; h = r.uniform(.12, bare + .04) * H; l = H * r.uniform(.02, .10); t = np.linspace(0, 1, 6); d = np.array([np.cos(a), 0, np.sin(a)]); P = ax(h) + d * (t * l)[:, None]; P[:, 1] += l * (r.uniform(-.1, .35) * t - .35 * t ** 2); W.append((P, H * .0022, H * .0007)); k = r.random()
        if k < .8: B.append((P[1:] + [0, H * .002, 0], np.full(5, H * .0032 * load ** .5)))
    while y < H * .97:
        t = (y / H - bare) / (1 - bare); prof = rad * H * ((min(1, .55 + 2.4 * t) * (1 - t) ** (.62 + .1 * pine) + .035) if pine < .5 else (np.sin(np.clip(t * .82 + .16, 0, 1) * np.pi) ** .7 * (1 - .25 * t) + .10)) * (1 + .12 * np.sin(y * 1.3 + ph) + .10 * np.sin(y * 3.1 + 2 * ph)); nb = int(r.integers(3, 6)) if t < .93 else 3
        for k in range(nb):
            if r.random() < .10: continue                                                 # gaps, where the dark inside shows
            a = ph + k / nb * 6.283 + r.normal(0, .4); l = max(.012 * H, prof * r.uniform(.5, 1.25) * (1.3 if r.random() < .10 else 1)); el0 = np.interp(t, [0, .8, 1], [-.12, .02, .9]) + .35 * pine * (t - .3) + r.normal(0, .12); hg = hang * np.interp(t, [0, .85, 1], [1.15, .9, .1]) * r.uniform(.7, 1.25)
            n = 9; q = np.linspace(0, 1, n); el = el0 - hg * q ** (1.0 + pine); st = np.stack([np.cos(a) * np.cos(el), np.sin(el), np.sin(a) * np.cos(el)], 1) * (l / (n - 1)); P = ax(min(H * .985, y + r.normal(0, .008 * H))) + np.cumsum(st, 0) - st[0]; W.append((P, max(.008, l * .022), .005)); sd = np.array([-np.sin(a), 0, np.cos(a)])
            for u in (np.linspace(.2, .97, 6) if pine < .5 else (.40, .55, .7, .84, .97)):         # green: small sprays hung along the bough
                i = int(u * (n - 1)); d = st[i] / np.linalg.norm(st[i]); L_ = max(l * (.40 if pine < .5 else .30), .022 * H) * r.uniform(.8, 1.25)
                for sg in (-1, 1):
                    d2 = d * .8 + sd * sg * .75 + np.array([0, -.25 * hang if pine < .5 else .15, 0]); d2 /= np.linalg.norm(d2); s2 = np.cross([0, 1, 0], d2); s2 /= np.linalg.norm(s2) + 1e-9; R3 = np.float32(np.stack([s2, d2, np.cross(d2, s2)], 1))
                    o = spray('abc'[int(r.integers(3))], int(r.random() < rime)); O.append({**o, 'P': np.ascontiguousarray((o['P'] * np.float32([L_ * 1.25, L_, L_ * .8])) @ R3.T + np.float32(P[i]), np.float32), 'N': np.ascontiguousarray(o['N'] @ R3.T, np.float32)})
            if r.random() < .10 / load: continue                                          # this one has thrown its load off
            rr = H * .0112 * big * (.55 + .45 * min(1, l / (rad * H))) * load ** .45; m = max(2, int(l / (rr * 1.05)))
            for u in np.linspace(.18 if pine < .5 else .45, 1.0, m):
                if r.random() < .24 / load ** .5: continue
                c = np.array([np.interp(u, q, P[:, j]) for j in range(3)]); z = rr * r.uniform(.6, 1.35) * (.75 + .5 * u); wd = l * .30 * np.sin(np.clip(u, 0, 1) * 2.6); g = [c + sd * r.normal(0, .3) * wd + [0, z * .42, 0]]; w_ = [z]
                for sg in (-1, 1):
                    if wd > z * .5 and r.random() < .85: c2 = c + sd * sg * wd * r.uniform(.55, 1.0); c2[1] -= wd * .45 * hang * r.uniform(.4, 1.2); g.append(c2 + [0, z * .2, 0]); w_.append(z * r.uniform(.55, .95))
                if u > .8 and pine < .5: e = c + st[-1] / np.linalg.norm(st[-1]) * z * .6; e[1] -= z * r.uniform(.5, 1.5); g.append(e); w_.append(z * r.uniform(.5, .8))      # and hangs over the end
                B.append((np.array(g), np.array(w_)))
        y += H * (.026 + .012 * pine) * r.uniform(.75, 1.25) / dens * (1 - .3 * t)
    for u in np.linspace(.90, 1.0, 9): B.append((np.array([ax(H * u) + r.normal(0, .0035 * H, 3)]), np.array([H * (.0125 - .035 * (u - .90)) * load ** .5 * big])))      # the candle at the top
    O.append(tubes(W, (62, 54, 50))); return O, B
G = lambda m, *w: home(load(f'{SRC}/{m}/{m}.gltf', w or None))
def birch(seed, H=9.0):
    """a bare mountain birch: crooked stems that fork and fork again, white with hoar frost"""
    r = np.random.default_rng(seed); V = []; N = []; I = []
    def tube(a, b, r0, r1):
        d = b - a; l = np.linalg.norm(d); d = d / (l + 1e-9); u = np.cross(d, [0, 0, 1.] if abs(d[2]) < .9 else [1., 0, 0]); u /= np.linalg.norm(u); w = np.cross(d, u); k0 = sum(len(x) for x in V); n = 5
        for p, rr in ((a, r0), (b, r1)):
            for i in range(n): q = u * np.cos(i / n * 6.283) + w * np.sin(i / n * 6.283); V.append([p + q * rr]); N.append([q])
        for i in range(n): j = (i + 1) % n; I.extend([k0 + i, k0 + j, k0 + n + i, k0 + j, k0 + n + j, k0 + n + i])
    def grow(p, d, L_, rad, lev):
        n = 4 if lev < 3 else 3
        for s in range(n):
            d = d + r.normal(0, .16 + .05 * lev, 3) + np.array([0, .10 if lev < 3 else -.10, 0]); d /= np.linalg.norm(d); q = p + d * L_ / n; r1 = rad * (1 - .16 * (s + 1) / 1.0 * .8); tube(p, q, rad, max(r1, .006)); p = q; rad = max(r1, .006)
            if lev < 4 and (s > 0 or lev > 0):
                for _ in range(2 if lev > 1 else 1 + int(r.random() < .6)):
                    a = np.cross(d, r.normal(0, 1, 3)); a /= np.linalg.norm(a) + 1e-9; grow(p, d * .72 + a * r.uniform(.55, .95), L_ * r.uniform(.52, .74), max(rad * .58, .006), lev + 1)
    for s in range(int(r.integers(1, 4))): a = r.random() * 6.28; grow(np.array([np.cos(a) * .12, 0, np.sin(a) * .12]), np.array([np.cos(a) * .22, 1, np.sin(a) * .22]), H * .62, .085, 0)
    V, N = np.float32(V).reshape(-1, 3) * np.float32([.56, 1, .56]), np.float32(N).reshape(-1, 3); px = np.tile(np.uint8([176, 172, 170, 255]), (4, 4, 1)).copy(); return [dict(name='birch', P=np.ascontiguousarray(V), N=np.ascontiguousarray(N), UV=np.zeros((len(V), 2), np.float32), I=np.uint32(I), px=px)]
GREEN = (.50, .66, .66)
sp = lambda *a, **k: (lambda: spruce(*a, **k)); scan = lambda f, amt: (lambda: (lambda O: (O, crust(O, amt, np.random.default_rng(5), max(o['P'][:, 1].max() for o in O))))(f()))
ld = lambda *a, **k: (lambda: laden(*a, **k))
SET = [('spruceA', ld(1, 17, .110, .03, 1.1, big=.80, dens=1.7, rime=.42), 'L'), ('spruceB', ld(2, 18, .092, .12, 1.45, hang=.95, big=.78, dens=1.9, rime=.65), 'L'), ('spruceC', ld(3, 15, .125, .0, .9, hang=.65, big=.80, dens=1.6, rime=.35), 'L'), ('spireA', ld(4, 18, .068, .08, 2.4, hang=1.15, big=.82, dens=1.9, rime=.8), 'L'), ('spireB', ld(5, 17, .076, .22, 2.6, .012, 1.1, bend=.05, big=.85, dens=1.9, rime=.8), 'L'), ('youngA', ld(6, 6, .15, .0, 1.5, hang=.7, big=1.35, dens=1.25), 'L'),
       ('youngB', ld(7, 4, .15, .0, 2.4, .02, .9, big=2.1), 'L'), ('youngC', ld(8, 7, .12, .0, 2.2, hang=.9, big=1.45, dens=1.1, rime=.8), 'L'), ('crownA', ld(9, 11, .085, .0, 3.0, .03, 1.0, bend=.14, big=1.3, dens=1.3, rime=.9), 'L'), ('crownB', ld(10, 7, .10, .0, 3.4, .05, 1.0, bend=.2, big=1.9, rime=.9), 'L'), ('pineA', ld(11, 20, .125, .50, 1.6, hang=.55, pine=1., big=.70, dens=2.3, rime=.6), 'L'), ('pineB', ld(12, 19, .105, .60, 2.0, .012, .75, pine=1., big=.74, dens=2.4, rime=.75), 'L'),
       ('birchA', lambda: (birch(3), []), 0), ('birchB', lambda: (birch(11, 7.5), []), 0), ('birchC', lambda: (birch(23, 6), []), 0), ('pineC', ld(13, 18, .090, .40, 2.3, hang=.95, pine=.45, dens=2., big=.80, rime=.8), 'L')]
CW, CH, NA, EL = 128 * SCL, 208 * SCL, 8, (4, 34, 64); SW, SH = CW * NA, CH * 3; col = np.zeros((SH * 4, SW * 4, 3), np.uint8); dat = np.zeros_like(col); u8 = lambda a: np.clip(a, 0, 255).astype(np.uint8); meta = []
if __name__ == '__main__':
    for v, (name, f, amt) in enumerate(SET):
        if ONLY and ONLY != name: continue
        cf_ = f'{OUT}/_{name}.npz'
        if SCL == 2 and not ONLY and os.path.exists(cf_): z = np.load(cf_); y0, x0 = (v // 4) * SH, (v % 4) * SW; col[y0:y0 + SH, x0:x0 + SW] = z['c']; dat[y0:y0 + SH, x0:x0 + SW] = z['d']; meta.append(json.loads(str(z['m']))); continue
        O, B = f(); O = fused(O); bi = name.startswith('birch'); P = np.concatenate([o['P'][::5] for o in O]); rg = np.random.default_rng(v); sn = None if not B else lumps(B, float(P[:, 1].max()), rg, 430 if SCL == 2 else 380) if amt == 'L' else pads(B, float(P[:, 1].max()), amt, rg, 330)
        if B: P = np.concatenate([P, sn['P'][::9]])
        ht = float(P[:, 1].max()); rad = float(np.percentile(np.hypot(P[:, 0], P[:, 2]), 99.9)); meta.append(dict(name=name, h=round(ht, 3), r=round(rad, 3), rh=round(rad / ht, 4)))
        y0, x0 = (v // 4) * SH, (v % 4) * SW
        for e, el in enumerate(EL):
            E = np.radians(el); w = 2 * rad * 1.06; h = (ht * np.cos(E) + 2 * rad * np.sin(E)) * 1.05
            for k in range(NA):
                a = k * 2 * np.pi / NA; to = np.array([np.sin(a) * np.cos(E), np.sin(E), np.cos(a) * np.cos(E)]); right = np.array([np.cos(a), 0, -np.sin(a)]); up = np.cross(to, right)
                C, D = shoot(O, sn, right, up, (0, ht / 2, 0), w, h, CW, CH, 4 if SCL == 1 else 3, GREEN if amt != 'L' and not bi else (1, 1, 1), .78 if bi else 0); col[y0 + e * CH:y0 + (e + 1) * CH, x0 + k * CW:x0 + (k + 1) * CW] = u8(C); dat[y0 + e * CH:y0 + (e + 1) * CH, x0 + k * CW:x0 + (k + 1) * CW] = u8(D)
        print(name, meta[-1], flush=True)
        if SCL == 2 and not ONLY: np.savez(cf_, c=col[y0:y0 + SH, x0:x0 + SW], d=dat[y0:y0 + SH, x0:x0 + SW], m=json.dumps(meta[-1]))
        if ONLY: a = dat[..., 2:] / 255; n_ = dat[..., :2] / 127.5 - 1; nz = np.sqrt(np.clip(1 - (n_ ** 2).sum(-1), 0, 1)); li = np.clip(n_[..., 0] * -.55 + n_[..., 1] * .5 + nz * .62, 0, 1)[..., None]; im = np.clip(col * (np.array([.52, .60, .76]) + li * np.array([.50, .46, .38])), 0, 255) * a + np.array([120, 138, 168]) * (1 - a); q = im[y0:y0 + SH, x0:x0 + SW][..., ::-1].clip(0, 255).astype(np.uint8); cv2.imwrite(f'{OUT}/prev_{name}.png', q); cv2.imwrite(f'{OUT}/true_{name}.png', cv2.resize(q[:CH, :CW * 3], (int(CW * 3 * 900 / CH * (2 * rad * 1.06 / CW) / (ht * 1.05 / CH)), 900), interpolation=cv2.INTER_CUBIC))
    if not ONLY:
        n = 'plants'; s = lambda k, a, q: cv2.imwrite(f'{OUT}/{k}.webp', cv2.cvtColor(a, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_WEBP_QUALITY, q])
        s(n, col, 86); s(n.replace('plants', 'plantsd'), dat, 84); json.dump(dict(cw=CW, ch=CH, na=NA, el=EL, set=meta), open(f'{OUT}/plants.json', 'w'))
        if SCL == 1: a = dat[..., 2:] / 255; cv2.imwrite(f'{OUT}/prev_all.jpg', cv2.resize((col * a + np.array([70, 90, 130]) * (1 - a))[..., ::-1], None, fx=.45 / SCL, fy=.45 / SCL, interpolation=cv2.INTER_AREA))
