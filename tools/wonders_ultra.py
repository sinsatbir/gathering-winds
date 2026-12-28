# The sharpest photos of the Canyon of Wonders (0.5 m a dot, twice as fine as tiles_hi): the kilometre squares along the route where the
# photo itself is the ground (the dry south and the pillars; elsewhere scanned turf covers it). USDA NAIP through The National Map, public domain.
# Each square takes the broad colours of the 1 m photo it replaces, so nothing jumps when it arrives.
# Usage: python3 tools/wonders_ultra.py <raw dir with photo1m.jpg> <work dir> public/data/wonders
import os, sys, json, subprocess, time, re, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
RAW, WORK, OUT = sys.argv[1:4]; os.makedirs(WORK, exist_ok=True); os.makedirs(OUT + '/tiles_ultra', exist_ok=True)
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wonders_build.py')).read()
ns = {'np': np, 'cv2': cv2}; exec(src[src.index("CELL, N = 8.0"):src.index("# ---- heights")], ns); weights, SITES = ns['weights'], ns['SITES']
GEO = {'gc': (26912, 399340, 3993622), 'bryce': (26912, 397103, 4164516), 'sequoia': (26911, 341433, 4048079)}
P, CH, S = 2048, 800, 6400
meta = json.load(open(OUT + '/meta.json')); R = np.array(meta['route']); D = np.vstack([R[i] * (1 - t) + R[i + 1] * t for i in range(len(R) - 1) for t in np.linspace(0, 1, 6, endpoint=False)])
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
keys = []
for e in range(10):
    for n in range(10):
        x0, z1 = e * 1000 - 5000, 5000 - n * 1000; dx = np.maximum(np.maximum(x0 - D[:, 0], D[:, 0] - x0 - 1000), 0); dz = np.maximum(np.maximum(z1 - 1000 - D[:, 1], D[:, 1] - z1), 0)
        gx, gz = np.meshgrid(np.linspace(x0, x0 + 1000, 9), np.linspace(z1 - 1000, z1, 9)); dry = (ss(1900, 900, gx) * ss(-700, 100, gz)).max()
        if np.hypot(dx, dz).min() < 380 and dry > 0.4: keys.append((e, n))
print(len(keys), 'squares'); u = (np.arange(P, dtype=np.float32) + 0.5) * (1000 / P); acc = {k: np.zeros((P, P, 3), np.float32) for k in keys}; tot = {k: np.zeros((P, P), np.float32) for k in keys}
def grid(k): x0, z1 = k[0] * 1000 - 5000, 5000 - k[1] * 1000; a, b = np.meshgrid(x0 + u, z1 - 1000 + u); return a.astype(np.float32), b.astype(np.float32)
W = {}
for k in keys: W[k] = {s: w for s, w in weights(*grid(k)).items() if w.max() > 1e-3}
for s, (ep, ce, cn) in GEO.items():
    use = [k for k in keys if s in W[k]]
    if not use: continue
    cx, cz = SITES[s][0]; M = {}
    for k in use:
        a, b = grid(k); a = a - cx + S / 2; b = b - cz + S / 2      # metres from the site's north-west corner, folded back at its edges
        a = S - np.abs(S - np.abs(a)); b = S - np.abs(S - np.abs(b)); M[k] = (a, b)
    need = sorted({(int(j), int(i)) for k in use for j in range(S // CH) for i in range(S // CH) if ((M[k][0] >= i * CH - 2) & (M[k][0] <= (i + 1) * CH + 2) & (M[k][1] >= j * CH - 2) & (M[k][1] <= (j + 1) * CH + 2)).any()})
    def get(c):
        j, i = c; f = f'{WORK}/{s}_{j}_{i}.jpg'; a, b = ce - S // 2 + i * CH, cn + S // 2 - (j + 1) * CH
        for t in range(8):
            if os.path.exists(f) and os.path.getsize(f) > 2000 and cv2.imread(f) is not None: return True
            subprocess.run(['curl', '-s', '-m', '240', '-o', f, f'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?bbox={a},{b},{a + CH},{b + CH}&bboxSR={ep}&imageSR={ep}&size={2 * CH},{2 * CH}&format=jpg&compressionQuality=92&f=image']); time.sleep(t)
        return False
    with ThreadPoolExecutor(4) as ex: ok = list(ex.map(get, need))
    print(s, len(use), 'squares', sum(ok), 'of', len(ok), 'pieces', flush=True); assert all(ok)
    full = np.zeros((2 * S, 2 * S, 3), np.uint8)
    for j, i in need: full[j * 2 * CH:(j + 1) * 2 * CH, i * 2 * CH:(i + 1) * 2 * CH] = cv2.imread(f'{WORK}/{s}_{j}_{i}.jpg')
    for k in use:
        ph = cv2.remap(full[:, :], M[k][0] * 2 - 0.5, M[k][1] * 2 - 0.5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE) if max(full.shape) < 32767 else None
        acc[k] += ph.astype(np.float32) * W[k][s][..., None]; tot[k] += W[k][s]
    del full
done = []; size = 0
for k in keys:
    old = cv2.resize(cv2.imread(f'{OUT}/tiles_hi/{k[0]}-{k[1]}.webp'), (P, P), interpolation=cv2.INTER_CUBIC).astype(np.float32)
    t = np.clip(tot[k], 0, 1)[..., None]; new = acc[k] + old * (1 - t); q = lambda a: cv2.resize(cv2.GaussianBlur(cv2.resize(a, (512, 512), interpolation=cv2.INTER_AREA), (0, 0), 7), (P, P), interpolation=cv2.INTER_LINEAR)
    o = np.clip(new * (q(old) + 4) / (q(new) + 4), 0, 255).astype(np.uint8); f = f'{OUT}/tiles_ultra/{k[0]}-{k[1]}.webp'; cv2.imwrite(f, o, [cv2.IMWRITE_WEBP_QUALITY, 80]); size += os.path.getsize(f); done.append(f'{k[0]}-{k[1]}')
json.dump(done, open(OUT + '/tiles_ultra/list.json', 'w')); meta['ultra'] = True; json.dump(meta, open(OUT + '/meta.json', 'w')); print(len(done), 'squares', round(size / 1e6, 1), 'MB')
