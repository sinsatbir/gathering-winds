# Which way each Normandy field was worked, and what it grew: a small map for the ground close up (src/terrain.js, GW_FIELDS).
# Fields are found in the 1950s photo and the traced hedges (watershed), the working direction from the lines in the photo inside each field.
#   python3 tools/normandy_fields.py public/data/normandy     ->  fields.webp: 8 m a dot; R, G = cos, sin of twice the direction, B = the field's own number
import sys, json, struct, numpy as np, cv2
from scipy import ndimage as ndi
D = sys.argv[1]; m = json.load(open(D + '/meta.json')); T = 128; W, H = m['tilesX'], m['tilesZ']; im = np.zeros((H * T * 2, W * T * 2), np.uint8); K = 2 * T
idx = json.load(open(D + '/tiles_bundle.json')); packs = [open(f'{D}/tiles_pack_{i}.jpg', 'rb').read() for i in (0, 1)]
for k, (p, o, n) in idx.items():
    e, nn = map(int, k.split('-')); x, y = e - m['e0'], m['n1'] - 1 - nn
    if 0 <= x < W and 0 <= y < H: im[y * K:(y + 1) * K, x * K:(x + 1) * K] = cv2.resize(cv2.imdecode(np.frombuffer(packs[p][o:o + n], np.uint8), 0), (K, K), interpolation=cv2.INTER_AREA)
# (4 m a dot from here) hedges as walls
wall = np.zeros_like(im); b = open(D + '/hedges.bin', 'rb').read(); n, = struct.unpack_from('<i', b); heads = [struct.unpack_from('<4i', b, 4 + 16 * i) for i in range(n)]; o = 4 + 16 * n
for bx, bz, nl, npt in heads:
    c = np.frombuffer(b, '<u2', nl, o); o += nl * 2; p = np.frombuffer(b, '<i2', npt * 2, o).reshape(-1, 2) / 10 + [bx, bz]; o += npt * 4; i = 0
    for q in c: cv2.polylines(wall, [np.round((p[i:i + q] - [m['x0'], m['z0']]) / 4 * 8).astype(np.int32)], False, 255, 2, cv2.LINE_AA, 3); i += q
g = cv2.GaussianBlur(im, (0, 0), 1.6).astype(np.float32); gx, gy = cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1); grad = np.clip(np.hypot(gx, gy) * 1.4, 0, 180); cost = np.maximum(grad, wall.astype(np.float32)).clip(0, 255).astype(np.uint8)
dist = ndi.distance_transform_edt(cost < 70); pk = (dist == ndi.maximum_filter(dist, 13)) & (dist > 4); mk, cnt = ndi.label(pk); lab = cv2.watershed(cv2.merge([cost] * 3), mk.astype(np.int32)); lab[lab < 1] = 0; lab = np.where(lab == 0, ndi.maximum_filter(lab, 3), lab); print('fields', cnt)
g = cv2.GaussianBlur(im, (0, 0), 0.8).astype(np.float32); gx, gy = cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1); c2, s2 = gx * gx - gy * gy, 2 * gx * gy; ids = np.arange(lab.max() + 1); C, S = ndi.sum(c2, lab, ids), ndi.sum(s2, lab, ids); a = np.arctan2(S, C) + np.pi      # lines run across their gradient
t = cv2.imread(D + '/terrain.png').astype(np.float32); hgt = m['base'] + (t[..., 2] * 256 + t[..., 1]) / 65535 * m['range']; hgt = cv2.resize(hgt, (im.shape[1], im.shape[0]), interpolation=cv2.INTER_LINEAR); sea = max(l['level'] for l in m['lakes']) + m['base']; low = np.nan_to_num(ndi.mean(hgt - sea, lab, ids))
area = ndi.sum(np.ones_like(im, np.float32), lab, ids) * 16; inner = ndi.sum((ndi.distance_transform_edt(lab == ndi.minimum_filter(lab, 3)) > 3).astype(np.float32), lab, ids) * 16; print('metres above the marshes', np.percentile(low, [5, 25, 50, 75, 95]).round(1))
rs = np.random.RandomState(4); r = rs.rand(len(ids)); r[(area < 3500) | (inner < 0.25 * area) | (low < 2.5)] = 0.62 + 0.38 * rs.rand()      # slivers, and the marshes by the rivers, are grass
f = np.dstack([r[lab] * 255, np.sin(a)[lab] * 127 + 128, np.cos(a)[lab] * 127 + 128]); big = cv2.medianBlur(f[..., 0].clip(0, 255).astype(np.uint8), 7); f[..., 0] = big; f = f[::2, ::2].clip(0, 255).astype(np.uint8); cv2.imwrite(D + '/fields.webp', f, [cv2.IMWRITE_WEBP_QUALITY, 101]); cv2.imwrite('/tmp/f.jpg', np.hstack([cv2.cvtColor(im, cv2.COLOR_GRAY2BGR)[1000:1700, 1000:1700], cv2.resize(f, None, fx=2, fy=2, interpolation=0)[1000:1700, 1000:1700]]))
