#!/usr/bin/env python3
"""Reindeer, husky and people for the Lapland map, sculpted from distance fields with the tools of trex.py (our own work).
Each comes twice, fine for close up and light for far away. Units: about 0.1 m, nose at -z, feet at y = 0.
Writes public/data/lapland/{reindeer,husky,folk,skier,boarder,musher,santa,rider}.json (decoded in src/xmas-beasts.js)
    python3 tools/creatures/nordic.py [names...]"""
import sys, os, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import trex as T
from trex import smin, smax, cone, ell, loft, noise, sym, normals, pack, F
from skimage.measure import marching_cubes
import fast_simplification
O = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'data', 'lapland')
def chain(p, L, k=.4):
    d = None
    for a, b, r1, r2, sx in L: c = cone(p, a, b, r1, r2, sx); d = c if d is None else smin(d, c, k)
    return d
def cut(d, c, k=.1): return smax(d, -c, k)
def add(d, c, k): return smin(d, c, k)
# ------------------------------------------------------------------ reindeer
DF = [((1.30, 9.6, -4.9), (1.45, 7.2, -4.2), 1.75, 1.02, 1.25), ((1.45, 7.3, -4.15), (1.36, 5.0, -4.35), .98, .58, 1.1), ((1.36, 5.05, -4.35), (1.34, 4.45, -4.42), .60, .55, 1), ((1.34, 4.5, -4.40), (1.30, 1.75, -4.35), .43, .37, 1), ((1.30, 1.75, -4.35), (1.30, 1.45, -4.38), .50, .49, 1), ((1.30, 1.45, -4.40), (1.30, .78, -4.78), .42, .46, .95)]
DH = [((1.05, 10.0, 5.2), (1.55, 7.4, 4.2), 2.25, 1.55, 1.35), ((1.55, 7.6, 4.3), (1.45, 5.0, 5.45), 1.35, .62, 1.2), ((1.45, 5.0, 5.55), (1.42, 4.45, 5.95), .60, .52, 1), ((1.42, 4.6, 6.05), (1.36, 1.75, 5.35), .47, .39, 1), ((1.36, 1.75, 5.35), (1.36, 1.42, 5.27), .52, .50, 1), ((1.36, 1.42, 5.25), (1.36, .78, 4.82), .42, .46, .95)]
def hoof(p, x, z):
    d = None
    for e in (-.27, .27): c = ell(p, (x + e, .40, z - .20), (.30, .52, .62), rx=.28); d = c if d is None else np.minimum(d, c)
    d = smax(d, -(p[1] - .03), .05)
    for e in (-.24, .24): d = np.minimum(d, ell(p, (x + e, 1.02, z + .55), (.15, .24, .17)))
    return d
def deer_legs(p): return np.minimum(chain(p, DF), chain(p, DH))
def deer(p):
    x, y, z = p
    d = loft(p, [(-6.9, 11.6, 8.8, .9), (-6.0, 12.3, 7.2, 1.75), (-4.4, 12.75, 6.35, 2.2), (-2.6, 12.5, 6.05, 2.42), (0, 11.95, 6.0, 2.62), (2.4, 11.8, 6.45, 2.5), (4.4, 12.05, 7.4, 2.2), (6.0, 11.85, 8.3, 1.75), (7.2, 11.0, 8.9, 1.15), (7.8, 10.2, 9.3, .5)], 2.15)
    d = add(d, ell(p, (1.25, 10.4, -4.9), (1.15, 2.1, 1.7), rx=.25), .8); d = add(d, ell(p, (1.2, 10.3, 5.0), (1.35, 1.9, 2.2), rx=-.15), .8); d = add(d, ell(p, (0, 12.35, -4.2), (.75, .75, 1.9)), .8)     # shoulder blades, haunches, withers
    d = add(d, chain(p, [((0, 10.7, -5.4), (0, 12.6, -7.7), 2.25, 1.62, 1.35), ((0, 12.6, -7.7), (0, 13.9, -9.4), 1.62, 1.18, 1.25)], .8), 1.2)
    mane = loft(p, [(-9.6, 12.7, 11.2, .55), (-8.6, 12.6, 9.4, .85), (-7.4, 11.9, 7.6, 1.0), (-6.2, 11.0, 6.6, 1.05), (-5.2, 9.5, 6.4, .8)], 2.0); d = add(d, mane, .9)                                      # the long winter beard under the neck
    d = add(d, chain(p, [((0, 11.2, 7.5), (0, 10.0, 8.45), .55, .42, 1.0), ((0, 10.0, 8.45), (0, 9.2, 8.35), .42, .16, 1.0)], .3), .35)
    h = loft(p, [(-8.6, 15.0, 13.0, .95), (-9.6, 15.42, 12.62, 1.20), (-10.6, 15.28, 12.42, 1.16), (-11.6, 14.78, 12.32, .97), (-12.6, 14.25, 12.2, .86), (-13.6, 13.82, 12.02, .86), (-14.4, 13.45, 11.95, .82), (-14.95, 13.0, 12.15, .52)], 2.35)
    h = add(h, ell(p, (.80, 13.15, -10.3), (.62, .85, 1.1), rx=.3), .5); h = add(h, ell(p, (1.0, 14.92, -10.5), (.36, .30, .62), rx=.2), .25); h = cut(h, ell(p, (1.30, 14.52, -10.75), (.30, .25, .38)), .1)       # cheeks, brow, socket
    h = add(h, ell(p, (.99, 14.82, -10.72), (.28, .13, .36), rx=.15), .10); h = add(h, ell(p, (1.0, 14.28, -10.75), (.26, .10, .34)), .10)                                                                  # lids
    h = cut(h, ell(p, (.56, 13.18, -14.62), (.20, .20, .30), ry=.5), .12); h = add(h, ell(p, (.50, 13.42, -14.4), (.26, .12, .34)), .14); h = add(h, ell(p, (0, 12.18, -14.0), (.52, .30, .75)), .16)
    h = cut(h, smax(np.abs(y - 12.62 - .10 * (z + 14.5)) - .045, np.maximum(z + 12.7, -(z + 15.2)), .05), .10); d = add(d, h, .75)
    e = ell(p, (1.95, 14.85, -8.75), (1.15, .36, .55), rz=-.22, ry=-.45); e = cut(e, ell(p, (2.05, 15.0, -9.05), (.88, .24, .30), rz=-.22, ry=-.45), .10); d = add(d, e, .3)
    q = deer_legs(p); d = add(d, q, .7)
    for s, k in ((1.36, -4.75), (1.43, 4.85)): d = add(d, cone(p, (s, 1.05, k + .12), (s, .85, k), .40, .42), .15)
    flow = noise(np.stack([x * 1.5, y * .55 + z * .15, z * .75]), 1.0, 3); m = np.clip((13 - y) / 4, 0, 1) * np.exp(-((z + 7.4) / 2.2) ** 2); lay = np.clip((y - 5) / 3, 0, 1)
    return d - lay * (.055 * flow + .05 * noise(np.stack([x * 1.2, y * 1.2, z * .5]), 1.7, 5)) - m * (.20 * noise(np.stack([x * 2.6, y * .35, z * 2.2]), 1.0, 7))
def deer_hoof(p): return np.minimum(hoof(p, 1.30, -4.86), hoof(p, 1.36, 4.74))
def deer_eye(p): return ell(p, (1.02, 14.53, -10.74), (.25, .27, .30))
# ------------------------------------------------------------------ husky
HF = [((.88, 6.4, -2.9), (1.0, 4.6, -2.25), 1.02, .60, 1.25), ((1.0, 4.6, -2.25), (.94, 1.7, -2.55), .50, .32, 1.05), ((.94, 1.7, -2.55), (.94, .72, -2.72), .34, .33, 1)]
HH = [((.75, 6.5, 2.9), (1.10, 4.7, 2.25), 1.42, .95, 1.3), ((1.10, 4.8, 2.3), (1.0, 2.85, 3.6), .78, .33, 1.2), ((1.0, 2.95, 3.65), (.98, .75, 3.15), .34, .30, 1)]
def paw(p, x, z):
    d = ell(p, (x, .42, z), (.40, .36, .54))
    for e, k in ((-.30, -.32), (-.10, -.48), (.10, -.48), (.30, -.32)): d = smin(d, ell(p, (x + e, .28, z + k), (.15, .24, .27)), .10)
    return smax(d, -(p[1] - .02), .04)
def dog_legs(p): return np.minimum(chain(p, HF, .35), chain(p, HH, .35))
def husky(p):
    x, y, z = p
    d = loft(p, [(-4.6, 7.4, 5.4, .8), (-3.6, 8.0, 4.35, 1.4), (-2.3, 8.05, 3.85, 1.62), (-.8, 7.8, 3.95, 1.62), (.9, 7.65, 4.6, 1.42), (2.3, 7.8, 5.1, 1.36), (3.6, 7.6, 5.5, 1.12), (4.4, 7.0, 5.9, .55)], 2.1)
    d = add(d, ell(p, (.85, 6.7, -2.8), (.85, 1.4, 1.05), rx=.2), .6); d = add(d, ell(p, (.75, 6.6, 2.7), (.95, 1.35, 1.35)), .6)
    d = add(d, chain(p, [((0, 6.9, -3.5), (0, 8.5, -4.9), 1.60, 1.28, 1.12)], .5), .8); d = add(d, ell(p, (0, 6.3, -4.35), (1.15, 1.55, .85), rx=.35), .6); d = add(d, ell(p, (0, 8.7, -4.75), (1.42, 1.35, .75), rx=-.35), .5)      # the ruff
    h = loft(p, [(-4.7, 10.0, 8.0, .95), (-5.5, 10.42, 7.75, 1.22), (-6.3, 10.32, 7.7, 1.16), (-6.95, 9.75, 7.72, .84), (-7.5, 9.18, 7.75, .60), (-8.3, 8.95, 7.86, .52), (-8.95, 8.82, 7.98, .42), (-9.2, 8.62, 8.15, .22)], 2.3)
    h = add(h, ell(p, (.82, 8.75, -5.9), (.48, .80, .72)), .35); h = add(h, ell(p, (.46, 9.62, -6.75), (.24, .16, .30), rx=.5), .16); h = cut(h, ell(p, (.66, 9.30, -7.02), (.17, .10, .19), rz=.28), .08); h = add(h, ell(p, (.30, 8.35, -8.4), (.24, .30, .55)), .16)
    h = cut(h, ell(p, (0, 7.80, -8.35), (.60, .17, 1.05), rx=.10), .06); h = add(h, cone(p, (0, 7.88, -6.6), (0, 7.46, -8.35), .46, .23, .85), .10); d = add(d, h, .5)
    e = cone(p, (.70, 9.95, -5.35), (.92, 11.12, -5.3), .50, .07, 1.0); e = cut(e, ell(p, (.84, 10.45, -5.78), (.22, .55, .20), rz=-.15, rx=.05), .07); d = add(d, e, .22)
    t = chain(p, [((0, 7.0, 4.1), (0, 7.9, 5.2), .42, .50, 1), ((0, 7.9, 5.2), (.10, 9.2, 5.5), .50, .56, 1), ((.10, 9.2, 5.5), (.28, 10.0, 4.7), .56, .48, 1), ((.28, 10.0, 4.7), (.38, 9.7, 3.7), .48, .16, 1)], .5); d = add(d, t, .45)
    d = add(d, dog_legs(p), .5)
    lay = np.clip((y - 2.6) / 2.5, 0, 1); f = noise(np.stack([x * 2.4, y * 1.0, z * 1.2]), 1.0, 3); return d - lay * (.07 * f + .05 * noise(np.stack([x * 3, y * 2.4, z * 1.2]), 1.6, 6)) - .10 * np.clip((y - 6) / 2, 0, 1) * noise(np.stack([x * 3.4, y * .8, z * 3.0]), 1.0, 9) * (z < -3.4) * (z > -5.4)
def dog_paw(p): return np.minimum(paw(p, .94, -2.92), paw(p, .98, 2.95))
def dog_nose(p): d = ell(p, (0, 8.70, -9.16), (.27, .20, .20)); return cut(d, ell(p, (.13, 8.68, -9.36), (.07, .06, .10)), .03)
def dog_eye(p): return ell(p, (.585, 9.31, -6.93), (.145, .115, .14), rz=.25)
def tongue(p): return smin(ell(p, (0, 7.70, -8.0), (.19, .06, .62), rx=.16), ell(p, (.02, 7.26, -8.66), (.18, .36, .07), rx=-.12), .14)
# ------------------------------------------------------------------ people: parts are colours, so each part is its own solid
def limb(p, *K, k=.35): return chain(p, [(a, b, r1, r2, 1) for (a, r1), (b, r2) in zip(K, K[1:])], k)
def folds(p, d, s, a, seed=1): return d - a * noise(np.stack([p[0] * s, p[1] * s * 1.7, p[2] * s]), 1.0, seed)
def head(p, y=15.6, z=0.0):
    q = p - np.array([0, y, z], F)[:, None]; d = ell(q, (0, 0, 0), (.80, 1.05, .92)); d = add(d, ell(q, (0, -.62, -.30), (.60, .52, .58)), .3); d = add(d, cone(q, (0, .12, -.92), (0, -.20, -1.12), .13, .20), .16); d = add(d, ell(q, (0, .32, -.78), (.52, .14, .22)), .15); d = cut(d, ell(q, (.31, .12, -.98), (.20, .13, .16)), .10); d = add(d, ell(q, (.42, -.22, -.62), (.26, .24, .26)), .2); d = add(d, ell(q, (0, -.50, -.86), (.27, .07, .12)), .08); return add(d, cone(q, (0, -.9, .1), (0, -1.9, .15), .48, .55), .3)
def hat(p, y=15.6, z=0.0, pom=True):
    q = p - np.array([0, y, z], F)[:, None]; d = ell(q, (0, .52, .06), (.98, 1.02, 1.08)); d = smax(d, -(q[1] - .30 + .16 * q[2]), .06); r = np.sqrt((q[0] / .98) ** 2 + ((q[2] - .05) / 1.08) ** 2); d = smin(d, np.sqrt(((r - 1.0) * 1.0) ** 2 + (np.maximum(np.abs(q[1] - .46 + .16 * q[2]) - .20, 0)) ** 2) - .13, .08)
    if pom: b = ell(q, (0, 1.72, .12), (.42, .40, .42)); d = np.minimum(d, b - .07 * noise(q, 5.0, 3))
    return d
def scarf(p, y=14.15, z=.02, tail=True):
    a = np.sqrt((p[0] / .92) ** 2 + ((p[2] - z) / .92) ** 2); d = np.sqrt(((a - 1.0) * .92) ** 2 + ((p[1] - y) * .75) ** 2) - .34; d = d - .06 * np.sin(p[1] * 9 + np.arctan2(p[2], p[0]) * 2)
    return np.minimum(d, ell(p, (.42, y - 1.2, -1.18), (.34, 1.15, .13), rx=-.10)) if tail else d
def coat(p, hood=True):
    x, y, z = p; d = loft(np.stack([x, z, y]), [(6.6, 1.55, -1.62, 2.05), (8.2, 1.42, -1.55, 1.95), (9.8, 1.25, -1.38, 1.72), (11.4, 1.35, -1.50, 1.92), (12.8, 1.25, -1.35, 1.98), (13.6, .95, -1.0, 1.45), (14.1, .7, -.7, .8)], 2.3)
    if hood: d = add(d, ell(p, (0, 13.9, .95), (1.25, .75, .85), rx=.3), .35)
    d = add(d, cone(p, (1.55, 13.0, .02), (2.25, 11.4, .1), .95, .72), .45); d = d - .07 * np.sin(y * 3.3) * np.clip((12.8 - y) / 2, 0, 1) * np.clip((y - 6.8) / .6, 0, 1); d = cut(d, smax(np.abs(x) - .05, z, .05), .06); return folds(p, d, .9, .10)
def boot(p, x, z=0.0): d = chain(p, [((x, 2.6, z + .05), (x, .8, z + .05), .78, .70, 1), ((x, .62, z + .1), (x + .05, .55, z - 1.15), .66, .60, 1)], .3); return smax(d, -(p[1] - .02), .06)
def folk(p):
    legs = folds(p, limb(p, ((.80, 7.4, 0), 1.05), ((.90, 4.6, -.10), .82), ((.92, 2.4, .05), .84)), 1.1, .12); arms = folds(p, limb(p, ((1.75, 12.8, .02), .90), ((2.42, 10.4, .25), .70), ((2.28, 8.6, -.55), .60)), 1.2, .09); mit = add(ell(p, (2.24, 7.95, -.80), (.44, .66, .46), rx=.3), ell(p, (1.92, 8.1, -1.05), (.18, .36, .20), rx=.4), .15)
    cf = np.sqrt(np.maximum(0, ((p - np.array([2.27, 8.45, -.60], F)[:, None]) ** 2).sum(0))) - .70
    return {0: coat(p), 8: smin(arms, ell(p, (1.62, 12.72, .02), (.86, .78, .86)), .3), 1: head(p), 2: np.minimum(hat(p), scarf(p)), 3: np.minimum(legs, boot(p, .93)), 5: mit, 9: cf + .06 * noise(p, 4.5, 4), 6: (np.sqrt((np.sqrt((p[0] / 2.02) ** 2 + (p[2] / 1.62) ** 2) - 1) ** 2 * 3 + (p[1] - 6.7) ** 2) - .26) + .06 * noise(p, 4.5, 4)}
def bend(p, o, a):      # turn space about the x axis at o (y, z): what stands upright is built leaning
    C, S = np.cos(a), np.sin(a); y, z = p[1] - o[0], p[2] - o[1]; return np.stack([p[0], y * C - z * S + o[0], y * S + z * C + o[1]]).astype(F)
def goggles(p, y=15.6): q = p - np.array([0, y, 0], F)[:, None]; return smax(ell(q, (0, .16, -.62), (.70, .34, .52)), -ell(q, (0, .16, -.2), (.6, .5, .6)), .05)
def skier(p):
    q = bend(p, (6.7, .9), .72); u = q - np.array([0, .3, .9], F)[:, None]; legs = folds(p, limb(p, ((.85, 6.9, 1.15), 1.12), ((1.20, 4.0, -1.35), .90), ((1.22, 1.9, .10), .70)), 1.1, .10); arms = folds(u, limb(u, ((1.75, 12.7, .02), .86), ((2.9, 10.9, -.6), .68), ((2.45, 10.0, -2.3), .52)), 1.2, .08); jk = loft(np.stack([u[0], u[2], u[1]]), [(6.4, 1.35, -1.45, 1.75), (8.0, 1.25, -1.40, 1.70), (9.8, 1.2, -1.3, 1.62), (11.4, 1.3, -1.45, 1.86), (12.8, 1.2, -1.3, 1.92), (13.6, .9, -.95, 1.4), (14.3, .7, -.7, .85)], 2.3); g = ell(u, (2.36, 9.85, -2.75), (.42, .40, .50)); hd = bend(u, (14.2, 0), -.55)
    sk = smax(np.abs(p[0] - 1.22) - .36, np.abs(p[1] - .13 - .10 * np.maximum(0, -p[2] - 6.4) ** 2 * .9) - .10, .03); sk = smax(sk, np.maximum(p[2] - 6.6, -p[2] - 8.6), .05); bt = smax(chain(p, [((1.22, 2.3, .25), (1.22, .9, .15), .72, .66, 1), ((1.22, .75, .3), (1.22, .68, -1.1), .60, .52, 1)], .25), -(p[1] - .2), .05); pole = cone(u, (2.45, 10.2, -2.9), (3.1, 6.0, 5.2), .085, .06); bs = ell(u, (3.02, 6.5, 4.3), (.38, .10, .38), rx=-.9)
    return {0: smin(folds(u, jk, .9, .09), arms, .25), 1: head(hd), 2: hat(hd, pom=False), 3: np.minimum(np.minimum(legs, bt), np.minimum(goggles(hd), np.minimum(pole, bs))), 4: sk, 5: g}
def boarder(p):      # rides sideways: built facing +x of the travel, then turned
    u = np.stack([p[2], p[1], -p[0]]).astype(F); q = sym(u); lean = bend(u, (6.2, .8), .34) - np.array([0, -.4, .6], F)[:, None]; w = sym(lean); legs = folds(q, limb(q, ((.95, 6.6, .9), 1.15), ((2.35, 3.9, -.9), .92), ((2.75, 1.4, .15), .80)), 1.1, .10); jk = loft(np.stack([w[0], w[2], w[1]]), [(5.9, 1.5, -1.55, 1.95), (8.0, 1.35, -1.45, 1.85), (9.8, 1.25, -1.35, 1.72), (11.4, 1.3, -1.45, 1.9), (12.8, 1.2, -1.3, 1.95), (13.6, .9, -.95, 1.4), (14.3, .7, -.7, .85)], 2.3); arms = folds(w, limb(w, ((1.75, 12.8, 0), .88), ((3.9, 11.7, .1), .68), ((5.9, 12.3, -.7), .52)), 1.2, .08); g = ell(w, (6.5, 12.55, -.9), (.55, .40, .42))
    hx = lean.copy(); a = np.where(hx[1] > 13.9, 1.0, 0.0); C, S = np.cos(1.05), np.sin(1.05); hd = np.stack([hx[0] * C - hx[2] * S, hx[1], hx[0] * S + hx[2] * C]).astype(F); hs = hd.copy(); hs[0] = np.abs(hs[0])
    bd = smax(smax(np.sqrt(np.maximum(np.abs(q[0]) - 6.6, 0) ** 2 + q[2] ** 2) - 1.30 + .012 * (6.6 - np.minimum(np.abs(q[0]), 6.6)) * 1.0, np.abs(q[1] - .16 - .11 * np.maximum(np.abs(q[0]) - 6.0, 0) ** 2) - .10, .03), np.abs(q[0]) - 8.2, .05); bt = smax(chain(q, [((2.75, 2.2, .25), (2.75, .85, .2), .82, .74, 1), ((2.75, .72, .3), (2.80, .66, -1.0), .66, .58, 1)], .25), -(q[1] - .2), .05)
    return {0: smin(folds(w, jk, .9, .09), arms, .25), 1: head(hs), 2: hat(hs, pom=True), 3: np.minimum(np.minimum(legs, bt), goggles(hs)), 4: bd, 5: g}
def musher(p):      # standing on the runners, hands on the bar in front
    q = bend(p, (7.0, 0), .10); legs = folds(p, limb(p, ((.85, 7.4, 0), 1.08), ((1.05, 4.6, -.45), .86), ((1.10, 2.4, .05), .86)), 1.1, .12); arms = folds(q, limb(q, ((1.75, 12.8, .0), .92), ((2.45, 10.6, -.5), .72), ((1.75, 10.1, -2.6), .58)), 1.2, .09); mit = ell(q, (1.62, 10.05, -3.05), (.48, .46, .56)); r = q - np.array([0, 15.6, 0], F)[:, None]; ruff = np.sqrt((np.sqrt((r[0] / 1.10) ** 2 + (r[1] / 1.28) ** 2) - 1) ** 2 * 1.3 + (r[2] + .35) ** 2) - .30; hood = smax(ell(r, (0, .05, .30), (1.18, 1.36, 1.25)), -ell(r, (0, 0, -.9), (.95, 1.12, 1.1)), .12)
    return {0: smin(smin(coat(q), arms, .25), hood, .3), 1: head(q), 2: scarf(q, 14.2, tail=False), 3: np.minimum(legs, boot(p, 1.1)), 5: mit, 6: np.minimum(ruff, np.sqrt((np.sqrt((q[0] / 2.02) ** 2 + (q[2] / 1.62) ** 2) - 1) ** 2 * 3 + (q[1] - 6.7) ** 2) - .26) + .07 * noise(q, 4.5, 4)}
def seated(p, big):      # sitting, knees forward, arms toward the reins or in the lap
    s = 1.24 if big else 1.0; body = loft(np.stack([p[0] / s, p[2] / s, p[1]]), [(5.2, 1.6, -1.75, 2.0), (6.6, 1.55, -1.95, 2.05), (8.2, 1.4, -1.85 if big else -1.55, 1.95), (10.2, 1.3, -1.5, 1.92), (12.0, 1.25, -1.3, 1.95), (12.9, .95, -.95, 1.4), (13.5, .7, -.7, .8)], 2.3); legs = folds(p, limb(p, ((1.0, 6.2, .1), 1.25 * s), ((1.35, 5.9, -3.9), 1.02), ((1.40, 2.6, -4.5), .82)), 1.0, .12)
    arms = folds(p, limb(p, ((1.7 * s, 12.1, 0), .98), ((2.75, 9.4, -.6), .80), ((1.75, 8.7, -3.3), .62)), 1.2, .10); mit = ell(p, (1.62, 8.65, -3.9), (.52, .46, .60)); bt = chain(p, [((1.40, 3.2, -4.45), (1.40, .9, -4.45), .90, .74, 1), ((1.40, .72, -4.4), (1.42, .62, -5.7), .70, .62, 1)], .3); cf = np.sqrt(((p - np.array([1.72, 8.68, -3.15], F)[:, None]) ** 2).sum(0)) - .78
    return body, legs, arms, mit, smax(bt, -(p[1] - .05), .05), cf
def santa(p):
    b, l, a, m, bt, cf = seated(p, True); y = 15.1; q = p - np.array([0, y, 0], F)[:, None]; curl = .09 * noise(np.stack([q[0] * 3.2, q[1] * 1.0, q[2] * 3.2]), 1.0, 2) + .05 * noise(q, 4.0, 5); beard = loft(np.stack([q[0], q[2], q[1]]), [(-3.4, -1.45, -1.75, .18), (-2.6, -.95, -1.85, .70), (-1.7, -.35, -1.62, .98), (-.8, .15, -1.28, 1.02), (-.1, .2, -.72, .92)], 2.0); mou = ell(q, (.36, -.36, -1.02), (.46, .17, .24), rz=-.28); hair = smax(ell(q, (0, -.05, .25), (1.02, 1.12, 1.05)), -(q[2] + .15), .1); brow = ell(q, (.34, .36, -.90), (.26, .10, .14), rz=.15)
    trim = np.sqrt((np.sqrt((q[0] / 1.05) ** 2 + ((q[2] - .05) / 1.14) ** 2) - 1) ** 2 + (np.maximum(np.abs(q[1] - .62 + .14 * q[2]) - .16, 0)) ** 2) - .20; cap = chain(q, [((0, .7, .1), (0, 1.5, .35), .98, .80, 1), ((0, 1.5, .35), (.35, 2.15, 1.05), .80, .52, 1), ((.35, 2.15, 1.05), (.75, 1.75, 1.75), .52, .28, 1)], .4); pom = ell(q, (.80, 1.40, 1.95), (.40, .40, .40)); front = smax(np.abs(p[0]) - .42, np.abs(b) - .16, .1); front = smax(front, np.maximum(p[2], p[1] - 12.6), .1); hem = np.maximum(np.abs(p[1] - 5.6) - .38, np.abs(b) - .16); belt = np.maximum(np.abs(p[1] - 8.0) - .42, np.abs(b) - .13); buckle = np.maximum(np.maximum(np.abs(p[0]) - .55, np.abs(p[1] - 8.0) - .55), np.abs(b) - .22); buckle = np.where(p[2] < 0, buckle, 9.0); collar = np.sqrt((np.sqrt((p[0] / 1.25) ** 2 + (p[2] / 1.05) ** 2) - 1) ** 2 + (p[1] - 13.2) ** 2) - .42
    fur = np.minimum(np.minimum(np.minimum(cf, trim), np.minimum(pom, front)), np.minimum(hem, collar)) - .06 * noise(p, 4.2, 4); return {0: np.minimum(smin(smin(folds(p, b, .8, .12), a, .25), l, .3), cap), 1: head(q + np.array([0, 15.6, 0], F)[:, None]), 6: np.minimum(fur, np.minimum(np.minimum(beard, hair), np.minimum(mou, brow)) - curl), 3: np.minimum(bt, belt), 5: m, 7: buckle}
def rider(p):
    b, l, a, m, bt, cf = seated(p, False); u = p + np.array([0, .55, 0], F)[:, None]; return {0: smin(folds(p, b, .9, .10), a, .25), 1: head(u), 2: np.minimum(hat(u), scarf(u)), 3: np.minimum(l, bt), 5: m}
# ------------------------------------------------------------------ meshing
def surface(fn, lo, hi, h, mirror=True):
    x0 = -2 * h if mirror else lo[0]; xs = np.arange(x0, hi[0], h, F); ys = np.arange(lo[1], hi[1], h, F); zs = np.arange(lo[2], hi[2], h, F); V = np.empty((len(xs), len(ys), len(zs)), F); C = 32
    for a in range(0, len(zs), C):
        g = np.stack(np.meshgrid(xs, ys, zs[a:a + C], indexing='ij')).reshape(3, -1).astype(F); V[:, :, a:a + C] = fn(sym(g) if mirror else g).reshape(len(xs), len(ys), -1)
    if mirror: W = np.concatenate([V[:2:-1], V[2:]], 0); o = np.array([-(V.shape[0] - 3) * h, ys[0], zs[0]])
    else: W = V; o = np.array([xs[0], ys[0], zs[0]])
    v, f, _, _ = marching_cubes(W, 0, spacing=(h, h, h)); return (v + o).astype(F), f.astype(np.int32)
def thin(v, f, n, boost=None):
    """fewer triangles; boost(v) > 1 keeps a part finer"""
    s = None
    if boost is not None: c, k, r = boost; c = np.array(c, F); d = v - c; l = np.linalg.norm(d, axis=1, keepdims=True); g = lambda l: l * (1 + (k - 1) * np.exp(-(l / r) ** 2)); lt = np.linspace(0, 60, 6000); gt = np.maximum.accumulate(g(lt)) + lt * 1e-4; w = c + d * (np.interp(l, lt, gt) / np.maximum(l, 1e-6))
    else: w = v
    w = w.astype(F)
    for q in range(12):
        if len(f) <= n * 1.04: break
        w, f = fast_simplification.simplify(w, f.astype(np.int32), target_count=max(n, len(f) // 2), agg=4)
    if boost is not None: d = w - c; l = np.linalg.norm(d, axis=1, keepdims=True); w = c + d * (np.interp(l, gt, lt) / np.maximum(l, 1e-6))
    return w.astype(F), f
def outward(fn, v, f, mirror=True):
    n = normals(v, f); q = (v + n * .06).T.astype(F); s = fn(sym(q) if mirror else q); return (v, f, n) if np.median(s) > 0 else (v, f[:, ::-1], -n)
def shade(fn, v, n, mirror=True):
    o = np.zeros(len(v), F)
    for h, w in ((.35, .30), (.9, .28), (2.0, .24), (4.0, .18)): q = (v + n * h).T.astype(F); o += w * np.clip(fn(sym(q) if mirror else q) / h, 0, 1)
    return np.clip(o, 0, 1)
def tubes(paths, seg):
    from scipy.interpolate import CubicSpline as CS
    out = []
    for K, r0, r1, fl, m in paths:
        K = np.array(K, float); P = CS(np.linspace(0, 1, len(K)), K)(np.linspace(0, 1, m)); V = []; I = []
        for i in range(m):
            t = P[min(i + 1, m - 1)] - P[max(i - 1, 0)]; t /= np.linalg.norm(t); u = np.cross(t, [1, .1, .2]); u /= np.linalg.norm(u); w = np.cross(t, u); s = i / (m - 1); R = (r0 + (r1 - r0) * s) * (1 - .93 * max(0, (s - .82) / .18) ** 2)
            for k in range(seg): a = k / seg * 6.2832; V.append(P[i] + (u * np.cos(a) * (1 + fl * s) + w * np.sin(a) * (1 - .3 * fl * s)) * R)
        for i in range(m - 1):
            for k in range(seg): a, b = i * seg + k, i * seg + (k + 1) % seg; I += [[a, b, a + seg], [b, b + seg, a + seg]]
        V = np.array(V, F); I = np.array(I); nn = normals(V, I); c = np.repeat(P, seg, 0); out.append((V, I if ((V - c) * nn).sum() > 0 else I[:, ::-1]))
    return out
def antlers(fine):
    P = []
    for s in (1, -1):
        q = lambda *k: [(s * a, b, c) for a, b, c in k]; m = lambda n: n if fine else max(4, n // 2)
        P += [(q((.58, 15.1, -9.3), (1.35, 16.7, -8.2), (2.7, 18.7, -6.9), (3.9, 20.9, -6.6), (4.25, 22.9, -7.5), (3.5, 24.6, -9.2)), .34, .17, .5, m(18)), (q((.66, 15.4, -9.5), (.78, 15.75, -10.8), (.55 + .22 * s, 16.1, -12.3), (.35 + .22 * s, 16.9, -13.3)), .24, .22, 1.5, m(10)), (q((.6 + .22 * s, 16.0, -11.9), (.75, 16.8, -12.6), (.8, 17.6, -12.7)), .16, .10, .3, m(6)), (q((1.25, 16.5, -8.4), (2.0, 17.3, -9.9), (2.35, 18.3, -11.2), (2.2, 19.5, -11.9)), .23, .15, .9, m(9)), (q((2.05, 17.5, -10.2), (2.8, 18.1, -11.0), (3.2, 19.0, -11.2)), .15, .09, .3, m(6)), (q((3.3, 19.7, -6.6), (3.8, 20.3, -5.4), (4.2, 21.4, -4.7)), .17, .09, .3, m(6)), (q((4.1, 21.6, -6.8), (5.0, 22.6, -6.9), (5.5, 23.9, -7.7)), .19, .10, .5, m(7)), (q((4.2, 23.0, -7.6), (4.7, 24.2, -8.3), (4.8, 25.4, -9.3)), .17, .09, .4, m(7)), (q((3.95, 23.9, -8.4), (4.0, 25.0, -9.5), (3.7, 25.9, -10.6)), .15, .08, .3, m(6))]
    return tubes(P, 8 if fine else 4)
def beast(fn, lo, hi, h, n, legs, split, boost, extra):
    v0, f0 = surface(fn, lo, hi, h); out = []
    for lod, k in enumerate(n):
        v, f = thin(v0, f0, k, boost); v, f, nn = outward(fn, v, f); q = sym(v.T.astype(F)); w = np.clip((split - v[:, 1]) / (split * .30), 0, 1); w *= np.clip(1 - (legs(q) - .25) / .9, 0, 1); out.append([(v, f, w, shade(fn, v, nn), 0)])
        for g, (a, b), hh, m, kind, lw in extra(lod): x, y = surface(g, a, b, hh); x, y = thin(x, y, m); x, y, nn = outward(g, x, y); out[-1].append((x, y, np.full(len(x), lw), np.full(len(x), .85), kind))
    return out
def body(fn, lo, hi, h, n, mirror=True):
    """each part (a colour) meshed by itself, hidden inner walls taken away"""
    every = lambda q: np.min(np.stack(list(fn(q).values())), 0); parts = {}
    keys = list(fn(np.zeros((3, 1), F)).keys())
    for k in keys: v, f = surface(lambda q: fn(q)[k], lo, hi, h, mirror); parts[k] = (v, f)
    area = {}
    for k, (v, f) in parts.items():
        q = v.T.astype(F); hid = every(sym(q) if mirror else q) < (-9 if k == 8 else -.22); f = f[~hid[f].all(1)]; parts[k] = (v, f); t = v[f]; area[k] = (np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1).sum() / 2) * (3.0 if k == 1 else 1.0)
    tot = sum(area.values()); out = []
    for m in n:
        L = []
        for k, (v, f) in parts.items(): x, y = thin(v, f, max(24, int(m * area[k] / tot))); use = np.unique(y); mp = np.full(len(x), -1); mp[use] = np.arange(len(use)); x, y = x[use], mp[y]; g = lambda q, k=k: fn(q)[k]; x, y, nn = outward(g, x, y, mirror); L.append((x, y, np.ones(len(x)) * (k >= 8), np.maximum(shade(every, x, nn, mirror), .35 * (k == 8)), {8: 0, 9: 6}.get(k, k)))
        out.append(L)
    return out
def save(name, lods):
    for i, L in enumerate(lods): pack(L, f'{O}/_{name}{i}.json')
    J = [json.load(open(f'{O}/_{name}{i}.json')) for i in range(len(lods))]; json.dump(J, open(f'{O}/{name}.json', 'w'), separators=(',', ':')); [os.remove(f'{O}/_{name}{i}.json') for i in range(len(lods))]; print(name, os.path.getsize(f'{O}/{name}.json') // 1024, 'KB', flush=True)
def folk_weights(lods):      # which vertices swing: 0.4 legs, 1 arms
    for L in lods:
        for i, (v, f, w, a, k) in enumerate(L):
            x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; w = np.where((k == 3) & (y < 7.0), .4, 0.0)
            if L[i][2].max() > 0: w = np.ones(len(v))
            if k == 5: w = np.ones(len(v))
            L[i] = (v, f, w, a, k)
    return lods
if __name__ == '__main__':
    want = sys.argv[1:]; on = lambda n: not want or n in want
    if on('reindeer'):
        L = beast(deer, (0, -.1, -15.8), (3.9, 16.6, 9.4), .095, (12500, 2100), deer_legs, 9.0, ((0, 13.6, -12.0), 2.0, 3.6), lambda i: [(deer_hoof, ((0, -.1, -6.4), (2.4, 1.7, 6.2)), .06, 900 if i == 0 else 120, 6, 1.0), (deer_eye, ((0, 14.0, -11.4), (1.6, 15.1, -10.2)), .05, 220 if i == 0 else 24, 5, 0.0)])
        for i in (0, 1):
            for V, I in antlers(i == 0): L[i].append((V, I, np.zeros(len(V)), np.full(len(V), .95), 2))
        save('reindeer', L)
    if on('husky'):
        save('husky', beast(husky, (0, -.1, -9.7), (2.3, 12.1, 7.0), .07, (8200, 1500), dog_legs, 5.8, ((0, 8.8, -7.6), 2.0, 2.6), lambda i: [(dog_paw, ((0, -.1, -4.0), (1.9, 1.2, 4.0)), .05, 900 if i == 0 else 90, 0, 1.0), (dog_nose, ((0, 8.3, -9.6), (.5, 9.1, -8.8)), .03, 160 if i == 0 else 20, 6, 0.0), (dog_eye, ((0, 9.0, -7.3), (1.0, 9.7, -6.6)), .03, 140 if i == 0 else 16, 5, 0.0), (tongue, ((0, 6.6, -9.4), (.6, 8.0, -7.4)), .035, 200 if i == 0 else 24, 4, 0.0)]))
    if on('folk'): save('folk', folk_weights(body(folk, (0, -.1, -2.6), (3.4, 18.2, 2.6), .085, (4200, 620))))
    if on('skier'): save('skier', body(skier, (0, -.2, -9.2), (4.2, 17.0, 8.0), .085, (4600, 760)))
    if on('boarder'): save('boarder', body(boarder, (-9.0, -.2, -8.6), (4.0, 17.4, 8.6), .10, (4400, 760), False))
    if on('musher'): save('musher', body(musher, (0, -.1, -4.2), (3.6, 17.6, 2.6), .085, (4600,)))
    if on('santa'): save('santa', body(santa, (-3.6, -.1, -6.8), (3.6, 17.8, 3.0), .085, (7600,), False))
    if on('rider'): save('rider', body(rider, (0, -.1, -6.8), (3.6, 17.6, 2.6), .085, (3600, 560)))
