# data/crater/buildings.json from OpenStreetMap building footprints (ODbL), in the format of
# data/kander/buildings.json: [cx, cz, kind, eave, pitch, style, ang, ocx, ocz, hl, hw, r, g, b, ring]
# Crater Lake's park buildings are NPS rustic: stone footings, dark stained boards, steep roofs.
import json, sys, numpy as np, cv2
from pyproj import Transformer
from PIL import Image
SRC, OUT, TILES = sys.argv[1], sys.argv[2], sys.argv[3]
tr = Transformer.from_crs(4326, 26910, always_xy=True)
ways = json.load(open(SRC))
out = []
cache = {}
def photo(E, N):
    key = f'{int(E // 1000)}-{int(N // 1000)}'
    if key not in cache:
        try: cache[key] = np.asarray(Image.open(f'{TILES}/tiles_hi/{key}.webp').convert('RGB')); cache[key + 's'] = 2048
        except Exception:
            try: cache[key] = np.asarray(Image.open(f'{TILES}/tiles/{key}.jpg').convert('RGB')); cache[key + 's'] = 512
            except Exception: cache[key] = None
    im = cache[key]
    if im is None: return None
    s = cache[key + 's']; x = int((E % 1000) / 1000 * s); y = int((1 - (N % 1000) / 1000) * s)
    return im[min(s - 1, max(0, y)), min(s - 1, max(0, x))]
for w in ways:
    g = w['g']
    if len(g) < 4: continue
    pts = np.array([tr.transform(lon, lat) for lat, lon in g])
    if np.allclose(pts[0], pts[-1]): pts = pts[:-1]
    xy = np.c_[pts[:, 0] - 574000, 4752000 - pts[:, 1]]
    area = 0.5 * abs(np.dot(xy[:, 0], np.roll(xy[:, 1], 1)) - np.dot(xy[:, 1], np.roll(xy[:, 0], 1)))
    if area < 6: continue
    c = xy.mean(0)
    (rx, rz), (a, b), ang = cv2.minAreaRect(xy.astype(np.float32))
    ang = np.radians(ang)
    if b > a: a, b = b, a; ang += np.pi / 2
    hl, hw = a / 2, b / 2
    t = w['tags']; kind_tag = t.get('building'); name = t.get('name', '')
    lev = float(t.get('building:levels', 0) or 0)
    # kinds: 9 NPS rustic (stained boards, windows, stone footing), 8 stone, 2 sheds, 6 open roof
    if kind_tag == 'roof': kind = 6
    elif 'Lookout' in name or 'Sinnott' in name: kind = 8
    elif area < 25: kind = 2
    else: kind = 9
    eave = lev * 3.1 if lev else (2.6 if area < 40 else 3.4 if area < 250 else 6.5)
    if name == 'Crater Lake Lodge': eave = 11
    fill = area / max(1, a * b)
    style = 0 if fill > 0.85 else 1
    pitch = 40 if kind != 6 else 25
    E, N = c[0] + 574000, 4752000 - c[1]
    col = photo(E, N); col = col if col is not None else np.array([90, 85, 80])
    ring = [int(round(v * 10)) for p in (xy - c) for v in p]
    out.append([round(float(c[0]), 1), round(float(c[1]), 1), kind, round(eave, 1), pitch, style, round(float(ang), 3),
                round(float(rx - c[0]), 2), round(float(rz - c[1]), 2), round(float(hl), 2), round(float(hw), 2), int(col[0]), int(col[1]), int(col[2]), ring])
json.dump({'b': out, 'poi': []}, open(OUT, 'w'))
print(len(out), 'buildings')
