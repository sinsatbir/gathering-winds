# The surface of wind-worked snow, for the Lapland map: sastrugi (ribs cut by the wind, steep on the side it blows from and drawn out behind),
# soft ripples between them, and a sheet of tracks: skis, a fox, a hare, a grouse, reindeer. Both tile. Made from noise, nothing scanned.
#   python3 tools/snow/snow_surface.py public/data/lapland/textures
# snow.webp: R, G = slope east and south (128 = level), B = height.  tracks.webp: four pictures of 40 m; R, G = slope, B = how deep.
import sys, numpy as np, cv2
OUT = sys.argv[1]; N = 1024; rs = np.random.RandomState(11)
def noise(kx, ky, sx, sy, seed):      # tiling noise with its strength round (kx, ky) cycles per tile, narrow or broad each way
    r = np.random.RandomState(seed); f = np.fft.fftfreq(N) * N; X, Y = np.meshgrid(f, f); a = np.exp(-0.5 * (((np.abs(X) - kx) / sx) ** 2 + ((np.abs(Y) - ky) / sy) ** 2)); h = np.fft.ifft2(np.fft.fft2(r.randn(N, N)) * a).real; return h / h.std()
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)
def at(h, dx, dy=0): return cv2.remap(np.tile(h.astype(np.float32), (1, 1)), (X + dx) % N, (Y + dy) % N, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
# the wind blows along +x. Ribs lie along the wind, in sheaves; every one has a blunt cut nose upwind and a tail downwind
def sheaf(k, seed, amp):
    a = noise(k * 0.28, k, k * 0.16, k * 0.34, seed); b = noise(k * 0.5, k * 1.6, k * 0.3, k * 0.6, seed + 1); m = np.clip(noise(1.5, 1.5, 2.5, 2.5, seed + 2) * 0.55 + 0.5, 0, 1); h = np.maximum(a * 0.8 + b * 0.35, -0.55) * m; h = cv2.GaussianBlur(h.astype(np.float32), (0, 0), 0.8)
    for _ in range(5): h = at(h, 9.0 * h / k * 4.0, 0)      # the crests creep upwind until their noses stand steep
    return h * amp
h = sheaf(9, 1, 1.0) + sheaf(21, 5, 0.42) + noise(2, 2, 2, 2, 9) * 0.55 + noise(60, 24, 26, 12, 10) * 0.045 + noise(120, 120, 70, 70, 12) * 0.022
h -= h.min(); h /= h.max()
def slopes(h, k): gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; return np.clip(gx, -1, 1), np.clip(gy, -1, 1)
gx, gy = slopes(h, 7.0); print('slope spread', gx.std(), gy.std())
im = np.dstack([h * 255, gy * 127 + 128, gx * 127 + 128]).clip(0, 255).astype(np.uint8); cv2.imwrite(OUT + '/snow.webp', im, [cv2.IMWRITE_WEBP_QUALITY, 88])
# ---- tracks, 40 m a picture, drawn at four times the size
Q = 512; S = 4; PM = Q / 40.0 * S; sheet = np.zeros((2 * Q, 2 * Q), np.float32)
def path(seed, n=60, bend=0.5, m=5.0):      # a wandering line through the picture that starts and ends inside it
    r = np.random.RandomState(seed); t = np.linspace(0, 1, n * 20); a = r.uniform(0, 6.28); c = np.array([20, 20]) + r.uniform(-4, 4, 2); d = np.array([np.cos(a), np.sin(a)]); p = c + (t[:, None] - 0.5) * 34 * d; o = np.array([-d[1], d[0]]); s = sum(np.sin(t * 6.28 * k + r.uniform(0, 6.28)) * bend * m / k for k in (0.6, 1.3, 2.4)); return p + s[:, None] * o * 0.45
def walk(p, step):
    seg = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; q = np.arange(0, seg[-1], step); return np.c_[np.interp(q, seg, p[:, 0]), np.interp(q, seg, p[:, 1])]
def side(p): t = np.gradient(p, axis=0); t /= np.hypot(t[:, 0], t[:, 1])[:, None] + 1e-6; return np.c_[-t[:, 1], t[:, 0]], t
for k in range(4):
    c = np.zeros((Q * S, Q * S), np.float32)
    def dot(p, r, v=1.0, e=None, ang=0): cv2.ellipse(c, (int(p[0] * PM), int(p[1] * PM)), (max(1, int(r * PM)), max(1, int((e or r) * PM))), ang, 0, 360, v, -1, cv2.LINE_AA)
    if k == 0:      # a skier: two grooves, the pole pricks beside them
        p = path(3, bend=0.8); o, _ = side(p)
        for s_ in (-0.11, 0.11): cv2.polylines(c, [np.round((p + o * s_) * PM).astype(np.int32)], False, 0.9, int(0.09 * PM), cv2.LINE_AA)
        w = walk(p, 2.3); o, _ = side(w); [dot(q + o[i] * (0.42 if i % 2 else -0.42), 0.06, 1.0) for i, q in enumerate(w)]
    elif k == 1:      # a fox, foot in foot, one straight string of prints; a hare across it, three and one
        w = walk(path(8, bend=0.7), 0.42); o, _ = side(w); [dot(q + o[i] * (0.05 if i % 2 else -0.05), 0.055) for i, q in enumerate(w)]
        w = walk(path(21, bend=0.9), 1.5); o, t = side(w); [(dot(q + o[i] * 0.09 + t[i] * 0.3, 0.09, 1, 0.05), dot(q - o[i] * 0.09 + t[i] * 0.3, 0.09, 1, 0.05), dot(q, 0.045), dot(q - t[i] * 0.28, 0.045)) for i, q in enumerate(w)]
    elif k == 2:      # reindeer: a trodden trail of three animals
        for j in range(3): p = path(33, bend=0.6); o, _ = side(p); w = walk(p + o * (j - 1) * 0.5 + np.sin(np.linspace(0, 20 + 5 * j, len(p)))[:, None] * o * 0.25, 0.62); o, _ = side(w); [dot(q + o[i] * (0.14 if i % 2 else -0.14), 0.085) for i, q in enumerate(w)]
        b = cv2.GaussianBlur(c, (0, 0), 0.35 * PM); c = np.maximum(c, np.clip(b * 1.4, 0, 0.45))
    else:      # snowshoes, and a grouse's little chain that ends where it flew
        w = walk(path(44, bend=0.5), 0.6); o, t = side(w); [dot(q + o[i] * (0.17 if i % 2 else -0.17), 0.24, 0.85, 0.10, np.degrees(np.arctan2(t[i][1], t[i][0]))) for i, q in enumerate(w)]
        p = path(57, bend=1.0)[300:800]; [dot(q, 0.035) for q in walk(p, 0.16)]
    c = cv2.resize(cv2.GaussianBlur(c, (0, 0), 1.6), (Q, Q), interpolation=cv2.INTER_AREA); yy, xx = np.mgrid[0:Q, 0:Q]; e = np.minimum(np.minimum(xx, Q - 1 - xx), np.minimum(yy, Q - 1 - yy)) / Q; c *= np.clip((e - 0.02) / 0.08, 0, 1); sheet[(k // 2) * Q:(k // 2 + 1) * Q, (k % 2) * Q:(k % 2 + 1) * Q] = c
gx, gy = slopes(-sheet, 0.9); im = np.dstack([sheet * 255, gy * 127 + 128, gx * 127 + 128]).clip(0, 255).astype(np.uint8); cv2.imwrite(OUT + '/tracks.webp', im, [cv2.IMWRITE_WEBP_QUALITY, 90])
nz = 1.0; hh = cv2.imread(OUT + '/snow.webp').astype(np.float32); sh = 150 + (hh[..., 2] - 128) * -0.9 + (hh[..., 1] - 128) * 0.35; cv2.imwrite('/tmp/snowprev.jpg', np.hstack([np.tile(sh, (1, 1)), 200 + (im[..., 2].astype(np.float32) - 128) * -1.0 - sheet * 40]).clip(0, 255).astype(np.uint8))
