# Photo tiles for data/normandy. The ground is the IGN 1950-1965 aerial survey (the bocage, villages
# and roads much as the paratroopers found them, before the post-war rebuilding), coloured with the
# colours of today's BD ORTHO, softened and graded toward period colour film. Where the old survey
# has no coverage (open sea) today's photo, graded the same way, fills in.
#   python3 normandy_tiles.py base <work> <out>    2 m tiles (512 px/km), packs, overview
#   python3 normandy_tiles.py hi <work> <out>      0.5 m tiles (2048 px/km) within ~1.3 km of the route
import sys, os, glob, json, subprocess, time, numpy as np, cv2
MODE, WORK, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
E0, E1, N0, N1 = 388000, 404000, 6918000, 6934000
WMS = 'https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&STYLES=&CRS=EPSG:2154&FORMAT=image/png'
CHROMA_M = 20.0          # colour is borrowed from today's photo blurred over ~20 m

def grade_ab(lab):
    a = (lab[..., 1].astype(np.int16) - 128) * 0.74 + 128 - 1.5
    b = (lab[..., 2].astype(np.int16) - 128) * 0.74 + 128 + 3.0
    lab[..., 1] = a.clip(0, 255).astype(np.uint8); lab[..., 2] = b.clip(0, 255).astype(np.uint8)
    return lab

def colorize(h, m, lut, mpp, gain=None, dark=None):
    alpha = h[..., 3]
    hl = cv2.cvtColor(h[..., :3], cv2.COLOR_BGR2GRAY)
    lab = cv2.cvtColor(m, cv2.COLOR_BGR2LAB)
    f = 0.125
    small = cv2.resize(lab, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
    small = cv2.GaussianBlur(small, (0, 0), CHROMA_M / mpp * f)
    ch = cv2.resize(small, (m.shape[1], m.shape[0]), interpolation=cv2.INTER_LINEAR)
    L = cv2.LUT(hl, lut)
    if gain is not None:      # flat-field: the old frames' vignetting and badly exposed prints
        L = (L.astype(np.float32) * cv2.resize(gain, (m.shape[1], m.shape[0]), interpolation=cv2.INTER_LINEAR)).clip(0, 255).astype(np.uint8)
    ch[..., 0] = L
    res = cv2.cvtColor(grade_ab(ch), cv2.COLOR_LAB2BGR)
    mg = cv2.cvtColor(grade_ab(lab.copy()), cv2.COLOR_LAB2BGR)
    nodata = (alpha == 0) & (m.min(axis=2) > 245)
    if nodata.any():      # open sea beyond both surveys: a plain grey-green sea
        nd = cv2.GaussianBlur(nodata.astype(np.float32), (0, 0), max(1.0, 8.0 / mpp))[..., None]
        mg = (mg * (1 - nd) + np.array([96, 108, 92], np.float32) * nd).astype(np.uint8)
    # survey gaps: alpha 0, or the black slivers along some of its mosaic seams
    bad = (alpha == 0) | ((hl < 14) & (cv2.cvtColor(m, cv2.COLOR_BGR2GRAY) > 40))
    if dark is not None: bad |= cv2.resize(dark, (m.shape[1], m.shape[0]), interpolation=cv2.INTER_NEAREST) > 0
    bad = cv2.morphologyEx(bad.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    bad = cv2.dilate(bad, np.ones((5, 5), np.uint8))
    w = 1.0 - cv2.GaussianBlur(bad.astype(np.float32), (0, 0), max(1.0, 6.0 / mpp))
    w = np.where(bad > 0, 0.0, w)[..., None]
    return (res * w + mg * (1 - w)).astype(np.uint8)

def mosaic2m():
    Hm = np.zeros(((N1 - N0) // 2, (E1 - E0) // 2, 4), np.uint8)
    Mm = np.zeros(Hm.shape[:2] + (3,), np.uint8)
    for f in glob.glob(WORK + '/hist/h_*.png'):
        _, e, n = os.path.basename(f)[:-4].split('_'); e, n = int(e), int(n)
        r0, c0 = (N1 - (n + 2000)) // 2, (e - E0) // 2
        Hm[r0:r0 + 1000, c0:c0 + 1000] = cv2.resize(cv2.imread(f, cv2.IMREAD_UNCHANGED), (1000, 1000), interpolation=cv2.INTER_AREA)
        Mm[r0:r0 + 1000, c0:c0 + 1000] = cv2.resize(cv2.imread(f.replace('/hist/h_', '/base/b_').replace('.png', '.jpg')), (1000, 1000), interpolation=cv2.INTER_AREA)
    return Hm, Mm

def make_lut(Hm, Mm):
    valid = Hm[..., 3] > 0
    hl = cv2.cvtColor(Hm[..., :3], cv2.COLOR_BGR2GRAY)[valid]
    ml = cv2.cvtColor(Mm, cv2.COLOR_BGR2LAB)[..., 0][valid]
    qs = np.linspace(0, 100, 51)
    src = np.percentile(hl, qs); dst = np.percentile(ml, qs)
    dst = 0.5 * dst + 0.5 * np.interp(src, [src[0], src[-1]], [dst[0], dst[-1]])
    v = np.interp(np.arange(256), src, dst)
    v = np.where(v < 150, v * 0.94, 141 + (v - 150) * 0.6)        # a soft shoulder: old roofs and roads read as pale stone, not snow
    v = 255 * (v / 255) ** 1.18                                     # and deeper mid-tones: the flat old prints read washed out on screen
    return v.clip(0, 255).astype(np.uint8)

def nblur(v, w, s):
    a = cv2.GaussianBlur(v * w, (0, 0), s); b = cv2.GaussianBlur(w, (0, 0), s)
    return a / np.maximum(b, 1e-3)

def flatfield(Hm, Mm, lut):
    """8 m grids over the box: gain for the old photo's brightness, and the blocks too dark to use"""
    f = 0.25
    hl = cv2.resize(cv2.LUT(cv2.cvtColor(Hm[..., :3], cv2.COLOR_BGR2GRAY), lut), None, fx=f, fy=f, interpolation=cv2.INTER_AREA).astype(np.float32)
    ml = cv2.resize(cv2.cvtColor(Mm, cv2.COLOR_BGR2LAB)[..., 0], None, fx=f, fy=f, interpolation=cv2.INTER_AREA).astype(np.float32)
    v = (cv2.resize(Hm[..., 3], None, fx=f, fy=f, interpolation=cv2.INTER_NEAREST) > 0).astype(np.float32)
    # blocks too dark to use, judged at 4 m against today's photo over ~10 m
    f4 = 0.5
    hl4 = cv2.resize(cv2.LUT(cv2.cvtColor(Hm[..., :3], cv2.COLOR_BGR2GRAY), lut), None, fx=f4, fy=f4, interpolation=cv2.INTER_AREA).astype(np.float32)
    ml4 = cv2.resize(cv2.cvtColor(Mm, cv2.COLOR_BGR2LAB)[..., 0], None, fx=f4, fy=f4, interpolation=cv2.INTER_AREA).astype(np.float32)
    v4 = (cv2.resize(Hm[..., 3], None, fx=f4, fy=f4, interpolation=cv2.INTER_NEAREST) > 0).astype(np.float32)
    r = cv2.GaussianBlur(hl4, (0, 0), 2.5) / np.maximum(cv2.GaussianBlur(ml4, (0, 0), 2.5), 1)
    dark = ((r < 0.55) & (cv2.GaussianBlur(hl4, (0, 0), 2.5) < 60) & (v4 > 0)).astype(np.uint8)
    dark = cv2.dilate(cv2.morphologyEx(dark, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)), np.ones((5, 5), np.uint8))
    w = v * (1 - cv2.resize(dark, (v.shape[1], v.shape[0]), interpolation=cv2.INTER_AREA).astype(np.float32))
    gain = (nblur(ml, w, 19.0) / np.maximum(nblur(hl, w, 19.0), 1)).clip(0.7, 1.8).astype(np.float32)   # ~150 m
    return gain, dark

if MODE == 'base':
    Hm, Mm = mosaic2m()
    lut = make_lut(Hm, Mm); np.save(WORK + '/lut.npy', lut)
    gain, dark = flatfield(Hm, Mm, lut); np.save(WORK + '/gain8.npy', gain); np.save(WORK + '/dark4.npy', dark)
    C = colorize(Hm, Mm, lut, 2.0, gain, dark)
    cv2.imwrite(WORK + '/color2m.jpg', C, [cv2.IMWRITE_JPEG_QUALITY, 92])
    os.makedirs(OUT + '/tiles', exist_ok=True)
    keys = []
    for e in range(388, 404):
        for n in range(6918, 6934):
            r0, c0 = (6934 - n - 1) * 500, (e - 388) * 500
            t = cv2.resize(C[r0:r0 + 500, c0:c0 + 500], (512, 512), interpolation=cv2.INTER_CUBIC)
            cv2.imwrite(f'{OUT}/tiles/{e}-{n}.jpg', t, [cv2.IMWRITE_JPEG_QUALITY, 86]); keys.append(f'{e}-{n}')
    idx = {}; packs = [bytearray(), bytearray()]
    for i, k in enumerate(keys):
        b = open(f'{OUT}/tiles/{k}.jpg', 'rb').read(); p = 0 if i < len(keys) // 2 else 1
        idx[k] = [p, len(packs[p]), len(b)]; packs[p] += b
    for p in (0, 1): open(f'{OUT}/tiles_pack_{p}.jpg', 'wb').write(packs[p])
    json.dump(idx, open(f'{OUT}/tiles_bundle.json', 'w'))
    cv2.imwrite(OUT + '/overview.jpg', cv2.resize(C, (3000, 3000), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 85])
    print(len(keys), [len(p) // 1e6 for p in packs])

if MODE == 'hi':
    meta = json.load(open(OUT + '/meta.json')); R = np.array(meta['route']); OE, ON = meta['origin']
    lut = np.load(WORK + '/lut.npy'); gain8 = np.load(WORK + '/gain8.npy'); dark4 = np.load(WORK + '/dark4.npy')
    def sub8(A, e, n, cs=8):     # a grid of cs-m cells (rows from N1) cut to this tile plus its margin, edges clamped
        r0 = (N1 - (n * 1000 + 1000 + M)) / cs; c0 = (e * 1000 - M - E0) / cs; k = (1000 + 2 * M) / cs
        mx = (np.arange(int(round(k)) + 1) + c0).clip(0, A.shape[1] - 1).astype(np.float32); my = (np.arange(int(round(k)) + 1) + r0).clip(0, A.shape[0] - 1).astype(np.float32)
        X, Y = np.meshgrid(mx, my)
        return cv2.remap(A, X, Y, cv2.INTER_LINEAR if A.dtype == np.float32 else cv2.INTER_NEAREST)
    os.makedirs(OUT + '/tiles_hi', exist_ok=True); os.makedirs(WORK + '/hi', exist_ok=True)
    def dist(x, z):
        a, b = R[:-1], R[1:]; d = b - a; l2 = (d ** 2).sum(1)
        t = np.clip(((x - a[:, 0]) * d[:, 0] + (z - a[:, 1]) * d[:, 1]) / l2, 0, 1)
        return np.min(np.hypot(a[:, 0] + d[:, 0] * t - x, a[:, 1] + d[:, 1] * t - z))
    keys = []
    for e in range(388, 404):
        for n in range(6918, 6934):
            # nearest point of the tile's square to the route
            xs = np.linspace(e * 1000, e * 1000 + 1000, 6) - OE; zs = ON - np.linspace(n * 1000, n * 1000 + 1000, 6)
            if min(dist(x, z) for x in xs for z in zs) < 1300: keys.append((e, n))
    M = 64; PX = 2048
    if len(sys.argv) > 4 and sys.argv[4] == 'redo': todo_all = True
    else: todo_all = False; S = round(PX * (1000 + 2 * M) / 1000)
    todo = [k for k in keys if todo_all or not os.path.exists(f'{OUT}/tiles_hi/{k[0]}-{k[1]}.webp')]
    for e, n in todo:
        bb = f'{e * 1000 - M},{n * 1000 - M},{e * 1000 + 1000 + M},{n * 1000 + 1000 + M}'
        fh, fm = f'{WORK}/hi/h_{e}_{n}.png', f'{WORK}/hi/m_{e}_{n}.png'
        for f, L in ((fh, 'ORTHOIMAGERY.ORTHOPHOTOS.1950-1965'), (fm, 'HR.ORTHOIMAGERY.ORTHOPHOTOS')):
            for attempt in range(6):
                if os.path.exists(f) and cv2.imread(f) is not None: break
                subprocess.run(['curl', '-s', '-m', '300', '-o', f, f'{WMS}&LAYERS={L}&BBOX={bb}&WIDTH={S}&HEIGHT={S}'])
                if cv2.imread(f) is None: time.sleep(20 * (attempt + 1))     # the service sometimes refuses for a while
        h = cv2.imread(fh, cv2.IMREAD_UNCHANGED); m = cv2.imread(fm)
        if h.shape[2] == 3: h = np.dstack([h, np.full(h.shape[:2], 255, np.uint8)])
        c = colorize(h, m, lut, 1000 / PX, sub8(gain8, e, n), sub8(dark4, e, n, 4))
        p = round(PX * M / 1000)
        c = cv2.resize(c[p:p + PX, p:p + PX], (PX, PX), interpolation=cv2.INTER_AREA) if c[p:p + PX, p:p + PX].shape[0] != PX else c[p:p + PX, p:p + PX]
        cv2.imwrite(f'{OUT}/tiles_hi/{e}-{n}.webp', c, [cv2.IMWRITE_WEBP_QUALITY, 82])
        print('hi', e, n, flush=True)
    json.dump([f'{e}-{n}' for e, n in keys], open(OUT + '/tiles_hi/list.json', 'w'))
    print(len(keys), 'hi tiles')
