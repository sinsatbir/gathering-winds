# The lakes' shores, taken from the aerial photo. The height map stores each lake as it stood on the day of the laser flight (Oeschinensee rises and falls
# by many metres in a year) and on a coarse mask, so its edge ran 10 to 40 m away from the one in the photo: strips of "blue land", trees standing in water.
# Here the photo says where the water ends, and the ground within 60 m of it is bent to agree: a shelf that shoals to the waterline, a beach that rises from it.
# python3 shore.py kander [check.jpg]   (rewrites public/data/<map>/terrain.png; _keep/ holds the original map)
import sys, json, os, shutil, numpy as np, cv2
from scipy import ndimage as nd
m = sys.argv[1]; D = os.path.join(os.path.dirname(__file__), f'../../public/data/{m}/'); HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '_keep/'); os.makedirs(HERE, exist_ok=True); KEEP = f'{HERE}terrain_{m}_before.png'
if not os.path.exists(KEEP): shutil.copy(D + 'terrain.png', KEEP)
M = json.load(open(D + 'meta.json')); im = cv2.imread(KEEP, cv2.IMREAD_UNCHANGED); st = M.get('lakeStep', 100); rgb = im[..., 2::-1].astype(np.int32)
L = np.round(rgb[..., 2] / st).astype(int); H = ((rgb[..., 0] << 8) | rgb[..., 1]) / 65534 * M['range']; H = H.astype(np.float32); rows, cols = L.shape; F = 4      # F: photo cells (2 m) to a ground cell (8 m)
def photo(tx, tz):
    for t, e in (('tiles_hi', 'webp'), ('tiles', 'jpg')):
        p = f"{D}{t}/{M['e0'] + tx}-{M['n1'] - 1 - tz}.{e}"
        if os.path.exists(p): return cv2.resize(cv2.imread(p), (500, 500), interpolation=cv2.INTER_AREA)
    return None
H_, L_ = H.copy(), L.copy(); HA, LA = H, L
for i, l in enumerate(M['lakes']):
    # only the part of the map this lake lies in (whole kilometres)
    e = 125; z0, z1 = max(0, int(l['r0'] - 14) // e), min(M['tilesZ'], int(l['r1'] + 14) // e + 1); x0, x1 = max(0, int(l['c0'] - 14) // e), min(M['tilesX'], int(l['c1'] + 14) // e + 1); win = np.s_[z0 * e:min(rows, z1 * e + 1), x0 * e:min(cols, x1 * e + 1)]
    H, L, H2, L2 = HA[win], LA[win], H_[win], L_[win]; P = np.zeros(((z1 - z0) * 500, (x1 - x0) * 500, 3), np.uint8); have = np.zeros(P.shape[:2], bool); cgz, cgx = np.mgrid[0:H.shape[0], 0:H.shape[1]]; at = lambda a: a[np.minimum(cgz * F, a.shape[0] - 1), np.minimum(cgx * F, a.shape[1] - 1)]       # (a ground cell sits on the corner of the photo cells)
    for tz in range(z0, z1):
        for tx in range(x0, x1):
            q = photo(tx, tz); y, x = (tz - z0) * 500, (tx - x0) * 500
            if q is not None: P[y:y + 500, x:x + 500] = q; have[y:y + 500, x:x + 500] = True
    Lab = cv2.cvtColor(cv2.GaussianBlur(P, (0, 0), 0.8), cv2.COLOR_BGR2LAB).astype(np.float32); rough = cv2.GaussianBlur(Lab[..., 0] ** 2, (0, 0), 2) - cv2.GaussianBlur(Lab[..., 0], (0, 0), 2) ** 2; rough = np.sqrt(np.maximum(rough, 0))
    lk = np.kron((L == i + 1).astype(np.uint8), np.ones((F, F), np.uint8))[2:, 2:]; lk = np.pad(lk, ((0, max(0, P.shape[0] - lk.shape[0])), (0, max(0, P.shape[1] - lk.shape[1]))), mode='edge')[:P.shape[0], :P.shape[1]] > 0
    di, do = cv2.distanceTransform(lk.astype(np.uint8), cv2.DIST_L2, 5) * 2, cv2.distanceTransform((~lk).astype(np.uint8), cv2.DIST_L2, 5) * 2
    core = lk & (di > 70) & have; OUT, IN, DARK = {'Oeschinensee': (130, 30, 0), 'Lake Thun': (24, 26, 0), 'Crater Lake': (40, 95, 58)}[l['name']]; up = cv2.resize(np.where(L == i + 1, 0, H - l['level']).astype(np.float32), (lk.shape[1], lk.shape[0]), interpolation=cv2.INTER_NEAREST); near = (do < OUT) & (di < IN) & have & (up < 14)      # (how far out and in the photo may move it; never up a cliff)
    # is it the colour of this water, there? the lake's own colour nearby (its deep part, spread outward), and the open water's hue
    w = core.astype(np.float32); s = 60; num = cv2.GaussianBlur(cv2.resize(Lab * w[..., None], None, fx=.125, fy=.125, interpolation=cv2.INTER_AREA), (0, 0), s / 8); den = cv2.GaussianBlur(cv2.resize(w, None, fx=.125, fy=.125, interpolation=cv2.INTER_AREA), (0, 0), s / 8)
    loc = cv2.resize(num / np.maximum(den, 1e-6)[..., None], (P.shape[1], P.shape[0])); g = np.median(Lab[core][::50], 0); loc[cv2.resize(den, (P.shape[1], P.shape[0])) < 1e-4] = g
    a, b, l0 = Lab[..., 1], Lab[..., 2], Lab[..., 0]; bl = b - 128; gr = a - 128
    # water: bluish or teal, never yellow; shallows drift from the deep colour toward the bed's but stay smooth and stay bluer than the land
    bmid = min((g[2] - 128) * 0.35, -3.0); cand = ((bl < bmid) & (gr < 4) & (rough < 9)) | ((np.abs(a - loc[..., 1]) < 5) & (np.abs(b - loc[..., 2]) < 6) & (np.abs(l0 - loc[..., 0]) < 22) & (rough < 5)) | (lk & (Lab[..., 0] < DARK))      # (deep shadow of the cliffs: there the laser is right)
    wat = (cand & near) | (lk & (di >= IN)) | (lk & ~have)
    wat = cv2.morphologyEx(wat.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); lab, n = nd.label(wat); keep = np.unique(lab[core]); wat = np.isin(lab, keep[keep > 0])
    # boats, foam and their wakes: small holes are water too; so are thin lines left by jetties
    hl, n = nd.label(~wat); sz = nd.sum_labels(np.ones_like(hl), hl, np.arange(n + 1)); small = sz < 700; small[0] = False; wat |= small[hl]; wat = cv2.morphologyEx(wat.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    wat = cv2.GaussianBlur(wat.astype(np.float32), (0, 0), 1.6) > 0.5
    sd = (cv2.distanceTransform((~wat).astype(np.uint8), cv2.DIST_L2, 5) - cv2.distanceTransform(wat.astype(np.uint8), cv2.DIST_L2, 5)) * 2; sd = cv2.GaussianBlur(sd, (0, 0), 1.2)
    if len(sys.argv) > 2: cv2.imwrite(f'{HERE}shore_{m}_{i}.jpg', np.where((np.abs(sd) < 3)[..., None], np.array([0, 0, 255], np.uint8), np.where((np.abs(do) < 2.5)[..., None], np.array([0, 255, 255], np.uint8), P)))
    S = at(sd); lev = l['level']; zone = at(((do < OUT) & (di < IN + 6) & (up < 30)).astype(np.uint8)) > 0; was = L == i + 1; other = (L > 0) & ~was
    # how steep is the shore here: the land's own rise in the first 40 m
    land = np.where(~was, np.maximum(H - lev, 0), 0); ok = (~was) & (S > 6) & (S < 48); k = nd.gaussian_filter(np.where(ok, land / np.maximum(S, 8), 0), 3) / np.maximum(nd.gaussian_filter(ok.astype(float), 3), 1e-3); k = np.clip(k, 0.10, 1.6)
    W = (zone | was) & (S < 0) & ~other; G = zone & (S >= 0) & ~other
    shelf = lev - np.minimum(-S * (0.10 + 0.55 * k) + 0.05, 40) - np.maximum(-S - 30, 0) * 0.2; t = np.clip((-S - 20) / 45, 0, 1); old = np.minimum(H, lev - 0.6)
    H2[W] = np.where(was | (H < lev), shelf * (1 - t) + np.minimum(old, shelf) * t, np.minimum(shelf, lev - 0.05))[W]
    beach = lev + 0.05 + S * np.clip(k, 0.06, 0.35) * 0.6; tt = np.clip(S / 40, 0, 1); lift = np.where(was | (H <= lev + 0.05), beach, np.minimum(H, lev + 0.05 + S * (k * 1.5 + 0.12)) * (1 - tt) + H * tt)
    H2[G] = lift[G]; L2[W] = i + 1; L2[G & was] = 0
    print(l['name'], 'land turned to water', int((W & ~was).sum() * 64), 'm2; water turned to land', int((G & was).sum() * 64), 'm2; bed under 3 m deep', int(((L2 == i + 1) & (lev - H2 < 3)).sum() * 64), 'm2')
raw = np.clip(np.round(H_ / M['range'] * 65534), 0, 65534).astype(np.int64); out = im.copy(); out[..., 2] = raw >> 8; out[..., 1] = raw & 255; out[..., 0] = np.round(L_ * st); cv2.imwrite(D + 'terrain.png', out, [cv2.IMWRITE_PNG_COMPRESSION, 9]); print(os.path.getsize(KEEP), os.path.getsize(D + 'terrain.png'))
