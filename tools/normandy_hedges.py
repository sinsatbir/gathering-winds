# The bocage: hedgerow lines traced from the IGN 1950-1965 aerial survey (the hedges as they were
# before post-war field consolidation) -> data/normandy/hedges.bin
# Hedges show in the old photos as dark lines 3-12 m wide: a black-top-hat filter finds dark features
# narrower than ~17 m, the result is cleaned, thinned to a skeleton and traced into polylines.
# Fields under the 1944 flood and the sea get none (ditches there look the same as hedges).
#   python3 normandy_hedges.py <work> <out>
# hedges.bin (little-endian): int32 nBlocks; per block int32 bx, bz (2 km block's north-west corner,
# game metres), nLines, nPts; then per line uint16 count; then int16 x, z pairs in 0.1 m from the corner.
import sys, os, json, struct, numpy as np, cv2
from PIL import Image
from skimage.morphology import skeletonize
WORK, OUT = sys.argv[1], sys.argv[2]
meta = json.load(open(OUT + '/meta.json'))
E0, N1, OE, ON = 388000, 6934000, meta['origin'][0], meta['origin'][1]
B, M = 2000, 60                                    # block size and margin, metres (= pixels at 1 m)
ter = np.array(Image.open(OUT + '/terrain.png'))
wet = cv2.resize((ter[..., 2] > 0).astype(np.uint8), (16000, 16000), interpolation=cv2.INTER_NEAREST)
wet = cv2.dilate(wet, np.ones((9, 9), np.uint8))

def hist_block(e, n):   # 1 m grey image of the 2 km block (e, n = south-west corner), with alpha
    f = f'{WORK}/hist/h_{e}_{n}.png'
    if not os.path.exists(f): return None, None
    h = cv2.imread(f, cv2.IMREAD_UNCHANGED)
    return cv2.resize(cv2.cvtColor(h[..., :3], cv2.COLOR_BGR2GRAY), (B, B), interpolation=cv2.INTER_AREA), cv2.resize(h[..., 3], (B, B), interpolation=cv2.INTER_NEAREST)

# whole-map 1 m mosaic (rows from N1)
L = np.zeros((16000, 16000), np.uint8); A = np.zeros_like(L)
for e in range(E0, E0 + 16000, B):
    for n in range(N1 - 16000, N1, B):
        g, a = hist_block(e, n)
        if g is None: continue
        r0, c0 = N1 - (n + B), e - E0
        L[r0:r0 + B, c0:c0 + B] = g; A[r0:r0 + B, c0:c0 + B] = a

K = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17))
N8 = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]

def trace(sk):
    """skeleton -> list of polylines (pixel coords), branches between junctions"""
    sk = sk.astype(np.uint8)
    nb = cv2.filter2D(sk, -1, np.ones((3, 3), np.float32), borderType=cv2.BORDER_CONSTANT) - sk
    junc = (sk > 0) & (nb > 2)
    path = (sk > 0) & ~junc
    n, lab = cv2.connectedComponents(path.astype(np.uint8), connectivity=8)
    ys, xs = np.nonzero(lab)
    order = np.argsort(lab[ys, xs], kind='stable'); ys, xs = ys[order], xs[order]
    labs = lab[ys, xs]; starts = np.searchsorted(labs, np.arange(1, n + 1)); ends = np.append(starts[1:], len(labs))
    lines = []
    for k in range(n - 1 if n > 0 else 0):
        s, t = starts[k], ends[k]
        if t - s < 14: continue                              # spurs and specks
        pts = set(zip(ys[s:t].tolist(), xs[s:t].tolist()))
        # an end: a pixel with one neighbour in the set (a closed loop has none: start anywhere)
        start = next((p for p in pts if sum((p[0] + dy, p[1] + dx) in pts for dy, dx in N8) == 1), next(iter(pts)))
        seq = [start]; seen = {start}; cur = start
        while True:
            nxt = None
            for dy, dx in N8:
                q = (cur[0] + dy, cur[1] + dx)
                if q in pts and q not in seen: nxt = q; break
            if nxt is None: break
            seq.append(nxt); seen.add(nxt); cur = nxt
        if len(seq) < 14: continue
        c = np.array([[p[1], p[0]] for p in seq], np.float32).reshape(-1, 1, 2)
        lines.append(cv2.approxPolyDP(c, 1.6, False).reshape(-1, 2))
    return lines

blocks = []; total = 0; npts = 0
for c0 in range(0, 16000, B):
    for r0 in range(0, 16000, B):
        ra, rb, ca, cb = max(0, r0 - M), min(16000, r0 + B + M), max(0, c0 - M), min(16000, c0 + B + M)
        g = cv2.GaussianBlur(L[ra:rb, ca:cb], (0, 0), 1.0)
        bh = cv2.morphologyEx(g, cv2.MORPH_BLACKHAT, K)
        m = ((bh > 22) & (A[ra:rb, ca:cb] > 0) & (wet[ra:rb, ca:cb] == 0)).astype(np.uint8)
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
        n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
        keep = np.zeros(n, bool); keep[1:] = (st[1:, cv2.CC_STAT_AREA] > 60) & (np.maximum(st[1:, 2], st[1:, 3]) > 25)
        sk = skeletonize(keep[lab])
        out = []
        for ln in trace(sk):
            ln = ln + [ca - c0, ra - r0]                                    # to this block's own pixel frame
            mid = ln[len(ln) // 2]
            if not (0 <= mid[0] < B and 0 <= mid[1] < B): continue          # belongs to a neighbour
            if len(ln) < 2: continue
            out.append(np.clip(np.round(ln * 10), -30000, 30000).astype(np.int16))
            total += float(np.sum(np.hypot(*np.diff(ln, axis=0).T)))
        bx, bz = E0 + c0 - OE, (ON - N1) + r0                              # game coords of the block's north-west corner
        blocks.append((bx, bz, out)); npts += sum(len(o) for o in out)
        print('block', c0 // B, r0 // B, len(out), flush=True)

with open(OUT + '/hedges.bin', 'wb') as f:
    f.write(struct.pack('<i', len(blocks)))
    for bx, bz, out in blocks:
        f.write(struct.pack('<iiii', bx, bz, len(out), sum(len(o) for o in out)))
    for bx, bz, out in blocks:
        f.write(np.array([len(o) for o in out], '<u2').tobytes())
        for o in out: f.write(o.astype('<i2').tobytes())
print('hedges km', round(total / 1000), 'points', npts, 'bytes', os.path.getsize(OUT + '/hedges.bin'))
