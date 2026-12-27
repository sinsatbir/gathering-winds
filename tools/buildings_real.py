"""The real houses of the Lake Thun map: every roof plane and wall from swissBUILDINGS3D 3.0 (c) swisstopo.
Reads the parsed models (tools/buildings_get.py, buildings_parse.py: list of dicts with roof / wall / ground triangles in map metres), sorts the triangles by plane, finds the edges that need a
fascia, a wall for the balcony and a place for the chimney, takes what kind of building it is from OpenStreetMap and the roof's colour from the photo.
python3 buildings_real.py b.pkl public/data/kander   ->  houses.bin (gzip)"""
import sys, pickle, json, gzip, io, os, numpy as np, cv2
from collections import defaultdict, Counter
from shapely.geometry import Polygon, Point
from shapely.strtree import STRtree
src, out = sys.argv[1:3]; B = pickle.load(open(src, 'rb')); meta = json.load(open(out + '/meta.json')); O = json.load(open(out + '/buildings.json'))['b']
rings = []
for b in O:
    r = np.array(b[14], float).reshape(-1, 2) / 10 + b[:2]; p = Polygon(r) if len(r) > 2 else Point(b[:2]).buffer(2); rings.append(p if p.is_valid else p.buffer(0))
T = STRtree(rings); used = set(); tiles = {}
def photo(x, z):
    tx, tz = int((x + 5500) // 1000), int((z + 12500) // 1000); k = f"{meta['e0'] + tx}-{meta['n1'] - 1 - tz}"
    if k not in tiles:
        if len(tiles) > 12: tiles.pop(next(iter(tiles)))
        f = f'{out}/tiles_hi/{k}.webp'; f = f if os.path.exists(f) else f'{out}/tiles/{k}.jpg'; tiles[k] = cv2.imread(f) if os.path.exists(f) else None
    im = tiles[k]
    if im is None: return None
    n = im.shape[0]; return im[min(n - 1, int((z + 12500 - tz * 1000) / 1000 * n)), min(n - 1, int((x + 5500 - tx * 1000) / 1000 * n))][::-1]
def group(tris):      # triangles of one flat face together, faces that touch
    V = {}; I = []; P = []
    for t in tris:
        f = []
        for p in t[0][:3]:
            k = tuple(np.round(p / 0.02).astype(int)); f.append(V.setdefault(k, len(V)))
        if len(set(f)) == 3: I.append(f)
    if not I: return None
    P = np.array(list(V), float) * 0.02; I = np.array(I); n = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); a = np.linalg.norm(n, axis=1); ok = a > 0.006; I, n, a = I[ok], n[ok], a[ok]
    if not len(I): return None
    n = n / a[:, None]; e = defaultdict(list); par = list(range(len(I)))
    def find(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for i, f in enumerate(I):
        for q in range(3): e[tuple(sorted((f[q], f[(q + 1) % 3])))].append(i)
    for q in e.values():
        for i in q[1:]:
            if abs(n[i] @ n[q[0]]) > 0.997: par[find(i)] = find(q[0])
    r = np.array([find(i) for i in range(len(I))]); g = [np.where(r == u)[0] for u in np.unique(r)]; return P, I, n, a / 2, g, [k for k, q in e.items() if len(q) == 1]
rec = []; drop = Counter(); kinds = Counter()
for d in B:
    ty = d['a']['OBJEKTART']
    if ty in ('Unterirdisches Gebaeude', 'Gebaeude unsichtbar', 'Mauer gross', 'Mauer gross gedeckt'): drop[ty] += 1; continue
    R = group(d['roof']); W = group([t for t in d['wall']]) if d['wall'] else None
    if R is None: drop['no roof'] += 1; continue
    P, I, n, a, g, be = R; lo = min([P[:, 1].min()] + ([W[0][:, 1].min()] if W else []) + ([min(t[0][:, 1].min() for t in d['ground'])] if d['ground'] else [])); plan = (a * np.abs(n[:, 1])).sum(); c = (P[I].mean(1) * a[:, None]).sum(0) / a.sum(); hgt = P[:, 1].max() - lo
    if plan < 6: drop['tiny'] += 1; continue
    # what is it
    pt = Point(c[0], c[2]); best = None
    for j in T.query(pt.buffer(3)):
        q = rings[j].distance(pt)
        if q < 2.5 and (best is None or q < best[0]): best = (q, int(j))
    k = O[best[1]][2] if best else (1 if plan < 45 else 0 if plan < 420 else 4)
    for j in T.query(Polygon([(p[0], p[2]) for p in P[I[int(np.argmax(a))]]]).buffer(0.01)): 
        if rings[j].distance(pt) < 6: used.add(int(j))
    if best: used.add(best[1])
    k = {'Lagertank': 10, 'Hochkamin': 10, 'Offenes Gebaeude': 6, 'Flugdach': 6, 'Sakrales Gebaeude': 5, 'Kapelle': 5, 'Sakraler Turm': 5, 'Bruecke gedeckt': 1, 'Treibhaus': 7, 'Hochhaus': 3}.get(ty, k); k = 0 if k == 6 and W and ty == 'Gebaeude Einzelhaus' else k; kinds[k] += 1
    # the roof's own colour: the photo, on the roof planes, away from their edges; the sunlit half counts
    S = []
    for q in I:
        A = P[q]
        for u, v in ((1 / 3, 1 / 3), (0.6, 0.2), (0.2, 0.6), (0.2, 0.2)): p = A[0] * u + A[1] * v + A[2] * (1 - u - v); s = photo(p[0], p[2]); S.append(s) if s is not None else None
    col = np.array([120, 105, 95])
    if S: S = np.array(S, float); L = S.sum(1); m = L >= np.percentile(L, 45); m &= L <= np.percentile(L, 92) + 1; col = np.median(S[m], 0)
    col = np.clip(col, 28, 215)
    # chimney: near the ridge of the biggest sloping face; balcony: the widest gable, towards the valley and the sun
    chim = None; big = max(g, key=lambda q: a[q].sum()); ny = abs(n[big[0]][1]); 
    if k in (0, 3) and plan > 60 and 0.5 < ny < 0.985:
        A = P[np.unique(I[big])]; top = A[A[:, 1] > A[:, 1].max() - 0.3]; b0 = A.mean(0); r = (len(rec) * 0.618) % 1; e0 = top[np.argmin(top[:, 0] + top[:, 2])]; e1 = top[np.argmax(top[:, 0] + top[:, 2])]; q = e0 + (e1 - e0) * (0.22 + 0.56 * r); chim = q * 0.62 + b0 * 0.38 if np.linalg.norm(e1 - e0) > 3 else None
    bal = 0
    if W and k == 0 and plan > 55:
        PW, IW, nW, aW, gW, _ = W; bs = 0
        for gi, q in enumerate(gW):
            A = PW[np.unique(IW[q])]; t = np.array([-nW[q[0]][2], 0, nW[q[0]][0]]); s = A @ t; Lw = s.max() - s.min()
            if Lw < 5 or abs(nW[q[0]][1]) > 0.1: continue
            mid = A[np.argmax(A[:, 1])] @ t; gable = min(mid - s.min(), s.max() - mid) > Lw * 0.25; nn = nW[q[0]] * np.sign(nW[q[0]] @ (A.mean(0) - c)); sc = Lw * (1.8 if gable else 0.6) * (1.25 + 0.5 * nn[2])
            if sc > bs and aW[q].sum() > 18: bs, bal = sc, gi + 1
    rec.append(dict(c=c, lo=lo, k=k, col=col, R=R, W=W, chim=chim, bal=bal))
print('kept', len(rec), dict(drop), 'kinds', dict(kinds)); left = [i for i in range(len(O)) if i not in used]; from shapely.geometry import MultiPoint
hulls = [MultiPoint([(p[0], p[2]) for p in r['R'][0]]).convex_hull for r in rec]; HT = STRtree(hulls); left = [i for i in left if O[i][2] != 6 and sum(hulls[j].intersection(rings[i]).area for j in HT.query(rings[i])) < 0.15 * rings[i].area]
print('only on the older map', len(left), Counter(O[i][2] for i in left), np.percentile([rings[i].area for i in left], [10, 50, 90]))
# ---- pack: one stream per kind of number, so it squeezes well.  Lengths in 2 cm
rec.sort(key=lambda r: (int(r['c'][0] // 500), int(r['c'][2] // 500))); H, X, F, N = [], [], [], []
for r in rec:
    P, I, n, a, g, be = r['R']; cx, cz = np.round(r['c'][[0, 2]] * 10) / 10; o = np.array([cx, r['lo'], cz]); PW, IW, gW = (r['W'][0], r['W'][1], r['W'][4]) if r['W'] else (np.zeros((0, 3)), np.zeros((0, 3), int), [])
    q = np.round((np.concatenate([P, PW]) - o) / 0.02).astype(int); assert np.abs(q).max() < 32000; X.append(q)
    face = [len(w) for w in g] + [len(w) for w in gW]; fi = np.concatenate([I[w] for w in g] + [IW[w] + len(P) for w in gW]); F.append(fi.ravel()); N += face; ed = np.array(be).ravel() if be else np.zeros(0, int); F.append(ed)
    ch = np.round((r['chim'] - o) / 0.02).astype(int) if r['chim'] is not None else [0, 0, 0]
    H.append([int(round(cx * 10)), int(round(cz * 10)), int(round((r['lo'] - meta['base']) * 10)), r['k'], *[int(v) for v in r['col']], len(P) + len(PW), len(g), len(gW), len(be), r['bal'], *ch])
H = np.array(H, np.int32); X = np.concatenate(X).astype(np.int16); F = np.concatenate(F).astype(np.uint16); N = np.array(N, np.uint16)
bb = io.BytesIO(); K = np.array(left, np.int32); head = np.array([0x48475731, len(H), H.shape[1], len(X), len(F), len(N), len(K)], np.int32)
raw = head.tobytes() + H.T.astype(np.int32).tobytes() + K.tobytes() + X.T.tobytes() + F.tobytes() + N.tobytes(); open(out + '/houses.bin', 'wb').write(gzip.compress(raw, 9, mtime=0)); print('raw', len(raw) >> 10, 'KB  gz', os.path.getsize(out + '/houses.bin') >> 10, 'KB  tris', (len(F)) // 3, 'edges', sum(h[10] for h in H))
