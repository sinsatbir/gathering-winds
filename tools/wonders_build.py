# Builds data/wonders ("Canyon of Wonders"): one 10 x 10 km world stitched from four real places,
# in the formats of data/crater and data/normandy (terrain.png, meta.json, tiles/, tiles_hi/, bundle).
#   Zone 1  Canyon Entry (south):   Grand Canyon, Arizona       USGS 3DEP 8 m, USDA NAIP 1 m  (public domain)
#   Zone 2  Gorge (north):          Verdon Gorge, France        IGN RGE ALTI, BD ORTHO        (Etalab 2.0)
#   Zone 3  Pillars + cloud valley (west): Bryce Canyon, Utah   USGS 3DEP, NAIP               (public domain)
#   Zone 4  Heaven's Gate arch (inside the west):  sculpted in the game (src/wonders.js)
#   Zone 5  Ancient canopy plateau (east): Sequoia, California  USGS 3DEP, NAIP              (public domain)
# Each site's [p2, p98] heights are mapped into a shared band; heights AND photos are blended with the
# same feather weights, so colour follows landform. One river spine joins the Colorado to the Verdon.
# Game coords: x east, z south, both -5000..5000; tile keys E-N in km with E = x + 5000, N = 5000 - z.
# Usage: python3 tools/wonders_build.py <raw dir from fetch> public/data/wonders
import os, sys, json, numpy as np, cv2
from scipy import ndimage
RAW, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT + '/tiles', exist_ok=True); os.makedirs(OUT + '/tiles_hi', exist_ok=True); os.makedirs(OUT + '/biomes', exist_ok=True)
CELL, N = 8.0, 1250                    # 10 km at 8 m
X0 = Z0 = -5000.0
LEVEL = -36.0                          # river surface (map metres before the base offset)
SITES = {   # centre in the world (x, z), band [lo, hi] for the site's p2..p98 heights
    'gc': ((0, 2600), (0, 880)), 'verdon': ((-320, -2600), (-10, 760)),
    'bryce': ((-3400, -1300), (18, 290)), 'sequoia': ((3400, 300), (220, 680))}
sstep = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

def noise(shape_xz, x, z, scale, seed):
    """smooth value noise sampled at world coords (x, z arrays), roughly in -1..1"""
    rs = np.random.RandomState(seed); g = rs.rand(64, 64).astype(np.float32) * 2 - 1
    u = ((x - X0) / scale) % 63; v = ((z - Z0) / scale) % 63
    return cv2.remap(g, u.astype(np.float32), v.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)

def weights(x, z):
    """per-site blend weights at world points; the same for heights and photos"""
    xn = x + 280 * noise(None, x, z, 900, 1); zn = z + 280 * noise(None, x, z, 900, 2)
    north = sstep(750, -950, zn); west = sstep(-550, -2100, xn); east = sstep(680, 2150, xn)
    w = {'gc': 1 - north, 'verdon': north}
    for k in w: w[k] = w[k] * (1 - west) * (1 - east)
    w['bryce'] = west * (1 - east); w['sequoia'] = east
    # each site fades out 450 m before its 6.4 km square ends; what it leaves goes to the site that
    # covers the point best, so no photo or height is ever a mirror of its own edge
    cov = {s: sstep(0, 1200, np.minimum(3200 - np.abs(x - SITES[s][0][0]), 3200 - np.abs(z - SITES[s][0][1]))) for s in SITES}
    w0 = dict(w)
    for s in w: w[s] = w[s] * cov[s]
    left = 1 - sum(w.values())
    names = list(SITES); cv_ = np.stack([cov[s] for s in names]); sh = cv_ ** 3; sh = sh / np.maximum(sh.sum(axis=0), 1e-6)
    for i, s in enumerate(names): w[s] = w[s] + left * sh[i]
    c = sstep(0, 0.6, cv_.max(axis=0))                  # the far corners no site covers: the plain (mirrored) blend
    return {s: w[s] * c + w0[s] * (1 - c) for s in w}

# ---- heights
H = np.zeros((N, N), np.float32)
cc, rr = np.meshgrid(np.arange(N), np.arange(N))
gx = (X0 + (cc + 0.5) * CELL).astype(np.float32); gz = (Z0 + (rr + 0.5) * CELL).astype(np.float32)
W = weights(gx, gz)
bands = {}
for s, ((cx, cz), (lo, hi)) in SITES.items():
    d = np.load(f'{RAW}/{s}/dem8.npy').astype(np.float32)
    if s == 'verdon': d = cv2.GaussianBlur(d, (0, 0), 1.0)          # its last trace of WMS resampling
    p2, p98 = np.percentile(d, 2), np.percentile(d, 98)
    k = (hi - lo) / (p98 - p2); dn = lo + (d - p2) * k
    bands[s] = {'p2': float(p2), 'p98': float(p98), 'band': [lo, hi], 'vertical_scale': round(float(k), 3)}
    u = (gx - cx) / CELL + 400 - 0.5; v = (gz - cz) / CELL + 400 - 0.5
    H += W[s] * cv2.remap(dn, u, v, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
H = np.maximum(H, -90)

# ---- the river spine: the cheapest smooth line from the Colorado (z ~ +550) north through the
# Verdon gorge (dynamic programming over rows, x within +-700 m), then smoothed into an S-curve
r0, r1 = int((550 - Z0) / CELL), int((-4750 - Z0) / CELL)
c_lo, c_hi = int((-1400 - X0) / CELL), int((900 - X0) / CELL)
rows = list(range(r0, r1 - 1, -1)); C = np.arange(c_lo, c_hi)
cost = H[rows][:, C].astype(np.float64); acc = cost.copy(); back = np.zeros(cost.shape, int)
for i in range(1, len(rows)):
    prev = acc[i - 1]
    best = np.full(len(C), np.inf); arg = np.zeros(len(C), int)
    for dj in range(-3, 4):
        sh = np.roll(prev, dj) + 2.5 * abs(dj)
        if dj > 0: sh[:dj] = np.inf
        if dj < 0: sh[dj:] = np.inf
        m = sh < best; best[m] = sh[m]; arg[m] = (np.arange(len(C)) - dj)[m]
    acc[i] = cost[i] + best; back[i] = arg
j = int(np.argmin(acc[-1])); path = [j]
for i in range(len(rows) - 1, 0, -1): j = back[i, j]; path.append(j)
path = np.array(path[::-1], float)
spx = X0 + (C[0] + ndimage.gaussian_filter1d(path, 6, mode='nearest') + 0.5) * CELL      # x of the spine, per row
spz = Z0 + (np.array(rows) + 0.5) * CELL
spine_x = lambda z: np.interp(z, spz[::-1], spx[::-1])
inr = (gz <= spz[0]) & (gz >= spz[-1])
fade = sstep(spz[0], spz[0] - 300, gz) * sstep(spz[-1], spz[-1] + 300, gz)               # carve fades in and out at the ends
dx = np.abs(gx - spine_x(gz))
target = -58 + np.maximum(0, dx - 40) * 1.6
H = np.where(inr, np.minimum(H, H + (target - H) * fade * (target < H)), H)
# the Colorado: the cheapest line west to east through the Grand Canyon (z between -200 and +1600),
# carved the same way, so the spine meets a river and not a dry canyon floor
Ht = H.T.copy()
cols_ = list(range(int((-2600 - X0) / CELL), int((2600 - X0) / CELL))); Z_ = np.arange(int((200 - Z0) / CELL), int((1300 - Z0) / CELL))
cost = Ht[cols_][:, Z_].astype(np.float64); acc = cost.copy(); back = np.zeros(cost.shape, int)
for i in range(1, len(cols_)):
    prev = acc[i - 1]; best = np.full(len(Z_), np.inf); arg = np.zeros(len(Z_), int)
    for dj in range(-3, 4):
        sh = np.roll(prev, dj) + 2.5 * abs(dj)
        if dj > 0: sh[:dj] = np.inf
        if dj < 0: sh[dj:] = np.inf
        m = sh < best; best[m] = sh[m]; arg[m] = (np.arange(len(Z_)) - dj)[m]
    acc[i] = cost[i] + best; back[i] = arg
j = int(np.argmin(acc[-1])); path = [j]
for i in range(len(cols_) - 1, 0, -1): j = back[i, j]; path.append(j)
cz_ = Z0 + (Z_[0] + ndimage.gaussian_filter1d(np.array(path[::-1], float), 6, mode='nearest') + 0.5) * CELL
cx_ = X0 + (np.array(cols_) + 0.5) * CELL
dz = np.abs(gz - np.interp(gx, cx_, cz_))
# downstream (east) the canyon closes in: the walls steepen, the floor narrows, and past the river's end
# the floor climbs, so the gorge tapers into a thin crack that runs out on the plateau (x ~ 3400)
floor_ = np.interp(gx, [-9e9, 2050, 3300, 9e9], [-58, -58, 480, 480])
w0 = np.interp(gx, [-9e9, 1300, 3300, 9e9], [32, 32, 3, 3])
slope = np.interp(gx, [-9e9, 1300, 2300, 3300, 9e9], [1.6, 1.6, 3.2, 10.0, 10.0])
target = floor_ + np.maximum(0, dz - w0) * slope
fadec = sstep(cx_[0], cx_[0] + 600, gx) * sstep(3450, 3300, gx) * sstep(-400, 100, gz) * sstep(1900, 1500, gz)
H = np.minimum(H, H + (target - H) * fadec * (target < H))

# ---- the rim: the world's edge rises into a ring of ridges (with a lower notch to the north-west,
# the sight line toward Heaven's Gate from the gorge)
r = np.hypot(gx, gz); ang = np.arctan2(gz, gx)
notch = 1 - 0.55 * np.exp(-((np.angle(np.exp(1j * (ang - np.arctan2(-3600, -3600))))) / 0.35) ** 2)
hp = H - ndimage.gaussian_filter(H, 40); hp = np.clip(hp / (hp.std() + 1e-6), -2.2, 2.2)      # the real terrain's own relief, amplified
H += sstep(3850, 4950, r) * (300 + 110 * noise(None, gx, gz, 900, 3) + 150 * hp) * notch

# ---- water: below the river level and joined to the spine
lab, n = ndimage.label(H < LEVEL)
seeds = {int(lab[int((z - Z0) / CELL), int((spine_x(z) - X0) / CELL)]) for z in np.arange(spz[-1] + 50, spz[0] - 50, 200)}
seeds |= {int(lab[int((np.interp(x, cx_, cz_) - Z0) / CELL), int((x - X0) / CELL)]) for x in np.arange(cx_[0] + 500, cx_[-1] - 500, 200)}
wet = np.isin(lab, [s for s in seeds if s])
H = np.where(wet, np.minimum(H, LEVEL - 2.5), np.where(H < LEVEL, LEVEL + 1.0, H))       # no dry hollows below the water line
base = float(H.min()); rng = float(H.max() - base)
raw = np.round((H - base) / rng * 65534).astype(np.uint32)
img = np.zeros((N, N, 3), np.uint8); img[..., 0] = raw >> 8; img[..., 1] = raw & 255; img[..., 2] = np.where(wet, 100, 0)
cv2.imwrite(OUT + '/terrain.png', img[..., ::-1])
wr, wc = np.nonzero(wet)
lake = {'name': 'Colorado and Verdon', 'level': LEVEL - base, 'look': {'shallow': [0.16, 0.42, 0.36], 'deep': [0.03, 0.16, 0.16], 'photo': 0.35, 'foam': 0.25, 'calm': 0.4},
        'fleet': {}, 'c': float(wc.mean()), 'r': float(wr.mean()), 'c0': int(wc.min()), 'c1': int(wc.max()), 'r0': int(wr.min()), 'r1': int(wr.max())}

# ---- photos: 1 km tiles, 1024 px (1 m) sharp tiles and 512 px (2 m) tiles, from the same weights
photos = {s: cv2.imread(f'{RAW}/{s}/photo1m.jpg') for s in SITES}
ref = photos['gc'].mean()
for s in photos:                                         # luminance halfway toward the canyon's, so the joins don't jump
    g = 1 + 0.5 * (ref / photos[s].mean() - 1); photos[s] = cv2.convertScaleAbs(photos[s], alpha=g)
# the Azure Gorge (Verdon): greener and less shadowed than the desert canyon. Shadows lifted, and
# wherever the photo is vegetation (green at least near red, not bare limestone) the green is deepened
v = photos['verdon'].astype(np.float32) / 255
v = v ** 0.9
B_, G_, R_ = v[..., 0], v[..., 1], v[..., 2]
L_ = 0.3 * R_ + 0.55 * G_ + 0.15 * B_
veg = np.clip((G_ - R_ * 0.97) * 9, 0, 1) * (1 - np.clip((L_ - 0.55) * 6, 0, 1))
v[..., 1] = G_ * (1 + 0.13 * veg); v[..., 2] = R_ * (1 - 0.1 * veg); v[..., 0] = B_ * (1 - 0.06 * veg)
dark = np.clip((0.2 - L_) * 7, 0, 1)[..., None]                    # the photo's black wall shadow: shaded forest, not a hole
v = v + dark * np.array([0.045, 0.085, 0.05], np.float32)
photos['verdon'] = np.clip(v * 255, 0, 255).astype(np.uint8)
keys = []
P = 1024
for e in range(10):
    for nn in range(10):
        x0, z1 = e * 1000 - 5000, 5000 - nn * 1000                       # tile west edge, south edge
        u = np.arange(P, dtype=np.float32) * (1000 / P) + 0.5
        tx, tz = np.meshgrid(x0 + u, z1 - 1000 + u)                         # rows from north
        tx = tx.astype(np.float32); tz = tz.astype(np.float32)
        w = weights(tx, tz)
        acc = np.zeros((P, P, 3), np.float32)
        for s, ((cx, cz), _) in SITES.items():
            if w[s].max() < 1e-3: continue
            ph = cv2.remap(photos[s], tx - cx + 3200 - 0.5, tz - cz + 3200 - 0.5, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
            acc += ph.astype(np.float32) * w[s][..., None]
        t = np.clip(acc, 0, 255).astype(np.uint8)
        k = f'{e}-{nn}'; keys.append(k)
        cv2.imwrite(f'{OUT}/tiles_hi/{k}.webp', t, [cv2.IMWRITE_WEBP_QUALITY, 80])
        cv2.imwrite(f'{OUT}/tiles/{k}.jpg', cv2.resize(t, (512, 512), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 86])
json.dump(keys, open(OUT + '/tiles_hi/list.json', 'w'))
idx = {}; packs = [bytearray(), bytearray()]
for i, k in enumerate(keys):
    b = open(f'{OUT}/tiles/{k}.jpg', 'rb').read(); p = 0 if i < len(keys) // 2 else 1
    idx[k] = [p, len(packs[p]), len(b)]; packs[p] += b
for p in (0, 1): open(f'{OUT}/tiles_pack_{p}.jpg', 'wb').write(packs[p])
json.dump(idx, open(f'{OUT}/tiles_bundle.json', 'w'))
ov = np.zeros((5120, 5120, 3), np.uint8)
for k in keys:
    e, nn = map(int, k.split('-')); ov[(9 - nn) * 512:(10 - nn) * 512, e * 512:(e + 1) * 512] = cv2.imread(f'{OUT}/tiles/{k}.jpg')
cv2.imwrite(OUT + '/overview.jpg', cv2.resize(ov, (2048, 2048), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 85])

# ---- route: Grand Canyon rim, down over the Colorado, north along the river spine through the gorge,
# then west over the pillars and under the floating mesas to Heaven's Gate
col_z = lambda x: float(np.interp(x, cx_, cz_))
WP = [(x, col_z(x)) for x in range(-2000, 1901, 300)]                           # down the Colorado, deep in the canyon from the first moment
WP += [(2450, 250), (2850, -250), (3150, -850), (3250, -1450)]                   # up onto the plateau, through the Giant Forest
WP += [(3550, -2250), (3400, -3000), (2850, -3350), (2300, -4000), (1300, -3950), (550, -3200), (150, -2780)]   # north-east past the falls of the Cascade, then to the Azure Gorge
WP += [(float(spine_x(z)), z) for z in range(-2950, -3801, -300)]                # north up the gorge, under the tree arches
WP += [(-1300, -4150), (-2100, -3950), (-2800, -3350), (-3250, -2450), (-3400, -1550), (-3750, -600), (-3950, 500), (-3650, 1700), (-2900, 2650), (-1700, 3150), (-300, 3250)]   # west over the pillars, then round through the southern buttes to Heaven's Gate
Pw = np.array(WP, float)
def cr(p0, p1, p2, p3, t): return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
Q = np.vstack([Pw[0] * 2 - Pw[1], Pw, Pw[-1] * 2 - Pw[-2]]); dense = []
for i in range(1, len(Q) - 2):
    for t in np.linspace(0, 1, 60, endpoint=False): dense.append(cr(Q[i - 1], Q[i], Q[i + 1], Q[i + 2], t))
dense.append(Pw[-1]); dense = np.array(dense)
for _ in range(30):                                       # Laplacian smoothing, ends pinned
    dense[1:-1] = dense[1:-1] * 0.5 + (dense[:-2] + dense[2:]) * 0.25
seg = np.hypot(*np.diff(dense, axis=0).T); cum = np.concatenate([[0], np.cumsum(seg)])
S = np.arange(0, cum[-1], 100.0).tolist() + [cum[-1]]
route = [[round(float(np.interp(s, cum, dense[:, 0])), 1), round(float(np.interp(s, cum, dense[:, 1])), 1)] for s in S]
# the cloud bank at the world's edge (a rounded square 150 m inside it)
wall = []
for a in np.linspace(0, 2 * np.pi, 96, endpoint=False):
    c, s_ = np.cos(a), np.sin(a); k = 4850 / (abs(c) ** 8 + abs(s_) ** 8) ** (1 / 8)
    wall.append([round(float(c * k), 1), round(float(s_ * k), 1)])
meta = {'cols': N, 'rows': N, 'cell': CELL, 'base': base, 'range': rng, 'water': LEVEL - base, 'x0': X0, 'z0': Z0,
        'tilesX': 10, 'tilesZ': 10, 'e0': 0, 'n1': 10, 'origin': [5000, 5000], 'crs': 'local (stitched world)',
        'goalName': "Heaven's Gate", 'title': 'Canyon of Wonders', 'overview': 'overview.jpg',
        'credit': 'Terrain and imagery: Grand Canyon, Bryce Canyon and Sequoia from USGS 3DEP elevation and USDA NAIP aerial photography via The National Map (public domain); Verdon Gorge from IGN Géoplateforme RGE ALTI and BD ORTHO (Licence Ouverte Etalab 2.0); close-up rock and ground detail from Poly Haven (CC0)',
        'features': {'living': False, 'boats': False, 'buildings': False, 'falls': False, 'rivers': False, 'live': False, 'trees': True, 'rocks': True, 'wonders': True},
        'free': True, 'edgeFog': True, 'wall': [wall], 'ultra': False, 'treeBlue': 0.95, 'treeConifer': True, 'photoLight': 0.9,
        'lakes': [lake], 'tiles': keys, 'route': route,
        'rivers': [{'name': 'Verdon', 'level': LEVEL - base, 'pts': [[round(float(spine_x(z)), 1), float(z)] for z in np.arange(spz[0], spz[-1], -40.0)]},
                   {'name': 'Colorado', 'level': LEVEL - base, 'pts': [[float(x), round(col_z(x), 1)] for x in np.arange(cx_[0] + 200, 2120, 40.0)]}]}
json.dump(meta, open(OUT + '/meta.json', 'w'))
spec = {'world_m': 10000, 'cell_m': CELL, 'sites': {s: {'centre_xz': v[0], **bands[s]} for s, v in SITES.items()},
        'feather': {'north': 'smoothstep(+750, -950, z)', 'west': 'smoothstep(-550, -2100, x)', 'east': 'smoothstep(+680, +2150, x)', 'edge_noise_m': 280},
        'river': {'level': LEVEL, 'bed': -58, 'spine_rows': len(rows)}, 'rim': 'r 3850-4950 m, +330..500 m, notch toward the north-west',
        'tiers': {'3': '8 m DEM, 2 m tiles (tiles/), 2048 px overview', '2': '1 m tiles (tiles_hi/, 1024 px per km)',
                  '1': 'no open 0.10 m ortho for these sites: 0.10 m detail is synthesized from CC0 photographic textures within 420 m',
                  '0': 'sculpted pillars, floating mesas, arch and giant sequoias with triplanar 2K CC0 detail'},
        'route_km': round(cum[-1] / 1000, 2)}
json.dump(spec, open(OUT + '/biomes/world_spec.json', 'w'), indent=1)
att = json.load(open(f'{RAW}/ATTRIBUTION.json'))
for s in att: att[s]['tier1_detail'] = 'synthesized 0.10 m (CC0 Poly Haven textures over the 1 m photo); no open 0.10 m ortho here' if s != 'verdon' else 'IGN publishes 0.20 m here; packaged at 1 m (size), 0.10 m detail synthesized'
json.dump(att, open(OUT + '/biomes/ATTRIBUTION.json', 'w'), indent=1)
print('route km', round(cum[-1] / 1000, 2), 'base', round(base), 'range', round(rng), 'water cells', int(wet.sum()), 'spine x range', round(spx.min()), round(spx.max()))
