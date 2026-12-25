# spaceship plating, 2048 x 2048, tileable. Laid out like a real hull: broad calm plates in courses, a
# belt of machinery, decks of windows, hatches, stencils, then wear (bright edges, streaks, soot).
#   hull.jpg   R paint tone   G roughness   B lit windows
#   hulln.jpg  R,G slopes (0.5 = flat)      B cavity shade
import sys, random, numpy as np, cv2
random.seed(41); rng = np.random.default_rng(9); N = 2048
tone = np.full((N, N), 132, np.float32); hgt = np.full((N, N), 100, np.float32); rough = np.full((N, N), 118, np.float32); win = np.zeros((N, N), np.uint8); bare = np.zeros((N, N), np.uint8)
def rect(a, x, y, w, h, v): a[y:y + h, x:x + w] = v
def add(a, x, y, w, h, v): a[y:y + h, x:x + w] += v
def seam(x, y, w, h, d=26, t=3):                          # a gap round a plate
    for a, b, c, e in ((x, y, w, t), (x, y, t, h)): hgt[b:b + e, a:a + c] -= d
def bolts(x, y, w, h, step=22, r=2, v=9):
    pts = [(xx, yy) for xx in range(x + 11, x + w - 6, step) for yy in (y + 11, y + h - 9)] + [(xx, yy) for yy in range(y + 11 + step, y + h - 9 - step // 2, step) for xx in (x + 11, x + w - 9)]
    for p in pts: cv2.circle(hgt, p, r, float(hgt[min(N - 1, p[1]), min(N - 1, p[0])] + v), -1, cv2.LINE_AA)
def plate(x, y, w, h):
    k = random.random(); add(tone, x, y, w, h, random.gauss(0, 7) + (random.choice([-30, 16]) if random.random() < .13 else 0)); add(rough, x, y, w, h, random.gauss(0, 13)); add(hgt, x, y, w, h, random.gauss(0, 2.4)); seam(x, y, w, h)
    m = min(w, h)
    if k < .22 and m > 90: bolts(x, y, w, h)
    elif k < .34 and m > 110:                               # access hatch, rounded, with a handle
        a, b = x + int(w * .22), y + int(h * .24); c, d = int(w * .5), int(h * .5); r = 14
        M = np.zeros((h, w), np.uint8); cv2.rectangle(M, (a - x + r, b - y), (a - x + c - r, b - y + d), 255, -1); cv2.rectangle(M, (a - x, b - y + r), (a - x + c, b - y + d - r), 255, -1)
        for cx, cy in ((a - x + r, b - y + r), (a - x + c - r, b - y + r), (a - x + r, b - y + d - r), (a - x + c - r, b - y + d - r)): cv2.circle(M, (cx, cy), r, 255, -1)
        E = cv2.morphologyEx(M, cv2.MORPH_GRADIENT, np.ones((4, 4), np.uint8)); s = hgt[y:y + h, x:x + w]; s[M > 0] += 5; s[E > 0] -= 26; tone[y:y + h, x:x + w][M > 0] -= 9
        rect(hgt, a + c - 26, b + d // 2 - 9, 7, 20, 92 + 40); bolts(a, b, c, d, 34, 2, 7)
    elif k < .44 and w > 120 and h > 70:                    # louvres
        a, b, c, d = x + w // 6, y + h // 5, int(w * .66), int(h * .6); add(hgt, a - 5, b - 5, c + 10, d + 10, -10); add(tone, a, b, c, d, -34)
        for yy in range(b, b + d - 6, 11): hgt[yy:yy + 11, a:a + c] += np.linspace(16, -22, 11)[: min(11, N - yy), None]
    elif k < .52 and m > 80: g = 13; add(hgt, x + g, y + g, w - 2 * g, h - 2 * g, 11); add(tone, x + g, y + g, w - 2 * g, h - 2 * g, 6)
    elif k < .58 and m > 100: cv2.circle(hgt, (x + w // 2, y + h // 2), m // 4, float(hgt[y + h // 2, x + w // 2] - 24), 5, cv2.LINE_AA); cv2.circle(hgt, (x + w // 2, y + h // 2), m // 6, float(hgt[y + h // 2, x + w // 2] + 12), -1, cv2.LINE_AA)
def course(y, h):                                           # one course of plates, some split once or twice
    x = 0
    while x < N:
        w = min(N - x, random.choice([128, 192, 192, 256, 320, 384])); w = N - x if N - x - w < 90 else w
        q = random.random()
        if q < .3 and h > 150: a = int(h * random.choice([.33, .5, .66])); plate(x, y, w, a); plate(x, y + a, w, h - a)
        elif q < .45 and w > 250: a = int(w * random.choice([.35, .5, .65])); plate(x, y, a, h); plate(x + a, y, w - a, h)
        else: plate(x, y, w, h)
        x += w
def belt(y, h):                                             # machinery: pipes, boxes and cable runs in a recessed channel
    add(hgt, 0, y, N, h, -34); add(tone, 0, y, N, h, -46); add(rough, 0, y, N, h, 34); x = 0
    for k in range(3):
        yy = y + int(h * (.2 + .3 * k)); r = random.choice([5, 7, 9]); q = np.sqrt(np.maximum(0, 1 - (np.arange(-r, r + 1) / (r + .5)) ** 2)) * r * 2.6; hgt[yy - r:yy + r + 1, :] = np.maximum(hgt[yy - r:yy + r + 1, :], 62 + q[:, None]); tone[yy - r:yy + r + 1, :] += random.choice([-8, 26, 34])
        for xx in range(random.randint(0, 60), N - 12, random.choice([88, 124, 150])): hgt[yy - r - 3:yy + r + 4, xx:xx + 9] = 94
    while x < N - 30:
        w = random.randint(18, 110); d = random.randint(int(h * .2), int(h * .85)); b = y + random.randint(3, max(4, h - d - 3)); w = min(w, N - x - 4); v = random.uniform(78, 122); rect(hgt, x, b, w, d, v); rect(tone, x, b, w, d, random.gauss(98, 18)); seam(x, b, w, d, 16, 2)
        if w > 40 and d > 24:
            if random.random() < .5: hgt[b + 6:b + d - 6, x + 6:x + w - 6:1] += 7 * np.sign(np.sin(np.arange(x + 6, x + w - 6) * .8))
            else: rect(hgt, x + 7, b + 6, w - 14, d - 12, v + 13)
        x += w + random.choice([2, 5, 9, 22, 46])
def deck(y, h):                                             # a deck of windows, in lit and dark stretches
    add(hgt, 0, y, N, h, -7); add(tone, 0, y, N, h, -13); seam(0, y, N, 3); seam(0, y + h - 4, N, 3)
    for r in range(max(1, h // 24)):
        yy = y + 9 + r * 24; x = random.randint(0, 40)
        while x < N - 24:
            run = random.randint(5, 26); lit = random.random() < .55; lev = random.uniform(.55, 1)
            for _ in range(run):
                if x > N - 22: break
                rect(hgt, x, yy, 12, 8, 74); rect(tone, x, yy, 12, 8, 34); rect(rough, x, yy, 12, 8, 26)
                if lit and random.random() < .86: rect(win, x + 1, yy + 1, 10, 6, int(255 * lev * random.uniform(.55, 1)))
                x += 19
            x += random.randint(14, 120)
y = 0
for kind, h in (('c', 232), ('c', 150), ('d', 58), ('c', 262), ('b', 92), ('c', 196), ('c', 128), ('d', 34), ('c', 288), ('c', 170), ('b', 54), ('c', 214), ('d', 58), ('c', 112)):
    (course if kind == 'c' else belt if kind == 'b' else deck)(y, h); y += h
assert y == N, y
for x in range(0, N, 1024): hgt[:, x:x + 5] -= 20           # frames
# stencils and hazard marks
for t, x, yy, s in (('NO STEP', 1180, 505, .7), ('VENT', 760, 930, .6), ('C-21', 1500, 1290, 1.7), ('LIFT', 420, 1640, .8), ('FUEL', 1720, 1660, .9), ('04', 90, 1270, 3.2)):
    M = np.zeros((N, N), np.uint8); cv2.putText(M, t, (x, yy), cv2.FONT_HERSHEY_DUPLEX, s, 255, max(1, int(s * 2.4)), cv2.LINE_AA); tone += M * (.24 if s > 1 else -.26)
for x, yy, w in ((640, 466, 240), (1320, 1180, 190)):
    X, Y = np.meshgrid(np.arange(w), np.arange(16)); tone[yy:yy + 16, x:x + w] += np.where((X + Y) % 32 < 16, 58, -62)
# wear
def noise(kx, ky, s=3):
    n = np.random.default_rng(s).random((ky, kx)).astype(np.float32); p = np.tile(n, (3, 3)); return cv2.resize(p, (3 * N, 3 * N), interpolation=cv2.INTER_CUBIC)[N:2 * N, N:2 * N]
def blur(a, sx, sy=None): p = np.pad(a, 96, mode='wrap'); return cv2.GaussianBlur(p, (0, 0), sx, sigmaY=sy or sx)[96:-96, 96:-96]
H = blur(hgt, 1.0); cav = np.clip((blur(hgt, 9) - H) / 26, -1, 1); edge = np.clip(-cav * 1.9 - .28, 0, 1) * np.clip(noise(90, 90, 5) * 1.9 - .55, 0, 1)
grime = np.clip(noise(7, 7, 6) * .6 + noise(34, 34, 7) * .4 - .42, 0, 1) * 1.7; streak = np.clip(noise(260, 5, 8) - .55, 0, 1) * np.clip(noise(12, 9, 9) * 1.8 - .5, 0, 1)
dirt = np.clip(np.maximum(cav, 0) * 1.5, 0, 1); run = blur(dirt, 2, 34)       # soot gathers in the gaps and runs from them
T = tone * (1 - .30 * grime) * (1 - .42 * dirt) * (1 - .55 * streak) - 34 * np.clip(run - .1, 0, 1) + 74 * edge + (noise(1024, 1024, 11) - .5) * 9 + (noise(700, 24, 12) - .5) * 8 + (noise(5, 5, 13) - .5) * 24
sc = np.zeros((N, N), np.uint8)
for _ in range(420): a = rng.integers(0, N, 2); L = rng.integers(6, 60); an = rng.normal(0, .35); cv2.line(sc, tuple(int(v) for v in a), (int(a[0] + L * np.cos(an)), int(a[1] + L * np.sin(an))), int(rng.integers(40, 170)), 1, cv2.LINE_AA)
T += sc * .2; R = rough + 46 * grime + 50 * dirt - 52 * edge + (noise(300, 300, 14) - .5) * 26 + 60 * streak - .12 * sc
Hs = H + (noise(26, 26, 15) - .5) * 5 + (noise(1024, 1024, 16) - .5) * 1.0    # plates are never quite flat
gx = (np.roll(Hs, -1, 1) - np.roll(Hs, 1, 1)) * .5; gy = (np.roll(Hs, -1, 0) - np.roll(Hs, 1, 0)) * .5
sl = lambda g: 127.5 + 127 * np.tanh(g / 11)
O = lambda *c: np.clip(np.dstack(c[::-1]), 0, 255).astype(np.uint8)
q = [cv2.IMWRITE_JPEG_QUALITY, 88]
cv2.imwrite(sys.argv[1] + '/hull.jpg', O(T, R, cv2.GaussianBlur(win, (0, 0), .8).astype(np.float32)), q)
cv2.imwrite(sys.argv[1] + '/hulln.jpg', O(sl(gx), sl(gy), 255 * np.clip(1 - .85 * np.maximum(cav, 0) - .25 * np.maximum((blur(hgt, 30) - H) / 60, 0), 0, 1)), q)
