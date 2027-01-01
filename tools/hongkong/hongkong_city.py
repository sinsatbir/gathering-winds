# Hong Kong: the photographed 3D buildings, roads and ground of Lands Department map sheets (glTF zips), for src/city.js
#   python3 tools/hongkong_city.py <raw dir> <out dir> <sheet.zip> ...
# city/city.json: parts and pictures;  geo.bin: 16 bytes a corner (x y z as uint16 over the part's box, normal int8, uv uint16), then uint32 corners of triangles;
# a/ b/ c/: each picture at 1/8, 1/2 and full size. Raw side: solid.npz (what wings must not fly through), core.npy (the ground)
import sys, io, json, os, zipfile, ctypes, subprocess, numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
RAW, OUT, ZIPS = sys.argv[1], sys.argv[2], sys.argv[3:]
E0, N0, BASE = 834875, 815600, -10.0
CT = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}
MISS = {l.split('LEFT OUT ')[1].strip() for l in open(RAW + '/strip.log') if 'LEFT OUT' in l} if os.path.exists(RAW + '/strip.log') else set()
KIND = {'BUILDING': 0, 'INFRASTRUCTURE': 1, 'INFRASTRUCTURE(TB)': 1, 'GENERIC': 2, 'TERRAIN(TB)': 3, 'TERRAIN': 3}
def pic(a):
    zp, n, i, kind = a; im = Image.open(io.BytesIO(zipfile.ZipFile(zp).read(n))).convert('RGB'); w, h = im.size; W, H = max(4, round(w / 4) * 4), max(4, round(h / 4) * 4)
    s = max(W, H) / 4096; W, H = (int(W / s) & ~3, int(H / s) & ~3) if s > 1 else (W, H)
    mk = np.asarray(im.resize((max(1, W // 8), max(1, H // 8)), Image.BOX)).copy(); out = {}
    def dil(q):                                            # black between the pieces takes the colour beside it
        import cv2
        m = (q.max(2) < 3).astype(np.uint8)
        if m.any() and m.mean() < 0.9:
            f = q.astype(np.float32); wt = (1 - m).astype(np.float32); a = cv2.GaussianBlur(f * wt[..., None], (0, 0), 3); b = cv2.GaussianBlur(wt, (0, 0), 3)[..., None]; q = np.where(m[..., None] > 0, a / np.maximum(b, 1e-3), f).clip(0, 255).astype(np.uint8)
        return q
    small = kind in (2,)
    for lv, d, q in (('a', 8, 80), ('b', 2, 76), ('c', 1, 72)):
        if d < 8 and max(W, H) / d < 200: continue
        if lv == 'c' and (kind != 0 or max(W, H) < 2048): continue
        if lv == 'b' and small: d = 4
        w1, h1 = max(4, (W // d) & ~3), max(4, (H // d) & ~3); r = im if (w1, h1) == im.size else im.resize((w1, h1), Image.LANCZOS)
        if lv == 'a': r = Image.fromarray(dil(np.asarray(r)))
        p = f'{OUT}/{lv}/{i}.webp'; r.save(p, 'WEBP', quality=q, method=4); out[lv] = [w1, h1, os.path.getsize(p)]
    return i, out
def main():
    for d in 'abc': os.makedirs(f'{OUT}/{d}', exist_ok=True)
    so = '/tmp/hkrast.so'; subprocess.check_call(['gcc', '-O2', '-shared', '-fPIC', '-o', so, os.path.dirname(os.path.abspath(__file__)) + '/hongkong_rast.c', '-lm']); C = ctypes.CDLL(so); fp = np.ctypeslib.ndpointer(np.float32, flags='C')
    C.rast.argtypes = [fp, ctypes.c_int, ctypes.c_float, ctypes.c_float, ctypes.c_float, ctypes.c_int, ctypes.c_int, fp, fp]
    c = 1.0; w, h = 1002, 1800; x0, z0 = -626.0, -1200.0; G = {k: (np.full((h, w), -1e6, np.float32), np.full((h, w), 1e6, np.float32)) for k in ('b', 'i', 't', 'v', 'g')}
    parts, jobs, imgs, vb, ib, vo, io_ = [], [], {}, [], [], 0, 0
    for zp in ZIPS:
        z = zipfile.ZipFile(zp); names = set(z.namelist())
        for g in sorted(n for n in z.namelist() if n.endswith('.gltf')):
            top = g.split('/')[0]
            if top == 'WATERBODY': continue
            d = g.rsplit('/', 1)[0] + '/'; j = json.loads(z.read(g)); B = [z.read(d + b['uri']) for b in j['buffers']]
            def acc(i):
                a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; n = NC[a['type']]; t = np.dtype(CT[a['componentType']]); o = v.get('byteOffset', 0) + a.get('byteOffset', 0); assert v.get('byteStride', t.itemsize * n) == t.itemsize * n
                return np.frombuffer(B[v['buffer']], t, a['count'] * n, o).reshape(-1, n)
            nd = j['nodes']; root = next(k for k in nd if 'matrix' in k); M = np.array(root['matrix']).reshape(4, 4).T
            for q in j['meshes'][0]['primitives'] if len(j['meshes']) == 1 else [p for m in j['meshes'] for p in m['primitives']]:
                P = acc(q['attributes']['POSITION']).astype(np.float64); I = acc(q['indices']).ravel().astype(np.int64) if 'indices' in q else np.arange(len(P)); P = P @ M[:3, :3].T + M[:3, 3]
                P = np.stack([P[:, 0] - E0, P[:, 1] - BASE, P[:, 2] + N0], 1)
                if top in ('TERRAIN(TB)', 'INFRASTRUCTURE(TB)', 'GENERIC'):            # (a sheet reaches past the part we show)
                    F = I.reshape(-1, 3); I = F[P[F][:, :, 0].mean(1) > -625].ravel()
                    if not len(I): continue
                    u_, I = np.unique(I, return_inverse=True); keep = u_; I = I.ravel()
                else: keep = None
                if keep is not None: P = P[keep]
                T = P[I].astype(np.float32).reshape(-1, 9).copy(order='C')
                gk = {'BUILDING': 'b', 'INFRASTRUCTURE': 'i', 'INFRASTRUCTURE(TB)': 'i', 'TERRAIN(TB)': 't', 'VEGETATION(TB)': 'v', 'GENERIC': 'g'}.get(top)
                if gk: C.rast(T, len(T), x0, z0, c, w, h, G[gk][0], G[gk][1])
                if top not in KIND: continue
                N = acc(q['attributes']['NORMAL']).astype(np.float64) @ M[:3, :3].T; N = N if keep is None else N[keep]; m = j['materials'][q['material']] if 'material' in q else {}; pb = m.get('pbrMetallicRoughness', {}); bt = pb.get('baseColorTexture')
                U = acc(q['attributes']['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in q['attributes'] else np.zeros((len(P), 2))
                if keep is not None and len(U) != len(P): U = U[keep]
                im = -1
                if bt:
                    key = (zp, d + j['images'][j['textures'][bt['index']]['source']]['uri'])
                    if key[1] in MISS: key = None
                    if key and key not in imgs: imgs[key] = len(imgs); jobs.append((zp, key[1], imgs[key], KIND[top]))
                    im = imgs[key] if key else -1
                u0 = np.floor(U.min(0)) if len(U) else np.zeros(2); us = max(1.0, float((U - u0).max()))
                lo, hi = P.min(0), P.max(0); s = np.maximum(hi - lo, 0.01)
                V = np.zeros(len(P), dtype=[('p', '<u2', 3), ('n', 'i1', 4), ('u', '<u2', 2), ('x', '<u2')]); V['p'] = np.round((P - lo) / s * 65535); V['n'][:, :3] = np.round(N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6) * 127); V['u'] = np.round((U - u0) / us * 65535)
                V, inv = np.unique(V, return_inverse=True); I = inv.ravel()[I].astype(np.uint32).reshape(-1, 3); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
                col = [round(x, 3) for x in pb.get('baseColorFactor', [1, 1, 1, 1])[:3]]
                parts.append(dict(n=g.split('/')[1], k=KIND[top], t=im, v=[vo, len(V)], i=[io_, I.size], lo=[round(float(x), 3) for x in lo], s=[round(float(x), 3) for x in s], us=round(us, 5), **({'c': [0.62, 0.62, 0.60] if bt else col} if im < 0 else {}))); vb.append(V.tobytes()); ib.append(I.tobytes()); vo += len(V); io_ += I.size
    with open(OUT + '/geo.bin', 'wb') as f: f.write(b''.join(vb)); f.write(b''.join(ib))
    print(len(parts), 'parts', len(jobs), 'pictures', vo, 'corners', io_ // 3, 'triangles', os.path.getsize(OUT + '/geo.bin') / 1e6, 'MB', flush=True)
    np.savez_compressed(RAW + '/solid.npz', **{k + n: G[k][i] for k in G for i, n in ((0, 'top'), (1, 'bot'))})
    if '--geo' not in os.environ.get('HK', ''):
        T = {int(k): v for k, v in json.load(open(RAW + '/pics.json')).items()} if os.path.exists(RAW + '/pics.json') else {}; jobs = [q for q in jobs if q[2] not in T]        # (pictures already made stay)
        with ProcessPoolExecutor(2) as ex:
            for i, o in ex.map(pic, jobs, chunksize=2): T[i] = o
        json.dump(T, open(RAW + '/pics.json', 'w'))
    T = {int(k): v for k, v in json.load(open(RAW + '/pics.json')).items()}
    json.dump(dict(verts=vo, inds=io_, parts=parts, pics=[{k: v[:2] for k, v in T[i].items()} for i in range(len(T))]), open(OUT + '/city.json', 'w'), separators=(',', ':'))
    for lv in 'abc': print(lv, sum(1 for t in T.values() if lv in t), round(sum(t[lv][2] for t in T.values() if lv in t) / 1e6, 1), 'MB', round(sum(t[lv][0] * t[lv][1] for t in T.values() if lv in t) / 1e6), 'Mpx')
if __name__ == '__main__': main()
