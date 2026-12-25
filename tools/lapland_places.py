#!/usr/bin/env python3
"""Finds the places the Lapland map needs, from its finished height and cover maps (HOMES and RUNS in src/xmas-joy.js):
level clearings 95 to 330 m beside the way for the lone homes, and long treeless slopes in sight of it for the skiers.
    python3 tools/lapland_places.py public/data/lapland"""
import sys, json, numpy as np, cv2
from scipy import ndimage as nd
D = sys.argv[1]; m = json.load(open(D + '/meta.json')); im = cv2.imread(D + '/terrain.png').astype(np.int64); H = (im[..., 2] * 256 + im[..., 1]) / 65535 * m['range']; B = cv2.imread(D + '/ground_b.webp')[..., ::-1]; B = cv2.resize(B, (H.shape[1], H.shape[0]), interpolation=cv2.INTER_AREA).astype(float) / 255; C = 8.0
R = np.array(m['route']); s = np.r_[0, np.cumsum(np.hypot(*np.diff(R, axis=0).T))]; V = np.array([[p[0], p[1]] for r in m['rivers'] for p in r['pts']])
cell = lambda x, z: (int(np.clip((z - m['z0']) / C, 0, H.shape[0] - 1)), int(np.clip((x - m['x0']) / C, 0, H.shape[1] - 1)))
lo, hi = nd.minimum_filter(H, 9), nd.maximum_filter(H, 9); ice = nd.maximum_filter(B[..., 2], 9); rough = hi - lo; wood = nd.uniform_filter(B[..., 0], 25)
def homes(n):
    out = []
    for S in np.linspace(1500, s[-1] - 1500, n):
        best = None
        for d in np.arange(S - 750, S + 750, 40):
            c = np.array([np.interp(d, s, R[:, 0]), np.interp(d, s, R[:, 1])]); e = np.array([np.interp(d + 30, s, R[:, 0]), np.interp(d + 30, s, R[:, 1])]) - c; e /= np.hypot(*e)
            for o in list(range(95, 331, 15)) + list(range(-330, -94, 15)):
                x, z = c + np.array([-e[1], e[0]]) * o; i, j = cell(x, z); far = np.hypot(R[:, 0] - x, R[:, 1] - z).min(); q = rough[i, j] + 80 * (ice[i, j] > .1) + 6 * abs(wood[i, j] - .35) + .012 * abs(o) + 60 * (far < 88) + 60 * (np.hypot(V[:, 0] - x, V[:, 1] - z).min() < 130) + 40 * any(np.hypot(a[0] - x, a[1] - z) < 700 for a in out)
                if best is None or q < best[0]: best = (q, x, z, d, o)
        out.append((round(best[1]), round(best[2]))); print('home', out[-1], 'way', round(best[3]), 'off', best[4], 'relief', round(rough[cell(*out[-1])], 1))
    return out
def run(x, z):
    P = [(x, z)]; vx = vz = 0
    for k in range(150):
        g = lambda a, b: H[cell(a, b)]; a, b = (g(x + 16, z) - g(x - 16, z)) / 32, (g(x, z + 16) - g(x, z - 16)) / 32; n = np.hypot(a, b); c = B[cell(x, z)]
        if n < .08 or c[0] > .16 or c[2] > .15: break
        w = .25 if k else 1; vx = vx * (1 - w) - a / n * w; vz = vz * (1 - w) - b / n * w; l = np.hypot(vx, vz) or 1; vx /= l; vz /= l; x += vx * 10; z += vz * 10; P.append((x, z))
    return P
print('HOMES', [list(h) for h in homes(16)]); C2 = []
for d in np.arange(800, s[-1] - 4000, 60):
    c = np.array([np.interp(d, s, R[:, 0]), np.interp(d, s, R[:, 1])]); e = np.array([np.interp(d + 30, s, R[:, 0]), np.interp(d + 30, s, R[:, 1])]) - c; e /= np.hypot(*e)
    for o in range(-520, 521, 40):
        x, z = c + np.array([-e[1], e[0]]) * o; P = run(x, z); q = np.array(P); f = np.hypot(q[:, 0, None] - R[None, :, 0], q[:, 1, None] - R[None, :, 1]).min(1); drop = H[cell(*P[0])] - H[cell(*P[-1])]
        if len(P) > 45 and f.min() > 70: C2.append((len(P) * 10 + drop * 1.5 - f.mean() * 1.6, round(x), round(z), len(P) * 10, round(drop), round(d), round(f.mean())))
C2.sort(reverse=True); K = []
for c in C2:
    if all(abs(c[5] - k[5]) > 2300 for k in K): K.append(c)
for k in sorted(K, key=lambda k: k[5])[:12]: print('run', k)
