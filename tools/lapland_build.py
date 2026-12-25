# Builds data/lapland ("Lapland, Christmas Eve"): a strip 9 km wide and 31 km long down the whole Ounas-Pallastunturi chain of fells,
# Finnish Lapland, from open data of the National Land Survey of Finland (Maanmittauslaitos, CC BY 4.0): Elevation model 2 m and
# orthophotos. The strip is turned 19 degrees from north so that the fells run straight down the middle and the way is one long line.
#   terrain.png     heights at 8 m (relief x 1.45), the format of the other maps
#   ground_a.webp   what the snow lies on, from the 2 m heights: R,G surface direction, B openness (hollows dark, ridges light)
#   ground_b.webp   R forest cover read from the photos, G wind-scoured rock, B ice (255 lake, 128 river)
#   meta.json       route, river, lake, places
# The photos themselves are not used in the game: they only say where the forest stands and where rock shows.
# usage: lapland_build.py <dir with raw/ from lapland_fetch.py> public/data/lapland [hq dir]
import sys, os, json, numpy as np, cv2, gc
from scipy import ndimage as nd
from scipy.interpolate import CubicSpline
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from lapland_frame import to_old, to_new, X0, Z0, W, H
RAW, OUT = sys.argv[1:3]; HQ = sys.argv[3] if len(sys.argv) > 3 else None; S = 2.5 if HQ else 4; PK = round(1000 / S); F_ = 2 / S      # metres per cell: 4 for the game, 2.5 for the high-quality pictures (needs about 9 GB)
os.makedirs(OUT, exist_ok=True)
EX = 1.45; BASE = 236.0; KX, KZ = -X0 / 1000, -Z0 / 1000; W2, H2 = round(W / S), round(H / S); COLS, ROWS = W // 8, H // 8
st = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
G = lambda km: (round((km[0] - KX) * 1000, 1), round((km[1] - KZ) * 1000, 1)); K = lambda L: [(x + KX, z + KZ) for x, z in L]      # places are written in the game's own kilometres; K turns them into km from the corner
def warp(kind, x0, z0, w, h, m):
    """a turned window of the survey's tiles: x0, z0 metres, w x h cells of m metres"""
    xx, zz = np.meshgrid(x0 + (np.arange(w) + .5) * m, z0 + (np.arange(h) + .5) * m); ox, oz = to_old(xx, zz); E, N = 379500 + ox, 7554000 - oz; r = 2 if kind == 'dem' else 1; e0, e1, n0, n1 = int(E.min() // 1000) * 1000, int(E.max() // 1000) * 1000 + 1000, int(N.min() // 1000) * 1000, int(N.max() // 1000) * 1000 + 1000
    M = np.zeros(((n1 - n0) // r, (e1 - e0) // r) + (() if r == 2 else (3,)), np.float32 if r == 2 else np.uint8)
    for e in range(e0, e1, 1000):
        for n in range(n0, n1, 1000):
            f = f'{RAW}/raw/{kind}_{e}_{n}.npy'
            if os.path.exists(f): a = (n1 - n - 1000) // r; b = (e - e0) // r; t = np.load(f); M[a:a + 1000 // r, b:b + 1000 // r] = t if len(t) == 1000 // r else cv2.resize(t, (1000 // r, 1000 // r), interpolation=cv2.INTER_AREA)
    return cv2.remap(M, ((E - e0) / r - .5).astype(np.float32), ((n1 - N) / r - .5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
def ground():
    f = RAW + f'/long_dem{S}.npy'
    if not os.path.exists(f):
        D = np.zeros((H2, W2), np.float32); k = round(500 / S)
        for a in range(0, H2, k): d = warp('dem', X0, Z0 + a * S, W // 2, 250, 2); D[a:a + k] = cv2.resize(d, (W2, k), interpolation=cv2.INTER_AREA)
        np.save(f, D)
    return np.load(f)
D = (ground() - BASE) * EX
def spline(P, step=40):
    P = np.array(P, float); u = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; c = CubicSpline(u, P); t = np.linspace(0, u[-1], int(u[-1] * 1000 / step) + 1); return c(t)
# the way: one long line from the northern fells to the village, swinging gently from one side of the chain to the other
ROUTE = K([(-1.35, -13.2), (-.95, -12.3), (-.15, -11.35), (.55, -10.3), (1.0, -9.1), (1.2, -7.9), (1.1, -6.7), (.55, -5.6), (-.15, -4.8), (-.6, -3.8), (-.45, -2.75), (.25, -1.95), (.85, -1.1), (.8, .0), (.3, .95), (-.35, 1.8), (-.85, 2.75), (-1.04, 3.62), (-.72, 4.45), (-.10, 5.10), (.36, 5.75), (.56, 6.6), (.57, 7.6), (.53, 8.7), (.5, 9.86)])
RIVER = K([(-1.05, 3.88), (-.82, 4.28), (-.45, 4.68), (.0, 5.08), (.38, 5.55), (.64, 6.0), (.74, 6.6), (.75, 7.3), (.73, 8.0), (.77, 8.6), (.95, 9.12), (1.10, 9.5), (1.14, 9.95), (1.08, 10.4), (1.0, 10.8)])
route, river = spline(ROUTE), spline(RIVER, 10)
yy, xx = np.mgrid[0:H2, 0:W2].astype(np.float32); xx = (xx + .5) / PK; yy = (yy + .5) / PK            # km from the corner
# ---- lakes: dead flat ground in the height model
gy, gx = np.gradient(D, S); flat = cv2.GaussianBlur((np.hypot(gx, gy) > .004).astype(np.float32), (0, 0), 3 * F_) < .04; lab, n = nd.label(flat); size = nd.sum(flat, lab, np.arange(n + 1)); lake = (size > 1500 * F_ * F_)[lab]; lake = nd.binary_dilation(lake, iterations=round(6 * F_)) & (np.hypot(gx, gy) < .06)
big = lab == np.argmax(size); LV = float(np.median(D[big])); print('Pallasjarvi level', LV, 'lakes', int((size > 1500 * F_ * F_).sum()))
del gx, gy
# ---- the river: a channel cut along the valley floor, falling steadily to the lake
s = np.r_[0, np.cumsum(np.hypot(*np.diff(river, axis=0).T))]; prof = np.array([np.percentile(D[max(0, int(y * PK) - int(80 / S)):int(y * PK) + int(80 / S), max(0, int(x * PK) - int(80 / S)):int(x * PK) + int(80 / S)], 6) for x, y in river]); prof = np.minimum.accumulate(np.minimum(prof, nd.gaussian_filter1d(prof, 18))); prof = nd.gaussian_filter1d(prof - 3, 25); prof[-1:] = LV; prof = np.maximum(prof, LV); ramp = st(s[-1] - .5, s[-1], s); prof = prof * (1 - ramp) + LV * ramp
small = np.full((H // 4, W // 4), 255, np.uint8); idx = np.zeros((H // 4, W // 4), np.int32); pts = (river * 250).astype(np.int32)
for i in range(len(pts) - 1): cv2.line(small, tuple(map(int, pts[i])), tuple(map(int, pts[i + 1])), 0, 1)
dist, lbl = cv2.distanceTransformWithLabels(small, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); zy, zx = np.nonzero(small == 0); near = np.zeros(lbl.max() + 1, np.int32); near[lbl[zy, zx]] = [int(np.argmin((pts[:, 0] - x) ** 2 + (pts[:, 1] - y) ** 2)) for y, x in zip(zy, zx)]
dr = cv2.resize(dist * 4, (W2, H2), interpolation=cv2.INTER_LINEAR); lvR = cv2.resize(prof[near[lbl]].astype(np.float32), (W2, H2), interpolation=cv2.INTER_LINEAR); wob = cv2.resize(np.random.RandomState(3).rand(H // 200, W // 200).astype(np.float32), (W2, H2), interpolation=cv2.INTER_CUBIC)
half = 26 + 22 * wob; target = lvR + np.maximum(0, dr - half) * (.32 + .3 * wob); k = st(330, 180, dr); cut = np.minimum(D, target); D = D * (1 - k) + cut * k; ice_r = (dr < half + 2) & (D < lvR + 1.2); D[ice_r] = lvR[ice_r]
# ---- the frozen fall: the gorge's west wall made sheer, 120 m of it
FALL = K([(-1.1225, 3.7619)])[0]; a = np.radians(31); fx, fy = np.cos(a), np.sin(a); u = ((xx - FALL[0]) * fx + (yy - FALL[1]) * fy) * 1000; v = (-(xx - FALL[0]) * fy + (yy - FALL[1]) * fx) * 1000; r = st(190, 90, np.abs(v)); iy, ix = int(FALL[1] * PK), int(FALL[0] * PK); q_ = int(24 / S)
top = float(np.median(D[iy - q_:iy + q_, ix - int(90 / S):ix - int(60 / S)])); pool = top - 122; bow = 26 * (v / 110) ** 2; bowl = np.where(u < -14 + bow, np.maximum(D, 0) * 0 + np.minimum(np.maximum(D, top - 6), top + 4), pool + np.maximum(0, u - 60) * .10); m = r * st(-150, -70, u) * st(230, 90, u); D = D * (1 - m) + bowl * m; print('fall top', top, 'foot', pool)
# ---- the village stands on level ground by the shore; the spit in the lake is widened at its end for the castle
VIL = K([(.5, 10.0)])[0]; q = st(.62, .30, np.hypot((xx - VIL[0]) / 1.25, yy - VIL[1])) * (~big); D = D * (1 - q * .92) + (LV + 5.5) * q * .92
CAS = K([(.589, 10.602)])[0]; q = st(.105, .070, np.hypot(xx - CAS[0], yy - CAS[1])); D = np.where(q > 0, np.maximum(D, LV + 7 * q), D); shore = big & (q <= 0)
ice = np.where(lake & (q <= .02), 255, np.where(ice_r, 128, 0)).astype(np.uint8); ice[np.hypot((xx - VIL[0]) / 1.25, yy - VIL[1]) < .30] = 0; ice[shore] = 255
D = D.astype(np.float32); del u, v, m, bow, bowl, r, q, k, target, cut, dist, lbl, near, lab, flat, lvR, small, idx, ice_r, lake
import gc; gc.collect()
# ---- forest: dark, rough, green ground in the photos; thinner and lower up the fells
if not os.path.exists(RAW + '/long_ph.npy'):                  # the photos read in strips: brightness, roughness, colour, at 4 m
    out = np.zeros((H // 4, W // 4, 3), np.float32)
    for z0 in range(0, H, 500):
        g = warp('ort', X0, Z0 + z0 - 40, W, 580, 1).astype(np.float32) / 255; L = g @ np.float32([.3, .55, .15]); mu = cv2.GaussianBlur(L, (0, 0), 6); ro = cv2.GaussianBlur((L - cv2.GaussianBlur(L, (0, 0), 2.5)) ** 2, (0, 0), 7); q = np.dstack([mu, ro, g[..., 1] - g[..., 0]])[40:540]; out[z0 // 4:z0 // 4 + 125] = cv2.resize(q, (W // 4, 125), interpolation=cv2.INTER_AREA)
    np.save(RAW + '/long_ph.npy', out)
mu, rough, chroma = [np.ascontiguousarray(q) for q in np.load(RAW + '/long_ph.npy').transpose(2, 0, 1)]; rough = np.sqrt(np.maximum(rough, 0)); far = cv2.GaussianBlur(mu, (0, 0), 65)
dark = st(.41, .27, mu / (far / far.mean()) ** .55 + .02); cov = dark * (.45 + .55 * st(.018, .045, rough)); cov = cv2.resize(cov, (W2, H2), interpolation=cv2.INTER_LINEAR); rockp = cv2.resize(st(.40, .55, mu) * st(.035, .005, chroma), (W2, H2)); del far
hm = D / EX + BASE; line = 470 + 26 * (wob - .5) * 2; cov *= st(line + 45, line - 45, hm); cov = np.where(ice > 0, 0, cov) * st(half + 4, half + 22, dr)
gy, gx = np.gradient(D, S); slope = np.hypot(gx, gy); cov *= st(1.15, .75, slope); cov = np.clip(cov * 1.12, 0, 1)
rock = np.clip(st(.62, 1.05, slope) + .55 * rockp * st(520, 620, hm), 0, 1) * (ice == 0)
ny = 1 / np.sqrt(gx * gx + gy * gy + 1); nx, nz = -gx * ny, -gy * ny
op = np.zeros_like(D)
for sg, w in ((2.5, .30), (8, .30), (28, .25), (90, .25)): op += w * np.clip((D - cv2.GaussianBlur(D, (0, 0), sg * F_)) / (sg * .55), -1, 1)
A = np.dstack([nx * .5 + .5, nz * .5 + .5, np.clip(op * 1.25 + .5, 0, 1)]); B = np.dstack([cov, rock, ice / 255.])
def put(a, w, h, path, q): im = cv2.resize(a.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA) if a.shape[1] != w else a; cv2.imwrite(path, np.clip(im[..., ::-1] * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q]); print(path, os.path.getsize(path) // 1024, 'KB')
if HQ: os.makedirs(HQ, exist_ok=True); put(A, W2, H2, HQ + '/ground_a.webp', 94); put(B, W2, H2, HQ + '/ground_b.webp', 92); sys.exit()
put(A, W // 4 + 2, H // 4 + 2, OUT + '/ground_a.webp', 88); put(B, W // 4 + 2, H // 4 + 2, OUT + '/ground_b.webp', 84)
# ---- heights at 8 m
H8 = cv2.resize(D, (COLS, ROWS), interpolation=cv2.INTER_AREA); base = float(H8.min()); rng = float(H8.max() - base); q = max(1, round(.05 / rng * 65534)); raw = np.minimum(65534, np.round((H8 - base) / rng * 65534 / q) * q).astype(np.uint32); im = np.zeros((ROWS, COLS, 3), np.uint8); im[..., 0] = raw >> 8; im[..., 1] = raw & 255; cv2.imwrite(OUT + '/terrain.png', im[..., ::-1])
try: import oxipng; oxipng.optimize(OUT + '/terrain.png', OUT + '/terrain.png', level=6)      # a quarter smaller, the same picture
except ImportError: pass
C = 25; edge = []
meta = dict(cols=COLS, rows=ROWS, cell=8.0, base=round(BASE + base / EX, 1), range=rng, water=-60.0, x0=X0, z0=Z0, tilesX=W // 1000, tilesZ=H // 1000, e0=0, n1=H // 1000, origin=[-X0, -Z0], crs='EPSG:3067 turned 19 degrees, see tools/lapland_frame.py', goalName='Christmas Village', title='Lapland, Christmas Eve', overview='ground_b.webp',
    credit='Terrain: the Ounas-Pallastunturi fells, Finland. Contains data from the National Land Survey of Finland: Elevation model 2 m and orthophotos, 12/2026 (CC BY 4.0), heights x 1.45. Trees from models by Poly Haven (CC0). Village, animals and sleigh are our own.',
    features=dict(living=False, boats=False, buildings=False, falls=False, rivers=False, live=False, trees=False, lapland=True), free=True, edgeFog=True, ultra=False, photoLight=1.0, tiles=[], lakes=[dict(name='Pallasjärvi', level=-60.0, look=dict(shallow=[.1, .2, .3], deep=[.02, .05, .1], photo=.5, foam=0, calm=1), fleet={}, c=675, r=3500, c0=665, c1=685, r0=3490, r1=3510)],
    route=[G(p) for p in route[::2]], rivers=[dict(name='river', pts=[G(p) for p in river[::4]])], ice=round(LV - base, 2), fall=dict(x=G(FALL)[0], z=G(FALL)[1], top=round(top - base, 1), foot=round(pool - base, 1), ang=31), village=dict(x=G(VIL)[0], z=G(VIL)[1]), castle=dict(x=G(CAS)[0], z=G(CAS)[1]))
json.dump(meta, open(OUT + '/meta.json', 'w'), separators=(',', ':')); json.dump({}, open(OUT + '/blobs.json', 'w')); print('range', rng, 'route', len(route), 'cover', float(cov.mean()))
pw, ph_ = W // 10, H // 10; prev = cv2.resize(B, (pw, ph_)); sh = np.clip(.55 + .8 * (-cv2.resize(nx, (pw, ph_)) * -.6 + cv2.resize(nz, (pw, ph_)) * -.6), 0, 1); pv = np.dstack([sh] * 3) * (1 - .75 * prev[..., :1]); pv = np.where(prev[..., 2:] > .3, pv * np.float32([1.0, .8, .55]), pv); pv = np.ascontiguousarray((pv * 255).clip(0, 255).astype(np.uint8)); cv2.polylines(pv, [(route * 100).astype(np.int32)], False, (0, 60, 255), 2); cv2.polylines(pv, [(river * 100).astype(np.int32)], False, (255, 120, 0), 1); cv2.imwrite(RAW + '/prev.jpg', np.hstack([pv[:ph_ // 2], pv[ph_ // 2:]]))
print('route', round(float(np.hypot(*np.diff(route, axis=0).T).sum()), 2), 'km, straight', round(float(np.hypot(*(route[-1] - route[0]))), 2))
