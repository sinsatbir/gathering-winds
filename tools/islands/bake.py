# Shapes for the floating and finger mountains, carved from distance fields so they can have arches, caves,
# waists, overhangs and tables, which stacked rings never could. usage: bake.py <out.bin> <out.json>
# units: a mountain's half breadth = 1. floats: y 0 is the rim. columns: y 0 at the foot, height as listed.
# each: positions int16, faces uint16, plus places where plants grow [x,y,z, nx,ny,nz, kind]: 0 top, 1 ledge or wall, 2 rim, 3 underside
import sys, json, numpy as np
from skimage.measure import marching_cubes
import fast_simplification as fs
def noise(P, f, s):                                        # smooth value noise, tileable enough; P (...,3)
    r = np.random.default_rng(s).random((32, 32, 32)).astype(np.float32); q = P * f + s * 7.31; i = np.floor(q).astype(int); t = q - i; t = t * t * (3 - 2 * t); g = lambda a, b, c: r[(i[..., 0] + a) % 32, (i[..., 1] + b) % 32, (i[..., 2] + c) % 32]; L = lambda a, b, k: a + (b - a) * k
    return L(L(L(g(0,0,0), g(1,0,0), t[..., 0]), L(g(0,1,0), g(1,1,0), t[..., 0]), t[..., 1]), L(L(g(0,0,1), g(1,0,1), t[..., 0]), L(g(0,1,1), g(1,1,1), t[..., 0]), t[..., 1]), t[..., 2]) * 2 - 1
def fbm(P, f, s, n=4): return sum(noise(P, f * 2.03 ** k, s + k * 11) * .5 ** k for k in range(n)) / 1.6
smin = lambda a, b, k: (lambda h: b * (1 - h) + a * h - k * h * (1 - h))(np.clip(.5 + .5 * (b - a) / k, 0, 1)); smax = lambda a, b, k: -smin(-a, -b, k); sst = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def lump(P, c, r, top, bot, p=1.0, flat=.0, sq=(1, 1), ang=0):  # an island: cliff from `top` down to 0, then a root narrowing to -bot
    X, Y, Z = P[..., 0] - c[0], P[..., 1] - c[1], P[..., 2] - c[2]; ca, sa = np.cos(ang), np.sin(ang); x, z = (X * ca + Z * sa) / sq[0], (-X * sa + Z * ca) / sq[1]; d = np.hypot(x, z); u = np.clip(-Y / bot, 0, 1); R = r * np.where(Y > 0, 1 - flat * Y / max(top, .01), np.power(np.clip(1 - u, 0, 1), p)); return smax((d - R) * .75, np.maximum(Y - top, -bot - Y), .05)
def tube(P, a, b, r0, r1): a, b = np.array(a), np.array(b); v = b - a; t = np.clip(((P - a) @ v) / (v @ v), 0, 1); return np.linalg.norm(P - a - t[..., None] * v, axis=-1) - (r0 + (r1 - r0) * t)
def ell(P, c, r): return (np.linalg.norm((P - np.array(c)) / np.array(r), axis=-1) - 1) * min(r)
F = {  # name: (field, y range)
 'table':   (lambda P: lump(P, (0, 0, 0), .96, .34, .62, .55), (-.75, .6)),
 'spire':   (lambda P: smin(lump(P, (0, 0, 0), .72, .16, 1.75, .85), lump(P, (.12, 0, .05), .42, 1.25, .5, 1, .62), .14), (-1.95, 1.5)),
 'ridge':   (lambda P: smin(lump(P, (0, 0, 0), .5, .5, .75, .7, .25, (1.95, .75)), lump(P, (-.45, .1, 0), .3, .72, .4, 1, .55, (1.3, .8)), .12), (-.95, 1.05)),
 'arch':    (lambda P: smax(smin(lump(P, (0, 0, 0), .56, .62, .8, .62, .08, (1.75, .8)), lump(P, (.62, -.1, 0), .32, .5, 1.05, .8), .1), -ell(P, (-.12, .02, 0), (.36, .4, 1.6)), .07), (-1.3, .85)),
 'stacked': (lambda P: smin(smin(smin(lump(P, (0, .55, 0), .82, .2, .34, .6), lump(P, (.18, -.12, .08), .52, .14, .36, .7), .03), lump(P, (.05, -.72, -.05), .3, .12, .6, .8), .03), np.minimum(np.minimum(tube(P, (-.3, .4, .1), (-.02, -.2, .1), .07, .05), tube(P, (.4, .35, -.1), (.3, -.1, 0), .06, .05)), np.minimum(tube(P, (.1, .4, .3), (.12, -.7, .0), .05, .04), tube(P, (.25, -.3, .1), (.08, -.75, -.05), .06, .05))), .05), (-1.45, 1.0)),
 'hollow':  (lambda P: smax(smax(lump(P, (0, 0, 0), .95, .5, .85, .6), -ell(P, (.55, .02, .1), (.62, .3, .42)), .06), -ell(P, (-.2, .55, -.1), (.42, .26, .38)), .06), (-1.05, .72)),
 'twins':   (lambda P: smin(smin(lump(P, (-.5, .12, .05), .46, .4, .8, .7, .1), lump(P, (.5, -.1, -.08), .42, .62, 1.05, .8, .2), .06), smax(tube(P, (-.4, .3, 0), (.45, .3, 0), .12, .12), P[..., 1] - .38, .04), .06), (-1.35, .85)),
 'bowl':    (lambda P: smax(lump(P, (0, 0, 0), .93, .46, .55, .42, -.04), -ell(P, (.05, .52, 0), (.6, .22, .56)), .1), (-.72, .75)),
 'shard':   (lambda P: smax(lump(P, (0, 0, 0), .7, 1.1, 1.0, .8, .15, (1, .62), .4), (P[..., 1] * .82 + P[..., 0] * .72 - .42), .05), (-1.2, 1.25)),
 'crown':   (lambda P: smin(smin(lump(P, (0, 0, 0), .8, .2, .7, .55), lump(P, (.38, .05, .25), .2, .95, .3, 1, .4), .08), smin(lump(P, (-.35, .05, .32), .17, .7, .3, 1, .35), lump(P, (-.05, .05, -.45), .22, .8, .3, 1, .45), .05), .08), (-.9, 1.2)),
}
def col(h, prof, lean=(0, 0), sq=(1, 1), extra=None, cut=None):   # a finger: radius by height
    ys, rs = zip(*prof)
    def f(P):
        y = P[..., 1]; r = np.interp(y / h, ys, rs); x, z = (P[..., 0] - lean[0] * y) / sq[0], (P[..., 2] - lean[1] * y) / sq[1]; d = smax((np.hypot(x, z) - r) * .8, y - h, .05)
        if extra: d = smin(d, extra(P), .07)
        return smax(d, -cut(P), .05) if cut else d
    return f
C = {
 'plain':  (col(6, [(0, 1.05), (.1, .92), (.45, .82), (.6, .88), (.85, .74), (1, .7)]), 6), 'waist': (col(6.4, [(0, 1.1), (.18, .8), (.4, .5), (.55, .56), (.72, .86), (.9, .92), (1, .8)]), 6.4),
 'needle': (col(8.5, [(0, 1.0), (.15, .78), (.5, .58), (.8, .4), (1, .2)], (.03, .02)), 8.5), 'twin': (col(6.2, [(0, .72), (.3, .6), (.8, .5), (1, .42)], (.02, 0), extra=lambda P: col(4.6, [(0, .6), (.4, .52), (1, .42)], (.03, .05))(P - np.array([.78, 0, .1]))), 6.2),
 'steps':  (col(5.4, [(0, 1.15), (.24, 1.02), (.27, .84), (.52, .8), (.55, .62), (.8, .58), (.83, .44), (1, .4)]), 5.4), 'hammer': (col(5.8, [(0, .95), (.2, .7), (.62, .5), (.74, .78), (.86, 1.02), (1, .94)], (-.02, .02)), 5.8),
 'fin':    (col(5.6, [(0, 1.0), (.3, .86), (.7, .72), (1, .55)], sq=(1.25, .55)), 5.6), 'window': (col(6, [(0, 1.05), (.4, .92), (.75, .86), (1, .7)], sq=(1.1, .8), cut=lambda P: ell(P, (.05, 3.5, 0), (.36, .95, 2.4))), 6),
 'lean':   (col(6.4, [(0, 1.0), (.3, .78), (.7, .66), (.9, .7), (1, .55)], (.09, .035)), 6.4),
}
K = { 'rock1': (lambda P: lump(P, (0, 0, 0), .9, .3, .9, .7), (-1.05, .5)), 'rock2': (lambda P: lump(P, (0, 0, 0), .75, .6, 1.2, .8, .2, (1, .7)), (-1.35, .8)), 'rock3': (lambda P: smax(lump(P, (0, 0, 0), .85, .7, .8, .7), P[..., 1] * .7 + P[..., 0] * .7 - .3, .05), (-1.0, .9)) }
def carve(name, f, y0, y1, seed, faces, column=False):
    ext = 1.55 if column else 1.42; step = .052 if column else .03; xs = np.arange(-ext, ext + step, step); ys = np.arange(y0, y1 + step, step); 
    if column: xs = np.arange(-1.7, 1.9 + step, step)
    P = np.stack(np.meshgrid(xs, ys, xs, indexing='ij'), -1).astype(np.float32); W = P + .1 * np.stack([noise(P, 2.1, seed), .35 * noise(P, 1.7, seed + 1), noise(P, 2.1, seed + 2)], -1)
    d = f(W); y = P[..., 1]; warp = y + .09 * noise(P, 1.4, seed + 5)
    # beds of rock: hard ones stand proud as ledges, soft ones are eaten back; joints run down the faces
    bed = noise(np.stack([warp * 0, warp * (4.2 if not column else 3.0), warp * 0 + seed], -1), 1.0, seed + 8); joint = np.abs(noise(P * np.float32([1, .16, 1]), 4.3, seed + 9)); wall = 1 - sst(.0, .25, np.abs(d) * 0)
    d = d - .055 * np.tanh(bed * 2.4) - .14 * fbm(P * np.float32([1, .55, 1]), 1.7, seed + 20, 4) + .07 * sst(.14, 0, joint)
    hang = sst(.0, -.5, y) if not column else 0
    if not column: d = d + .10 * hang * np.abs(noise(P * np.float32([1, .3, 1]), 5.2, seed + 31)) * 1.3    # the ragged roots of an island torn from the ground
    if column: d = np.where(y < .02, np.minimum(d, d), d)
    V, T, _, _ = marching_cubes(np.pad(d, 1, constant_values=1), 0, spacing=(step,) * 3); V = V.astype(np.float32) + np.float32([xs[0] - step, y0 - step, xs[0] - step])
    # keep only the main body
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    n = len(V); g = sp.coo_matrix((np.ones(len(T) * 3), (np.r_[T[:, 0], T[:, 1], T[:, 2]], np.r_[T[:, 1], T[:, 2], T[:, 0]])), (n, n)); _, L = cg.connected_components(g, False); big = np.bincount(L).argmax(); T = T[L[T[:, 0]] == big]; u, inv = np.unique(T, return_inverse=True); V, T = V[u], inv.reshape(-1, 3)
    V, T = fs.simplify(V, T.astype(np.int32), target_count=faces, agg=4); V = np.asarray(V, np.float32); T = np.asarray(T)
    A, B, D = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; N = np.cross(B - A, D - A); ar = np.linalg.norm(N, axis=1); N = N / np.maximum(ar, 1e-9)[:, None]
    if ((V[T].mean(1) - V.mean(0)) * N * ar[:, None]).sum() < 0: T = T[:, ::-1]; N = -N
    # places for plants, spread evenly over the surface
    r = np.random.default_rng(seed); k = r.choice(len(T), 5000, p=ar / ar.sum()); a, b = r.random(5000), r.random(5000); m = a + b > 1; a[m], b[m] = 1 - a[m], 1 - b[m]; Q = V[T[k, 0]] + (V[T[k, 1]] - V[T[k, 0]]) * a[:, None] + (V[T[k, 2]] - V[T[k, 0]]) * b[:, None]; M = N[k]; S = []
    # a spot counts as a top only if open sky is above it
    occ = {}; G = lambda q: (int(np.floor(q[0] / .06)), int(np.floor(q[2] / .06)))
    for q in Q: occ[G(q)] = max(occ.get(G(q), -9), q[1])
    cnt = [0] * 4; lim = [420, 210, 0, 90]
    for q, nn in zip(Q, M):
        c = 0 if nn[1] > .72 else 3 if nn[1] < -.45 else 1 if nn[1] > -.1 else -1
        if c < 0 or cnt[c] >= lim[c]: continue
        cnt[c] += 1; S.append([*q, *nn, c if not (c == 0 and occ[G(q)] > q[1] + .12) else 1])
    # height spans on a grid, for flying round, over, under and through it
    lo, hi = V.min(0), V.max(0); gn = 28; gx = np.linspace(-1.6, 1.8, gn) if column else np.linspace(-1.45, 1.45, gn); sp_ = np.full((gn, gn, 2), np.nan)
    xi = np.clip(np.searchsorted(xs, gx), 0, len(xs) - 1); inside = d < 0
    for i, x in enumerate(xi):
        for j, z in enumerate(xi):
            c = np.flatnonzero(inside[x, :, z])
            if len(c): sp_[i, j] = (ys[c[0]], ys[c[-1]])
    # openings: a gap of real size inside a column of rock is flown through, so list it
    gaps = np.full((gn, gn, 2), np.nan)
    for i, x in enumerate(xi):
        for j, z in enumerate(xi):
            c = np.flatnonzero(inside[x, :, z])
            if len(c) > 1: w = np.diff(c); q = w.argmax(); 
            if len(c) > 1 and w[q] * step > .16: gaps[i, j] = (ys[c[q]], ys[c[q + 1]])
    print(name, 'verts', len(V), 'faces', len(T), 'plants', cnt, 'y', lo[1].round(2), hi[1].round(2), flush=True)
    return dict(name=name, V=V, T=T, S=np.array(S, np.float32), span=sp_, gaps=gaps, g0=float(gx[0]), g1=float(gx[-1]), lo=lo.tolist(), hi=hi.tolist())
if __name__ == '__main__':
    out = open(sys.argv[1], 'wb'); meta = []; off = 0
    def put(a):
        global off
        b = a.tobytes(); b += b'\0' * (-len(b) % 4); out.write(b); o = off; off += len(b); return [o, int(a.size)]
    J = [('float', n, f, y0, y1, 3600) for n, (f, (y0, y1)) in F.items()] + [('col', n, f, -.25, h + .15, 1700) for n, (f, h) in C.items()] + [('rock', n, f, y0, y1, 200) for n, (f, (y0, y1)) in K.items()]
    for k, (kind, n, f, y0, y1, fc) in enumerate(J):
        o = carve(n, f, y0, y1, 100 + k * 17, fc, kind == 'col'); s = 3000; meta.append(dict(kind=kind, name=n, v=put(np.clip(o['V'] * s, -32767, 32767).round().astype(np.int16)), f=put(o['T'].astype(np.uint16)), s=put(o['S']), span=put(np.nan_to_num(np.dstack([o['span'], o['gaps']]), nan=-99).astype(np.float32)), g=[o['g0'], o['g1'], 28], lo=[round(x, 3) for x in o['lo']], hi=[round(x, 3) for x in o['hi']]))
    out.close(); json.dump(dict(scale=1 / 3000, shapes=meta), open(sys.argv[2], 'w')); print(off, 'bytes')
