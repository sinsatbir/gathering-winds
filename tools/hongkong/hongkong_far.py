# Hong Kong: every building outside the photographed part, from the Lands Department's outlines and heights (fp.json, see hongkong_city.py),
# as far.bin (int16: corners, base, top in 1/5 m, kind, then x z in 1/5 m), names.json, and solid.png: how high things stand on a 2 m grid (R G: top in dm, B: open below, in 0.5 m over the ground)
import sys, json, zlib, numpy as np, cv2
RAW, OUT = sys.argv[1], sys.argv[2]; E0, N0, BASE = 834875, 815600, -10.0
F = json.load(open(RAW + '/fp.json')); H = np.load(RAW + '/H.npy'); H = np.where(H < 0, 1.3, H)      # 5 m, metres above datum
gr = lambda x, z: float(H[min(1199, max(0, int((z + 3000) / 5))), min(1199, max(0, int((x + 3000) / 5)))])
c = 2; n = 3000; CORE = json.load(open(RAW + '/core.json')); HERO = json.load(open(RAW + '/hero.json')); top = np.zeros((n, n), np.float32); out = []; names = []; seen = set(); kinds = {'Tower': 0, 'Podium': 1, 'Open-sided Structure': 2, 'Temporary Structure': 3}; nb = 0
for f in F:
    a = f['a']; r = np.array(f['r'][0], float); x = r[:-1, 0] - E0; z = N0 - r[:-1, 1]
    if len(x) < 3: continue
    P = cv2.approxPolyDP((np.stack([x, z], 1) * 10).astype(np.int32).reshape(-1, 1, 2), 5, True).reshape(-1, 2) / 10.0
    if len(P) < 3: continue
    area = 0.5 * abs(np.dot(P[:, 0], np.roll(P[:, 1], 1)) - np.dot(P[:, 1], np.roll(P[:, 0], 1))); m = P.mean(0); g = gr(*m); lo = a['BaseHeight']; hi = a['TopHeight']; k = kinds.get(a['BuildingBlockType'], 3)
    if lo is None: lo = g
    if hi is None: hi = lo + (4 if k > 1 else 6)
    core = any(q[0] < m[0] < q[2] and q[1] < m[1] < q[3] for q in CORE); hero = any(np.hypot(m[0] - q[0], m[1] - q[1]) < q[2] for q in HERO)
    if a['BuildingNameEN'] and hi - g > (90 if core else 150) and a['BuildingNameEN'] not in seen: seen.add(a['BuildingNameEN']); names.append([a['BuildingNameEN'], round(float(m[0])), round(float(m[1])), round(hi - BASE)])
    if area < 14 or hi - lo < 2.2 or np.abs(P).max() > 3000 or core: continue
    if k == 0 and hi - g > 12: lo = min(lo, g)                 # (towers stand on their podium; down to the ground hides any gap)
    s = np.dot(P[:, 0], np.roll(P[:, 1], -1)) - np.dot(P[:, 1], np.roll(P[:, 0], -1)); P = P if s > 0 else P[::-1]
    kk = k | ((zlib.crc32(str(a['BuildingID']).encode()) & 255) << 4)
    if hero: out = out; nb += 0
    else: out += [len(P), round((lo - 1.5 - BASE) * 5), round((hi - BASE) * 5), kk, *np.round(P * 5).astype(int).ravel().tolist()]; nb += 1
    cv2.fillPoly(q := np.zeros((1, 1), np.uint8), [np.zeros((1, 1, 2), np.int32)], 0)
    ij = np.round((P + 3000) / c).astype(np.int32); x0, y0 = ij.min(0) - 1; x1, y1 = ij.max(0) + 2; x0, y0 = max(0, x0), max(0, y0); msk = np.zeros((y1 - y0, x1 - x0), np.uint8); cv2.fillPoly(msk, [ij - [x0, y0]], 1); sub = top[y0:y1, x0:x1]; msk = msk[:sub.shape[0], :sub.shape[1]]; sub[msk > 0] = np.maximum(sub[msk > 0], hi - BASE)
np.array(out, np.int16).tofile(OUT + '/far.bin'); json.dump(names, open(OUT + '/names.json', 'w'), ensure_ascii=False)
S = np.load(RAW + '/solid.npz'); pool = lambda a, f: f(a.reshape(900, 2, 501, 2), axis=(1, 3)); under = np.zeros((n, n), np.float32); r0, c0 = (3000 - 1200) // 2, (3000 - 626) // 2
ground = pool(np.where(S['ttop'] > -1e5, S['ttop'], np.nan), np.nanmedian); b = pool(S['btop'], np.max); it, ib = pool(S['itop'], np.max), pool(S['ibot'], np.min)
gc = np.nan_to_num(ground, nan=11.3); t = np.where(b > -1e5, b, 0); deck = it > gc + 1.5; free = np.where(deck & (ib > gc + 5), ib - gc, 0); t2 = np.where(deck, np.maximum(t, it), t); free = np.where(b > gc + 3, 0, free)
yy, xx = np.mgrid[0:900, 0:501]; X, Z = xx * 2 - 625, yy * 2 - 1199; inc = np.zeros(X.shape, bool)
for q in CORE: inc |= (X > q[0]) & (X < q[2]) & (Z > q[1]) & (Z < q[3])
A = top[r0:r0 + 900, c0:c0 + 501]; A[inc] = t2[inc]; under[r0:r0 + 900, c0:c0 + 501][inc] = free[inc]
v = np.round(top * 10).astype(np.uint16); im = np.dstack([np.clip(under * 2, 0, 255).astype(np.uint8), (v & 255).astype(np.uint8), (v >> 8).astype(np.uint8)]); cv2.imwrite(OUT + '/solid.png', im, [cv2.IMWRITE_PNG_COMPRESSION, 9])
g1 = np.where(S['ttop'] > -1e5, S['ttop'] + BASE, np.nan); core = np.full((1200, 1200), np.nan, np.float32); core[360:720, 475:675] = np.nanmedian(g1[:, 1:1001].reshape(360, 5, 200, 5), axis=(1, 3)); np.save(RAW + '/core.npy', core)
print(nb, 'buildings', len(names), 'names', names[:12], 'tallest core', t.max(), np.nanmin(core), np.nanmax(core))

# trees of the photographed part: where the survey's canopy stands highest. x z radius, colour from the photo, height / 200 (as src/trees.js takes them), by square kilometre
from scipy import ndimage
can = np.where((S['vtop'] > -1e5) & (S['ttop'] > -1e5), S['vtop'] - S['ttop'], 0); can[(S['btop'] > -1e5) & (S['btop'] > S['ttop'] + 3)] = 0; can = np.clip(can, 0, 32); g = ndimage.gaussian_filter(can, 1.0) + np.random.RandomState(1).rand(*can.shape) * 1e-3; pk = (g == ndimage.maximum_filter(g, 5)) & (can > 3.5); jj, ii = np.nonzero(pk); T = {}; ph = {}; rs = np.random.RandomState(3)
for j, i in zip(jj, ii):
    x, z = -626 + i + rs.rand(), -1200 + j + rs.rand(); tx, tz = int((x + 3000) // 1000), int((z + 3000) // 1000); k = f'{tx}-{5 - tz}'
    if k not in ph: ph[k] = cv2.imread(f'{OUT}/../tiles_hi/{k}.webp')
    p = ph[k][min(2047, int((z + 3000) % 1000 * 2.048)), min(2047, int((x + 3000) % 1000 * 2.048))].astype(float); ht = float(can[max(0, j - 2):j + 3, max(0, i - 2):i + 3].max()); gn = np.array([58, 74, 40]) * (0.8 + 0.4 * rs.rand()); c = 0.35 * p[::-1] + 0.65 * gn
    T.setdefault(k, []).extend([round(x, 1), round(z, 1), round(min(6.5, 1.2 + ht * 0.24), 1), *[int(v) for v in c], round(ht / 200, 4)])
json.dump(T, open(OUT + '/trees.json', 'w'), separators=(',', ':')); print(sum(len(v) for v in T.values()) // 7, 'trees')
