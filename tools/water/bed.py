# The rivers' beds. The height map knows the ground every 8 m, so a river 15 m wide came out as a tilted, lumpy strip half way up its own bank. Here the
# ground under the water (river.py) is laid level from bank to bank, keeps its fall along the valley, and lies a little below the banks; ponds are made flat.
# python3 shore.py kander; python3 river.py; python3 bed.py      (in that order: shore.py starts again from the original map)
import os, json, numpy as np, cv2
from scipy import ndimage as nd
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/data/kander/'); M = json.load(open(D + 'meta.json')); im = cv2.imread(D + 'terrain.png', cv2.IMREAD_UNCHANGED); H = (((im[..., 2].astype(np.int32) << 8) | im[..., 1]) / 65534 * M['range']).astype(np.float32); L = im[..., 0] > 0; rows, cols = H.shape
W2 = np.zeros((M['tilesZ'] * 500, M['tilesX'] * 500), np.float32)      # 2 m
for k in json.load(open(D + 'river/list.json')):
    E, N = map(int, k.split('-')); tx, tz = E - M['e0'], M['n1'] - 1 - N; W2[tz * 500:tz * 500 + 500, tx * 500:tx * 500 + 500] = cv2.resize(cv2.imread(D + f'river/{k}.webp', 0), (500, 500), interpolation=cv2.INTER_AREA) / 255
RV = cv2.imread(D + 'rivers.png'); pond = cv2.resize(((RV[..., 0] > 30) & (RV[..., 1] < 6)).astype(np.float32), (W2.shape[1], W2.shape[0]), interpolation=cv2.INTER_LINEAR) > 0.5
def cells(a, s): b = cv2.GaussianBlur(a, (0, 0), s); return b[np.minimum(np.arange(rows) * 4, b.shape[0] - 1)][:, np.minimum(np.arange(cols) * 4, b.shape[1] - 1)]
cov = cells(W2, 1.6); sd = cells(np.clip((cv2.distanceTransform((W2 < 0.5).astype(np.uint8), cv2.DIST_L2, 5) - cv2.distanceTransform((W2 >= 0.5).astype(np.uint8), cv2.DIST_L2, 5)) * 2, -60, 60).astype(np.float32), 0.8)
w = (cov > 0.3) & ~L; big = np.where(w, H, 1e6).astype(np.float32); low = nd.minimum_filter(big, size=3); low = np.where(w, np.minimum(H, low + 0.8), 0)      # (the lowest ground across the river, not the bank's)
num, den = nd.gaussian_filter(low * w, 1.5), nd.gaussian_filter(w.astype(np.float32), 1.5); lev = np.where(w, num / np.maximum(den, 1e-3), 0); lev = np.where(w, np.minimum(lev, H + 1.5), 0)
lab, n = nd.label(cv2.morphologyEx((pond & (W2 > 0.5)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))); np4 = 0
for i, sl in enumerate(nd.find_objects(lab)):
    a = lab[sl] == i + 1
    if a.sum() < 60 or a.sum() * 4 > 2.5e5: continue
    m = np.zeros_like(w); r0, c0 = sl[0].start, sl[1].start; ys, xs = np.where(a); np.logical_or.at(m, (np.minimum((ys + r0 + 2) // 4, rows - 1), np.minimum((xs + c0 + 2) // 4, cols - 1)), True); m &= w
    if m.sum() > 3: lev[m] = np.percentile(H[m], 25); np4 += 1
H2 = H.copy(); H2[w] = lev[w] - 0.55
# the banks: ground that the water's edge crosses lies just under it (so the photo's own shoreline shows, not the 8 m grid's teeth), the next cells stand clear of it
nl = nd.gaussian_filter(np.where(w, lev, 0), 1.0) / np.maximum(nd.gaussian_filter(w.astype(np.float32), 1.0), 1e-3); far = nd.gaussian_filter(w.astype(np.float32), 1.0) > 0.004
edge = ~w & ~L & far & (sd < 7.5); H2[edge] = (nl - 0.08)[edge]; near = ~w & ~L & far & ~edge & (sd < 16); H2[near] = np.maximum(H2[near], (nl + 0.4)[near])
print('river cells', int(w.sum()), 'ponds', np4, 'change (m) pct', np.percentile((H2 - H)[w], [1, 10, 50, 90, 99]).round(2), 'banks raised', int((H2[near] > H[near]).sum()))
raw = np.clip(np.round(H2 / M['range'] * 65534), 0, 65534).astype(np.int64); im[..., 2] = raw >> 8; im[..., 1] = raw & 255; cv2.imwrite(D + 'terrain.png', im, [cv2.IMWRITE_PNG_COMPRESSION, 9]); print(os.path.getsize(D + 'terrain.png'))
