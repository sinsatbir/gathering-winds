# Hong Kong: fronts for the buildings that have no photos of their own: pieces of real fronts of photographed ones (seen straight on, 6 cm a dot), cut to whole
# bays and storeys so that they repeat, light evened out.   hongkong_fronts.py <list.json> <out dir>    list: [picture, x0, y0, x1, y1 (metres), sort, bay or 0, storey or 0]
#   -> fronts.webp (16 pieces of 512 x 1024 side by side, 8 x 2 ... as many rows as needed), fronts.json [[metres wide, metres high, bays, storeys, sort], ...]
import sys, json, numpy as np, cv2
L = json.load(open(sys.argv[1])); OUT = sys.argv[2]; PX = 0.06; W = np.array([.11, .59, .30], np.float32)
def period(g, lo, hi, axis):      # how far apart the picture repeats itself
    d = np.abs(np.diff(g, axis=axis)).mean(1 - axis) if False else (np.diff(g, axis=axis)).astype(np.float32); d = d - d.mean(); best = (-9, 0)
    for s in range(int(lo / PX), int(hi / PX) + 1):
        a, b = (d[s:], d[:-s]) if axis == 0 else (d[:, s:], d[:, :-s])
        if min(a.shape) < 20: break
        c = float((a * b).sum() / np.sqrt((a * a).sum() * (b * b).sum() + 1e-6)); 
        if c > best[0] + 0.015: best = (c, s)
    return best[1], best[0]
tiles, meta = [], []
for f, x0, y0, x1, y1, sort, bay, fl in L:
    im = cv2.imread(f); a = im[int(y0 / PX):int(y1 / PX), int(x0 / PX):int(x1 / PX)]
    ok = np.nonzero((a.max(2) < 4).mean(0) < 0.02)[0]; a = a[:, ok[0]:ok[-1] + 1] if len(ok) > 40 else a; bay = min(bay, a.shape[1] * PX); x1 = x0 + a.shape[1] * PX      # (nothing of what lies beyond the wall)
    g = cv2.GaussianBlur(cv2.cvtColor(a, cv2.COLOR_BGR2GRAY), (0, 0), 2.5).astype(np.float32); g -= cv2.GaussianBlur(g, (0, 0), 50)
    pf, cf = (int(round(fl / PX)), 1) if fl else period(g, 2.7, 4.6, 0); pb, cb = (int(round(bay / PX)), 1) if bay else period(g, 1.3, min(14, (x1 - x0) * .55), 1)
    if pb == 0: pb = a.shape[1] // 2
    nb = max(1, int((a.shape[1] - (0 if bay else 14)) // pb)); nf = max(1, int((a.shape[0] - 14) // pf)); pb = min(pb, a.shape[1]); nb = max(1, min(nb, int(round(26 / PX / pb)))); nf = min(nf, int(round(52 / PX / pf))); w, h = nb * pb, nf * pf
    # the best place to cut: where the first and the last columns (rows) look alike
    bx = 0 if a.shape[1] - w < 11 else min(range(0, max(1, a.shape[1] - w - 10), 3), key=lambda s: np.abs(a[:, s:s + 10].astype(int) - a[:, s + w:s + w + 10]).mean()); by = 0 if a.shape[0] - h < 11 else min(range(0, max(1, a.shape[0] - h - 10), 3), key=lambda s: np.abs(a[s:s + 10].astype(int) - a[s + h:s + h + 10]).mean())
    t = a[by:by + h, bx:bx + w].astype(np.float32); e = 10
    if by + h + e <= a.shape[0]: k = np.linspace(0, 1, e)[:, None, None]; t[:e] = t[:e] * k + a[by + h:by + h + e, bx:bx + w] * (1 - k)
    if bx + w + e <= a.shape[1]: k = np.linspace(0, 1, e)[None, :, None]; t[:, :e] = t[:, :e] * k + a[by:by + h, bx + w:bx + w + e] * (1 - k)
    l = (t @ W); pad = 200; q = np.pad(l, pad, 'wrap'); wide = cv2.GaussianBlur(q, (0, 0), 90)[pad:-pad, pad:-pad]; t *= (l.mean() / np.maximum(wide, 8))[..., None] ** 0.9      # light evened out
    m = t.reshape(-1, 3).mean(0); t *= (m.mean() / m) ** 0.45; t *= np.clip(118 / max((t @ W).mean(), 1), 0.7, 2.1) ** 0.75      # no blue haze; none too dark
    t = cv2.resize(np.clip(t, 0, 255).astype(np.uint8), (512, 1024), interpolation=cv2.INTER_AREA if w > 512 else cv2.INTER_CUBIC); tiles.append(t); meta.append([round(w * PX, 2), round(h * PX, 2), nb, nf, sort]); print(f.split('/')[-1], meta[-1], 'bay', round(pb * PX, 2), round(cb, 2), 'storey', round(pf * PX, 2), round(cf, 2))
while len(tiles) % 8: tiles.append(np.zeros((1024, 512, 3), np.uint8))
A = np.vstack([np.hstack(tiles[i:i + 8]) for i in range(0, len(tiles), 8)]); cv2.imwrite(OUT + '/fronts.webp', A, [cv2.IMWRITE_WEBP_QUALITY, 82]); json.dump(meta, open(OUT + '/fronts.json', 'w')); print(A.shape)
