# The old flyers' surfaces.
#   skin.jpg      1024 tile   R tone  G,B slopes: pebbled scales of mixed size, with folds
#   plume.jpg     1024 tile   R tone  G,B slopes: overlapping body feathers, tips towards +y
#   fur.jpg       1024 tile   R tone  G,B slopes: short coarse fibres combed towards +y
#   feather.jpg   512 x 1024  R tone  G slope across  B cover (split barbs): one flight feather, root at the top
#   wing.jpg      2048 x 1024 colour of the wing membrane: x shoulder to tip, y leading to trailing edge
#   wingn.jpg     2048 x 1024 R,G slopes  B how much light comes through (0 = torn away)
import sys, numpy as np, cv2
from scipy.spatial import cKDTree
OUT = sys.argv[1]; Q = [cv2.IMWRITE_JPEG_QUALITY, 90]; rng = np.random.default_rng(77)
def noise(w, h, kx, ky, s): n = np.random.default_rng(s).random((ky, kx)).astype(np.float32); return cv2.resize(np.tile(n, (3, 3)), (3 * w, 3 * h), interpolation=cv2.INTER_CUBIC)[h:2 * h, w:2 * w]
def blur(a, s, sy=None): p = np.pad(a, 128, mode='wrap'); return cv2.GaussianBlur(p, (0, 0), s, sigmaY=sy or s)[128:-128, 128:-128]
def slopes(h, k, wrap=True):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5
    if not wrap: gx[:, [0, -1]] = 0; gy[[0, -1]] = 0
    return 127.5 + 127 * np.tanh(gx / k), 127.5 + 127 * np.tanh(gy / k)
def save(n, r, g, b): cv2.imwrite(f'{OUT}/{n}.jpg', np.clip(np.dstack([b, g, r]), 0, 255).astype(np.uint8), Q)
def sst(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
N = 1024; Y, X = np.mgrid[0:N, 0:N].astype(np.float32)

# ---- scales: a crowd of points, sparser in patches, relaxed a little; each cell is a domed pebble
def cells(n, s, warp):
    r = np.random.default_rng(s); p = r.random((n, 2)) * N; d = noise(N, N, 5, 5, s + 1); keep = d[p[:, 1].astype(int) % N, p[:, 0].astype(int) % N] * .9 + .1 > r.random(n) * .8; p = p[keep]
    G = np.dstack([(X + warp[0]) % N, (Y + warp[1]) % N]).reshape(-1, 2)
    for _ in range(4): i = cKDTree(p, boxsize=N).query(G[::7], workers=-1)[1]; q = G[::7]; e = (q - p[i] + N / 2) % N - N / 2; c = np.bincount(i, minlength=len(p)).clip(1); p = (p + np.c_[np.bincount(i, e[:, 0], len(p)), np.bincount(i, e[:, 1], len(p))] / c[:, None] * .8) % N
    d, i = cKDTree(p, boxsize=N).query(G, k=2, workers=-1); size = np.sqrt(N * N / np.bincount(i[:, 0], minlength=len(p)).clip(1)); size = N / size
    e = (d[:, 1] - d[:, 0]) / size[i[:, 0]]; return e.reshape(N, N).astype(np.float32), i[:, 0].reshape(N, N), size[i[:, 0]].reshape(N, N).astype(np.float32), r.random(len(p)).astype(np.float32)
W = [(noise(N, N, 9, 9, a) - .5) * 60 for a in (1, 2)]
e, i, sz, rnd = cells(5200, 10, W); dome = np.sqrt(np.clip(e * 1.5, 0, 1)); h = dome * np.clip(sz, 6, 26) * .42
fold = np.zeros((N, N), np.float32)
for a, (kx, ky) in enumerate(((3, 15), (5, 31))): f = noise(N, N, kx, ky, 30 + a); fold += np.exp(-((f - .5) / .035) ** 2) * (1, .6)[a]
h = h * (1 - .5 * np.clip(fold, 0, 1)) - 7 * blur(fold, 2.2) + (noise(N, N, 400, 400, 40) - .5) * .9; h = blur(h, .8)
tone = 78 + 74 * dome + (rnd[i] - .5) * 44 - 46 * np.clip(fold, 0, 1) + (noise(N, N, 6, 6, 41) - .5) * 50 + (noise(N, N, 500, 500, 42) - .5) * 14
save('skin', tone, *slopes(h, 1.5))

# ---- body feathers in staggered rows, each lying over the one behind it
def plume(nx, ny):
    cw, ch = N / nx, N / ny; tone = np.zeros((N, N), np.float32); h = np.zeros((N, N), np.float32); done = np.zeros((N, N), bool); L = ch * 3.0; Wd = cw * .82; R = np.random.default_rng(5); jit = R.random((ny, nx, 5)).astype(np.float32)
    for back in range(-1, 5):                              # each lies over the one behind it, so the row nearest the head is laid first
        r0 = np.floor(Y / ch).astype(int) - (3 - back) + 1
        for dc in (0, 1, -1):
            r = r0; off = (r % 2) * .5; c = np.floor(X / cw - off).astype(int) + dc; J = jit[r % ny, c % nx]
            cx = (c + .5 + off + (J[..., 0] - .5) * .3) * cw; cy = (r + (J[..., 1] - .5) * .35) * ch; t = (Y - cy) / (L * (.9 + .2 * J[..., 2])); a = (X - cx) / Wd + (J[..., 3] - .5) * .35 * t
            w = np.where(t < .55, .55 + .45 * sst(0, .55, t), np.sqrt(np.clip(1 - ((t - .55) / .45) ** 2, 0, 1))); fr = .05 * np.sin((np.abs(a) * 26 + t * 40) * 2.2 + J[..., 4] * 20); inside = (t > 0) & (t < 1) & (np.abs(a) < w * (1 + fr)) & ~done
            q = np.abs(a) / np.maximum(w, .05); barb = np.sin((t * 30 - np.abs(a) * 11) * 6.28 * .5 + J[..., 4] * 9); shaft = np.exp(-(a / .05) ** 2)
            T = 118 + 26 * barb * (.5 + .5 * q) + 34 * shaft + (J[..., 2] - .5) * 44 - 66 * sst(.72, 1, np.maximum(q, (t - .3) / .7)) * sst(.45, .7, t) + 20 * sst(.2, .6, t); H = 11 * np.sqrt(np.clip(1 - q * q * .8, 0, 1)) + 13 * (t) + 1.3 * barb + 2.6 * shaft
            tone[inside] = T[inside]; h[inside] = H[inside]; done |= inside
    return tone, h
tone, h = plume(11, 15); edge = blur(h, 5) - h
save('plume', tone * (1 - .45 * np.clip(edge / 7, 0, 1)) + (noise(N, N, 7, 7, 50) - .5) * 40, *slopes(blur(h, .8), 2.2))

# ---- coarse fibres
def strands(w, h_, n, L, ang, seed, thick=(1, 2)):
    r = np.random.default_rng(seed); P = 256; im = np.full((h_ + 2 * P, w + 2 * P), 70, np.uint8); flow = noise(w, h_, 5, 4, seed + 1)
    for k in range(n):
        x, y = r.random() * w, r.random() * h_; l = L * r.uniform(.5, 1.3); a = ang + (flow[int(y) % h_, int(x) % w] - .5) * .9 + r.normal(0, .12); b = r.normal(0, .5); v = int(np.clip(60 + 150 * k / n * r.uniform(.6, 1.15), 0, 255)); t = np.linspace(0, 1, 7); px = x + np.cumsum(np.sin(a + b * t)) * l / 7; py = y + np.cumsum(np.cos(a + b * t)) * l / 7
        for ox in (0, -w, w):
            for oy in (0, -h_, h_):
                q = np.c_[px + ox + P, py + oy + P]
                if q[:, 0].max() < 0 or q[:, 1].max() < 0 or q[:, 0].min() > w + 2 * P or q[:, 1].min() > h_ + 2 * P: continue
                cv2.polylines(im, [np.round(q * 16).astype(np.int32)], False, v, int(r.integers(*thick, endpoint=True)), cv2.LINE_AA, 4)
    return im[P:-P, P:-P].astype(np.float32)
f = strands(N, N, 26000, 70, 0, 60); f2 = blur(f, 14)
save('fur', 62 + .62 * f + (noise(N, N, 6, 5, 61) - .5) * 56 - .25 * f2, *slopes(blur(f, .7) * .09 + f2 * .16, 1.5))

# ---- one flight feather
w, H = 512, 1024; y, x = np.mgrid[0:H, 0:w].astype(np.float32); a = (x / (w - 1)) * 2 - 1; t = y / (H - 1); aa = np.abs(a); r = np.random.default_rng(8)
ph = t * 118 - aa * 21 - 9 * aa * aa; clump = noise(w, H, 2, 90, 70); lay = t - aa * .19 - .06 * aa * aa; s1 = np.interp(lay.ravel(), np.linspace(-.3, 1, 130), np.random.default_rng(71).random(130)).reshape(H, w)
barb = .5 + .5 * np.sin(ph * 6.2832); shaft = np.exp(-(a / (.055 - .036 * t)) ** 2)
cover = np.full((H, w), 255, np.float32)
for _ in range(17):                                        # places where the vane has come unzipped
    c, side, d, wd = r.uniform(.12, .97), r.choice([-1, 1]), r.uniform(.35, .8), r.uniform(.0035, .012); g = np.abs(lay - c) < wd * sst(d, 1, aa) ; cover[g & (a * side > d)] = 0
fray = .985 - .05 * np.interp((ph * 1.0).ravel() % 400, np.arange(400), np.random.default_rng(72).random(400)).reshape(H, w); cover[aa > fray] = 0
tone = 112 + 30 * (barb - .5) + 46 * (s1 - .5) + 88 * shaft - 30 * sst(.7, 1, aa) + (noise(w, H, 60, 300, 73) - .5) * 26
hh = 2.6 * barb + 15 * shaft + 5 * s1 * aa; gx = np.gradient(hh, axis=1)
save('feather', tone, 127.5 + 127 * np.tanh(gx / 1.3), cv2.GaussianBlur(cover, (0, 0), .7))

# ---- the wing membrane
w, H = 2048, 1024; y, x = np.mgrid[0:H, 0:w].astype(np.float32); u, c = x / w, y / H; r = np.random.default_rng(12)
W1, W2 = noise(w, H, 9, 6, 80) - .5, noise(w, H, 26, 14, 81) - .5
# stiffening fibres: across the wing near the body, sweeping round to run along the finger at the tip
ang = 1.45 - 1.05 * sst(.25, 1, u) + .5 * W1; P = np.random.default_rng(82).random((H, w)).astype(np.float32); fib = P.copy(); dx, dy = np.cos(ang) , np.sin(ang); px, py = x.copy(), y.copy(); mx, my = x.copy(), y.copy()
for k in range(1, 27):                                     # smear noise along the fibres
    px += dx; py += dy; mx -= dx; my -= dy; fib += cv2.remap(P, px, py, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT) + cv2.remap(P, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
fib = (fib - fib.mean()) / fib.std(); fb = cv2.GaussianBlur(fib, (0, 0), 2.6); fb /= fb.std()
# folds hanging from elbow, wrist and flank
fold = np.zeros((H, w), np.float32)
for ou, oc, n, a0, a1, L in ((.0, .1, 9, .15, 1.45, .75), (.2, .0, 8, .75, 2.4, .8), (.41, .0, 13, .45, 2.5, 1.0), (.62, .02, 6, .4, 1.5, .5)):
    for k in range(n):
        q = a0 + (a1 - a0) * (k + r.uniform(.2, .8)) / n; X0, Y0 = (u - ou) * 2, (c - oc); al = X0 * np.cos(q) + Y0 * np.sin(q); ac = -X0 * np.sin(q) + Y0 * np.cos(q) + .05 * W1 * al + .03 * np.sin(al * 5 + k); l = L * r.uniform(.55, 1.1); fold += np.exp(-(ac / (.006 + .017 * np.clip(al, 0, 2))) ** 2) * sst(.02, .1, al) * (1 - sst(l * .5, l, al)) * r.uniform(.4, 1)
# blood vessels, branching out from the arm
ves = np.zeros((H, w), np.uint8)
def branch(X, Y, a, wd, depth):
    for _ in range(int(r.uniform(16, 34))):
        n = r.normal(0, .13); a += n + (1.35 - .8 * X / w - a) * .035; X2, Y2 = X + np.cos(a) * 15, Y + np.sin(a) * 15; cv2.line(ves, (int(X * 16), int(Y * 16)), (int(X2 * 16), int(Y2 * 16)), int(min(255, 90 + 26 * wd)), max(1, int(round(wd))), cv2.LINE_AA, 4); X, Y = X2, Y2; wd *= .972
        if Y > H * .97 or X > w or X < 0: return
        if depth and wd > 1.1 and r.random() < .11: branch(X, Y, a + r.choice([-1, 1]) * r.uniform(.35, .8), wd * .66, depth - 1)
    if depth and wd > .9:
        for s in (-1, 1): branch(X, Y, a + s * r.uniform(.2, .5), wd * .74, depth - 1)
for k in range(19): branch(w * (.02 + .93 * k / 18 + r.uniform(-.015, .015)), H * .035, r.uniform(.9, 1.7), r.uniform(3.6, 6.4), 5)
vs = cv2.GaussianBlur(ves, (0, 0), 1.6).astype(np.float32) / 255; vg = cv2.GaussianBlur(ves, (0, 0), 9).astype(np.float32) / 255
C = lambda *v: np.array(v, np.float32); L = lambda a, b, k: a + (b - a) * k[..., None]
col = L(np.broadcast_to(C(150, 98, 58), (H, w, 3)).copy(), C(92, 47, 33), sst(.15, 1, u + .3 * W1)); col = L(col, C(186, 132, 80), .5 * sst(.05, .35, W1 + .4 * W2) * (1 - sst(.5, .9, c)))
wx, wy = (x + 70 * W2 + 9 * fb * np.cos(ang)).astype(np.float32), (y + 70 * W1 + 9 * fb * np.sin(ang)).astype(np.float32); sp = cv2.remap(noise(w, H, 120, 22, 90) * .5 + noise(w, H, 46, 9, 91) * .5, wx, wy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
col = L(col, C(58, 30, 23), .5 * sst(.5, .8, sp + .2 * (c - .5) + .12 * (u - .5)) * (.8 + .2 * np.clip(fb, -1, 1)))         # smoky streaks, thicker toward the hem
bar = np.sin((u * 7.5 + .25 * c + .35 * W1) * 6.2832); col = L(col, C(44, 22, 20), .5 * sst(.35, .8, bar) * sst(.25, .8, c)); col = L(col, C(38, 19, 18), .78 * sst(.72, 1.0, c + .1 * W2) + .0 * u); col = L(col, C(66, 44, 34), .8 * (1 - sst(.0, .1, c + .03 * W2)))
col = L(col, C(104, 22, 16), .5 * np.clip(vg * 2.4, 0, 1)); col = L(col, C(58, 10, 10), .8 * np.clip(vs * 1.5, 0, 1))
sh = 1 + .11 * fib + .09 * fb - .3 * np.clip(fold, 0, 1.2) + .18 * (noise(w, H, 200, 100, 92) - .5); cover = np.full((H, w), 1, np.float32); scar = np.zeros((H, w), np.uint8)
for _ in range(26): X, Y = r.random() * w, H * r.uniform(.15, .95); a = r.uniform(0, 3.1); l = r.uniform(25, 130); p = [(X + np.cos(a + .25 * t) * l * t, Y + np.sin(a + .25 * t) * l * t) for t in np.linspace(0, 1, 6)]; cv2.polylines(scar, [np.int32(np.array(p) * 16)], False, int(r.integers(90, 230)), int(r.integers(1, 4)), cv2.LINE_AA, 4)
sc = cv2.GaussianBlur(scar, (0, 0), 1.3).astype(np.float32) / 255; col = L(col, C(205, 160, 128), .75 * sc)
for uu, d, wd in ((.17, .10, .006), (.29, .05, .004), (.36, .17, .008), (.55, .07, .005), (.63, .22, .007), (.71, .06, .010), (.84, .12, .006), (.93, .05, .006)):   # tears in the hem
    e = np.clip((c - (1 - d)) / d, 0, 1); q = np.abs(u - uu - .012 * W2 * 6 - .02 * (1 - c)); g = q < wd * e * (1 + .35 * np.sin(c * 90)); cover[g & (c > 1 - d)] = 0; col = L(col, C(30, 14, 14), .8 * np.exp(-(np.maximum(0, q - wd * e) / .004) ** 2) * (c > 1 - d))
hm = .012 * noise(w, 8, 160, 1, 95)[0][None, :]; cover[c > 1 - hm] = 0
for uu, cc, ra in ((.47, .62, 11), (.66, .45, 7), (.24, .7, 8)): q = np.hypot((x - uu * w) * .8, y - cc * H) + 5 * W2 * 8; cover[q < ra] = 0; col = L(col, C(30, 14, 14), np.exp(-(np.maximum(0, q - ra) / 6) ** 2))
col = col * sh[..., None]; cv2.imwrite(f'{OUT}/wing.jpg', np.clip(col[..., ::-1], 0, 255).astype(np.uint8), Q)
hm = -9 * cv2.GaussianBlur(fold.astype(np.float32), (0, 0), 3) + 3.4 * cv2.GaussianBlur(ves, (0, 0), 2.4).astype(np.float32) / 255 * 3 + .35 * fib + .8 * fb + 2.5 * sc; gx, gy = slopes(cv2.GaussianBlur(hm.astype(np.float32), (0, 0), .8), 1.0, False)
thru = (.86 - .35 * np.clip(vs * 1.6, 0, 1) - .2 * sst(.5, .8, sp) - .25 * sst(.8, 1, c) - .6 * (1 - sst(.02, .12, c)) + .06 * fib); thru = np.clip(thru, .3, 1) * cv2.GaussianBlur(cover, (0, 0), .8)
save('wingn', gx, gy, thru * 255)
