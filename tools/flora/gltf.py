# load a glTF into plain arrays: a list of objects, each {name, P, N, UV, I, px (RGBA), cut}
import json, os, numpy as np, cv2
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def load(path, want=None):
    g = json.load(open(path)); d = os.path.dirname(path); B = [np.memmap(os.path.join(d, b['uri']), np.uint8, 'r') for b in g['buffers']]; img = {}
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; n = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0); sz = np.dtype(t).itemsize * n
        if st and st != sz: r = np.lib.stride_tricks.as_strided(np.frombuffer(B[v['buffer']], np.uint8)[o:], (a['count'], sz), (st, 1)).copy().view(t).reshape(-1, n)
        else: r = np.frombuffer(B[v['buffer']], t, a['count'] * n, o).reshape(-1, n)
        if a.get('normalized'): r = r.astype(np.float32) / np.iinfo(t).max
        return r
    def pic(m):
        k = json.dumps(m.get('pbrMetallicRoughness', {}).get('baseColorTexture', {})) + str(m.get('alphaMode'))
        if k in img: return img[k]
        b = m.get('pbrMetallicRoughness', {}); c = (np.array(b.get('baseColorFactor', [1, 1, 1, 1])) * 255).astype(np.uint8)
        if 'baseColorTexture' in b:
            u = g['images'][g['textures'][b['baseColorTexture']['index']]['source']]['uri']; p = cv2.imread(os.path.join(d, u), cv2.IMREAD_UNCHANGED); p = cv2.cvtColor(p, cv2.COLOR_BGRA2RGBA if p.ndim == 3 and p.shape[2] == 4 else cv2.COLOR_BGR2RGBA)
        else: p = np.tile(c, (4, 4, 1)).copy()
        if m.get('alphaMode', 'OPAQUE') == 'OPAQUE': p = p.copy(); p[..., 3] = 255
        img[k] = np.ascontiguousarray(p); return img[k]
    out = []
    def walk(i, M):
        n = g['nodes'][i]; L = np.eye(4)
        if 'matrix' in n: L = np.array(n['matrix'], float).reshape(4, 4).T
        else:
            x, y, z, w = n.get('rotation', [0, 0, 0, 1]); R = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]); L[:3, :3] = R * np.array(n.get('scale', [1, 1, 1])); L[:3, 3] = n.get('translation', [0, 0, 0])
        M = M @ L
        if 'mesh' in n and (want is None or any(q in n.get('name', '') for q in want)):
            for p in g['meshes'][n['mesh']]['primitives']:
                A = p['attributes']; P = acc(A['POSITION']).astype(np.float32) @ M[:3, :3].T.astype(np.float32) + M[:3, 3].astype(np.float32); N = acc(A['NORMAL']).astype(np.float32) @ np.linalg.inv(M[:3, :3]).astype(np.float32); m = g['materials'][p['material']] if 'material' in p else {}
                out.append(dict(name=n.get('name', '?'), mat=m.get('name', ''), P=np.ascontiguousarray(P, np.float32), N=np.ascontiguousarray(N, np.float32), UV=np.ascontiguousarray(acc(A['TEXCOORD_0']) if 'TEXCOORD_0' in A else np.zeros((len(P), 2)), np.float32), I=np.ascontiguousarray(acc(p['indices']).ravel(), np.uint32), px=pic(m), alpha=m.get('alphaMode', 'OPAQUE')))
        for c in n.get('children', []): walk(c, M)
    for r in g['scenes'][g.get('scene', 0)]['nodes']: walk(r, np.eye(4))
    return out
