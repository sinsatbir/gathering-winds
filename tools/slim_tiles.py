# A lighter copy of a map's sharp photo tiles for the online artifact (which has a 256 MB limit). The originals in public/ are never touched.
# Tiles beside the flight path stay as they are; the further off, the harder they are squeezed (you see those only from a distance).
# usage: slim_tiles.py kander <out dir> <MB to save>
import sys, os, json, glob, numpy as np, cv2
M, OUT, SAVE = sys.argv[1], sys.argv[2], float(sys.argv[3]) * 1048576; D = f'public/data/{M}'; m = json.load(open(D + '/meta.json')); R = np.array(m['route'], float); org = m.get('origin', [2619500, 1159500]); os.makedirs(OUT, exist_ok=True)
def dist(k): e, n = map(int, k.split('-')); x, z = e * 1000 + 500 - org[0], org[1] - n * 1000 - 500; return float(np.hypot(R[:, 0] - x, R[:, 1] - z).min())
F = sorted(((dist(os.path.basename(p)[:-5]), p) for p in glob.glob(D + '/tiles_hi/*.webp')), reverse=True); saved = 0; n = 0; near = 1e9
for d, p in F:
    if saved >= SAVE: break
    a = cv2.imread(p); s0 = os.path.getsize(p); q = int(np.interp(d, [1200, 2200, 3600], [70, 62, 54])); o = f'{OUT}/{os.path.basename(p)}'; cv2.imwrite(o, a, [cv2.IMWRITE_WEBP_QUALITY, q]); s1 = os.path.getsize(o)
    if s1 > s0 * .93: os.remove(o); continue
    saved += s0 - s1; n += 1; near = min(near, d)
print(f'{n} tiles lighter, {saved / 1048576:.1f} MB saved, nearest to the route {near:.0f} m')
