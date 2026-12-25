"""The birds made with sculpt.py: python3 tools/birds/birds.py [name ...]   (writes public/data/birds/<name>.gltf.json)
Shapes measured from photographs; plumage, heads and bills taken from them (photo.py). The photographs are CC0 or CC BY
(iNaturalist) and are not kept in this folder: their observation numbers are in PHOTOS, their makers in the game's credits."""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sculpt import *
from photo import quad, flat, tone, quilt, look, side, img, lum
import cv2
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'data', 'birds')
PHOTOS = {'peacock-087': 193382684, 'peacock-010': 153415191, 'peacock-038': 33310849, 'vulture-071': 334627346, 'vulture-084': 230962025, 'vulture-005': 236273282, 'vulture-122': 217852399,
          'toucan-001': 249346686, 'toucan-033': 223465730, 'magpie-096': 203741250, 'magpie-103': 379573659, 'magpie-105': 379573659, 'magpie-101': 304429172, 'pelican-000': 223582865, 'pelican-010': 57062465}
W = lambda v: C(v, v, v)
def sheet(q, s, k, du=0, dv=0): return look(s, q['g'] * k + du, q['l'] * k + dv).astype(float)
def wsheet(q, s, k, du=0, dv=0): return look(s, q['x'] * k + du, q['l'] * k + dv).astype(float)
def outline(st, ids, pairs): return [((st[i][0], st[i][1] + st[i][3], st[i][1] - st[i][4]), t, b) for i, (t, b) in zip(ids, pairs)]
def eyeball(n, px, py, R, flip=False):
    """the eye itself, from the photograph, on a wet dome"""
    def f(a, b): c = look(img(n), px + (-a if flip else a) * R, py + b * R).astype(float); return mix(c, W(1.0), 0.9 * ss(0.16, 0.05, np.hypot(a + 0.22, b + 0.30)))
    return f
def calm(p, hi=1.5, lo=0.55):
    """a patch without its few very bright or dark spots, which would show up again and again in the sheet"""
    L = cv2.GaussianBlur(lum(p), (0, 0), 1.0); m = np.median(L); return p * (np.clip(L, m * lo, m * hi) / np.maximum(L, 1e-3))[..., None]
def eye(B, st, head, n, px, py, r, R, squash):
    """set the eye where the side view puts it, in the surface of the head"""
    z, y = np.meshgrid(np.linspace(st[0][0], st[5][0], 400), np.linspace(-0.08, 0.12, 400)); d = np.hypot(*(np.moveaxis(head.at(z, y), -1, 0) - np.array([px, py])[:, None, None])); i = np.unravel_index(d.argmin(), d.shape); z, y = z[i], y[i]; q = [np.interp(z, [a[0] for a in st], [a[k] for a in st]) for k in (1, 2, 3, 4)]
    e = (y - q[0]) / (q[2] if y > q[0] else q[3]); x = q[1] * np.sqrt(max(0.05, 1 - e * e)); print('  eye', round(x, 4), round(y, 4), round(z, 4), 'off by', round(d[i], 1), 'px'); B.ball((x - r * squash * 0.35, y, z), r, eyeball(n, px, py, R), squash=squash)
def tint(P, c, d): return np.asarray(c) * (1 - d + 2 * d * P.id)[..., None]
def scap(B, r, rows, n, y, z0, z1, w, x0=0.03, dx=0.024, fan=0.026, L=0.15, dy=0.010, part=1):
    """scapulars: rows of soft feathers over the seam between back and wing"""
    rng = np.random.default_rng(5)
    for j in range(rows):
        for i in range(n):
            q = i / (n - 1); z = z0 + (z1 - z0) * j / max(1, rows - 1) + 0.03 * q; b = np.array([x0 + dx * i, y - dy * i ** 1.25 * 0.6 - 0.004 * j, z]) + rng.normal(0, 0.003, 3); t = b + [fan * (0.4 + i) * 0.55, -0.010 - 0.002 * i, L * rng.uniform(0.9, 1.1)]
            B.card(r[(i + j) % len(r)], b, t, w * rng.uniform(0.9, 1.1), n=5, droop=0.06, camber=0.14, part=part, twist=-0.25 * q)

def vulture():
    B = Bird(k=0.98); brown = tone(flat(quad('vulture-084', [(1240, 1345), (1240, 985), (2030, 970), (2030, 1345)], 330, 725)), 1.16, 0.95); rust = tone(flat(quad('vulture-122', [(850, 480), (1070, 480), (1080, 760), (850, 760)], 260, 330)), 0.92, 0.72)
    wool = tone(flat(quad('vulture-071', [(880, 630), (1000, 630), (1010, 860), (890, 880)], 200, 380), 50, 0.8), 1.0, 0.8); wool = calm(wool, 1.2, 0.8); brown = calm(brown, 1.28, 0.6); BR = quilt([brown], 1000, 620, B=120, seed=2); BS = quilt([brown], 620, 700, B=100, seed=5, scale=0.62); RU = quilt([rust], 620, 560, B=90, seed=3, scale=0.8); WO = quilt([wool], 520, 420, B=90, seed=4)
    st = [[-0.352, 0.002, 0.012, 0.013, 0.014], [-0.342, 0.003, 0.023, 0.022, 0.021], [-0.318, 0.006, 0.0325, 0.030, 0.029], [-0.292, 0.006, 0.0335, 0.031, 0.031], [-0.262, 0.0, 0.0285, 0.027, 0.033], [-0.236, -0.004, 0.032, 0.031, 0.040], [-0.215, -0.004, 0.054, 0.045, 0.062], [-0.18, -0.002, 0.080, 0.060, 0.082], [-0.10, 0.0, 0.112, 0.076, 0.104], [0.0, 0.0, 0.116, 0.072, 0.108], [0.10, 0.002, 0.096, 0.058, 0.088], [0.20, 0.004, 0.062, 0.038, 0.054], [0.27, 0.006, 0.032, 0.017, 0.022], [0.29, 0.006, 0.010, 0.005, 0.006]]
    head = side('vulture-071', outline(st, range(7), [((1062, 335), (1045, 440)), ((1072, 290), (1040, 495)), ((1000, 222), (985, 528)), ((880, 150), (930, 555)), ((705, 150), (880, 580)), ((575, 265), (850, 625)), ((520, 420), (835, 700))]))
    def body(q):
        z = q['z']; fl = fbm(q['g'] * 40, q['l'] * 26, 3) - 0.5; belly = ss(0.42, 0.66, q['T'] + 0.12 * fl); c = mix(sheet(q, BS, 1500), sheet(q, RU, 1150, 40, 20), belly) * (0.92 + 0.35 * (fbm(q['g'] * 18, q['l'] * 12, 6) - 0.5))[..., None]
        ruff = ss(-0.158, -0.186, z + 0.05 * fl); c = mix(c, sheet(q, WO, 900) * (0.94 + 0.4 * fl)[..., None], ruff); hd = ss(-0.222, -0.240, z + 0.012 * fl); return mix(c, head(z, q['y']), hd)
    B.loft(st, body, (560, 1300), nz=72, nr=16)
    sb = [[-0.334, 0.002, 0.0185, 0.018, 0.019], [-0.356, 0.003, 0.0165, 0.0165, 0.0165], [-0.378, 0.001, 0.0125, 0.0145, 0.013], [-0.394, -0.007, 0.0085, 0.010, 0.010], [-0.4015, -0.019, 0.0045, 0.005, 0.006], [-0.4005, -0.030, 0.001, 0.001, 0.0015]]
    bl = side('vulture-071', outline(sb, range(6), [((1082, 300), (1042, 495)), ((1150, 340), (1122, 492)), ((1203, 390), (1180, 492)), ((1228, 440), (1200, 500)), ((1229, 500), (1208, 528)), ((1214, 532), (1207, 543))])); B.loft(sb, lambda q: bl(q['z'], q['y']), (130, 220), nz=24, nr=9)
    eye(B, st, head, 'vulture-071', 878, 297, 0.0066, 34, 0.6)
    tufts = [B.tuft(110, 190, WO, 60, 0.9, k) for k in (1, 2, 3)]; rng = np.random.default_rng(3)
    for i in range(44):                                           # the shaggy ruff, in locks standing off the neck
        a = rng.uniform(0, np.pi); z = rng.uniform(-0.232, -0.176); g = (z + 0.236) / 0.06; rx, ru, rd = 0.034 + 0.046 * g, 0.032 + 0.026 * g, 0.042 + 0.036 * g; n = np.array([np.sin(a), np.cos(a), 0]); b = np.array([rx * np.sin(a), (ru if a < np.pi / 2 else rd) * np.cos(a) - 0.004, z]); t = b + n * rng.uniform(0.004, 0.020) + [0, 0, rng.uniform(0.055, 0.085)]; B.card(tufts[i % 3], b, t, rng.uniform(0.032, 0.046), n=4, up=n, camber=0.15, part=0)
    dk = C(0.185, 0.150, 0.130)
    fl = lambda a, t, q, i: mix(dk * (0.9 + 0.35 * hsh(i, 2.0)), C(0.33, 0.27, 0.225), 0.55 * ss(0.15, -0.6, a) * ss(0.95, 0.3, t)) * (0.92 + 0.12 * ss(0.95, 0.6, t))[..., None]
    sc = lambda a, t, q, i: mix(dk * (1.05 + 0.4 * hsh(i, 3.0)), C(0.42, 0.335, 0.26), np.clip(0.75 * ss(0.62, 1.0, np.abs(a)) * ss(1.0, 0.4, t) + 0.35 * ss(0.965, 1.0, t), 0, 1))
    def top(q):
        def face(P, g): return wsheet(q, BR, 1150) if g < 0.5 else mix(dk * 1.35, C(0.44, 0.34, 0.25), 0.25 + 0.5 * P.id)[..., :] * (1 - 0.35 * np.exp(-(P.a / 0.3) ** 2) * ss(0.3, 0.9, P.vis))[..., None] + (0.16 * ss(0.10, 0.01, P.edge))[..., None] * C(1, 0.85, 0.65)
        c, al = coverts(q, 0.019, 0.036, 0.66, face, k=4, soft=0.8, sa=0.0); c = c * (1 - 0.30 * ss(0.25, 0.0, q['c']) * 0 - 0.0)[..., None] if False else c; return mix(c, c * [0.50, 0.47, 0.46], 0.85 * ss(0.72, 0.94, q['u']) * ss(0.12, 0.5, q['c'])), al
    ub = [0, 0.3, 0.62, 0.86, 1.0]; LE, TE = [PchipInterpolator(ub, np.array(v, float)) for v in ([(1112, 782), (1262, 884), (1452, 990), (1602, 1078), (1672, 1108)], [(1065, 965), (1215, 1035), (1395, 1105), (1562, 1182), (1655, 1132)])]
    def under(q): P = LE(q['u']) * (1 - q['c'][..., None]) + TE(q['u']) * q['c'][..., None]; c = look(img('vulture-005'), P[..., 0], P[..., 1]).astype(float) * 1.12; c = mix(c, lum(c.astype(np.float32))[..., None] * [1.06, 0.98, 0.92], 0.55); c = mix(c, dk, ss(1.0, 1.25, c[..., 2] / np.maximum(c[..., 0], 0.02)) * 0 + ss(0.35, 0.5, c[..., 2]) * ss(0.98, 1.1, c[..., 2] / np.maximum(c[..., 0], 0.02))); return c, 1 - ss(0.955, 0.985, q['c'] + 0.05 * (noise(q['x'] * 60, q['c'] * 0, 3) - 0.5))
    te = PchipInterpolator([0, 0.08, 0.25, 0.42, 0.56, 0.7], [0.20, 0.245, 0.315, 0.330, 0.285, 0.235])
    wing(B, sh=(0.07, 0.03, -0.13), elbow=(0.26, 0.052, -0.02), wrist=(0.50, 0.042, -0.135), hand=(0.67, 0.028, -0.115), np_=10, a0=3, a1=80, plen=[0.29, 0.335, 0.355, 0.355, 0.35, 0.35, 0.355, 0.37, 0.385, 0.40], ns=16, sec_te=te, pcol=fl, scol=sc, top=top, under=under, cov=0.56, pw=0.062, sw=0.060, thick=0.070, finger=0.52, strip=(48, 400))
    sca = [B.vane(80, 230, lambda a, t, k=k: look(BR, (a + 1) * 34 + 90 * k, t * 190 + 40 * k).astype(float) * (0.85 + 0.25 * t)[..., None], tip=0.5, ragged=0.05, k=k, shaft=0.35) for k in (1, 3, 5)]; scap(B, sca, 3, 7, 0.070, -0.12, 0.06, 0.062)
    tail(B, lambda a, t, q, i: dk * (0.95 + 0.35 * hsh(i, 5.0)) + (0.10 * ss(0.5, 1.0, np.abs(a)) * (1 - t))[..., None], n=12, z0=0.17, y0=0.008, L=0.235, spread=27, w=0.066, prof=lambda q: 1 - 0.16 * q, tip=0.2, ragged=0.04)
    foot = lambda q: C(0.50, 0.49, 0.47) * (0.7 + 0.5 * noise(q['g'] * 300, q['l'] * 160))[..., None]
    B.loft([[0.10, -0.066, 0.012, 0.012, 0.012], [0.17, -0.050, 0.009, 0.008, 0.008], [0.205, -0.036, 0.012, 0.007, 0.007], [0.255, -0.026, 0.004, 0.003, 0.003]], foot, (40, 120), nz=9, nr=4, x0=0.03, mirror=True)
    return B.save(OUT + '/vulture.gltf.json', 'Griffon vulture')

def pelican():
    B = Bird(k=0.98); w0 = tone(flat(quad('pelican-000', [(700, 830), (800, 1200), (520, 1310), (365, 860)], 440, 380), 70, 0.8), 1.12, 0.9); w1 = tone(flat(quad('pelican-010', [(1090, 960), (900, 790), (560, 740), (640, 960)], 260, 420), 60, 0.8), 1.10, 0.8); cr = tone(flat(quad('pelican-000', [(1135, 960), (1290, 960), (1385, 1420), (1110, 1420)], 230, 440), 70, 0.6), 1.05, 0.85)
    WH = quilt([w0], 1000, 560, B=130, seed=2); WS = quilt([w0], 640, 760, B=120, seed=4, scale=0.9); CR = quilt([cr], 620, 520, B=110, seed=3); black = C(0.10, 0.093, 0.093); white = C(0.92, 0.91, 0.885)
    st = [[-0.352, 0.013, 0.011, 0.014, 0.016], [-0.342, 0.014, 0.020, 0.022, 0.021], [-0.318, 0.018, 0.0265, 0.027, 0.028], [-0.292, 0.017, 0.028, 0.027, 0.034], [-0.268, 0.008, 0.030, 0.028, 0.052], [-0.240, -0.004, 0.042, 0.036, 0.070], [-0.20, -0.008, 0.066, 0.048, 0.082], [-0.12, -0.002, 0.094, 0.066, 0.094], [-0.02, 0.0, 0.106, 0.066, 0.100], [0.08, 0.002, 0.092, 0.056, 0.086], [0.17, 0.006, 0.060, 0.038, 0.052], [0.235, 0.008, 0.027, 0.015, 0.019], [0.25, 0.008, 0.010, 0.005, 0.006]]
    head = side('pelican-000', outline(st, range(6), [((1125, 305), (1015, 400)), ((1100, 250), (965, 425)), ((1040, 188), (920, 425)), ((955, 215), (885, 440)), ((895, 290), (890, 500)), ((880, 390), (935, 640))]))
    def body(q):
        z = q['z']; fl = fbm(q['g'] * 40, q['l'] * 26, 3) - 0.5; c = sheet(q, WS, 1300) * (0.98 + 0.12 * fl)[..., None]; c = mix(c, sheet(q, CR, 1100), ss(0.5, 0.8, q['T'] + 0.2 * fl) * ss(0.05, -0.12, z) * 0.9 + 0.45 * ss(-0.12, -0.2, z)); hd = ss(-0.268, -0.290, z + 0.014 * fl); return mix(c, head(z, q['y']), np.clip(hd, 0, 1))
    B.loft(st, body, (560, 1200), nz=70, nr=16)
    sb = [[-0.334, 0.010, 0.0215, 0.014, 0.040], [-0.39, 0.006, 0.0185, 0.010, 0.045], [-0.45, 0.003, 0.0155, 0.0085, 0.035], [-0.52, 0.0, 0.0138, 0.007, 0.022], [-0.58, -0.003, 0.0132, 0.006, 0.0115], [-0.608, -0.006, 0.0125, 0.0055, 0.007], [-0.620, -0.010, 0.0065, 0.004, 0.005], [-0.6235, -0.015, 0.001, 0.001, 0.002]]
    bl = side('pelican-000', outline(sb, range(8), [((1130, 315), (965, 585)), ((1235, 350), (1085, 648)), ((1400, 488), (1322, 735)), ((1560, 646), (1527, 815)), ((1720, 806), (1702, 893)), ((1832, 910), (1818, 952)), ((1920, 968), (1902, 995)), ((1940, 985), (1936, 1005))])); B.loft(sb, lambda q: bl(q['z'], q['y']), (190, 640), nz=34, nr=11, power=2.2)
    eye(B, st, head, 'pelican-000', 1040, 272, 0.0066, 36, 0.55)
    fl = lambda a, t, q, i: mix(black * (0.95 + 0.4 * hsh(i, 2.0)), C(0.42, 0.40, 0.385), 0.35 * ss(0.2, -0.7, a) * ss(0.75, 0.1, t))
    sc = lambda a, t, q, i: mix(black * (1.05 + 0.3 * hsh(i, 4.0)), white * 0.90, np.clip(ss(0.25, -0.75, a) * ss(0.98, 0.45, t) * (0.12 + 0.30 * ss(0.0, 0.7, q)) + ss(0.80, 0.97, q), 0, 1))
    def top(q):
        def face(P, g): return wsheet(q, WH, 1200) if g < 0.5 else wsheet(q, WH, 1200, 200, 90) * (0.93 + 0.08 * P.id)[..., None]
        c, al = coverts(q, 0.018, 0.034, 0.62, face, k=4, soft=0.55, sa=0.0); pc = ss(0.72, 0.84, q['u'] + 0.05 * (noise(q['x'] * 60, q['l'] * 30) - 0.5)) * ss(0.35, 0.5, q['c'] + 0.1 * q['u']); return mix(c, black * 1.35 * np.ones(3), pc * 0.93), al
    def under(q):
        def face(P, g): return wsheet(q, WH, 1200, 60, 200) * [0.98, 0.95, 0.90]
        c, al = coverts(q, 0.018, 0.034, 0.70, face, k=7, soft=0.45, sa=0.0); return mix(c, black * 1.4 * np.ones(3), ss(0.80, 0.9, q['u']) * ss(0.4, 0.6, q['c']) * 0.9), al
    te = PchipInterpolator([0, 0.08, 0.25, 0.42, 0.56, 0.7], [0.13, 0.165, 0.190, 0.185, 0.165, 0.14])
    wing(B, sh=(0.065, 0.03, -0.11), elbow=(0.28, 0.057, -0.04), wrist=(0.53, 0.047, -0.135), hand=(0.70, 0.03, -0.105), np_=10, a0=5, a1=76, plen=[0.27, 0.300, 0.305, 0.295, 0.275, 0.255, 0.245, 0.245, 0.25, 0.26], ns=20, sec_te=te, pcol=fl, scol=sc, top=top, under=under, cov=0.60, pw=0.052, sw=0.048, thick=0.058, finger=0.55)
    sca = [B.vane(64, 230, lambda a, t, k=k: look(WH, (a + 1) * 30 + 120 * k, t * 200 + 30 * k).astype(float), tip=0.45, ragged=0.05, k=k, shaft=0.25, barbs=0.6) for k in (1, 3, 5)]; scap(B, sca, 3, 7, 0.063, -0.11, 0.05, 0.052)
    tail(B, lambda a, t, q, i: white * (0.93 + 0.06 * hsh(i, 5.0)) * np.ones(a.shape + (1,)), n=16, z0=0.18, y0=0.010, L=0.125, spread=38, w=0.042, prof=lambda q: 1 - 0.25 * q, tip=0.3, strip=(40, 190), ragged=0.04)
    foot = lambda q: C(0.80, 0.47, 0.20) * (0.68 + 0.45 * fbm(q['g'] * 160, q['l'] * 70))[..., None] * (1 - 0.35 * ss(0.12, 0.03, np.abs(np.mod(q['T'] * 6, 1) - 0.5)))[..., None]
    B.loft([[0.12, -0.056, 0.010, 0.010, 0.010], [0.20, -0.030, 0.009, 0.007, 0.007], [0.235, -0.022, 0.014, 0.006, 0.006], [0.28, -0.020, 0.026, 0.003, 0.003], [0.315, -0.022, 0.020, 0.0015, 0.0015], [0.325, -0.023, 0.006, 0.001, 0.001]], foot, (70, 160), nz=14, nr=5, x0=0.030, mirror=True)
    return B.save(OUT + '/pelican.gltf.json', 'Great white pelican')

def toucan():
    B = Bird(k=0.98); bk = tone(flat(quad('toucan-033', [(1040, 720), (940, 960), (570, 1040), (610, 800)], 290, 440), 50, 0.7), 2.1, 0.8); bk = calm(bk, 1.45, 0.6); BK = quilt([bk], 1000, 620, B=120, seed=3); BS = quilt([bk], 640, 760, B=100, seed=6, scale=0.8); red = C(0.62, 0.07, 0.06); black = C(0.105, 0.098, 0.108)
    yl = tone(flat(quad('toucan-001', [(560, 800), (780, 800), (760, 1060), (520, 1060)], 260, 300), 60, 0.7), 0.95, 0.85); YL = quilt([yl], 500, 420, B=90, seed=2)
    st = [[-0.345, 0.0, 0.036, 0.047, 0.044], [-0.325, 0.003, 0.049, 0.055, 0.053], [-0.285, 0.006, 0.058, 0.059, 0.061], [-0.235, 0.003, 0.062, 0.058, 0.066], [-0.18, -0.002, 0.074, 0.062, 0.076], [-0.10, -0.002, 0.108, 0.078, 0.094], [0.0, 0.0, 0.124, 0.084, 0.104], [0.10, 0.002, 0.110, 0.074, 0.092], [0.20, 0.006, 0.078, 0.052, 0.064], [0.29, 0.010, 0.047, 0.027, 0.037], [0.34, 0.012, 0.026, 0.012, 0.016], [0.355, 0.012, 0.008, 0.005, 0.006]]
    head = side('toucan-001', outline(st, range(7), [((728, 385), (765, 545)), ((712, 360), (800, 580)), ((645, 415), (858, 600)), ((612, 540), (855, 720)), ((570, 720), (830, 880)), ((500, 900), (800, 1040)), ((420, 1010), (775, 1165))]))
    def body(q):
        z, T = q['z'], q['T']; fl = noise(q['g'] * 60, q['l'] * 24, 3) - 0.5; c = sheet(q, BS, 1050) * (0.92 + 0.3 * fl)[..., None]; c = mix(c, C(0.90, 0.88, 0.83) * (0.82 + 0.3 * noise(q['g'] * 160, q['l'] * 40))[..., None], ss(0.235, 0.262, z + 0.015 * fl) * ss(0.36, 0.26, T)); c = mix(c, red * (0.6 + 0.8 * noise(q['g'] * 170, q['l'] * 40))[..., None], ss(0.190, 0.215, z + 0.02 * fl) * ss(0.62, 0.72, T))
        hd = head(z, q['y']); bib = ss(0.50, 0.60, T + 0.08 * fl) * ss(-0.15, -0.20, z); hd = mix(hd, sheet(q, YL, 900) * 0.98, 0.0 * bib); return mix(c, hd, ss(-0.045, -0.085, z + 0.02 * fl - 0.09 * ss(0.45, 0.2, T)))
    B.loft(st, body, (560, 1100), nz=64, nr=16)
    sb = [[-0.338, 0.001, 0.040, 0.054, 0.050], [-0.36, 0.003, 0.0415, 0.057, 0.050], [-0.43, 0.004, 0.0385, 0.056, 0.046], [-0.51, -0.002, 0.034, 0.050, 0.040], [-0.575, -0.016, 0.027, 0.040, 0.030], [-0.620, -0.036, 0.017, 0.027, 0.018], [-0.640, -0.056, 0.007, 0.012, 0.008], [-0.643, -0.066, 0.0015, 0.002, 0.002]]
    bl = side('toucan-001', outline(sb, range(8), [((736, 352), (770, 560)), ((778, 300), (832, 546)), ((900, 224), (962, 494)), ((1060, 190), (1086, 424)), ((1190, 200), (1200, 388)), ((1284, 248), (1280, 380)), ((1320, 312), (1317, 390)), ((1331, 352), (1331, 400))])); B.loft(sb, lambda q: tone(bl(q['z'], q['y']), 1.0, 0.9), (360, 760), nz=44, nr=13, power=2.3)
    eye(B, st, head, 'toucan-001', 683, 447, 0.0112, 40, 0.5)
    fl = lambda a, t, q, i: mix(black * (1.0 + 0.4 * hsh(i, 2.0)), C(0.27, 0.235, 0.215), 0.4 * ss(0.2, -0.7, a) * ss(0.85, 0.2, t))
    def cov(k):
        def f(q): return coverts(q, 0.030, 0.052, 0.62, lambda P, g: wsheet(q, BK, 1000, 60 * k, 20 * k) * ((0.95 + 0.2 * P.id) if g > 0.5 else np.ones_like(P.id))[..., None], k=k, soft=0.6, sa=0.0)
        return f
    te = PchipInterpolator([0, 0.08, 0.25, 0.42, 0.56, 0.7], [0.22, 0.255, 0.290, 0.290, 0.275, 0.25])
    wing(B, sh=(0.075, 0.035, -0.13), elbow=(0.24, 0.057, 0.0), wrist=(0.43, 0.047, -0.12), hand=(0.56, 0.03, -0.09), np_=10, a0=9, a1=80, plen=[0.30, 0.375, 0.43, 0.455, 0.455, 0.44, 0.42, 0.40, 0.385, 0.385], ns=12, sec_te=te, pcol=fl, scol=fl, top=cov(4), under=cov(2), cov=0.56, pw=0.088, sw=0.075, thick=0.068, finger=0.45, round_hand=True, strip=(48, 400))
    sca = [B.vane(80, 230, lambda a, t, k=k: look(BK, (a + 1) * 36 + 110 * k, t * 200 + 30 * k).astype(float) * (0.85 + 0.25 * t)[..., None], tip=0.45, ragged=0.05, k=k, shaft=0.3) for k in (1, 3, 5)]; scap(B, sca, 3, 6, 0.080, -0.09, 0.06, 0.076, x0=0.035, dx=0.026)
    tail(B, lambda a, t, q, i: black * (1.0 + 0.45 * hsh(i, 5.0)) * np.ones(a.shape + (1,)), n=10, z0=0.27, y0=0.012, L=0.40, spread=15, w=0.092, prof=lambda q: 1 - 0.14 * q, tip=0.16, strip=(60, 380), ragged=0.03)
    foot = lambda q: C(0.30, 0.40, 0.48) * (0.7 + 0.5 * noise(q['g'] * 120, q['l'] * 90))[..., None]
    B.loft([[0.14, -0.074, 0.012, 0.012, 0.012], [0.22, -0.056, 0.011, 0.009, 0.009], [0.30, -0.044, 0.004, 0.003, 0.003]], foot, (36, 100), nz=9, nr=4, x0=0.035, mirror=True)
    return B.save(OUT + '/toucan.gltf.json', 'Keel-billed toucan')

def magpie():
    B = Bird(k=0.98); b0 = tone(flat(quad('magpie-103', [(395, 270), (395, 610), (30, 610), (30, 260)], 360, 385), 55, 0.75), 1.05, 0.88); b1 = tone(flat(quad('magpie-105', [(440, 330), (560, 520), (900, 560), (700, 300)], 220, 400), 50, 0.7), 1.0, 0.85); kk = tone(flat(quad('magpie-103', [(740, 260), (690, 600), (490, 640), (450, 240)], 340, 300), 50, 0.6), 2.0, 0.75)
    BL = quilt([b0], 1000, 640, B=120, seed=5); BS = quilt([b0], 640, 760, B=110, seed=8, scale=0.85); KK = quilt([kk], 560, 520, B=100, seed=3); blue, deep, black, white = C(0.27, 0.34, 0.58), C(0.16, 0.20, 0.38), C(0.085, 0.085, 0.10), C(0.87, 0.87, 0.86)
    st = [[-0.425, 0.0, 0.026, 0.026, 0.026], [-0.405, 0.004, 0.046, 0.046, 0.043], [-0.365, 0.009, 0.061, 0.059, 0.057], [-0.315, 0.009, 0.064, 0.060, 0.062], [-0.265, 0.004, 0.070, 0.061, 0.069], [-0.19, 0.0, 0.098, 0.072, 0.090], [-0.08, 0.0, 0.132, 0.090, 0.110], [0.03, 0.0, 0.137, 0.090, 0.113], [0.14, 0.003, 0.113, 0.074, 0.092], [0.24, 0.007, 0.078, 0.048, 0.060], [0.33, 0.010, 0.047, 0.025, 0.031], [0.385, 0.012, 0.020, 0.010, 0.012]]
    head = side('magpie-096', outline(st, range(5), [((1050, 622), (1012, 690)), ((1030, 572), (1000, 738)), ((930, 532), (985, 780)), ((830, 542), (985, 840)), ((752, 600), (990, 900))]))
    def body(q):
        z, T = q['z'], q['T']; fl = noise(q['g'] * 50, q['l'] * 20, 3) - 0.5; c = sheet(q, BS, 1000); g = lum(c.astype(np.float32))[..., None]; c = mix(c, g * [0.80, 0.90, 1.15], ss(0.50, 0.80, T) * 0.7) * (0.95 + 0.25 * fl)[..., None]; hood = ss(-0.118, -0.150, z + 0.035 * fl - 0.075 * ss(0.35, 0.9, T)); c = mix(c, sheet(q, KK, 950) * (0.9 + 0.3 * fl)[..., None], hood)
        P = rows(q, 0.026, 0.026); tc = ss(0.29, 0.31, z) * ss(0.5, 0.35, T); c = mix(c, np.where((P.t > 0.86)[..., None], white * 0.85, black * 1.4), tc * ss(0.62, 0.72, P.t) * 0.8); c = mix(c, C(0.72, 0.74, 0.77) * (0.8 + 0.4 * noise(q['g'] * 150, q['l'] * 36))[..., None], ss(0.25, 0.30, z) * ss(0.7, 0.8, T) * 0.8); hd = head(z, q['y']); hd = mix(hd, sheet(q, KK, 950), 0.35); return mix(c, hd, ss(-0.285, -0.320, z + 0.02 * fl))
    B.loft(st, body, (560, 1100), nz=64, nr=16)
    sb = [[-0.410, 0.004, 0.032, 0.032, 0.028], [-0.435, 0.004, 0.028, 0.029, 0.025], [-0.480, 0.001, 0.0205, 0.022, 0.018], [-0.520, -0.009, 0.012, 0.0135, 0.010], [-0.545, -0.021, 0.004, 0.005, 0.004], [-0.549, -0.026, 0.001, 0.001, 0.001]]
    bl = side('magpie-096', outline(sb, range(6), [((1068, 585), (1012, 728)), ((1112, 572), (1070, 722)), ((1200, 580), (1172, 704)), ((1268, 606), (1254, 674)), ((1298, 634), (1296, 654)), ((1303, 640), (1303, 646))])); B.loft(sb, lambda q: tone(bl(q['z'], q['y']), 0.86, 0.85), (190, 300), nz=24, nr=10)
    eye(B, st, head, 'magpie-096', 843, 645, 0.0125, 44, 0.5)
    pr = lambda a, t, q, i: mix(mix(deep, blue, 0.35 + 0.35 * hsh(i, 1.0)), C(0.16, 0.16, 0.19), ss(-0.15, 0.15, a) * 0.85)
    def sc(a, t, q, i): c = mix(mix(deep, blue, 0.5 + 0.35 * hsh(i, 1.0)), C(0.15, 0.16, 0.22), ss(0.0, 0.3, a) * 0.7); c = mix(c, black, ss(0.80, 0.88, t + 0.03 * a) * 0.8); return mix(c, white, ss(0.948, 0.968, t + 0.02 * np.abs(a)))
    def cv(k, dk):
        def f(q): return coverts(q, 0.026, 0.050, 0.62, lambda P, g: wsheet(q, BL, 1000, 50 * k, 30 * k) * (dk * (0.90 + 0.2 * P.id) if g > 0.5 else dk * np.ones_like(P.id))[..., None], k=k, soft=0.6, sa=0.0)
        return f
    te = PchipInterpolator([0, 0.08, 0.25, 0.42, 0.56, 0.7], [0.26, 0.295, 0.320, 0.315, 0.300, 0.28])
    wing(B, sh=(0.08, 0.035, -0.14), elbow=(0.24, 0.057, 0.0), wrist=(0.42, 0.047, -0.13), hand=(0.54, 0.03, -0.10), np_=10, a0=12, a1=80, plen=[0.24, 0.35, 0.43, 0.465, 0.475, 0.465, 0.445, 0.425, 0.415, 0.415], ns=11, sec_te=te, pcol=pr, scol=sc, top=cv(4, 1.0), under=cv(2, 0.75), cov=0.54, pw=0.092, sw=0.083, thick=0.070, finger=0.30, round_hand=True, strip=(48, 400))
    sca = [B.vane(80, 230, lambda a, t, k=k: look(BL, (a + 1) * 36 + 110 * k, t * 200 + 30 * k).astype(float) * (0.85 + 0.25 * t)[..., None], tip=0.45, ragged=0.05, k=k, shaft=0.3) for k in (1, 3, 5)]; scap(B, sca, 3, 6, 0.086, -0.11, 0.08, 0.080, x0=0.035, dx=0.028)
    def tl(a, t, q, i): c = np.broadcast_to(mix(deep, C(0.25, 0.36, 0.66), 0.6 + 0.3 * hsh(i, 1.0)), a.shape + (3,)); c = mix(c, black, (ss(0.70, 0.76, t + 0.02 * a) if i else 0.0 * t) * 0.95); return mix(c, white, ss(0.875, 0.895, t + 0.015 * np.abs(a)) if i else ss(0.93, 0.945, t))
    tail(B, tl, n=10, z0=0.29, y0=0.012, L=1.24, spread=8.5, w=0.098, prof=lambda q: 1 - 0.60 * q ** 0.8, tip=0.10, strip=(64, 800), droop=0.05, ragged=0.03)
    foot = lambda q: C(0.72, 0.17, 0.12) * (0.7 + 0.45 * noise(q['g'] * 120, q['l'] * 90))[..., None]
    B.loft([[0.12, -0.084, 0.012, 0.012, 0.012], [0.21, -0.062, 0.011, 0.009, 0.009], [0.255, -0.050, 0.015, 0.008, 0.008], [0.32, -0.044, 0.004, 0.003, 0.003]], foot, (36, 100), nz=9, nr=4, x0=0.040, mirror=True)
    return B.save(OUT + '/magpie.gltf.json', 'Formosan blue magpie')
def rows(q, su, sv, **k): return Plume(q['g'], q['l'], su, sv, **k)

def peacock():
    B = Bird(k=0.90); bar = tone(flat(quad('peacock-010', [(1330, 760), (1420, 1010), (1900, 1040), (1720, 760)], 300, 520), 60, 0.6), 0.80, 0.55); bar = bar * 0.62 + np.float32([0.62, 0.56, 0.47]) * 0.25; bk = tone(flat(quad('peacock-038', [(840, 1150), (610, 1150), (600, 640), (840, 600)], 290, 640), 70, 0.5), 0.80, 0.72); nk = tone(flat(quad('peacock-010', [(860, 1000), (860, 1230), (1240, 1230), (1240, 1000)], 230, 380), 40, 0.7), 0.95, 0.88); te0 = tone(flat(quad('peacock-010', [(1310, 1290), (1470, 1300), (1440, 1500), (1310, 1500)], 170, 220), 40, 0.5), 0.72, 0.8)
    BA = quilt([bar], 900, 520, B=110, seed=3, scale=0.58); BK = quilt([bk], 560, 640, B=130, seed=2, scale=0.62); NK = quilt([nk], 620, 700, B=90, seed=4); TE = quilt([te0], 620, 520, B=70, seed=3); rufous, black = C(0.47, 0.305, 0.215), C(0.09, 0.092, 0.10)
    st = [[-0.722, 0.050, 0.013, 0.014, 0.014], [-0.708, 0.054, 0.025, 0.026, 0.024], [-0.676, 0.060, 0.034, 0.034, 0.032], [-0.640, 0.059, 0.034, 0.033, 0.034], [-0.605, 0.050, 0.030, 0.029, 0.033], [-0.56, 0.038, 0.030, 0.030, 0.033], [-0.48, 0.022, 0.037, 0.035, 0.039], [-0.39, 0.008, 0.052, 0.046, 0.054], [-0.30, 0.0, 0.080, 0.064, 0.080], [-0.19, -0.002, 0.124, 0.088, 0.114], [-0.06, 0.0, 0.148, 0.098, 0.130], [0.06, 0.0, 0.142, 0.094, 0.126], [0.17, 0.004, 0.112, 0.076, 0.095], [0.26, 0.010, 0.074, 0.050, 0.058], [0.33, 0.014, 0.037, 0.021, 0.025], [0.345, 0.014, 0.010, 0.006, 0.008]]
    head = side('peacock-087', outline(st, range(8), [((1238, 722), (1215, 800)), ((1238, 668), (1172, 862)), ((1088, 492), (1105, 915)), ((935, 468), (1058, 965)), ((845, 545), (1042, 1020)), ((790, 725), (1040, 1085)), ((772, 960), (1055, 1165)), ((760, 1190), (1080, 1285))]))
    def body(q):
        z, T = q['z'], q['T']; fl = noise(q['g'] * 40, q['l'] * 18, 3) - 0.5; neck = sheet(q, NK, 1150) * (0.95 + 0.3 * fl)[..., None]; chest = sheet(q, TE, 760) * 0.85; back = sheet(q, BK, 900); belly = mix(C(0.10, 0.12, 0.11), chest * 0.5, 0.4) * (0.7 + 0.6 * noise(q['g'] * 120, q['l'] * 34))[..., None]
        low = mix(chest, back, ss(0.47, 0.36, T + 0.08 * fl)); c = mix(neck, low, ss(-0.27, -0.19, z + 0.05 * fl)); c = mix(c, belly, ss(0.52, 0.75, T + 0.08 * fl) * ss(-0.10, 0.02, z)); return mix(c, head(z, q['y']), ss(-0.485, -0.53, z + 0.02 * fl))
    B.loft(st, body, (540, 1560), nz=84, nr=16)
    sb = [[-0.712, 0.052, 0.0170, 0.0165, 0.0150], [-0.734, 0.050, 0.0130, 0.0135, 0.0115], [-0.758, 0.044, 0.0080, 0.0090, 0.0070], [-0.774, 0.036, 0.0025, 0.0030, 0.0025], [-0.776, 0.034, 0.0008, 0.001, 0.001]]
    bl = side('peacock-087', outline(sb, range(5), [((1262, 682), (1205, 848)), ((1345, 706), (1300, 852)), ((1425, 790), (1402, 856)), ((1466, 870), (1454, 898)), ((1474, 898), (1470, 908))])); B.loft(sb, lambda q: bl(q['z'], q['y']), (110, 190), nz=18, nr=8)
    eye(B, st, head, 'peacock-087', 980, 702, 0.0088, 44, 0.55)
    # the crest, cut out of the photograph: three leaves of it, a little fanned
    x0, y0, x1, y1 = 395, 175, 872, 668; I = img('peacock-087')[y0:y1, x0:x1].astype(float); gr = np.minimum(I[..., 0], I[..., 1]) - I[..., 2]; al = cv2.GaussianBlur(ss(0.16, 0.05, gr).astype(np.float32), (0, 0), 1.0); al = np.clip(cv2.dilate(al, np.ones((3, 3))) * 1.15, 0, 1); I = np.where((gr > 0.04)[..., None], np.minimum(I, I[..., 2:3] * [0.75, 0.9, 1.0] + 0.02), I); r = B.region(x1 - x0, y1 - y0); al = cv2.resize(al, (r[2], r[3]), interpolation=cv2.INTER_AREA); B.put(r, cv2.resize(I, (r[2], r[3]), interpolation=cv2.INTER_AREA), al); k = 0.00026
    for yaw in (-0.16, 0.0, 0.16):
        P = np.array([[(X - 1) * 477 * 0 + (1 - X) * 477 * k * np.sin(yaw) * 0.8, 0.083 + (560 - y0 - Y * 493) * k, -0.628 + (872 - (x0 + X * 477)) * k * np.cos(yaw)] for Y in np.linspace(0, 1, 4) for X in np.linspace(0, 1, 4)]); g = np.array([[X, Y] for Y in np.linspace(0, 1, 4) for X in np.linspace(0, 1, 4)]); B.add(P, B.uv(r, g[:, 0], g[:, 1]), B.grid(4, 4), 0, np.tile([0.55 + yaw, 0.75, 0.1], (16, 1)))
    pr = lambda a, t, q, i: mix(rufous * (0.88 + 0.25 * hsh(i, 1.0)), C(0.66, 0.46, 0.33), 0.35 * ss(0.2, -0.6, a)) * (1 - 0.45 * ss(0.80, 1.0, t))[..., None]
    sc = lambda a, t, q, i: mix(black * (1.1 + 0.4 * hsh(i, 6.0)), C(0.05, 0.17, 0.21), ss(0.0, -0.6, a) * 0.7)
    def top(q):
        def face(P, g): return wsheet(q, BA, 900) if g < 0.5 else mix(C(0.10, 0.12, 0.14), C(0.05, 0.19, 0.21), P.id)
        c, al = coverts(q, 0.036, 0.058, 0.70, face, k=4, soft=0.8, sa=0.25); return mix(c, rufous * (0.7 + 0.5 * noise(q['x'] * 90, q['l'] * 40))[..., None], ss(0.74, 0.84, q['u'] + 0.04 * (noise(q['x'] * 50, q['l'] * 40) - 0.5)) * 0.9), al
    def under(q): return coverts(q, 0.030, 0.052, 0.66, lambda P, g: mix(C(0.33, 0.235, 0.17), C(0.47, 0.345, 0.25), P.id) * (0.8 + 0.4 * noise(q['x'] * 150, q['l'] * 50))[..., None], k=8)
    te = PchipInterpolator([0, 0.08, 0.25, 0.42, 0.56, 0.7], [0.27, 0.31, 0.350, 0.350, 0.325, 0.29])
    wing(B, sh=(0.09, 0.04, -0.17), elbow=(0.27, 0.062, -0.01), wrist=(0.46, 0.052, -0.15), hand=(0.60, 0.035, -0.12), np_=10, a0=8, a1=80, plen=[0.26, 0.345, 0.39, 0.41, 0.415, 0.415, 0.415, 0.42, 0.43, 0.45], ns=14, sec_te=te, pcol=pr, scol=sc, top=top, under=under, cov=0.60, pw=0.082, sw=0.076, thick=0.076, finger=0.42, strip=(46, 390), res=(860, 290))
    sca = [B.vane(90, 240, lambda a, t, k=k: look(BA, (a + 1) * 42 + 110 * k, t * 200 + 30 * k).astype(float) * (0.85 + 0.25 * t)[..., None], tip=0.45, ragged=0.05, k=k, shaft=0.2, barbs=0.6) for k in (1, 3)]; scap(B, sca, 3, 6, 0.090, -0.13, 0.07, 0.088, x0=0.055, dx=0.028, L=0.19)
    tail(B, lambda a, t, q, i: C(0.31, 0.25, 0.195) * (0.75 + 0.4 * noise(t * 20, a * 2, i))[..., None], n=12, z0=0.24, y0=-0.004, L=0.62, spread=9, w=0.085, prof=lambda q: 1 - 0.2 * q, tip=0.2, strip=(44, 250))
    O = img('peacock-038'); oc = np.dstack([cv2.resize(O[2:188, 892:1042], (128, 160), interpolation=cv2.INTER_AREA)[..., i] for i in range(3)]).astype(np.float32)          # one eye of the train, tip up in the picture
    def plume(eyed, k):
        def f(a, t):
            n = noise(t * 70, a * 3, k); g = mix(C(0.10, 0.185, 0.085), C(0.30, 0.28, 0.12), 0.5 + 0.5 * np.sin(np.abs(a) * 5 + n * 2 + t * 9)); g = mix(g, C(0.055, 0.23, 0.18), ss(0.3, 0.95, np.abs(a)) * 0.7); c = mix(g * 0.6, g, ss(0.0, 0.5, t)) * (0.75 + 0.55 * n)[..., None]
            if eyed: y = (t - 0.862) / 0.130; o = look(oc, (a * 0.5 + 0.5) * 127, (1 - y) * 159).astype(float) * [0.80, 0.80, 0.86]; r = np.hypot(a * 0.98, (y - 0.5) * 2.0); c = mix(c, o, ss(1.02, 0.88, r) * (y > -0.02) * (y < 1.03))
            return c
        return f
    P = [B.vane(132, 1080, plume(True, k), wid=lambda t: 0.66 + 0.34 * ss(0.82, 0.90, t), tip=0.070, ragged=0.10, loose=0.92, shaft=0.5, k=k, lead=0.5, barbs=0.8) for k in (1.0, 5.0, 8.0)]; E = B.vane(110, 700, plume(False, 9.0), tip=0.16, ragged=0.12, loose=0.95, shaft=0.5, k=9.0, lead=0.5, wid=lambda t: 0.7 + 0.3 * ss(0.5, 0.9, t)); rng = np.random.default_rng(7); lay = 0
    for r, (L, m, half) in enumerate([(1.98, 15, 6.5), (1.82, 13, 6.8), (1.62, 12, 7.0), (1.41, 11, 7.2), (1.19, 10, 7.6), (0.97, 9, 8.2), (0.76, 8, 9.5), (0.56, 8, 12.0), (0.38, 8, 16.0)]):
        for i in sorted(range(m), key=lambda i: (i % 2 == 0, -abs(i - (m - 1) / 2))):      # laid one on the next, the middle ones last, so no two cut through each other
            f = (i / (m - 1) - 0.5) * 2 + 0.5 / m * (r % 2 - 0.5); a = np.radians(half * f); l = L * (1 - 0.12 * f * f) * (1 + rng.normal(0, 0.04)); lay += 1; b = np.array([0.055 * f, 0.036 + 0.0006 * lay - 0.020 * f * f, 0.13 + 0.012 * (8 - r)]); tip = b + l * np.array([np.sin(a), 0.0, np.cos(a)]) + [0, -0.030 - 0.020 * f * f + rng.normal(0, 0.006), 0]
            reg = E if (r == 0 and i % 2 == 0) else P[(i + r) % 3]; B.card(reg, b, tip, 0.092 if r < 7 else 0.076, n=10 if L > 0.8 else 6, bow=-0.012 * f + rng.normal(0, 0.004), droop=0.0, camber=0.05, twist=-0.10 * f, part=2, both=False, v0=np.clip(1 - l / 2.05, 0, 0.75))
    foot = lambda q: C(0.52, 0.48, 0.44) * (0.7 + 0.45 * noise(q['g'] * 120, q['l'] * 90))[..., None]
    B.loft([[0.12, -0.098, 0.014, 0.014, 0.014], [0.24, -0.066, 0.010, 0.010, 0.010], [0.36, -0.046, 0.009, 0.008, 0.008], [0.40, -0.044, 0.014, 0.007, 0.007], [0.47, -0.046, 0.004, 0.003, 0.003]], foot, (36, 160), nz=12, nr=4, x0=0.045, mirror=True)
    return B.save(OUT + '/peacock.gltf.json', 'Indian peacock')

ALL = dict(vulture=vulture, pelican=pelican, toucan=toucan, magpie=magpie, peacock=peacock)
if __name__ == '__main__':
    for n in sys.argv[1:] or ALL: im = ALL[n](); im.save(f'/tmp/atlas-{n}.png')
