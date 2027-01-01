# Cars, a box lorry and a scooter for the streets of Hong Kong, made from nothing: bodies drawn as curves (sill, belt, roof line, plan), skinned, with wheel
# arches cut in, glass, lamps, grilles and door gaps laid on.   hongkong_cars.py <street dir>   -> vehicles.bin, vehicles.json   (run before hongkong_buses.py, which adds its own)
import json, sys, numpy as np
S = sys.argv[1]
def sm(a, b, v): t = np.clip((np.asarray(v, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def curve(pts):      # smooth, without overshoot (monotone cubic)
    x, y = np.array(sorted(pts), float).T; h = np.diff(x); d = np.diff(y) / h; m = np.zeros(len(x)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(x) - 1): m[i] = 0 if d[i - 1] * d[i] <= 0 else 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i])
    def f(q):
        q = np.clip(np.asarray(q, float), x[0], x[-1]); i = np.clip(np.searchsorted(x, q, side='right') - 1, 0, len(h) - 1); t = (q - x[i]) / h[i]
        return (1 + 2 * t) * (1 - t) ** 2 * y[i] + t * (1 - t) ** 2 * h[i] * m[i] + t * t * (3 - 2 * t) * y[i + 1] + t * t * (t - 1) * h[i] * m[i + 1]
    return f
DARK, TRIM, CHROME, BLACK = (.014, .014, .016), (.03, .03, .032), (.42, .42, .42), (.006, .006, .007)
class Mesh:
    def __init__(s): s.P, s.N, s.C, s.K, s.I, s.n, s.skin = [], [], [], [], [], 0, []
    def add(s, P, N, I, k, col=(1, 1, 1), ao=1., rough=.4):      # k and col: one for all or one for every point
        P = np.asarray(P, float).reshape(-1, 3); N = np.asarray(N, float).reshape(-1, 3); n = len(P); N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        s.P.append(P); s.N.append(np.c_[N, np.full(n, rough)]); s.C.append(np.c_[np.broadcast_to(np.sqrt(np.asarray(col, float)), (n, 3)), np.broadcast_to(np.asarray(ao, float), (n,))]); s.K.append(np.broadcast_to(np.asarray(k), (n,))); s.I.append(np.asarray(I, int).reshape(-1, 3) + s.n); s.n += n
def normals(P, flip=False):
    du, dv = np.gradient(P, axis=1), np.gradient(P, axis=0); N = np.cross(du, dv); return -N if flip else N
def sheet(m, P, K, col, ao=1., rough=.4, keep=None, out=None, skin=False, N=None):
    """A skin over a net of points P[row][column]; K and col for every patch between four of them. Patches of one kind share their points, so that edges between kinds are sharp."""
    P = np.asarray(P, float); r, c = P.shape[:2]; N = normals(P) if N is None else N; ctr = out if out is not None else P.reshape(-1, 3).mean(0) * [0, 1, 1]
    flip = (N * (P - ctr)).sum() < 0; N = -N if flip else N; K = np.broadcast_to(np.asarray(K), (r - 1, c - 1)); col = np.broadcast_to(np.asarray(col, float), (r - 1, c - 1, 3)); ao = np.broadcast_to(np.asarray(ao, float), (r, c)); keep = np.ones((r - 1, c - 1), bool) if keep is None else keep
    key = {}
    for i, j in zip(*np.nonzero(keep)): key.setdefault((int(K[i, j]), tuple(np.round(col[i, j], 4))), []).append((i, j))
    for (k, cc), Q in key.items():
        ids, I = {}, []; g = lambda a, b: ids.setdefault(a * c + b, len(ids))
        for i, j in Q:
            a, b, d, e = g(i, j), g(i, j + 1), g(i + 1, j), g(i + 1, j + 1); I += [[a, d, b], [b, d, e]] if flip else [[a, b, d], [b, e, d]]
        q = np.array(list(ids)); m.add(P.reshape(-1, 3)[q], N.reshape(-1, 3)[q], I, k, cc, ao.reshape(-1)[q], rough if k != 2 else .05)
        if skin: T = P.reshape(-1, 3)[q][np.array(I)]; m.skin.append(T)
def box(m, c, s, col, k=0, rough=.5, r=.12, rz=0, ao=1.):
    P, N, I = [], [], []; h = np.array(s) / 2
    for ax in range(3):
        for sg in (1, -1):
            a, b = [(1, 2), (2, 0), (0, 1)][ax]; n0 = len(P)
            for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)): q = np.zeros(3); q[ax] = sg; q[a] = u; q[b] = v; n = np.zeros(3); n[ax] = 1; P.append(q * h * (1 - r * (1 - abs(n)))); N.append(.8 * sg * n + .2 * q)
            I += [[n0, n0 + 1, n0 + 2], [n0, n0 + 2, n0 + 3]] if sg > 0 else [[n0, n0 + 2, n0 + 1], [n0, n0 + 3, n0 + 2]]
    P, N = np.array(P), np.array(N)
    if rz: cs, sn = np.cos(rz), np.sin(rz); R = np.array([[1, 0, 0], [0, cs, -sn], [0, sn, cs]]); P, N = P @ R.T, N @ R.T
    m.add(P + c, N, I, k, col, ao, rough)
def lathe(m, x0, sg, cy, cz, prof, n, k, col, rough=.6, ao=1.):      # prof: [(out along x, radius)]
    a = np.linspace(0, 2 * np.pi, n + 1); P = np.array([[(x0 + sg * d, cy + q * np.cos(t), cz + q * np.sin(t)) for t in a] for d, q in prof]); pr = np.array(prof, float); g = np.gradient(pr, axis=0); nx, nr = -g[:, 1], g[:, 0]
    N = np.stack([np.repeat((-sg * g[:, 1])[:, None], n + 1, 1), np.outer(g[:, 0], np.cos(a)), np.outer(g[:, 0], np.sin(a))], -1)
    I = []; c = n + 1
    for i in range(len(prof) - 1):
        for j in range(n): A = i * c + j; I += [[A, A + 1, A + c], [A + 1, A + c + 1, A + c]] if sg > 0 else [[A, A + c, A + 1], [A + 1, A + c, A + c + 1]]
    m.add(P, N, I, k, col, ao, rough)
def wheel(m, x, z, r, sg, lod, spokes=10, w=.21, dark=False):      # x: its outer face
    n = (30, 14, 8)[lod]; q = r * .70
    if lod == 2: lathe(m, x, sg, r, z, [(-w, r * .96), (0, r * .96), (0, .001)], n, 9, (.016, .016, .017), .9); return
    lathe(m, x, sg, r, z, [(-w, r * .78), (-w + .012, r * .97), (-w + .04, r), (-.04, r), (-.010, r * .972), (.004, r * .86), (-.004, q * 1.03), (-.016, q)], n, 9, (.017, .017, .018), .9)
    lathe(m, x, sg, r, z, [(-.010, q * 1.01), (-.004, q * .97), (-.03, q * .93), (-.12, q * .90)], n, 8, CHROME if not dark else (.08, .08, .085), .25)
    lathe(m, x, sg, r, z, [(-.12, q * .92), (-.12, .001)], n, 0, BLACK, .9, .6)
    if lod == 0: lathe(m, x, sg, r, z, [(-.085, q * .70), (-.080, q * .69), (-.080, q * .30)], n, 0, (.16, .155, .15), .35)
    c = (.24, .24, .245) if not dark else (.10, .10, .105); ns = spokes if lod == 0 else 5; wd = (.030 if spokes > 7 else .052) if lod == 0 else .062
    for s in range(ns):
        t = 2 * np.pi * s / ns + .2; u = np.array([0, np.cos(t), np.sin(t)]); v = np.array([0, -np.sin(t), np.cos(t)]); o = np.array([x, r, z]); P = []
        for d, rr, ww in ((-.030, .035, wd * .9), (-.018, q * .5, wd * .62), (-.012, q * .96, wd * .78)): P.append([o + [sg * d, 0, 0] + u * rr + v * e * ww + ([-sg * .022, 0, 0] if abs(e) > .9 else [0, 0, 0]) for e in (-1, -.55, .55, 1)])
        sheet(m, P, 8, c, 1., .25, out=o + [-sg * .3, 0, 0])
    lathe(m, x, sg, r, z, [(-.030, .050), (-.014, .046), (-.010, .026), (-.010, .001)], 12 if lod == 0 else 8, 8, c, .3)
def pipe(m, P, rad, n, k, col, rough=.5):
    P = np.array(P, float); rad = np.broadcast_to(rad, len(P)); T = np.gradient(P, axis=0); Q = []
    for p, t, r in zip(P, T, rad):
        t = t / np.linalg.norm(t); a = np.cross(t, [0, 1, 0] if abs(t[1]) < .9 else [1, 0, 0]); a /= np.linalg.norm(a); b = np.cross(t, a); Q.append([p + r * (a * np.cos(u) + b * np.sin(u)) for u in np.linspace(0, 2 * np.pi, n + 1)])
    Q = np.array(Q); N = Q - P[:, None]; I = []; c = n + 1
    for i in range(len(P) - 1):
        for j in range(n): A = i * c + j; I += [[A, A + 1, A + c], [A + 1, A + c + 1, A + c]]
    m.add(Q, N, I, k, col, 1., rough)
def ball(m, c, r, col, k=0, n=10, rough=.4):
    r = np.broadcast_to(np.asarray(r, float), 3); a = np.linspace(0, 2 * np.pi, n + 1); b = np.linspace(0, np.pi, n // 2 + 1); U = np.array([[(np.sin(v) * np.cos(u), np.cos(v), np.sin(v) * np.sin(u)) for u in a] for v in b]); I = []
    for i in range(len(b) - 1):
        for j in range(n): A = i * (n + 1) + j; I += [[A, A + 1, A + n + 1], [A + 1, A + n + 2, A + n + 1]]
    m.add(U * r + c, U / r, I, k, col, 1., rough)

# what makes each: length, width, height; the belt line (front +z); roof line from the back glass to the windscreen; where the pillars stand
CAR = dict(
    saloon=dict(L=4.72, W=1.82, H=1.45, r=.325, wb=(1.43, -1.35), deck=[(-2.36, .97), (-2.05, 1.055), (-1.35, 1.03), (-.4, .945), (.95, .925), (1.35, .90), (1.95, .795), (2.36, .665)], roof=[(-1.98, 1.06), (-1.62, 1.20), (-1.12, 1.375), (-.55, 1.44), (-.1, 1.45), (.28, 1.425), (.62, 1.27), (.95, 1.085), (1.16, .925)], top=(-1.06, .24), B=-.20, C=-1.02, Q=-1.36, rim=10),
    hatch=dict(L=4.28, W=1.79, H=1.49, r=.32, wb=(1.33, -1.27), deck=[(-2.14, .93), (-1.9, .99), (-1.2, .985), (-.4, .94), (.85, .93), (1.25, .90), (1.75, .80), (2.14, .675)], roof=[(-2.02, .99), (-1.93, 1.14), (-1.74, 1.36), (-1.45, 1.44), (-.6, 1.485), (-.15, 1.49), (.22, 1.46), (.56, 1.30), (.88, 1.10), (1.09, .925)], top=(-1.70, .18), B=-.22, C=-1.02, Q=-1.44, rim=5, lip=True),
    estate=dict(L=4.74, W=1.82, H=1.47, r=.325, wb=(1.43, -1.35), deck=[(-2.37, .96), (-2.1, 1.01), (-1.35, .995), (-.4, .945), (.95, .925), (1.35, .90), (1.95, .795), (2.37, .665)], roof=[(-2.22, 1.0), (-2.13, 1.14), (-1.96, 1.34), (-1.70, 1.415), (-.8, 1.465), (-.1, 1.47), (.28, 1.44), (.62, 1.28), (.95, 1.09), (1.16, .925)], top=(-1.90, .24), B=-.20, C=-1.02, Q=-1.86, rim=10, rails=True, lip=True),
    suv=dict(L=4.42, W=1.87, H=1.66, r=.365, wb=(1.35, -1.30), deck=[(-2.21, 1.05), (-1.95, 1.11), (-1.2, 1.09), (-.4, 1.05), (.9, 1.04), (1.3, 1.015), (1.8, .93), (2.21, .80)], roof=[(-2.06, 1.11), (-1.96, 1.27), (-1.76, 1.51), (-1.45, 1.61), (-.6, 1.655), (-.1, 1.66), (.26, 1.63), (.60, 1.46), (.92, 1.24), (1.12, 1.04)], top=(-1.70, .22), B=-.22, C=-1.00, Q=-1.56, rim=5, rails=True, lip=True, clad=True),
    sport=dict(L=4.36, W=1.84, H=1.31, r=.335, wb=(1.32, -1.28), deck=[(-2.18, .93), (-1.95, .985), (-1.3, .985), (-.5, .89), (.7, .87), (1.15, .85), (1.75, .74), (2.18, .60)], roof=[(-1.92, .99), (-1.55, 1.08), (-1.0, 1.22), (-.5, 1.295), (-.15, 1.31), (.15, 1.285), (.50, 1.14), (.82, .97), (1.0, .87)], top=(-.95, .10), B=-.62, C=-.63, Q=-1.18, rim=5, dark=True, two=True),
)
def car(name, lod, base=None, paint=1, roofcol=None, taxi=False, police=False):
    c = CAR[base or name]; m = Mesh(); L, W, H, r = c['L'], c['W'], c['H'], c['r']; f = L / 2; hw = W / 2; deck = curve(c['deck']); roof = curve(c['roof']); R = r + .055; zw = c['wb']; clad = c.get('clad')
    yb = lambda z: .20 + (.05 if clad else 0) + .05 * sm(f - .9, f, z) + .10 * sm(-f + .8, -f, z)
    def plan(z): d1, d2 = np.clip((f - z) / 1.05, 0, 1), np.clip((z + f) / .95, 0, 1); e = np.clip(np.minimum(f - z, z + f) / .13, 0, 1); return hw * (1 - .155 * (1 - d1) ** 2.3 - .105 * (1 - d2) ** 2.3) - .055 * (1 - np.sqrt(np.clip(1 - (1 - e) ** 2, 0, 1)))
    def side(z, y):      # how far out the flank is
        b, s = yb(z), deck(z); t = np.clip((y - b) / np.maximum(s - b, .05), 0, 1); k = 1 - .060 * np.clip(1 - t / .42, 0, 1) ** 2 - .042 * np.clip((t - .55) / .45, 0, 1) ** 1.7; q = plan(z) * k + .010 * np.exp(-((t - .70) / .05) ** 2) - .008 * np.exp(-((t - .28) / .09) ** 2)
        for a in zw: d = np.hypot(z - a, y - r); q = q + .016 * np.exp(-np.clip(d - R, 0, 9) / .07) * sm(.0, .30, y)
        return q
    def warp(P):      # nose and tail lean back towards the top and the bottom
        P = np.array(P, float); z, y = P[..., 2], P[..., 1]; top = deck(f); dn = np.clip(1 - (f - z) / .55, 0, 1) ** 2; P[..., 2] = z - dn * (.13 * np.clip((y - .46) / max(top - .46, .1), 0, 1.2) ** 2 + .10 * np.clip((.46 - y) / .25, 0, 1) ** 2); dt = np.clip(1 - (z + f) / .5, 0, 1) ** 2; tb = deck(-f); P[..., 2] += dt * (.10 * np.clip((y - .62) / (tb - .62), 0, 1.2) ** 2 + .10 * np.clip((.55 - y) / .3, 0, 1) ** 2); xn = np.clip(np.abs(P[..., 0]) / (float(plan(f)) * .96), 0, 1); xt = np.clip(np.abs(P[..., 0]) / (float(plan(-f)) * .96), 0, 1); P[..., 2] += .080 * (1 - xn ** 2.4) * np.clip(1 - (f - z) / .5, 0, 1) ** 2 - .055 * (1 - xt ** 2.4) * np.clip(1 - (z + f) / .45, 0, 1) ** 2; return P
    nz, ny = ((88, 15), (40, 8), (16, 4))[lod]
    Z = np.unique(np.round(np.concatenate([np.linspace(-f, f, nz), -f + np.array([.01, .03, .065, .13]), f - np.array([.01, .03, .065, .13])] if lod < 2 else [np.linspace(-f, f, nz)]), 4))
    if lod < 2: extra = np.concatenate([a + R * np.cos(np.linspace(0, np.pi, 25 if lod == 0 else 13)) for a in zw]); Z = np.unique(np.round(np.concatenate([Z[np.min(np.abs(Z[:, None] - extra[None]), 1) > .018], extra]), 4))
    T = np.linspace(0, 1, ny); pk = paint; pc = (1, 1, 1) if paint == 1 else (.62, .62, .60)
    for sg in (1, -1):
        zz, tt = np.meshgrid(Z, T); yy = yb(zz) + tt * (deck(zz) - yb(zz)); keep = np.ones((ny - 1, len(Z) - 1), bool)
        if lod < 2:
            for a in zw:      # the arch: points just inside it move out on to its edge, what lies within is left out
                d = np.hypot(zz - a, yy - r); inn = d < R; ca = np.clip(zz - a, -R, R); ya = r + np.sqrt(np.clip(R * R - ca * ca, 0, None)); col_in = np.abs(zz - a) <= R + 1e-4; 
                for j in range(len(Z)):
                    if not col_in[0, j]: continue
                    k = np.nonzero(yy[:, j] < ya[0, j])[0]
                    if len(k): yy[k[-1], j] = ya[0, j]
                cin = (yy < np.where(col_in, ya, -9) - 1e-3); keep &= ~((cin[:-1, :-1] | cin[:-1, 1:] | cin[1:, :-1] | cin[1:, 1:]) & (np.maximum(np.abs(zz[:-1, :-1] - a), np.abs(zz[:-1, 1:] - a)) <= R + 1e-3))
        P = np.stack([sg * side(zz, yy), yy, zz], -1); K = np.full(keep.shape, pk); C = np.broadcast_to(np.array(pc), keep.shape + (3,)).copy(); low = (yy[:-1, :-1] + yy[1:, 1:]) / 2 < (.36 if clad else .245); K[low] = 0; C[low] = TRIM
        if police and lod < 2: tb = (tt[:-1, :-1] + tt[1:, 1:]) / 2; a = (tb > .50) & (tb < .74); K[a] = 0; C[a] = (.012, .05, .30); b = (tb > .42) & (tb <= .50); C[b] = (.42, .02, .03); K[b] = 0
        sheet(m, warp(P), K, C, np.clip(.55 + 1.2 * (yy - .2), .45, 1), .35, keep, out=np.array([0, .6, 0]), skin=True, N=None)
        # shoulder, and the lid of bonnet and boot up to the middle
        u = np.array([0, .25, .6, 1, 1.5, 2.3, 3.4, 4.6, 6]) if lod == 0 else np.array([0, .6, 1, 2.5, 6]) if lod == 1 else np.array([0, 1, 6]); rs = .045; xs = side(Z, deck(Z)); rows = []
        for q in u:
            if q <= 1: a = q * np.pi / 2; x, y = xs - rs * (1 - np.cos(a)), deck(Z) + rs * .62 * np.sin(a)
            else: k = (q - 1) / 5; x = (xs - rs) * (1 - k); y = deck(Z) + rs * .62 + (.035 + .030 * sm(.9, 1.5, Z)) * (1 - (1 - k) ** 2) + .010 * np.exp(-((k - .42) / .10) ** 2) * sm(1.0, 1.4, Z) * sm(f, f - .3, Z)
            rows.append(np.stack([sg * x, y, Z], -1))
        rows = np.array(rows); mid = (Z[:-1] + Z[1:]) / 2; hid = (mid > c['roof'][0][0] + .12) & (mid < c['roof'][-1][0] - .12); kp = np.ones((len(u) - 1, len(Z) - 1), bool); kp[(u[:-1] > (1.4 if lod < 2 else .9)), :] &= ~hid; sheet(m, warp(rows), pk, pc, 1., .35, kp, out=np.array([0, .2, 0]), skin=True)
    # nose and tail
    for e in (1, -1):
        z = e * f; y = np.linspace(yb(z), deck(z), (11, 6, 3)[lod]); xx = np.linspace(-1, 1, (17, 9, 5)[lod]); X = side(np.full_like(y, z), np.minimum(y, deck(z)))[:, None] * xx[None]; xs_ = float(side(z, deck(z))); xa_ = np.abs(xx) * xs_; kk_ = np.clip(1 - xa_ / (xs_ - .045), 0, 1); up = np.where(xa_ > xs_ - .045, .028 * np.sqrt(np.clip(1 - ((xa_ - xs_ + .045) / .045) ** 2, 0, 1)), .028 + (.035 + .030 * float(sm(.9, 1.5, z))) * (1 - (1 - kk_) ** 2)); Y = np.repeat(y[:, None], len(xx), 1) + up[None] * np.linspace(0, 1, len(y))[:, None] ** 2
        P = np.stack([X, Y, np.full_like(X, z)], -1); P = warp(P); K = np.full((len(y) - 1, len(xx) - 1), pk); C = np.broadcast_to(np.array(pc), K.shape + (3,)).copy(); lo = (Y[:-1, :-1] + Y[1:, 1:]) / 2 < (.42 if clad else .30); K[lo] = 0; C[lo] = TRIM
        sheet(m, P, K, C, 1., .35, out=np.array([0, .5, 0]), skin=True)
    # the cabin
    za, zb = c['roof'][-1][0], c['roof'][0][0]; zt1, zt0 = c['top'][1], c['top'][0]; cuts = [c['B'] - .045, c['B'] + .045, c['C'] - .03, c['C'] + .03, c['Q']] if not c.get('two') else [c['B'] - .04, c['B'] + .04, c['Q']]
    G = np.linspace(zb, za, (52, 24, 11)[lod]); G = np.unique(np.round(np.concatenate([G[np.min(np.abs(G[:, None] - np.array(cuts + [zt0, zt1])[None]), 1) > .02], cuts if lod < 2 else [], [zt0, zt1]]), 4)); base_ = deck(G) - .01; top = np.maximum(roof(G), base_ + .004); hh = top - base_; wb_ = side(G, deck(G)) - .050 - .05 * sm(.4, 1.1, G) - .07 * sm(-1.2, -2.0, G); rc = np.minimum(.075, .42 * hh); lean = .36 if not clad else .28
    fr = np.array([0, .05, .10, .30, .55, .80, .90, 1.]) if lod == 0 else np.array([0, .10, .5, .90, 1.]) if lod == 1 else np.array([0, .12, 1.]); rcol = roofcol; rk = 0 if rcol else pk; rcc = rcol or pc
    for sg in (1, -1):
        rows = [np.stack([sg * (wb_ - lean * q * (hh - rc) - .03 * (q * (hh - rc) / .45) ** 2), base_ + q * (hh - rc), G], -1) for q in fr]; xe = np.abs(rows[-1][:, 0]); ns = len(rows)
        ca = (.35, .7, 1.) if lod == 0 else (1.,); kk = (.12, .28, .46, .64, .82, 1.) if lod == 0 else (.3, .65, 1.) if lod == 1 else (1.,); st = sm(zt1 - .05, zt1 + .25, G) + sm(zt0 + .05, zt0 - .2, G); bow = (.085 * sm(zt1 - .05, zt1 + .25, G) - .06 * sm(zt0 + .05, zt0 - .2, G))
        for a in ca: a *= np.pi / 2; rows.append(np.stack([sg * (xe - rc * .9 * (1 - np.cos(a))), base_ + hh - rc + rc * np.sin(a) * .93, G], -1))
        xc = np.abs(rows[-1][:, 0])
        for k in kk: rows.append(np.stack([sg * xc * (1 - k), base_ + hh - rc * .07 + (.022 + 0 * hh) * (1 - (1 - k) ** 2) * (1 - .6 * st), G + bow * (1 - (1 - k) ** 2)], -1))
        P = np.array(rows); nr = len(rows) - 1; gm = (G[:-1] + G[1:]) / 2; hm = (hh[:-1] + hh[1:]) / 2; K = np.full((nr, len(gm)), rk); C = np.broadcast_to(np.array(rcc, float), K.shape + (3,)).copy()
        tall = hm > (.10 if lod < 2 else .2); glass = tall & (gm > c['Q']) & (gm < za - .10); pill = (np.abs(gm - c['B']) < .046) | ((np.abs(gm - c['C']) < .031) & (not c.get('two')))
        for i in range(ns - 1):
            q = (fr[i] + fr[i + 1]) / 2
            if lod == 2: a = (q > .1) & glass; K[i][a] = 2; C[i][a] = DARK; continue
            inn = .09 < q < .91; a = glass & inn & ~pill; K[i][a] = 2; C[i][a] = (.010, .013, .014); a = glass & ((not inn) | pill); K[i][a] = 0; C[i][a] = (.010, .010, .011)
        for i in range(ns - 1 + (len(ca)), nr):
            a = (gm > zt1 + .035) & (gm < za - .035); b = (gm < zt0 - .04) & (gm > zb + .045)
            edge = lod < 2 and i == ns - 1 + len(ca); g = a | b; K[i][g] = 0 if edge else 2; C[i][g] = (.010, .010, .011) if edge else (.010, .013, .014); ring = (gm > zt1) & ~a & (gm < za) | (gm < zt0) & ~b; K[i][ring & (gm > zt1)] = 0; C[i][ring & (gm > zt1)] = (.010, .010, .011)
        sheet(m, P, K, C, 1., .3, out=np.array([0, .8, (za + zb) / 2]), skin=True)
    if lod == 2:
        for a in zw: [wheel(m, sg * (float(side(a, r)) + .004), a, r, sg, 2) for sg in (1, -1)]
        for e, kd, cl in ((1, 3, (.8, .8, .8)), (-1, 4, (.35, .01, .01))):
            for sg in (1, -1): box(m, (sg * .62, deck(e * f) - .07, e * (f + .005)), (.26, .08, .05), cl, kd)
        return m
    # ---- laid on to the skin: a patch given by four corners as seen from the front (x, y), the back or the side (z, y)
    TR = np.concatenate(m.skin)
    def hit(ax, a, b, sg):
        o = [(1, 2), (0, 2), (0, 1)][ax]; A, B, D = TR[:, 0], TR[:, 1], TR[:, 2]; x0, y0 = A[:, o[0]], A[:, o[1]]; ux, uy, vx, vy = B[:, o[0]] - x0, B[:, o[1]] - y0, D[:, o[0]] - x0, D[:, o[1]] - y0; den = ux * vy - uy * vx; den = np.where(np.abs(den) < 1e-10, 1e-10, den); px, py = a - x0, b - y0; s, t = (px * vy - py * vx) / den, (ux * py - uy * px) / den; ok = (s > -1e-3) & (t > -1e-3) & (s + t < 1.002)
        if not ok.any(): return None
        q = (A[:, ax] + s * (B[:, ax] - A[:, ax]) + t * (D[:, ax] - A[:, ax]))[ok]; return q.max() if sg > 0 else q.min()
    def lay(ax, sg, Q, k, col, nu=8, nv=3, off=.006, rough=.3, mir=True):
        Q = np.array(Q, float)
        for s in ((1, -1) if mir else (1,)):
            P = np.zeros((nv + 1, nu + 1, 3)); last = None; bad = False
            for i in range(nv + 1):
                for j in range(nu + 1):
                    u, v = j / nu, i / nv; p = (Q[0] * (1 - u) + Q[1] * u) * (1 - v) + (Q[3] * (1 - u) + Q[2] * u) * v
                    if ax == 2: a, b = s * p[0], p[1]; h = hit(2, a, b, sg); h = hit(2, a * .985, b, sg) if h is None else h
                    else: a, b = p[1], p[0]; h = hit(0, a, b, s)
                    if h is None: h = last if last is not None else np.nan; bad |= np.isnan(h)
                    last = h; P[i, j] = (a, b, h + sg * off) if ax == 2 else (h + s * off, a, b)
            if bad: continue
            N = normals(P); d = np.array([0, 0, sg]) if ax == 2 else np.array([s, 0, 0]); N = N * np.sign((N @ d).sum()); sheet(m, P, k, col, 1., rough, out=P.reshape(-1, 3).mean(0) - d * .5, N=N)
    yn, yt = float(deck(f)), float(deck(-f)); wn, wt = float(plan(f - .16)), float(plan(-f + .14)); lo = lod == 0; U = lambda n: n if lo else max(1, n // 3)
    # front: lamps in dark glass with a bright ring, the grille with its bars, intakes
    lay(2, 1, [(wn * .56, yn - .125), (wn * .975, yn - .085), (wn * .985, yn - .008), (wn * .60, yn - .050)], 0, (.035, .037, .04), U(9), U(3), .006, .08); lay(2, 1, [(wn * .60, yn - .072), (wn * .96, yn - .030), (wn * .962, yn - .016), (wn * .61, yn - .058)], 0, (.75, .77, .80), U(9), 1, .010, .1)
    for q in (.70, .84): lay(2, 1, [(wn * (q - .040), yn - .104 + (q - .70) * .22), (wn * (q + .040), yn - .100 + (q - .70) * .22), (wn * (q + .038), yn - .052 + (q - .70) * .22), (wn * (q - .038), yn - .056 + (q - .70) * .22)], 3, (.85, .87, .9), 2, 2, .012, .05)
    gw = .47 if not c.get('two') else .36; lay(2, 1, [(-wn * gw, yn - .165), (wn * gw, yn - .165), (wn * (gw + .06), yn - .045), (-wn * (gw + .06), yn - .045)], 0, BLACK, U(10), U(3), .007, .4, False)
    if lo: [lay(2, 1, [(-wn * (gw + .03), yn - yy_), (wn * (gw + .03), yn - yy_), (wn * (gw + .03), yn - yy_ + .009), (-wn * (gw + .03), yn - yy_ + .009)], 0, CHROME, 8, 1, .014, .2, False) for yy_ in (.15, .125, .10, .075)]
    yl = .28 + (.06 if clad else 0); lay(2, 1, [(-wn * .60, yl), (wn * .60, yl), (wn * .52, yl + .115), (-wn * .52, yl + .115)], 0, BLACK, U(10), 2, .008, .6, False); lay(2, 1, [(wn * .70, yl + .02), (wn * .93, yl + .05), (wn * .92, yl + .135), (wn * .76, yl + .10)], 0, BLACK, U(4), 2, .008, .6)
    lay(2, 1, [(-.26, yn - .30), (.26, yn - .30), (.26, yn - .19), (-.26, yn - .19)], 0, (.55, .55, .53), 2, 1, .020, .5, False)
    # back: lamps, yellow plate, bumper, lid
    lay(2, -1, [(wt * .52, yt - .175), (wt * .975, yt - .20), (wt * .98, yt - .055), (wt * .55, yt - .085)], 0, (.13, .004, .005), U(8), U(3), .006, .08); lay(2, -1, [(wt * .56, yt - .125), (wt * .97, yt - .135), (wt * .97, yt - .100), (wt * .57, yt - .100)], 4, (.45, .01, .012), U(8), 1, .011, .1); lay(2, -1, [(wt * .60, yt - .165), (wt * .93, yt - .183), (wt * .93, yt - .150), (wt * .60, yt - .138)], 5, (.30, .006, .008), U(6), 1, .011, .1)
    py = yt - .33 if c.get('lip') else yt - .24; lay(2, -1, [(-.27, py), (.27, py), (.27, py + .115), (-.27, py + .115)], 0, (.60, .43, .03), 2, 1, .014, .5, False); lay(2, -1, [(-wt * .80, .33), (wt * .80, .33), (wt * .84, .41), (-wt * .84, .41)], 0, TRIM, U(10), 1, .008, .7, False)
    if lo:
        for x in (-.16, -.08, .02, .09, .16): lay(2, -1, [(x - .022, py + .025), (x + .022, py + .025), (x + .022, py + .09), (x - .022, py + .09)], 0, BLACK, 1, 1, .018, .5, False); lay(2, 1, [(x - .022, yn - .277), (x + .022, yn - .277), (x + .022, yn - .213), (x - .022, yn - .213)], 0, BLACK, 1, 1, .024, .5, False)
        lay(2, -1, [(-wt * .50, yt - .062), (wt * .50, yt - .062), (wt * .50, yt - .055), (-wt * .50, yt - .055)], 0, BLACK, 10, 1, .004, .6, False)
        # door gaps, handles, the filler flap
        gap = lambda a, b, w=.0045: lay(0, 1, [(a[0] - (w if abs(a[0] - b[0]) < abs(a[1] - b[1]) else 0), a[1] - (0 if abs(a[0] - b[0]) < abs(a[1] - b[1]) else w)), (b[0] - (w if abs(a[0] - b[0]) < abs(a[1] - b[1]) else 0), b[1] - (0 if abs(a[0] - b[0]) < abs(a[1] - b[1]) else w)), (b[0] + (w if abs(a[0] - b[0]) < abs(a[1] - b[1]) else 0), b[1] + (0 if abs(a[0] - b[0]) < abs(a[1] - b[1]) else w)), (a[0] + (w if abs(a[0] - b[0]) < abs(a[1] - b[1]) else 0), a[1] + (0 if abs(a[0] - b[0]) < abs(a[1] - b[1]) else w))], 0, BLACK, 7, 1, .0035, .8)
        d1, d2, d3 = zw[0] - R - .10, c['B'], (c['C'] if not c.get('two') else None); s0 = .30 + (.10 if clad else 0); gap((d1, s0 + .04), (d1 - .05, float(deck(d1)) - .01)); gap((d2, s0), (d2, float(deck(d2)) - .01)); gap((d2, s0), (d1, s0 + .03))
        if d3 is not None: zr = zw[1] + R * .80; gap((zr + .03, r + R * .72), (d3, float(deck(d3)) - .01)); gap((zw[1] + R + .05, s0 + .02), (zr + .03, r + R * .72)); gap((zw[1] + R + .05, s0 + .02), (d2, s0))
        for z in ([d2 + .13] + ([d3 + .17] if d3 is not None else [])):
            for sg in (1, -1): y = float(deck(z)) - .115; box(m, (sg * (float(side(z, y)) + .012), y, z), (.030, .028, .17), (1, 1, 1) if paint == 1 and not taxi else CHROME, 1 if paint == 1 and not taxi else 0, .3, .2)
        for z in (.25, .62): box(m, (-.28 if z < .4 else .42, float(roof(.98)) + .005, .98), (.55, .012, .018), BLACK, 0, .8)
    for a in zw:      # the rim of the arch, the dark behind it
        t = np.linspace(-.18, np.pi + .18, (26, 12)[lod]); xa = lambda q: side(a + q * np.cos(t), r + q * np.sin(t))
        for sg in (1, -1):
            sheet(m, np.array([np.stack([sg * (xa(q) + o), r + q * np.sin(t), a + q * np.cos(t)], -1) for q, o in ((R + (.055 if clad else .030), .002), (R + .012, .012 if clad else .008), (R - .004, .004), (R - .006, -.03))]), 0 if clad or paint != 1 else 1, TRIM if clad else pc, 1., .5, out=np.array([0, r, a])); sheet(m, np.array([np.stack([sg * (xa(R) - d), r + (R - .004) * np.sin(t), a + (R - .004) * np.cos(t)], -1) for d in (.02, .32)]), 0, BLACK, .4, .9, out=np.array([0, r + 2, a])); x = sg * (float(side(a, r)) - .30); q = R; P = [(x, r + q * np.sin(w), a + q * np.cos(w)) for w in t]; m.add([(x, r, a)] + P, [(sg, 0, 0)] * (len(P) + 1), [[0, i + 1, i + 2] for i in range(len(P) - 1)], 0, BLACK, .3, .9); wheel(m, sg * (float(side(a, r)) - .012), a, r, sg, lod, c['rim'], dark=c.get('dark', False))
    box(m, (0, .23, 0), (W * .80, .10, L * .86), BLACK, 0, .9, ao=.4)
    for sg in (1, -1):      # mirrors
        z = za - .26; y = float(deck(z)) + .085; x = float(side(z, deck(z))); ball(m, (sg * (x + .075), y + .02, z), (.105, .070, .060), (1, 1, 1) if paint == 1 and not taxi else (.55, .55, .54), 1 if paint == 1 and not taxi else 0, 12 if lo else 6); box(m, (sg * (x - .02), y - .045, z + .01), (.10, .035, .06), BLACK, 0, .5); box(m, (sg * (x + .078), y + .02, z - .045), (.16, .10, .05), (.12, .13, .14), 0, .05)
        if c.get('rails') and lo: pipe(m, [(sg * (hw - .30), float(roof(w)) + .012 + .045 * float(sm(0, .15, min(w - zt0, zt1 - .15 - w))), w) for w in np.linspace(zt0 + .02, zt1 - .17, 12)], .014, 6, 0, CHROME, .3)
    if c.get('lip'): z = zt0 + .02; sheet(m, np.array([[(x, float(roof(zt0)) + dy + .012 * (1 - (x / .62) ** 2), zt0 + dz) for x in np.linspace(-.62, .62, 9)] for dy, dz in ((.012, .16), (.018, -.06), (-.004, -.10), (-.018, -.05))]), rk, rcc, 1., .3, out=np.array([0, float(roof(zt0)) - .2, zt0]))
    if taxi: box(m, (0, H + .065, -.05), (.46, .13, .17), (.80, .78, .70), 0, .4, .1); box(m, (0, H + .068, -.05), (.40, .085, .182), (.95, .85, .6), 7, .4, .02)
    if police: box(m, (.27, H + .07, -.05), (.52, .09, .26), (.02, .05, .60), 11, .2, .15); box(m, (-.27, H + .07, -.05), (.52, .09, .26), (.60, .02, .02), 11, .2, .15); box(m, (0, H + .02, -.05), (1.1, .05, .2), BLACK)
    return m

def lorry(lod):      # a small box lorry, as they stand in every side street
    m = Mesh(); W, r = 2.05, .40; hw = W / 2; zf = 3.0; lo = lod == 0; n = (9, 5, 3)[lod]
    prof = [(.48, 0, 0), (.62, .0, .0), (1.02, .0, .0), (1.12, .015, .0), (1.20, .035, .01), (1.90, .30, .06), (2.02, .36, .09), (2.10, .48, .17), (2.13, .62, .32)]; zb = 1.32
    def ring(y, back, ins): f_, w = zf - back, hw - ins; rc = .16; a = np.linspace(0, np.pi / 2, n); R_ = [(w, y, zb)] + [(w, y, f_ - rc - .9 * (1 - q)) for q in (0.15, .55, .9)] + [(w - rc + rc * np.cos(t), y, f_ - rc + rc * np.sin(t)) for t in a] + [(x * (w - rc), y, f_ + .02 * (1 - x * x)) for x in (.6, .25)]; return R_ + [(0, y, f_ + .02)] + [(-p[0], p[1], p[2]) for p in R_[::-1]]
    P = np.array([ring(*p) for p in prof]); nr, nc = P.shape[:2]; ym = (P[:-1, 0, 1] + P[1:, 0, 1]) / 2; K = np.full((nr - 1, nc - 1), 1); C = np.ones((nr - 1, nc - 1, 3)); pm = (P[:-1, :-1] + P[1:, 1:]) / 2
    fr = np.abs(pm[..., 0]) < hw - .17; g = (np.abs(pm[..., 1] - 1.55) < .34) & fr; K[g] = 2; C[g] = (.010, .013, .014); sd = (np.abs(pm[..., 1] - 1.55) < .34) & ~fr & (pm[..., 2] > 1.62) & (pm[..., 2] < 2.52); K[sd] = 2; C[sd] = (.010, .013, .014); lw = pm[..., 1] < .60; K[lw] = 0; C[lw] = TRIM
    sheet(m, P, K, C, 1., .35, out=np.array([0, 1.2, 2.0])); tp = P[-1]; m.add(np.r_[[(0, 2.16, 1.9)], tp], [(0, 1, 0)] * (len(tp) + 1), [[0, i + 1, i + 2] for i in range(len(tp) - 1)], 1, (1, 1, 1)); bk = np.array([[(x * hw * .98, y, zb) for x in (-1, 1)] for y in (.5, 2.1)]); sheet(m, bk, 0, TRIM, .6, out=np.array([0, 1.2, 5]))
    # the box: ribbed panels in an aluminium frame, doors at the back
    x0, y0, y1, z0, z1 = 1.10, .86, 3.10, -3.0, 1.18; white = (.60, .60, .58)
    for sg in (1, -1):
        zz = np.linspace(z0, z1, 2 if lod == 2 else 29); d = np.zeros(len(zz)); d[1:-1:2] = .012 if lo else 0; sheet(m, np.array([np.stack([sg * (x0 + d), np.full(len(zz), y), zz], -1) for y in (y0, (y0 + y1) / 2, y1)]), 0, white, 1., .4, out=np.array([0, 2, 0]))
        for y in (y0, y1): box(m, (sg * x0, y, (z0 + z1) / 2), (.05, .08, z1 - z0), CHROME, 0, .3)
        for z in (z0, z1): box(m, (sg * x0, (y0 + y1) / 2, z), (.06, y1 - y0, .06), CHROME, 0, .3)
    for z, s in ((z0, -1), (z1, 1)): sheet(m, np.array([[(x, y, z) for x in (-x0, 0, x0)] for y in (y0, y1)]), 0, white if s < 0 else (.5, .5, .49), 1., .4, out=np.array([0, 2, 0]))
    sheet(m, np.array([[(x, y1 + .03, z) for x in (-x0, 0, x0)] for z in (z0, z1)]), 0, (.50, .50, .49), 1., .5, out=np.array([0, 0, 0])); sheet(m, np.array([[(x, y0, z) for x in (-x0, 0, x0)] for z in (z0, z1)]), 0, BLACK, .4, out=np.array([0, 9, 0]))
    if lod < 2:
        box(m, (0, (y0 + y1) / 2, z0 - .005), (.02, y1 - y0, .02), BLACK); [box(m, (s * .42, (y0 + y1) / 2, z0 - .03), (.03, y1 - y0 - .1, .03), CHROME, 0, .3) for s in (1, -1)]
        [box(m, (s * .38, .70, -.9), (.10, .18, 4.1), BLACK, 0, .8, ao=.6) for s in (1, -1)]; box(m, (0, .55, z0 + .05), (2.0, .12, .10), TRIM); [box(m, (s * .98, .62, -.55), (.03, .28, 1.7), (.34, .34, .34), 0, .4) for s in (1, -1)]; box(m, (0, .56, zf + .03), (1.96, .22, .14), (.5, .5, .49), 0, .4, .1); box(m, (0, .88, zf + .012), (1.15, .18, .03), BLACK, 0, .5)
        for s in (1, -1): box(m, (s * .78, .88, zf + .005), (.30, .17, .05), (.10, .10, .11), 0, .05, .1); box(m, (s * .72, .88, zf + .030), (.10, .10, .03), (.85, .85, .88), 3); box(m, (s * .88, .88, zf + .024), (.07, .10, .03), (.6, .25, .02), 0, .1); box(m, (s * (hw + .14), 1.72, 2.62), (.16, .36, .07), BLACK, 0, .4); box(m, (s * (hw + .04), 1.95, 2.60), (.22, .03, .03), BLACK)
        box(m, (0, .56, zf + .108), (.52, .11, .01), (.55, .55, .53)); box(m, (-.3, .70, z0 - .01), (.52, .11, .02), (.60, .43, .03))
    for s in (1, -1): box(m, (s * .84, .66, z0 - .01), (.28, .10, .05), (.35, .01, .01), 4); wheel(m, s * (hw - .03), 2.10, r, s, lod, 6, .22); wheel(m, s * (hw + .02), -1.75, r, s, lod, 6, .40)
    return m

def scooter(lod):      # with somebody on it who brings your dinner
    m = Mesh(); n = (12, 7, 5)[lod]; r = .235; jac, tro, skin = (.02, .025, .05), (.016, .018, .028), (.38, .24, .16)
    for z in (.62, -.60): [lathe(m, s * .045, s, r, z, [(-.045, r), (.0, r * .97), (.012, r * .84), (.0, r * .62)], n * 2, 9, (.016, .016, .017), .9) for s in (1, -1)]; [lathe(m, s * .045, s, r, z, [(.0, r * .63), (-.01, r * .3), (.01, .001)], n * 2, 8, (.20, .20, .21), .3) for s in (1, -1)]
    skinP = lambda Q, k=1, col=(1, 1, 1): pipe(m, [q[:3] for q in Q], [q[3] for q in Q], n, k, col, .3)
    skinP([(0, .62, -.98, .03), (0, .66, -.88, .12), (0, .66, -.62, .165), (0, .60, -.35, .165), (0, .48, -.14, .13), (0, .40, 0, .10)]); skinP([(0, .30, .02, .09), (0, .29, .25, .10), (0, .38, .40, .09)], 0, TRIM); skinP([(0, .36, .40, .10), (0, .62, .47, .155), (0, .86, .40, .14), (0, .98, .33, .07)]); skinP([(0, .46, .58, .03), (0, .50, .66, .07), (0, .46, .80, .03)]); pipe(m, [(0, .78, -.84), (0, .80, -.55), (0, .76, -.22)], [.10, .125, .09], n, 0, BLACK, .7)
    pipe(m, [(-.33, 1.02, .22), (-.12, 1.03, .32), (0, 1.0, .34), (.12, 1.03, .32), (.33, 1.02, .22)], .016, 6, 0, BLACK); [pipe(m, [(s * .05, .28, .64), (s * .05, .60, .50)], .022, 6, 0, (.3, .3, .3)) for s in (1, -1)]; box(m, (0, .86, .53), (.17, .10, .04), (.85, .86, .9), 3); box(m, (0, .72, -.985), (.18, .06, .04), (.35, .01, .01), 4); box(m, (0, .50, -.95), (.20, .13, .015), (.60, .43, .03))
    if lod < 2: [pipe(m, [(s * .22, 1.03, .28), (s * .27, 1.20, .26)], .007, 5, 0, BLACK) for s in (1, -1)]; [ball(m, (s * .28, 1.22, .26), (.06, .04, .012), BLACK, 0, 8) for s in (1, -1)]
    # the rider
    pipe(m, [(0, .84, -.42), (0, 1.02, -.40), (0, 1.26, -.32), (0, 1.40, -.27)], [.16, .165, .19, .11], n, 0, jac, .8); pipe(m, [(0, 1.38, -.27), (0, 1.48, -.24)], .055, n, 0, skin); ball(m, (0, 1.60, -.22), (.135, .145, .155), (1, 1, 1), 1, n + 4, .2); box(m, (0, 1.60, -.085), (.20, .09, .05), (.01, .012, .014), 2, .05, .3)
    for s in (1, -1): pipe(m, [(s * .17, 1.34, -.28), (s * .29, 1.14, -.16), (s * .30, 1.03, .16)], [.065, .052, .042], n, 0, jac, .8); ball(m, (s * .30, 1.03, .20), .045, BLACK, 0, 6); pipe(m, [(s * .09, .87, -.36), (s * .15, .80, .06), (s * .13, .44, .12), (s * .13, .34, .14)], [.085, .072, .052, .045], n, 0, tro, .9); box(m, (s * .13, .335, .20), (.09, .07, .25), BLACK, 0, .7)
    if lod < 2: box(m, (0, 1.06, -.78), (.44, .42, .40), (.02, .30, .22), 0, .5, .08); box(m, (0, 1.10, -.985), (.30, .06, .01), (.7, .7, .68)); box(m, (0, .84, -.80), (.30, .03, .34), (.25, .25, .25))
    else: box(m, (0, 1.06, -.78), (.44, .42, .40), (.02, .30, .22))
    return m

MAKE = dict(taxi=lambda l: car('taxi', l, 'saloon', 1, (.42, .42, .42), taxi=True), saloon=lambda l: car('saloon', l), hatch=lambda l: car('hatch', l), suv=lambda l: car('suv', l), estate=lambda l: car('estate', l), sport=lambda l: car('sport', l), police=lambda l: car('police', l, 'estate', 0, police=True), lorry=lorry, moto=scooter)
if __name__ == '__main__':
    J = json.load(open(S + 'vehicles.json')); B = np.fromfile(S + 'vehicles.bin', np.uint8); V0 = B[:J['verts'] * 20].reshape(-1, 20); X0 = B[J['verts'] * 20:J['verts'] * 20 + J['inds'] * 2].view(np.uint16); V, X, nv, ni, H, Mm = [], [], 0, 0, {}, {}
    def put(v, x):
        global nv, ni
        e = [nv, len(v), ni, len(x)]; V.append(v); X.append(x); nv += len(v); ni += len(x); return e
    def pack(m):
        P, N, C, K, I = np.concatenate(m.P), np.concatenate(m.N), np.concatenate(m.C), np.concatenate(m.K), np.concatenate(m.I); q = P[I]; fn = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); I = I[np.linalg.norm(fn, axis=1) > 1e-9]; n = len(P); assert n < 65536 and len(I) * 3 < 65536 * 4
        o = np.zeros((n, 20), np.uint8); p = np.zeros((n, 4), np.int16); p[:, :3] = np.round(P / 12 * 32767); p[:, 3] = K; o[:, :8] = p.view(np.uint8).reshape(n, 8); o[:, 8:12] = np.round(np.clip(N, -1, 1) * 127).astype(np.int8).view(np.uint8); o[:, 12:16] = np.round(np.clip(C, 0, 1) * 255).astype(np.uint8); return put(o, I.reshape(-1).astype(np.uint16))
    for k, f in MAKE.items():
        e = [pack(f(l)) for l in range(3)]; print(k, [(q[1], q[3] // 3) for q in e]); Mm[k] = e
        if k != 'moto': H[k] = e[0]; Mm[k] = [e[1], e[1], e[2]] if False else [e[0], e[1], e[2]]
    for k in ('van', 'mpv', 'opentop', 'ambulance', 'fire', 'tipper', 'mixer'): Mm[k] = [put(V0[a:a + b], X0[c:c + d]) for a, b, c, d in J['m'][k]]
    Mm['van2'] = Mm['van']; own = [nv, ni]
    for k in ('bus', 'coach', 'mini', 'tram'): es = [put(V0[a:a + b], X0[c:c + d]) for a, b, c, d in J['m'][k]]; Mm[k] = es; H[k] = es[0]
    Mm['citybus'] = Mm['coach']; V, X = np.concatenate(V), np.concatenate(X); open(S + 'vehicles.bin', 'wb').write(V.tobytes() + X.tobytes()); json.dump(dict(h=H, verts=nv, inds=ni, m=Mm, own=own), open(S + 'vehicles.json', 'w'), separators=(',', ':')); print(nv, ni, V.nbytes + X.nbytes)
