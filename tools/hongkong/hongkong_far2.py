# Hong Kong, after hongkong_more.py: outlines that now have a photographed building are taken out of far.bin; solid.png (what stands where, 2 m) and the trees follow the new sheets
#   hongkong_far2.py <raw> <new dir with solid2.npz> <city dir of the heart: solid.png, trees.json, names.json> <tiles_hi> <out>
import sys, json, zlib, numpy as np, cv2
RAW, NEW, OLD, TIL, OUT = sys.argv[1:6]; E0, N0, BASE = 834875, 815600, -10.0; X0, Z0 = -1130, -3000
F = json.load(open(RAW + '/fp.json')); H = np.fromfile(RAW + '/H.f32', np.float32).reshape(1200, 1200); H = np.where(H < 0, 1.3, H); gr = lambda x, z: float(H[min(1199, max(0, int((z + 3000) / 5))), min(1199, max(0, int((x + 3000) / 5)))])
S = np.load(NEW + '/solid2.npz'); BT = S['btop']; GH, GW = BT.shape; n = 3000; c = 2; CORE = json.load(open(RAW + '/core.json')); HERO = json.load(open(RAW + '/hero.json')); kinds = {'Tower': 0, 'Podium': 1, 'Open-sided Structure': 2, 'Temporary Structure': 3}; top = np.zeros((n, n), np.float32); out = []; nb = gone = 0
for f in F:
    a = f['a']; r = np.array(f['r'][0], float); x = r[:-1, 0] - E0; z = N0 - r[:-1, 1]
    if len(x) < 3: continue
    P = cv2.approxPolyDP((np.stack([x, z], 1) * 10).astype(np.int32).reshape(-1, 1, 2), 5, True).reshape(-1, 2) / 10.0
    if len(P) < 3: continue
    area = 0.5 * abs(np.dot(P[:, 0], np.roll(P[:, 1], 1)) - np.dot(P[:, 1], np.roll(P[:, 0], 1))); m = P.mean(0); g = gr(*m); lo = a['BaseHeight']; hi = a['TopHeight']; k = kinds.get(a['BuildingBlockType'], 3); lo = g if lo is None else lo; hi = lo + (4 if k > 1 else 6) if hi is None else hi
    if area < 14 or hi - lo < 2.2 or np.abs(P).max() > 3000 or any(q[0] < m[0] < q[2] and q[1] < m[1] < q[3] for q in CORE): continue
    ij = np.round(P - [X0, Z0]).astype(np.int32); a0, b0 = np.maximum(ij.min(0), 0); a1, b1 = np.minimum(ij.max(0) + 1, [GW, GH])
    if a1 > a0 and b1 > b0:
        q = np.zeros((b1 - b0, a1 - a0), np.uint8); cv2.fillPoly(q, [ij - [a0, b0]], 1); w = BT[b0:b1, a0:a1][q > 0]
        if len(w) and (w > -1e5).mean() > 0.4: gone += 1; continue
    if k == 0 and hi - g > 12: lo = min(lo, g)
    s = np.dot(P[:, 0], np.roll(P[:, 1], -1)) - np.dot(P[:, 1], np.roll(P[:, 0], -1)); P = P if s > 0 else P[::-1]
    if not any(np.hypot(m[0] - q[0], m[1] - q[1]) < q[2] for q in HERO): out += [len(P), round((lo - 1.5 - BASE) * 5), round((hi - BASE) * 5), k | ((zlib.crc32(str(a['BuildingID']).encode()) & 255) << 4), *np.round(P * 5).astype(int).ravel().tolist()]; nb += 1
    ij = np.round((P + 3000) / c).astype(np.int32); x0, y0 = np.maximum(ij.min(0) - 1, 0); x1, y1 = ij.max(0) + 2; msk = np.zeros((y1 - y0, x1 - x0), np.uint8); cv2.fillPoly(msk, [ij - [x0, y0]], 1); sub = top[y0:y1, x0:x1]; msk = msk[:sub.shape[0], :sub.shape[1]]; sub[msk > 0] = np.maximum(sub[msk > 0], hi - BASE)
np.array(out, np.int16).tofile(OUT + '/far.bin'); under = np.zeros((n, n), np.float32)
pool = lambda q, f: f(q[:GH // 2 * 2, :GW // 2 * 2].reshape(GH // 2, 2, GW // 2, 2), axis=(1, 3)); r0, c0 = (Z0 + 3000) // 2, (X0 + 3000) // 2; hh, ww = GH // 2, GW // 2; hh = min(hh, n - r0); b, it, ib = [q[:hh] for q in (pool(BT, np.max), pool(S['itop'], np.max), pool(S['ibot'], np.min))]
gy, gx = np.mgrid[0:hh, 0:ww]; gc = H[np.minimum(1199, (gy + r0) * 2 // 5), np.minimum(1199, (gx + c0) * 2 // 5)] + 10; T = top[r0:r0 + hh, c0:c0 + ww]; t = np.maximum(T, np.where(b > -1e5, b, 0)); deck = it > gc + 1.5; free = np.where(deck & (ib > gc + 5), ib - gc, 0); T[:] = np.where(deck, np.maximum(t, it), t); under[r0:r0 + hh, c0:c0 + ww] = np.where(t > gc + 3, 0, free)
o = cv2.imread(OLD + '/solid.png'); ot = (o[..., 1].astype(np.float32) + 256.0 * o[..., 2]) / 10; yy, xx = np.mgrid[0:n, 0:n] * 2 - 2999
for q in CORE: s = (xx > q[0]) & (xx < q[2]) & (yy > q[1]) & (yy < q[3]); top[s] = ot[s]; under[s] = o[..., 0][s] / 2.0
v = np.round(top * 10).astype(np.uint16); cv2.imwrite(OUT + '/solid.png', np.dstack([np.clip(under * 2, 0, 255).astype(np.uint8), (v & 255).astype(np.uint8), (v >> 8).astype(np.uint8)]), [cv2.IMWRITE_PNG_COMPRESSION, 9]); print(nb, 'outlines left,', gone, 'now photographed; tallest', float(top.max()))
g1 = np.repeat(np.repeat(H, 5, 0), 5, 1)[Z0 + 3000:Z0 + 3000 + GH, X0 + 3000:X0 + 3000 + GW] + 10; h1, w1 = g1.shape; vt = S['vtop'][:h1, :w1]; can = np.where(vt > -1e5, vt - g1, 0); bt = BT[:h1, :w1]; can[(bt > -1e5) & (bt > g1 + 3)] = 0; it = S['itop'][:h1, :w1]; can[(it > -1e5) & (vt < it + 3)] = 0; can = np.clip(can, 0, 32).astype(np.float32)
Y, X = np.mgrid[0:h1, 0:w1]; X = X + X0; Y = Y + Z0
for q in CORE: can[(X > q[0]) & (X < q[2]) & (Y > q[1]) & (Y < q[3])] = 0
rs = np.random.RandomState(1); g = cv2.GaussianBlur(can, (0, 0), 1.2) + rs.rand(h1, w1).astype(np.float32) * 1e-3; pk = (g >= cv2.dilate(g, np.ones((7, 7), np.uint8))) & (can > 3.8); jj, ii = np.nonzero(pk); TR = json.load(open(OLD + '/trees.json')); ph = {}; m = 0
for j, i in zip(jj, ii):
    x, z = X0 + i + rs.rand(), Z0 + j + rs.rand(); tx, tz = int((x + 3000) // 1000), int((z + 3000) // 1000); k = f'{tx}-{5 - tz}'
    if k not in ph: ph[k] = cv2.imread(f'{TIL}/{k}.webp')
    p = ph[k]; ht = float(can[max(0, j - 2):j + 3, max(0, i - 2):i + 3].max()); gn = np.array([58, 74, 40]) * (0.8 + 0.4 * rs.rand()); p = gn[::-1] if p is None else p[min(2047, int((z + 3000) % 1000 * 2.048)), min(2047, int((x + 3000) % 1000 * 2.048))].astype(float); q = 0.35 * p[::-1] + 0.65 * gn; m += 1
    TR.setdefault(k, []).extend([round(x, 1), round(z, 1), round(min(6.5, 1.4 + ht * 0.26), 1), *[int(e) for e in q], round(ht / 200, 4)])
json.dump(TR, open(OUT + '/trees.json', 'w'), separators=(',', ':')); print(m, 'more trees')
