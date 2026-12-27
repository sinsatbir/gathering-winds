# Where the rivers' water really lies, worked out ahead of time from the half-metre aerial photo (the shader used to guess it from colour alone, pixel by pixel,
# and glacial water is as grey as its gravel: half of the Kander was missing). One small picture per kilometre: 0 = dry, 255 = water, soft at the edge.
# python3 river.py [test.jpg]   -> public/data/kander/river/<E>-<N>.webp + list.json
import sys, os, json, numpy as np, cv2
from scipy import ndimage as nd
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/data/kander/'); M = json.load(open(D + 'meta.json')); RV = cv2.imread(D + 'rivers.png'); S = 1024
LK = cv2.distanceTransform((cv2.imread(D + 'terrain.png', cv2.IMREAD_UNCHANGED)[..., 0] == 0).astype(np.uint8), cv2.DIST_L2, 5) * 8      # metres to the nearest lake (run shore.py first): its shallows are not a river
def one(tx, tz):
    E, N = M['e0'] + tx, M['n1'] - 1 - tz; r = RV[tz * 250:tz * 250 + 250, tx * 250:tx * 250 + 250]
    if (r[..., 0] > 30).sum() < 12: return None
    p = f'{D}tiles_hi/{E}-{N}.webp'; hi = os.path.exists(p); im = cv2.imread(p if hi else f'{D}tiles/{E}-{N}.jpg'); im = cv2.resize(im, (S, S), interpolation=cv2.INTER_AREA if hi else cv2.INTER_CUBIC)
    B = cv2.resize(r[..., 0], (S, S), interpolation=cv2.INTER_LINEAR).astype(np.float32); big = B > 128; near = cv2.dilate((B > 40).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    f = cv2.bilateralFilter(im, 5, 18, 3).astype(np.float32); b, g, rr = f[..., 0], f[..., 1], f[..., 2]; l = 0.3 * rr + 0.5 * g + 0.2 * b
    lo = cv2.GaussianBlur(l, (0, 0), 2.2); rough = np.sqrt(np.maximum(cv2.GaussianBlur(l * l, (0, 0), 2.2) - lo * lo, 0))
    cool = (b - rr) + 0.5 * (g - rr); veg = np.clip((g - np.maximum(rr, b) - 3) / 6, 0, 1) * (l < 170); shade = l < 46
    # cool colour is the main sign; smooth where it glides, white and cool where it tumbles; gravel is warm and rough
    sc = cool / 7.0 - np.maximum(rough - 9, 0) / 14 * (l < 165) - veg * 3 - 0.35
    sc = cv2.GaussianBlur(sc, (0, 0), 1.6); w = (sc > 0) & near & ~shade
    # it must hang together along the bed: small specks go, small islands fill
    w = cv2.morphologyEx(w.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))); w = cv2.morphologyEx(w, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    lk = cv2.resize(LK[tz * 125:tz * 125 + 126, tx * 125:tx * 125 + 126], (S, S), interpolation=cv2.INTER_LINEAR); st = cv2.resize(r[..., 1], (S, S), interpolation=cv2.INTER_NEAREST) < 6; dry = (lk < 10) | st & (lk < 150); w = np.where(dry, 0, w)
    lab, n = nd.label(w); a = nd.sum_labels(np.ones_like(lab), lab, np.arange(n + 1)); core = nd.maximum(B, lab, np.arange(n + 1)); keep = (a > 160) & (core > 60); keep[0] = False; w = keep[lab]
    # stretches in the shade of the bank or under a bridge: joined on where the river map says the river runs
    can = (B > 128) & ((l < 62) | (sc > -1.3)) & (veg < 0.8) & ~dry; g0 = w.astype(np.uint8)
    for _ in range(26): g0 = cv2.dilate(g0, np.ones((3, 3), np.uint8)) & (can | w).astype(np.uint8)
    w = cv2.morphologyEx(g0, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))) > 0; w &= near
    hl, n = nd.label(~w); a = nd.sum_labels(np.ones_like(hl), hl, np.arange(n + 1)); w |= (a < 90)[hl]
    d = cv2.GaussianBlur(w.astype(np.float32), (0, 0), 1.3); return im, B, (np.clip((d - 0.15) / 0.7, 0, 1) * 255).astype(np.uint8), E, N
if __name__ == '__main__':
    if len(sys.argv) > 1:
        rows = []
        for tx, tz in ((4, 9), (3, 18), (4, 4), (2, 15), (3, 3), (2, 11)):
            q = one(tx, tz); im, B, m = q[:3]; ys, xs = np.where(B > 128); cy, cx = int(np.median(ys)), int(np.median(xs)); y0 = int(np.clip(cy - 200, 0, S - 400)); x0 = int(np.clip(cx - 200, 0, S - 400)); a = im[y0:y0 + 400, x0:x0 + 400]; o = a.copy(); k = m[y0:y0 + 400, x0:x0 + 400] > 127; o[k] = (o[k] * 0.4 + np.array([255, 60, 0]) * 0.6).astype(np.uint8); e = B[y0:y0 + 400, x0:x0 + 400] > 128; e = e ^ (cv2.erode(e.astype(np.uint8), np.ones((3, 3))) > 0); o[e] = (0, 0, 255); rows.append(np.hstack([a, o]))
        cv2.imwrite(sys.argv[1], np.vstack([np.hstack(rows[i:i + 2]) for i in range(0, 6, 2)])); sys.exit()
    os.makedirs(D + 'river', exist_ok=True); L = []; tot = 0
    for tz in range(M['tilesZ']):
        for tx in range(M['tilesX']):
            q = one(tx, tz)
            if q is None or (q[2] > 127).sum() < 150: continue
            f = f'{D}river/{q[3]}-{q[4]}.webp'; cv2.imwrite(f, cv2.resize(q[2], (512, 512), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 60]); L.append(f'{q[3]}-{q[4]}'); tot += os.path.getsize(f)
    json.dump(L, open(D + 'river/list.json', 'w')); print(len(L), 'tiles', tot, 'bytes')
