# 2 m photo tiles (512 px per km, UTM 10N) for data/crater, reprojected from the USGS Imagery Only
# web-mercator cache (zoom 16, ~1.75 m), plus the two bundle files the game loads them from.
import os, sys, json, glob, math, numpy as np, cv2
from pyproj import Transformer
SRC, OUT = sys.argv[1], sys.argv[2]
Z = 16; X0, Y0, X1, Y1 = 10520, 24081, 10561, 24118
W, H = (X1 - X0 + 1) * 256, (Y1 - Y0 + 1) * 256
mosaic = np.zeros((H, W, 3), np.uint8)
for f in glob.glob(SRC + '/*.jpg'):
    x, y = map(int, os.path.basename(f)[:-4].split('-'))
    im = cv2.imread(f)
    if im is None: continue
    mosaic[(y - Y0) * 256:(y - Y0 + 1) * 256, (x - X0) * 256:(x - X0 + 1) * 256] = im
tr = Transformer.from_crs(26910, 4326, always_xy=True)
n = 2 ** Z
os.makedirs(OUT + '/tiles', exist_ok=True)
P = 512
u = (np.arange(P) + 0.5) / P * 1000
keys = []
for e in range(565, 583):
    for nn in range(4744, 4760):
        E, N = np.meshgrid(e * 1000 + u, nn * 1000 + 1000 - u)     # rows from north
        lon, lat = tr.transform(E, N)
        px = ((lon + 180) / 360 * n - X0) * 256 - 0.5
        r = np.radians(lat)
        py = ((1 - np.log(np.tan(r) + 1 / np.cos(r)) / math.pi) / 2 * n - Y0) * 256 - 0.5
        t = cv2.remap(mosaic, px.astype(np.float32), py.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
        cv2.imwrite(f'{OUT}/tiles/{e}-{nn}.jpg', t, [cv2.IMWRITE_JPEG_QUALITY, 86])
        keys.append(f'{e}-{nn}')
# two bundles: [pack, offset, length] per key
idx = {}; packs = [bytearray(), bytearray()]
for i, k in enumerate(keys):
    b = open(f'{OUT}/tiles/{k}.jpg', 'rb').read(); p = 0 if i < len(keys) // 2 else 1
    idx[k] = [p, len(packs[p]), len(b)]; packs[p] += b
for p in (0, 1): open(f'{OUT}/tiles_pack_{p}.jpg', 'wb').write(packs[p])
json.dump(idx, open(f'{OUT}/tiles_bundle.json', 'w'))
print(len(keys), [len(p) // 1e6 for p in packs])
