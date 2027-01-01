# Hong Kong: the land round the 3D city (terrain.png, meta.json, tiles/, tiles_hi/, overview.jpg)
#   heights   Lands Department 5 m digital terrain model;  photo  Lands Department imagery map API (zoom 18, about 0.55 m)
# Game coordinates: x = E - 834875, z = 815600 - N (HK1980 grid), 1 unit = 1 m, y = metres above principal datum + 10
import sys, json, numpy as np, cv2
from pyproj import Transformer
RAW, PH, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
E0, N0, W, BASE, LEVEL = 831875, 818600, 6000, -10.0, 1.3
D = np.load(RAW + '/dtm.npy')          # 1240 x 1240 at 5 m from E 831775 (its first column), top row first; row r is N = top - 5 r
top, e0 = 848002.5 - 5860 * 5, 799997.5 + 6355 * 5
cell = 5; n = W // cell
gx, gz = np.meshgrid(np.arange(n), np.arange(n))
cx = ((E0 + gx * cell) - e0) / 5 - 0.5; cy = (top - (N0 - gz * cell)) / 5 - 0.5
H = cv2.remap(D, cx.astype(np.float32), cy.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
low = (H < 1.6).astype(np.uint8); num, lab, st, _ = cv2.connectedComponentsWithStats(low, connectivity=4)
sea = np.isin(lab, [i for i in range(1, num) if st[i, 4] > 4000]); print('harbour', sea.mean())
core = np.load(RAW + '/core.npy') if len(sys.argv) > 4 else None
H = np.where(sea, -6.0, np.maximum(H, 3.2)); H = np.where(sea, H, cv2.GaussianBlur(H.astype(np.float32), (0, 0), 0.6)); H = np.where(sea, -6.0, np.maximum(H, 3.0))
if core is not None: m = np.isfinite(core); H = np.where(m & ~sea, core, H)
rng = float(H.max() - BASE); v = np.round((H - BASE) / rng * 65534).astype(np.uint16)
im = np.zeros((n, n, 3), np.uint8); im[..., 2] = v >> 8; im[..., 1] = v & 255; im[..., 0] = np.where(sea, 100, 0)      # BGR for OpenCV
cv2.imwrite(OUT + '/terrain.png', im)
np.save(RAW + '/H.npy', H)
if '--land' not in sys.argv:
    M = np.zeros((12288, 12288, 3), np.uint8)
    for j in range(6):
        for i in range(6): M[j * 2048:(j + 1) * 2048, i * 2048:(i + 1) * 2048] = cv2.imread(f'{PH}/i{j}{i}.jpg')
    t = Transformer.from_crs(2326, 3857, always_xy=True); HH = 20037508.342789244; s = 2 ** 18 / (2 * HH) * 256
    def warp(e, nn, size, px):
        k = 33; g = np.linspace(0, size, k); a, b = np.meshgrid(e + g, nn - g); x, y = t.transform(a, b)
        u = ((x + HH) * s - 214181 * 256).astype(np.float32); w = ((HH - y) * s - 114401 * 256).astype(np.float32)
        q = (np.arange(px) + 0.5) / px * (k - 1); qa, qb = np.meshgrid(q.astype(np.float32), q.astype(np.float32))
        return cv2.remap(M, cv2.remap(u, qa, qb, cv2.INTER_LINEAR), cv2.remap(w, qa, qb, cv2.INTER_LINEAR), cv2.INTER_AREA if px < 1000 else cv2.INTER_CUBIC)
    # the photo was taken with a low sun: long blue shadows lie in every street. On land they are lifted and lose their blue; the harbour stays as it is
    seaU = cv2.GaussianBlur(sea.astype(np.float32), (0, 0), 0.5)
    def lift(a, tx, tz):
        m = 1 - cv2.resize(seaU[tz * 200:(tz + 1) * 200, tx * 200:(tx + 1) * 200], (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR)[..., None]; f = (a / 255.0).astype(np.float32); l = f @ np.array([0.11, 0.59, 0.30], np.float32)
        b = cv2.GaussianBlur(l, (0, 0), 3); s = np.clip((0.40 - b) / 0.30, 0, 1)[..., None]; q = f * (1 + 1.25 * s)
        # blue-green that is no leaf is shade (or sea lapping over the edge of the survey): it turns to the grey of stone
        green = np.clip((q[..., 1:2] / np.maximum(q[..., 0:1], 0.02) - 1.12) * 6, 0, 1) * np.clip((q[..., 1:2] / np.maximum(q[..., 2:3], 0.02) - 1.02) * 8, 0, 1); teal = np.clip((np.minimum(q[..., 0:1], q[..., 1:2]) / np.maximum(q[..., 2:3], 0.02) - 1.04) * 5, 0, 1) * (1 - green)
        L = (q @ np.array([0.11, 0.59, 0.30], np.float32))[..., None]; q = q + (L * np.array([0.95, 0.99, 1.04], np.float32) - q) * teal * 0.92; q = q * (1 + s * green * np.array([-0.18, -0.02, 0.12], np.float32))
        return (np.clip(f + (q - f) * m, 0, 1) * 255).astype(np.uint8)
    ov = np.zeros((2048, 2048, 3), np.uint8); full = []
    for tz in range(6):
        for tx in range(6):
            a = lift(warp(E0 + tx * 1000, N0 - tz * 1000, 1000, 2048), tx, tz); k = f'{tx}-{5 - tz}'
            cv2.imwrite(f'{OUT}/tiles_hi/{k}.webp', a, [cv2.IMWRITE_WEBP_QUALITY, 82]); cv2.imwrite(f'{OUT}/tiles/{k}.jpg', cv2.resize(a, (512, 512), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 86]); full.append(k)
            b = cv2.resize(a, (342, 342), interpolation=cv2.INTER_AREA); y0, x0 = round(tz * 2048 / 6), round(tx * 2048 / 6); b = b[:2048 - y0, :2048 - x0]; ov[y0:y0 + b.shape[0], x0:x0 + b.shape[1]] = b
    cv2.imwrite(OUT + '/overview.jpg', ov, [cv2.IMWRITE_JPEG_QUALITY, 88]); json.dump(full, open(OUT + '/tiles_hi/list.json', 'w'))
CORE = json.load(open(RAW + '/core.json'))
keys = [f'{x}-{y}' for x in range(6) for y in range(6)]; yy, xx = np.nonzero(sea)
route = [[-330, 480], [-250, 230], [-150, 40], [-60, -190], [60, -420], [10, -640], [-260, -900], [-500, -1300], [-420, -1900], [60, -2300]]
json.dump({'cols': n, 'rows': n, 'cell': cell, 'base': BASE, 'range': rng, 'water': LEVEL - BASE, 'x0': -3000, 'z0': -3000, 'tilesX': 6, 'tilesZ': 6, 'e0': 0, 'n1': 6, 'origin': [3000, 3000],
  'goalName': 'Victoria Harbour', 'title': 'Hong Kong', 'overview': 'overview.jpg', 'credit': 'Hong Kong: 3D Visualisation Map, buildings, terrain and imagery (c) The Government of the Hong Kong SAR, from the Lands Department via the CSDI Portal and DATA.GOV.HK',
  'features': {'living': False, 'boats': False, 'buildings': False, 'falls': False, 'rivers': False, 'live': False, 'trees': True, 'city': True}, 'treeBlue': 0.80, 'free': True, 'edgeFog': True, 'ceil': 694, 'core': CORE,
  'lakes': [{'name': 'Victoria Harbour', 'level': LEVEL - BASE, 'look': {'shallow': [0.030, 0.115, 0.125], 'deep': [0.022, 0.095, 0.11], 'photo': 0.0, 'foam': 0.0}, 'c': float(xx.mean()), 'r': float(yy.mean()), 'c0': int(xx.min()), 'c1': int(xx.max()), 'r0': int(yy.min()), 'r1': int(yy.max())}],
  'tiles': keys, 'route': route}, open(OUT + '/meta.json', 'w'))
print('range', rng, 'land max', H.max())
