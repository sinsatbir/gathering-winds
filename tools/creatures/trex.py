#!/usr/bin/env python3
"""Tyrannosaurus for the Canyon of Wonders, sculpted from distance fields (our own work, no outside model).

One continuous skin: ribcage, belly, hips, tail, neck, skull and muscles are smooth solids melted into each other, meshed,
then thinned to a light mesh with most of its detail kept in the head. The lower jaw is a second body, so the mouth can open.
Units: about 1/6.4 m; nose at -z, feet at y = 0. Writes public/data/wonders/trex.json (see decode in src/valley.js).

    python3 tools/creatures/trex.py [--preview out.png]
"""
import sys, os, json, base64, zlib
import numpy as np
from scipy.interpolate import PchipInterpolator as P
from skimage.measure import marching_cubes
import fast_simplification

F = np.float32


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * h * k / 6


def smax(a, b, k):
    return -smin(-a, -b, k)


def cone(p, a, b, r1, r2, sx=1.0):
    """round cone from a to b; sx > 1 flattens it sideways"""
    a = np.array(a, F); b = np.array(b, F); q = p.copy(); q[0] = (q[0] - a[0]) * sx + a[0]
    ba = b - a; l2 = ba @ ba; rr = r1 - r2; a2 = l2 - rr * rr; il2 = 1 / l2
    pa = q - a[:, None]; y = ba @ pa; z = y - l2
    w = pa * l2 - ba[:, None] * y; x2 = (w * w).sum(0); y2 = y * y * l2; z2 = z * z * l2
    k = np.sign(rr) * rr * rr * x2; d = (np.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1
    c1 = np.sign(z) * a2 * z2 > k; c2 = np.sign(y) * a2 * y2 < k
    d = np.where(c2, np.sqrt(x2 + y2) * il2 - r1, d); d = np.where(c1, np.sqrt(x2 + z2) * il2 - r2, d)
    return d.astype(F)


def ell(p, c, r, ry=0.0, rx=0.0, rz=0.0):
    q = p - np.array(c, F)[:, None]
    for ang, (i, j) in ((ry, (0, 2)), (rx, (1, 2)), (rz, (0, 1))):
        if ang:
            C, S = np.cos(ang), np.sin(ang); u, v = q[i].copy(), q[j].copy(); q[i] = C * u - S * v; q[j] = S * u + C * v
    r = np.array(r, F)[:, None]; k0 = np.sqrt(((q / r) ** 2).sum(0)); k1 = np.sqrt(((q / (r * r)) ** 2).sum(0))
    return (k0 * (k0 - 1) / np.maximum(k1, 1e-6)).astype(F)


def loft(p, S, n=2.2, roof=0.0, floor=0.0):
    """sections (z, top, bottom, half width) joined into a body; roof / floor narrow it upward / downward"""
    S = np.array(sorted(S), F); z = np.clip(p[2], S[0, 0], S[-1, 0]); t = P(S[:, 0], S[:, 1])(z); b = P(S[:, 0], S[:, 2])(z); w = P(S[:, 0], S[:, 3])(z)
    c = (t + b) / 2; h = (t - b) / 2; v = (p[1] - c) / h; w = w * (1 - roof * np.clip(v, 0, 1) - floor * np.clip(-v, 0, 1))
    m = np.minimum(w, h); g = (np.abs(p[0] / w) ** n + np.abs(v) ** n) ** (1 / n); d = (g - 1) * m
    out = np.maximum(S[0, 0] - p[2], p[2] - S[-1, 0]); return np.where(out > 0, np.sqrt(np.maximum(d, 0) ** 2 + out ** 2), d).astype(F)


def noise(p, s, seed=0):
    """smooth value noise, -1..1"""
    q = p * s + seed * 17.3; i = np.floor(q).astype(np.int64); f = (q - i).astype(F); f = f * f * (3 - 2 * f); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                h = ((i[0] + a) * 374761393 + (i[1] + b) * 668265263 + (i[2] + c) * 2147483647 + seed * 1013) & 0x7fffffff; h = (h ^ (h >> 13)) * 1274126177 & 0x7fffffff; h = ((h ^ (h >> 16)) & 0xffff) / 32767.5 - 1
                o = o + h * (f[0] if a else 1 - f[0]) * (f[1] if b else 1 - f[1]) * (f[2] if c else 1 - f[2])
    return o.astype(F)


BODY = [(-13.4, 24.6, 17.2, 2.5), (-11.6, 25.0, 14.9, 3.5), (-9, 25.0, 13.4, 4.35), (-5.5, 25.1, 12.7, 4.8), (-2, 25.2, 13.1, 4.7), (1.5, 25.4, 14.4, 3.9), (5, 25.1, 15.8, 3.5), (9, 24.3, 16.7, 3.2),
        (15, 23.3, 17.7, 2.55), (23, 22.4, 18.6, 1.75), (32, 21.7, 19.3, 1.08), (40, 21.4, 20.0, .58), (47, 21.35, 20.8, .2)]
SKULL = [(-16.9, 28.9, 26.6, 1.3), (-18.4, 30.3, 25.9, 2.3), (-20.2, 30.75, 25.7, 2.5), (-21.8, 30.55, 25.65, 2.2), (-23.6, 30.0, 25.55, 1.72), (-25.6, 29.45, 25.4, 1.47), (-27.5, 28.95, 25.25, 1.3), (-29.1, 28.2, 25.2, 1.05), (-30.0, 27.4, 25.4, .72), (-30.5, 26.7, 25.9, .28)]
JAW = [(-17.3, 26.9, 24.5, 1.2), (-18.6, 26.9, 23.4, 1.95), (-20.4, 26.5, 22.8, 1.95), (-21.9, 25.75, 22.85, 1.68), (-23.2, 25.35, 23.0, 1.5), (-25.6, 25.2, 23.05, 1.18), (-28.0, 25.1, 23.2, .98), (-29.2, 25.0, 23.7, .66), (-29.7, 24.8, 24.3, .25)]


def leg(p):
    d = cone(p, (2.7, 20.6, 2.6), (3.95, 13.0, -3.0), 4.3, 2.0, 1.45)
    d = smin(d, ell(p, (3.5, 17.6, 2.9), (1.7, 5.0, 3.0), rx=-.42), 1.8)                 # back of the thigh
    d = smin(d, ell(p, (4.05, 16.7, -1.2), (1.45, 4.2, 2.0), rx=-.42), 1.4)               # front of the thigh
    d = smin(d, ell(p, (4.1, 12.5, -3.9), (1.25, 1.5, 1.2)), 1.2)                        # knee cap
    d = smin(d, cone(p, (3.95, 12.6, -3.0), (3.7, 5.5, 3.3), 1.85, .98, 1.1), 1.1)
    d = smin(d, ell(p, (3.95, 10.2, -.2), (1.35, 3.2, 1.6), rx=.70), 1.2)              # calf
    d = smin(d, ell(p, (4.3, 10.6, -1.8), (.75, 2.6, .95), rx=.70), .9)
    d = smin(d, cone(p, (3.7, 6.2, 3.5), (3.7, 9.0, 1.6), .5, .62), .5)                  # heel tendon
    d = smin(d, ell(p, (3.7, 5.35, 3.5), (1.05, 1.15, 1.1)), .5)
    d = smin(d, cone(p, (3.7, 5.3, 3.3), (3.65, 1.5, -.3), .95, 1.05, .92), .7)
    for a, tip, r in ((-1, (1.95, .55, -4.3), .72), (0, (3.75, .55, -5.6), .82), (1, (5.45, .55, -4.1), .72)):
        b = np.array((3.65 + a * .55, 1.15, -.7)); t = np.array(tip); d = smin(d, cone(p, b, t, 1.0, r * .72), .55)
        for u, k in ((.38, 1.0), (.7, .92), (1.0, .8)):                                   # the pads of the toe
            c = b + (t - b) * u; d = smin(d, ell(p, (c[0], max(.52, c[1] - .12), c[2]), (r * k, r * .82 * k, r * 1.12 * k)), .28)
    return smin(d, cone(p, (3.0, 2.3, 1.2), (2.4, 1.2, 1.9), .4, .24), .4)               # the small hind toe


def arm(p):
    d = cone(p, (3.1, 17.4, -10.4), (3.95, 14.9, -9.7), 1.25, .72)
    d = smin(d, cone(p, (3.95, 14.9, -9.7), (3.55, 13.9, -11.7), .62, .4), .4)
    for o in (-.28, .3):
        d = smin(d, cone(p, (3.55, 13.9, -11.7), (3.4 + o, 13.1, -12.8), .32, .2), .2)
    return d


def torso(p):
    d = loft(p, BODY, 2.15, roof=.30, floor=.12)
    d = smin(d, ell(p, (2.5, 18.2, -7.0), (2.6, 4.6, 4.2)), 1.6)                         # ribs and shoulder
    d = smin(d, ell(p, (2.9, 19.2, -10.2), (1.3, 3.6, 1.6), rx=-.35), 1.4)               # shoulder blade
    d = smin(d, ell(p, (1.9, 15.3, -9.4), (1.7, 2.0, 2.6)), 1.2)                         # breast
    d = smin(d, ell(p, (1.7, 21.6, 9.5), (1.8, 2.4, 7.0)), 1.4)                          # the great muscle from tail to thigh
    d = smin(d, ell(p, (0, 16.3, 3.6), (1.5, 1.7, 2.2)), 1.8)
    d = smin(d, cone(p, (0, 24.9, -3), (0, 24.6, 8), .85, .7), 1.2)                      # spine
    d = smin(d, cone(p, (0, 21.0, -11.0), (0, 24.6, -14.4), 4.25, 3.35, 1.18), 1.7)      # neck
    d = smin(d, cone(p, (0, 24.6, -14.4), (0, 27.6, -17.6), 3.3, 2.45, 1.12), 1.3)
    d = smin(d, ell(p, (1.25, 27.4, -15.6), (1.2, 3.0, 2.0), rx=.85), 1.1)               # nape
    d = smin(d, cone(p, (0, 19.0, -13.2), (0, 23.6, -17.4), 1.7, 1.25, 1.2), 1.5)        # throat
    return smin(d, arm(p), .7)


def skull(p):
    d = loft(p, SKULL, 2.5, roof=.34, floor=-.02)
    d = smin(d, ell(p, (1.95, 27.6, -18.6), (.85, 1.9, 1.35)), .7)                       # jaw muscle
    d = smin(d, ell(p, (1.5, 29.75, -18.7), (.85, .8, 1.4)), .7)                         # behind the eye
    d = smin(d, ell(p, (1.78, 30.12, -20.75), (.62, .42, 1.15), ry=.12, rz=-.35), .55)     # brow
    d = smin(d, ell(p, (1.52, 30.05, -22.1), (.45, .55, .85), ry=.15), .5)                 # horn before the eye
    d = smin(d, ell(p, (1.75, 27.35, -21.7), (.5, .5, 1.9)), .5)                         # cheekbone
    for k, (y, z) in enumerate(((30.05, -23.3), (29.8, -24.4), (29.55, -25.5), (29.25, -26.6), (28.95, -27.6))):
        d = smin(d, ell(p, (.42, y, z), (.42, .3, .62)), .25)                            # rough ridge along the nose
    d = smin(d, ell(p, (1.12, 25.75, -25.8), (.34, .42, 3.4), ry=.09), .35)              # lip
    d = smin(d, ell(p, (1.72, 25.95, -20.5), (.42, 1.0, 1.9)), .45)                      # cheek, down over the jaw
    d = smax(d, -ell(p, (2.42, 29.25, -20.95), (.62, .62, .72)), .3)                     # eye socket
    d = smax(d, -ell(p, (1.98, 28.25, -23.9), (.42, .85, 1.35), rx=.12), .5)             # hollow before the eye
    d = smax(d, -ell(p, (2.62, 28.3, -19.4), (.35, 1.0, .5)), .4)
    d = smax(d, -ell(p, (.95, 27.75, -29.35), (.26, .2, .34), ry=.5), .14)               # nostril
    d = smin(d, ell(p, (2.0, 29.2, -20.95), (.6, .6, .66)), .1)                          # lids round the eye
    d = smax(d, -ell(p, (2.62, 29.14, -21.0), (.42, .22, .40)), .08); d = smin(d, ell(p, (2.12, 29.62, -20.95), (.52, .24, .72), rz=-.2), .2)
    # the roof of the mouth: hollowed, so the open mouth has depth
    return smax(d, -loft(p, [(-19.6, 26.1, 24.5, .9), (-22, 26.5, 24.5, 1.2), (-26, 26.3, 24.4, .95), (-28.8, 25.9, 24.4, .6), (-29.4, 25.5, 24.6, .2)], 2.4), .15)


def jaw(p):
    d = loft(p, JAW, 2.4, roof=-.05, floor=.38)
    d = smin(d, ell(p, (1.45, 24.6, -19.0), (.75, 1.3, 1.5)), .6)
    d = smax(d, -loft(p, [(-19.4, 26.8, 25.0, .9), (-22, 26.6, 24.55, 1.0), (-26, 26.5, 24.45, .74), (-28.3, 26.4, 24.5, .5), (-28.9, 26.2, 24.8, .2)], 2.4), .15)
    return smin(d, loft(p, [(-19.0, 25.1, 24.0, .5), (-21.5, 25.25, 24.2, .8), (-25, 25.0, 24.2, .62), (-27.4, 24.95, 24.35, .3)], 2.2), .12)      # tongue


def sym(p):
    q = p.copy(); q[0] = np.abs(q[0]); return q


def detail(p, d):
    """folds and lumps pressed into the finished skin"""
    x, y, z = p; near = np.abs(d) < 1.2; o = np.zeros_like(d); q = p[:, near]; X, Y, Z = q; n1 = noise(q, .9, 1); n2 = noise(q, 2.1, 2); n3 = noise(q, .32, 3)
    neck = np.exp(-((Z + 14.8) / 2.6) ** 2) * np.clip((25.4 - Y) / 5, 0, 1); hip = np.exp(-((Z + 1.0) / 2.4) ** 2 - ((Y - 17) / 5) ** 2) * (np.abs(X) > 2.6)
    f = np.sin((Z * .75 + Y * .75) * 4.6 + n3 * 2.5) * neck * .07 + np.sin((Z - Y * .35) * 3.4 + n3 * 2.2) * hip * .055                 # skin folds
    f += np.sin(Z * 2.6 + n3 * 1.6) * .05 * np.exp(-((Y - 18.6) / 3.4) ** 2) * np.exp(-((Z + 5.6) / 4.4) ** 2)                           # ribs, faintly
    f += n1 * .055 + n2 * .035 + n3 * .10
    mid = np.exp(-(X / .32) ** 2) * (Z > -19) * (Y > 20) * np.clip((44 - Z) / 12, 0, 1); f += mid * .15 * np.clip(np.sin(Z * 4.4 + n3 * 2.5), 0, 1) ** .7 * (.55 + .6 * n1)     # low scutes along the back
    head = np.clip((-17.5 - Z) / 2, 0, 1); f += head * (n2 * .05 + np.clip(noise(q, 4.0, 5), 0, 1) * .05 * (Y > 28.2))
    o[near] = -f; return d + o


def field(fn, lo, hi, h, det=True):
    xs = np.arange(0 - 2 * h, hi[0], h, F); ys = np.arange(lo[1], hi[1], h, F); zs = np.arange(lo[2], hi[2], h, F); V = np.empty((len(xs), len(ys), len(zs)), F); C = 40
    for a in range(0, len(zs), C):
        g = np.stack(np.meshgrid(xs, ys, zs[a:a + C], indexing='ij')).reshape(3, -1).astype(F); q = sym(g); d = fn(q); d = detail(q, d) if det else d; V[:, :, a:a + C] = d.reshape(len(xs), len(ys), -1)
    return V, (xs[0], ys[0], zs[0])


def mesh(fn, lo, hi, h, det=True):
    V, o = field(fn, lo, hi, h, det); W = np.concatenate([V[:2:-1], V[2:]], 0); v, f, _, _ = marching_cubes(W, 0, spacing=(h, h, h)); v = v + np.array([-(V.shape[0] - 3) * h, o[1], o[2]]); return v.astype(F), f


def whole(p):
    d = smin(torso(p), leg(p), 1.15); return smin(d, skull(p), .75)


ZS = np.linspace(-34, 50, 2000); SC = 1 + 1.7 / (1 + np.exp((ZS + 15.5) / 1.1)); ZW = np.concatenate([[0], np.cumsum((SC[1:] + SC[:-1]) / 2 * np.diff(ZS))])


def thin(v, f, n):
    """fewer triangles, with the head kept 2.7 times finer than the rest"""
    s = np.interp(v[:, 2], ZS, SC); w = np.stack([v[:, 0] * s, (v[:, 1] - 27) * s, np.interp(v[:, 2], ZS, ZW)], 1).astype(F)
    f = f.astype(np.int32)
    for k in range(12):
        if len(f) <= n * 1.03: break
        w, f = fast_simplification.simplify(w, f, target_count=max(n, len(f) // 2), agg=min(10, 3 + k))
    z = np.interp(w[:, 2], ZW, ZS); s = np.interp(z, ZS, SC); return np.stack([w[:, 0] / s, w[:, 1] / s + 27, z], 1).astype(F), f


def normals(v, f):
    n = np.zeros_like(v); t = v[f]; c = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    for i in range(3): np.add.at(n, f[:, i], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def ao(fn, v, n):
    o = np.zeros(len(v), F)
    for h, w in ((.35, .30), (.9, .28), (2.0, .24), (4.0, .18)): o += w * np.clip(fn(sym((v + n * h).T.astype(F))) / h, 0, 1)
    return np.clip(o, 0, 1)


def claw(b, d, l, r, up=(0, 1, 0), bend=.35, seg=7, rings=5):
    d = np.array(d, float); d /= np.linalg.norm(d); u = np.array(up, float); u -= d * (u @ d); u /= np.linalg.norm(u); s = np.cross(d, u); V = []; T = []
    for i in range(rings):
        t = i / (rings - 1); c = np.array(b) + d * l * t - u * bend * l * t * t; R = r * (1 - t) ** .75 + .012
        for k in range(seg): a = k / seg * 2 * np.pi; V.append(c + (u * np.cos(a) * 1.1 + s * np.sin(a) * .8) * R)
    for i in range(rings - 1):
        for k in range(seg): a, b2 = i * seg + k, i * seg + (k + 1) % seg; T += [[a, a + seg, b2], [b2, a + seg, b2 + seg]]
    return np.array(V, F), np.array(T)


def build(h=.16, nb=15000, nj=2600):
    out = []                                                                             # v, f, leg weight, ao, kind (0 skin, 1 jaw skin, 2 tooth, 3 jaw tooth, 4 claw (foot), 5 eye, 6 claw (hand))
    v, f = mesh(whole, (0, -.3, -32), (7.2, 32, 48.5), h); v0, f0 = v, f; v, f = thin(v, f, nb); n = normals(v, f)
    if (n[v[:, 1] > 25] [:, 1]).mean() < 0: f = f[:, ::-1]; n = -n
    q = sym(v.T.astype(F)); dl = leg(q); dt = smin(torso(q), skull(q), .5); w = np.clip((dt - dl + .9) / 3.0, 0, 1); w = w * w * (3 - 2 * w); w[v[:, 1] < 11.5] = 1; w[v[:, 2] < -9] = 0
    out.append((v, f, w, ao(whole, v, n), 0))
    v, f = mesh(jaw, (0, 21, -31), (3.4, 28, -16), h * .7); v, f = thin(v, f, nj); n = normals(v, f)
    if (n[v[:, 1] < 23.4][:, 1]).mean() > 0: f = f[:, ::-1]; n = -n
    out.append((v, f, np.zeros(len(v)), ao(lambda p: np.minimum(jaw(p), skull(p) + .0), v, n) * .5 + .5 * ao(jaw, v, n), 1))
    r = np.random.default_rng(7); wS = P([-s[0] for s in SKULL], [s[3] for s in SKULL]); wJ = P([-s[0] for s in JAW], [s[3] for s in JAW])
    for s in (1, -1):
        for k in range(13):                                                              # upper teeth: big in the middle of the row, small at front and back, some just growing
            t = k / 12; z = -21.8 - 7.7 * t; l = (.95 + .75 * np.sin(np.pi * min(1, .25 + t * .8))) * r.uniform(.6, 1.05); x = float(wS(-z)) * .80 - .06
            a, b = claw((s * x, 25.85, z), (s * .10, -1, .08), l, .185, up=(0, 0, -1), bend=.16, seg=6, rings=4); out.append((a, b, np.zeros(len(a)), np.clip(.35 + np.linspace(0, 1, len(a)), 0, 1), 2))
        for k in range(12):
            t = k / 11; z = -21.6 - 7.0 * t; l = (.6 + .45 * np.sin(np.pi * min(1, .2 + t * .85))) * r.uniform(.6, 1.05); x = float(wJ(-z)) * .74 - .05
            a, b = claw((s * x, 24.75, z), (s * .05, 1, .05), l, .16, up=(0, 0, -1), bend=.14, seg=6, rings=4); out.append((a, b, np.zeros(len(a)), np.clip(.3 + np.linspace(0, 1, len(a)), 0, 1), 3))
        for tip, d in (((1.95, .62, -4.6), (-.35, -.12, -1)), ((3.75, .66, -5.95), (.02, -.12, -1)), ((5.45, .62, -4.4), (.4, -.12, -1))):
            a, b = claw((s * tip[0], tip[1], tip[2]), (s * d[0], d[1], d[2]), 1.55, .42, bend=.22); out.append((a, b, np.ones(len(a)), np.full(len(a), .8), 4))
        for o_ in (-.28, .3): a, b = claw((s * (3.4 + o_), 13.1, -12.85), (0, -.75, -.6), .75, .16, bend=-.2, seg=6, rings=4); out.append((a, b, np.zeros(len(a)), np.full(len(a), .8), 6))
        # the eye
        import trimesh; e = trimesh.creation.icosphere(1, .47); a = e.vertices * np.array([.75, 1, 1]) + np.array([s * 1.98, 29.2, -20.97]); out.append((a.astype(F), e.faces, np.zeros(len(a)), np.ones(len(a)), 5))
    for i, (v, f, w, a, k) in enumerate(out):                                            # outward faces for the small parts
        if k > 1:
            n = normals(v, f); c = v.mean(0)
            if ((v - c) * n).sum() < 0: out[i] = (v, f[:, ::-1], w, a, k)
    return out, (v0, f0)


def splat(parts, path, views):
    """a quick look: painted by hand, no graphics card needed"""
    from PIL import Image
    ims = []
    for (az, el, c, span, W, H) in views:
        Z = np.full((H, W), 1e9, F); I = np.zeros((H, W, 3), F); ca, sa, ce, se = np.cos(az), np.sin(az), np.cos(el), np.sin(el)
        right = np.array([ca, 0, sa]); fw = np.array([-sa * ce, -se, ca * ce]); up = np.cross(right, fw) * -1; up = up if up[1] > 0 else -up; L = np.array([.45, .75, -.45]); L /= np.linalg.norm(L); L = L if True else L
        for v, f, w, a, k in parts:
            n = normals(v, f); t = v[f]; A = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) / 2; per = np.maximum(1, (A * (W / span) ** 2 * 3.5).astype(int)); idx = np.repeat(np.arange(len(f)), per); r = np.random.default_rng(1); u = r.random((len(idx), 2)); m = u.sum(1) > 1; u[m] = 1 - u[m]; B = np.stack([1 - u.sum(1), u[:, 0], u[:, 1]], 1)
            p = (t[idx] * B[:, :, None]).sum(1); nn = (n[f][idx] * B[:, :, None]).sum(1); nn /= np.linalg.norm(nn, axis=1, keepdims=True); ao_ = (np.asarray(a)[f][idx] * B).sum(1); q = p - np.array(c); X = (q @ right / span * W + W / 2).astype(int); Y = (H / 2 - q @ up / span * W).astype(int); D = q @ fw
            ok = (X >= 0) & (X < W) & (Y >= 0) & (Y < H) & (nn @ fw < .2); X, Y, D, nn, ao_, p = X[ok], Y[ok], D[ok], nn[ok], ao_[ok], p[ok]; o = np.argsort(-D); X, Y, D, nn, ao_, p = X[o], Y[o], D[o], nn[o], ao_[o], p[o]; vis = D <= Z[Y, X] + .02
            col = {0: (.42, .36, .28), 1: (.42, .36, .28), 2: (.85, .8, .65), 3: (.85, .8, .65), 4: (.15, .13, .11), 6: (.15, .13, .11), 5: (.8, .5, .1)}[k]
            sh = (np.clip(nn @ L, 0, 1) * 1.0 + .35 * (0.5 + .5 * nn[:, 1]) * ao_) * (0.35 + .65 * ao_); C = np.array(col)[None] * sh[:, None]; X, Y, D, C = X[vis], Y[vis], D[vis], C[vis]; Z[Y, X] = D; I[Y, X] = C
        I[Z > 1e8] = (.55, .6, .66); ims.append((np.clip(I, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))
    H = max(i.shape[0] for i in ims); Image.fromarray(np.concatenate([np.pad(i, ((0, H - i.shape[0]), (0, 0), (0, 0))) for i in ims], 1)).save(path)


def pack(parts, path):
    """small: vertices in the order the triangles first use them, stored as steps from one to the next, deflated"""
    V = np.concatenate([p[0] for p in parts]); W = np.concatenate([np.round(np.clip(p[2], 0, 1) * 255) for p in parts]).astype(np.uint8); A = np.concatenate([np.round(np.clip(p[3], 0, 1) * 255) for p in parts]).astype(np.uint8); K = np.concatenate([np.full(len(p[0]), p[4]) for p in parts]).astype(np.uint8); T = []; o = 0
    for p in parts:                                                                      # neighbours follow neighbours
        f = np.asarray(p[1]); adj = {}
        for i, t in enumerate(f):
            for a in t: adj.setdefault(int(a), []).append(i)
        done = np.zeros(len(f), bool); out = []
        for s in range(len(f)):
            if done[s]: continue
            Q = [s]; done[s] = True; h = 0
            while h < len(Q):
                i = Q[h]; h += 1; out.append(f[i] + o)
                for a in f[i]:
                    for j in adj[int(a)]:
                        if not done[j]: done[j] = True; Q.append(j)
        T += out; o += len(p[0])
    T = np.array(T); new = np.full(len(V), -1); order = []; code = np.empty(T.size, np.int64); hw = 0
    for i, a in enumerate(T.ravel()):
        if new[a] < 0: new[a] = hw; order.append(a); hw += 1; code[i] = 0
        else: code[i] = hw - new[a]
    order = np.array(order); V, W, A, K = V[order], W[order], A[order], K[order]; lo = V.min(0); sc = (V.max(0) - lo).max() / 8191; Q = np.round((V - lo) / sc).astype(np.int64); D = np.diff(Q, axis=0, prepend=0); Z = np.where(D >= 0, D * 2, -D * 2 - 1).astype(np.uint16)
    b = b''.join((Z[:, i] & 255).astype(np.uint8).tobytes() + (Z[:, i] >> 8).astype(np.uint8).tobytes() for i in range(3)) + W.tobytes() + A.tobytes() + K.tobytes() + (code & 255).astype(np.uint8).tobytes() + (code >> 8).astype(np.uint8).tobytes()
    z = zlib.compress(b, 9); json.dump({'v': len(V), 'f': len(T), 'o': [round(float(x), 5) for x in lo], 's': float(sc), 'd': base64.b64encode(z).decode()}, open(path, 'w'), separators=(',', ':')); print('packed', len(V), len(T), os.path.getsize(path))


if __name__ == '__main__':
    q = '--quick' in sys.argv; parts, hi = build(.26 if q else .15, 14500, 2400);
    if not q: pack(parts, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'data', 'wonders', 'trex.json'))
    print('smooth', len(hi[1])); print('triangles', sum(len(p[1]) for p in parts), 'vertices', sum(len(p[0]) for p in parts))
    if '--preview' in sys.argv:
        pth = sys.argv[sys.argv.index('--preview') + 1]
        splat(parts, pth, [(np.pi / 2, .05, (0, 16, 8), 84, 1400, 620)]); splat(parts, pth.replace('.png', '_2.png'), [(np.pi / 2 + .0, .02, (0, 26, -21), 24, 900, 700), (np.pi / 2 + .75, .12, (0, 18, -8), 46, 900, 700)])
