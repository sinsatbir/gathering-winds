# Hong Kong: the photographed buildings and flyovers of the map sheets round the heart (fetched on Kaggle, pictures as WebP), made into the same parts as hongkong_city.py
#   hongkong_more.py <raw> <out> <first picture number> geo <zip...>    parts and corners (city.json, geo.bin), what wings must not fly through (solid2.npz), pictures to make (jobs.json)
#   hongkong_more.py <raw> <out> <first picture number> pics <seconds>  pictures, as many as fit in the time; run again until it says "all"
import sys, io, json, os, re, time, zipfile, ctypes, subprocess, numpy as np, cv2
RAW, OUT, FIRST, WHAT = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
E0, N0, BASE = 834875, 815600, -10.0; CT = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}
CORE = json.load(open(RAW + '/core.json')); X0, Z0, GW, GH = -1130, -3000, 2260, 4210
ROUTE = np.array(json.load(open(RAW + '/route.json')), float); ROUTE = np.concatenate([ROUTE[k] + (ROUTE[k + 1] - ROUTE[k]) * np.linspace(0, 1, 40)[:, None] for k in range(len(ROUTE) - 1)])
def geo(zips):
    os.makedirs(OUT, exist_ok=True); so = '/tmp/hkrast.so'; subprocess.check_call(['gcc', '-O2', '-shared', '-fPIC', '-o', so, HERE + '/hongkong_rast.c', '-lm']); C = ctypes.CDLL(so); fp = np.ctypeslib.ndpointer(np.float32, flags='C'); C.rast.argtypes = [fp, ctypes.c_int, ctypes.c_float, ctypes.c_float, ctypes.c_float, ctypes.c_int, ctypes.c_int, fp, fp]
    G = {k: (np.full((GH, GW), -1e6, np.float32), np.full((GH, GW), 1e6, np.float32)) for k in 'biv'}; parts, jobs, imgs, vo, io_ = [], [], {}, 0, 0; fv, fi = open(OUT + '/v.bin', 'wb'), open(OUT + '/i.bin', 'wb')
    for zp in zips:
        z = zipfile.ZipFile(zp); names = set(z.namelist()); n0 = len(parts)
        for g in sorted(n for n in names if n.endswith('.gltf')):
            top = g.split('/')[0]; kind = top.split('(')[0]; tb = '(TB)' in top; d = g.rsplit('/', 1)[0] + '/'; j = json.loads(z.read(g)); B = [z.read(d + b['uri']) for b in j['buffers']]
            def acc(i):
                a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; n = NC[a['type']]; t = np.dtype(CT[a['componentType']]); return np.frombuffer(B[v['buffer']], t, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
            M = np.array(next(k for k in j['nodes'] if 'matrix' in k)['matrix']).reshape(4, 4).T
            for q in [p for m in j['meshes'] for p in m['primitives']]:
                P = acc(q['attributes']['POSITION']).astype(np.float64); I = acc(q['indices']).ravel().astype(np.int64) if 'indices' in q else np.arange(len(P)); P = P @ M[:3, :3].T + M[:3, 3]; P = np.stack([P[:, 0] - E0, P[:, 1] - BASE, P[:, 2] + N0], 1); keep = None
                if tb:      # (scans of a whole sheet: without what the heart already has)
                    F = I.reshape(-1, 3); c = P[F].mean(1); have = np.zeros(len(F), bool)
                    for b in CORE: have |= (c[:, 0] > b[0]) & (c[:, 0] < b[2]) & (c[:, 2] > b[1]) & (c[:, 2] < b[3])
                    F = F[~have]
                    if not len(F): continue
                    keep, I = np.unique(F.ravel(), return_inverse=True); I = I.ravel(); P = P[keep]
                T = P[I].astype(np.float32).reshape(-1, 9).copy(order='C'); k = 'biv'['BIV'.index(kind[0])]; C.rast(T, len(T), X0, Z0, 1.0, GW, GH, G[k][0], G[k][1])
                if kind == 'VEGETATION': continue
                N = acc(q['attributes']['NORMAL']).astype(np.float64) @ M[:3, :3].T; U = acc(q['attributes']['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in q['attributes'] else np.zeros((len(N), 2)); m = j['materials'][q['material']] if 'material' in q else {}; pb = m.get('pbrMetallicRoughness', {}); bt = pb.get('baseColorTexture'); N, U = (N, U) if keep is None else (N[keep], U[keep]); im = -1
                near = float(min(np.hypot(ROUTE[:, 0] - np.clip(ROUTE[:, 0], P[:, 0].min(), P[:, 0].max()), ROUTE[:, 1] - np.clip(ROUTE[:, 1], P[:, 2].min(), P[:, 2].max()))))
                if bt:
                    try: key = d + j['images'][j['textures'][bt['index']]['source']]['uri'] + '.webp'
                    except (KeyError, IndexError): key = ''      # (a few files point at a picture they do not have)
                    if key in names:
                        if (zp, key) not in imgs: imgs[(zp, key)] = len(jobs); jobs.append([zp, key, 1 if kind[0] == 'I' else 0, near])
                        im = imgs[(zp, key)]; jobs[im][3] = min(jobs[im][3], near)
                u0 = np.floor(U.min(0)); us = max(1.0, float((U - u0).max())); lo, hi = P.min(0), P.max(0); s = np.maximum(hi - lo, 0.01)
                V = np.zeros(len(P), dtype=[('p', '<u2', 3), ('n', 'i1', 4), ('u', '<u2', 2), ('x', '<u2')]); V['p'] = np.round((P - lo) / s * 65535); V['n'][:, :3] = np.round(N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6) * 127); V['u'] = np.round((U - u0) / us * 65535)
                V, inv = np.unique(V, return_inverse=True); I = inv.ravel()[I].astype(np.uint32).reshape(-1, 3); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
                if not len(I): continue
                col = [round(x, 3) for x in pb.get('baseColorFactor', [1, 1, 1, 1])[:3]]; parts.append(dict(n=g.split('/')[1], k=1 if kind[0] == 'I' else 0, t=im + FIRST if im >= 0 else -1, v=[vo, len(V)], i=[io_, int(I.size)], lo=[round(float(x), 3) for x in lo], s=[round(float(x), 3) for x in s], us=round(us, 5), **({'c': [0.62, 0.62, 0.60] if bt else col} if im < 0 else {}))); fv.write(V.tobytes()); fi.write(I.tobytes()); vo += len(V); io_ += int(I.size)
        print(os.path.basename(zp), len(parts) - n0, 'parts', flush=True)
    fv.close(); fi.close()
    with open(OUT + '/geo.bin', 'wb') as f:
        for p in ('v', 'i'):
            with open(f'{OUT}/{p}.bin', 'rb') as h:
                while (b := h.read(1 << 24)): f.write(b)
            os.remove(f'{OUT}/{p}.bin')
    np.savez(OUT + '/solid2.npz', **{k + n: G[k][i] for k in G for i, n in ((0, 'top'), (1, 'bot'))}); json.dump(jobs, open(OUT + '/jobs.json', 'w')); json.dump(dict(verts=vo, inds=io_, parts=parts, pics=[]), open(OUT + '/city.json', 'w')); print(len(parts), 'parts', len(jobs), 'pictures', vo, 'corners', io_ // 3, 'triangles')
_z = {}
def one(a):
    i, (zp, key, kind, near) = a; z = _z.setdefault(zp, zipfile.ZipFile(zp)); im = cv2.imdecode(np.frombuffer(z.read(key), np.uint8), 1)
    if im is None: return i, {}
    from hongkong_ground import unshade
    h, w = im.shape[:2]; big = max(w, h); d = 8 if near < 260 else 12 if near < 700 else 16; out = {}; size = lambda q: (max(4, int(w / q) & ~3), max(4, int(h / q) & ~3))
    for lv, q, ql in (('b', 2, 76), ('c', 1, 72), ('a', d, 82)):
        if lv == 'b' and (big / 2 < 200 or near > 900): continue
        if lv == 'c' and (kind or big < 2048 or near > 150): continue
        s = size(q); r = im if s == (w, h) else cv2.resize(im, s, interpolation=cv2.INTER_AREA)
        if kind: r = unshade(r, 0.2 if lv == 'b' else 0.5, .10, .6)
        if lv == 'a':
            m = (r.max(2) < 4).astype(np.float32)
            if 0 < m.mean() < 0.9: f = r.astype(np.float32); A = cv2.GaussianBlur(f * (1 - m)[..., None], (0, 0), 3); b = cv2.GaussianBlur(1 - m, (0, 0), 3)[..., None]; r = np.where(m[..., None] > 0, A / np.maximum(b, 1e-3), f).clip(0, 255).astype(np.uint8)
        cv2.imwrite(f'{OUT}/{lv}/{i + FIRST}.webp', r, [cv2.IMWRITE_WEBP_QUALITY, ql]); out[lv] = list(s)
    return i, out
def pics(sec):
    from multiprocessing import Pool
    cv2.setNumThreads(1); t0 = time.time(); [os.makedirs(f'{OUT}/{l}', exist_ok=True) for l in 'abc']; J = json.load(open(OUT + '/jobs.json')); f = OUT + '/done.json'; D = json.load(open(f)) if os.path.exists(f) else {}; todo = [(i, j) for i, j in enumerate(J) if str(i) not in D]
    with Pool(4) as p:
        it = p.imap_unordered(one, todo, chunksize=1)
        for i, o in it:
            D[str(i)] = o
            if time.time() - t0 > sec: p.terminate(); break
    json.dump(D, open(f + '.t', 'w')); os.replace(f + '.t', f); print(len(D), 'of', len(J), 'all' if len(D) == len(J) else '')
if __name__ == '__main__': geo(sys.argv[5:]) if WHAT == 'geo' else pics(float(sys.argv[5]))
