# Builds data/crater (Crater Lake, Oregon) in the same formats as data/kander:
# terrain.png (16-bit height in R,G; lake id*100 in B), meta.json (grid, lakes, route).
# Sources: USGS 3DEP elevation (8 m, UTM 10N), public domain.
# Game coords: x = E - 574000, z = 4752000 - N (north is -z).
import json, sys, numpy as np, tifffile
from PIL import Image
from scipy import ndimage
OUT = sys.argv[2]
a = tifffile.imread(sys.argv[1]).astype(np.float64)       # rows from north, 8 m cells, bbox 565000..583000 x 4744000..4760000
rows, cols = a.shape
OE, ON, E0, N1, CELL = 574000, 4752000, 565000, 4760000, 8.0
LEVEL = 1882.0
# the lake: flat water surface at LEVEL, connected to the middle of the lake
wet = a < LEVEL + 0.6
lab, n = ndimage.label(wet)
rc = (int((N1 - 4755100) / CELL), int((573423 - E0) / CELL))
lake = lab == lab[rc]
# lake bed: real walls plunge steeply; depth grows with distance from shore up to ~590 m
dist = ndimage.distance_transform_edt(lake) * CELL
depth = np.minimum(590.0, 0.85 * dist + 3.0)
a = np.where(lake, LEVEL - depth, a)
base = float(a.min()); rng = float(a.max() - base)
raw = np.round((a - base) / rng * 65534).astype(np.uint32)
img = np.zeros((rows, cols, 3), np.uint8)
img[..., 0] = raw >> 8; img[..., 1] = raw & 255; img[..., 2] = np.where(lake, 100, 0)
Image.fromarray(img).save(OUT + '/terrain.png', optimize=False, compress_level=9)
rr, cc = np.nonzero(lake)
lk = {'name': 'Crater Lake', 'level': LEVEL - base, 'look': {'shallow': [0.09, 0.40, 0.56], 'deep': [0.01, 0.09, 0.33], 'photo': 0.72, 'foam': 0.35, 'blueOnly': True}, 'fleet': {'tour': 3, 'motorboat': 1}, 'c': float(cc.mean()), 'r': float(rr.mean()),
      'c0': int(cc.min()), 'c1': int(cc.max()), 'r0': int(rr.min()), 'r1': int(rr.max())}

# route: a smooth line through the waypoints (UTM), resampled every 100 m
W = [(567900, 4745000), (568150, 4746400), (568900, 4747600), (569700, 4748700), (570500, 4749700), (570250, 4750700),
     (569800, 4751450), (569850, 4752600), (569300, 4754150), (570300, 4755550), (572300, 4755750), (574300, 4754650),
     (575800, 4753150), (576450, 4752350), (577200, 4751650), (578700, 4752100), (580250, 4752760)]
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
tiles = [f'{e}-{nn}' for e in range(565, 583) for nn in range(4744, 4760)]
meta = {'cols': cols, 'rows': rows, 'cell': CELL, 'base': base, 'range': rng, 'water': LEVEL - base,
        'x0': E0 - OE, 'z0': ON - N1, 'tilesX': 18, 'tilesZ': 16, 'e0': 565, 'n1': 4760, 'origin': [OE, ON],
        'goalName': 'Mount Scott', 'title': 'Crater Lake to Mount Scott', 'overview': 'overview.jpg',
        'credit': 'Terrain and imagery: USGS 3DEP elevation and USDA NAIP aerial photography via The National Map (public domain)',
        'features': {'living': False, 'boats': True, 'buildings': True, 'falls': False, 'rivers': False, 'live': False, 'trees': True},
        'ultra': True, 'treeBlue': 0.92, 'treeConifer': True, 'lakes': [lk], 'tiles': tiles, 'route': route}
json.dump(meta, open(OUT + '/meta.json', 'w'))
print('route km', round(cum[-1] / 1000, 2), 'base', round(base), 'range', round(rng), 'lake cells', int(lake.sum()))
