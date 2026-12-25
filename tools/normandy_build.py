# Builds data/normandy (Utah Beach to Carentan, June 1944) in the formats of data/kander and data/crater:
# terrain.png (16-bit height in R,G; water id*100 in B) and meta.json (grid, waters, route, cloud wall).
# Source: IGN RGE ALTI 1 m (served at 4 m over WMS-R, Lambert-93 / NGF-IGN69), Licence Ouverte Etalab 2.0.
# The Douve and Merderet marshes are flooded as the Germans flooded them in 1944: every low field behind
# the sluices below about +2.8 m is under water; the sea stands at mid tide (+0.8 m).
# Game coords: x = E - 394000, z = 6924500 - N (north is -z).
import json, sys, numpy as np, cv2
from PIL import Image
from scipy import ndimage
SRC, OUT = sys.argv[1], sys.argv[2]          # SRC: folder with dem4.npy (4 m grid, rows from N 6934000, cols from E 388000)
A = np.load(SRC + '/dem4.npy').astype(np.float64)
E0, N1, C4 = 388000, 6934000, 4.0
OE, ON, CELL = 394000, 6924500, 8.0
SEA, MARSH = 0.8, 2.8
off = np.isnan(A) | (A < -10); A[off] = -6.0
rr, cc = np.mgrid[0:A.shape[0], 0:A.shape[1]]
# a sluice dam across the Douve below its meeting with the Carentan canal (La Barquette held the
# marshes flooded): seawater one side, the flood the other;
# marshes the other; a second one shuts the Vire below Isigny
for de, dn, ang, half in ((393857, 6922571, 45, 450), (400950, 6923400, 90, 220)):     # ang: the channel's heading, degrees from east
    r0, c0 = (N1 - dn) / C4, (de - E0) / C4
    ux, uy = np.cos(np.radians(ang)), np.sin(np.radians(ang))
    along = ((cc - c0) * ux - (rr - r0) * uy) * C4
    across = ((cc - c0) * -uy - (rr - r0) * -ux) * C4
    dam = (np.abs(along) < 7) & (np.abs(across) < half)
    A[dam] = np.maximum(A[dam], 3.3)
lab, n = ndimage.label(A < SEA)
seeds = np.unique(lab[off]); seeds = seeds[seeds > 0]
sea = np.isin(lab, seeds)
lab2, n2 = ndimage.label(A < MARSH)
seacomp = np.unique(lab2[sea]); seacomp = seacomp[seacomp > 0]
sizes = ndimage.sum(np.ones_like(A), lab2, index=np.arange(n2 + 1))
marsh = (lab2 > 0) & ~np.isin(lab2, seacomp) & (sizes[lab2] * 16 > 400000)
# to the 8 m game grid
H = cv2.resize(A.astype(np.float32), (A.shape[1] // 2, A.shape[0] // 2), interpolation=cv2.INTER_AREA).astype(np.float64)
seaG = cv2.resize(sea.astype(np.uint8), (H.shape[1], H.shape[0]), interpolation=cv2.INTER_AREA) > 0
marG = cv2.resize(marsh.astype(np.uint8), (H.shape[1], H.shape[0]), interpolation=cv2.INTER_AREA) > 0
marG &= ~seaG
# the ground under the water sits a little under it (no shimmering where it grazes the surface)
H = np.where(seaG, np.minimum(H, SEA - 0.45), H)
H = np.where(marG, np.minimum(H, MARSH - 0.3), H)
rows, cols = H.shape
base = float(H.min()); rng = float(H.max() - base)
raw = np.round((H - base) / rng * 65534).astype(np.uint32)
img = np.zeros((rows, cols, 3), np.uint8)
img[..., 0] = raw >> 8; img[..., 1] = raw & 255; img[..., 2] = np.where(seaG, 100, np.where(marG, 200, 0))
Image.fromarray(img).save(OUT + '/terrain.png', compress_level=9)

def box(m):
    r, c = np.nonzero(m)
    return {'c': float(c.mean()), 'r': float(r.mean()), 'c0': int(c.min()), 'c1': int(c.max()), 'r0': int(r.min()), 'r1': int(r.max())}
sea_l = {'name': 'Baie des Veys', 'level': SEA - base, 'look': {'shallow': [0.30, 0.42, 0.40], 'deep': [0.07, 0.17, 0.20], 'photo': 0.18, 'foam': 1.0, 'swell': 0.55, 'swellDir': [-1.0, 0.25]}, 'fleet': {}, **box(seaG)}
mar_l = {'name': 'Flooded marshes of the Douve', 'level': MARSH - base, 'look': {'shallow': [0.36, 0.40, 0.31], 'deep': [0.12, 0.16, 0.12], 'photo': 0.86, 'foam': 0.12, 'calm': 0.7}, 'fleet': {}, **box(marG)}

# route: from the transport area off Utah Beach, in over exit 2 and the flooded fields behind the dunes, Pouppeville (exit 1),
# across the Douve marshes to Saint-Côme-du-Mont, then down the N13 causeway into Carentan
W = [(399600, 6931600), (398700, 6930800), (397450, 6930250), (396700, 6929650), (395990, 6929000), (395000, 6927900),
     (393700, 6926600), (392400, 6925350), (391100, 6924300), (390050, 6923450), (390250, 6922600),
     (390720, 6921700), (391150, 6920750), (391498, 6920065)]
P = np.array([(e - OE, ON - nn) for e, nn in W], float)
def cr(p0, p1, p2, p3, t):
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
Q = np.vstack([P[0] * 2 - P[1], P, P[-1] * 2 - P[-2]])
dense = []
for i in range(1, len(Q) - 2):
    for t in np.linspace(0, 1, 60, endpoint=False): dense.append(cr(Q[i - 1], Q[i], Q[i + 1], Q[i + 2], t))
dense.append(P[-1]); dense = np.array(dense)
seg = np.hypot(*np.diff(dense, axis=0).T); cum = np.concatenate([[0], np.cumsum(seg)])
S = np.arange(0, cum[-1], 100.0).tolist() + [cum[-1]]
route = [[round(float(np.interp(s, cum, dense[:, 0])), 1), round(float(np.interp(s, cum, dense[:, 1])), 1)] for s in S]
x0, z0, TX, TZ = E0 - OE, ON - N1, 16, 16
tiles = [f'{e}-{nn}' for e in range(388, 404) for nn in range(6918, 6934)]
# the cloud bank: a ring just inside the map's edge (the flock is turned back 250-450 m from the edge)
# (a rounded rectangle: square corners showed as a hard seam in the cloud)
I, RC = 120, 1400
xa, xb, za, zb = x0 + I, x0 + TX * 1000 - I, z0 + I, z0 + TZ * 1000 - I
dense_ring = []
for cx, cz, a0 in ((xb - RC, za + RC, -90), (xb - RC, zb - RC, 0), (xa + RC, zb - RC, 90), (xa + RC, za + RC, 180)):
    for t in range(0, 91, 10):        # corner arc, then the straight side to the next corner
        a = np.radians(a0 + t); dense_ring.append([round(cx + RC * np.cos(a), 1), round(cz + RC * np.sin(a), 1)])
full = []
for k in range(len(dense_ring)):
    p, q = np.array(dense_ring[k]), np.array(dense_ring[(k + 1) % len(dense_ring)]); n = max(1, int(np.hypot(*(q - p)) // 150))
    for t in range(n): full.append([round(float(v), 1) for v in p + (q - p) * t / n])
dense_ring = full
meta = {'cols': cols, 'rows': rows, 'cell': CELL, 'base': base, 'range': rng, 'water': SEA - base,
        'x0': x0, 'z0': z0, 'tilesX': TX, 'tilesZ': TZ, 'e0': 388, 'n1': 6934, 'origin': [OE, ON], 'crs': 'EPSG:2154',
        'goalName': 'Carentan', 'title': 'Utah Beach to Carentan', 'overview': 'overview.jpg',
        'credit': 'Terrain and imagery: IGN Géoplateforme (RGE ALTI, aerial photographs 1950-1965 coloured with BD ORTHO), Licence Ouverte Etalab 2.0',
        'features': {'living': False, 'boats': False, 'buildings': False, 'falls': False, 'rivers': False, 'live': False, 'trees': True, 'hedges': True, 'defences': True, 'ww2': True, 'air44': True, 'fx44': True},
        'free': True, 'prefetch': True, 'photoLight': 0.72, 'edgeFog': True, 'wall': [dense_ring], 'ultra': False, 'lakes': [sea_l, mar_l], 'tiles': tiles, 'route': route}
json.dump(meta, open(OUT + '/meta.json', 'w'))
print('route km', round(cum[-1] / 1000, 2), 'base', round(base, 2), 'range', round(rng, 2), 'sea km2', round(seaG.sum() * 64 / 1e6, 1), 'marsh km2', round(marG.sum() * 64 / 1e6, 1))
