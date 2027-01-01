# Buses and trams of Hong Kong, made from nothing: rounded bodies, and one picture sheet (buses.webp) with their paint, panes, lamps and lettering.
# In the sheet alpha says what a dot is: 1 paint (takes the colour of the vehicle), 0.5 a fixed colour (lettering, rubber, lamps), 0 glass (the shader shows the inside).
import json, sys, numpy as np
from PIL import Image, ImageDraw, ImageFont
S = sys.argv[1] if len(sys.argv) > 1 else 'public/data/hongkong/city/street/'
PPM, SS, TW, TH = 128, 2, 2048, 4096
F = '/usr/share/fonts/'
def font(px, k='b'): return ImageFont.truetype(F + {'b': 'truetype/dejavu/DejaVuSans-Bold.ttf', 'n': 'truetype/dejavu/DejaVuSans.ttf', 'c': 'opentype/noto/NotoSansCJK-Black.ttc', 's': 'truetype/dejavu/DejaVuSerif-Bold.ttf', 'k': 'truetype/dejavu/DejaVuSansCondensed-Bold.ttf'}[k], max(6, int(px)))
sheet = Image.new('RGBA', (TW, TH), (205, 205, 205, 255)); PAINT, FIX, GLASS = 255, 128, 0

class Panel:       # a flat picture in metres: origin bottom left, as seen from outside
    def __init__(s, w, h, base=(205, 205, 205), a=PAINT):
        s.w, s.h, s.k = w, h, PPM * SS; s.c = Image.new('RGB', (round(w * s.k), round(h * s.k)), base); s.a = Image.new('L', s.c.size, a); s.d, s.e = ImageDraw.Draw(s.c), ImageDraw.Draw(s.a)
    def q(s, x, y): return x * s.k, (s.h - y) * s.k
    def box(s, x0, y0, x1, y1, col, a=FIX, r=0, w=0):
        A, B = s.q(x0, y1), s.q(x1, y0)
        if B[0] - A[0] < 1 or B[1] - A[1] < 1: return
        if w: s.d.rounded_rectangle([*A, *B], r * s.k, outline=col, width=max(1, round(w * s.k))); s.e.rounded_rectangle([*A, *B], r * s.k, outline=a, width=max(1, round(w * s.k)))
        else: s.d.rounded_rectangle([*A, *B], r * s.k, fill=col); s.e.rounded_rectangle([*A, *B], r * s.k, fill=a)
    def poly(s, P, col, a=FIX): P = [s.q(*p) for p in P]; s.d.polygon(P, fill=col); s.e.polygon(P, fill=a)
    def line(s, P, col, w, a=FIX): P = [s.q(*p) for p in P]; s.d.line(P, fill=col, width=max(1, round(w * s.k)), joint='curve'); s.e.line(P, fill=a, width=max(1, round(w * s.k)))
    def disc(s, x, y, r, col, a=FIX): A, B = s.q(x - r, y + r), s.q(x + r, y - r); s.d.ellipse([*A, *B], fill=col); s.e.ellipse([*A, *B], fill=a)
    def text(s, x, y, t, size, col, k='b', a=FIX, anchor='mm'): f = font(size * s.k, k); P = s.q(x, y); s.d.text(P, t, font=f, fill=col, anchor=anchor); s.e.text(P, t, font=f, fill=a, anchor=anchor)
    def pane(s, x0, y0, x1, y1, r=.05, hop=False, tint=(16, 22, 25)):
        s.box(x0, y0, x1, y1, tint, GLASS, r)
        if hop: y = y1 - (y1 - y0) * .30; s.line([(x0 + .04, y), (x1 - .04, y)], (52, 54, 56), .022); s.box((x0 + x1) / 2 - .05, y - .05, (x0 + x1) / 2 + .05, y - .02, (120, 122, 124))
    def done(s, x, y):
        o = Image.merge('RGBA', (*s.c.split(), s.a)); o = o.resize((round(s.w * PPM), round(s.h * PPM)), Image.LANCZOS); sheet.paste(o, (x, y)); return (x, y, o.size[0], o.size[1], s.w, s.h)

BLK, RUB, LED = (12, 13, 14), (24, 25, 26), (255, 160, 20)
def led(p, x0, y0, x1, y1, num, en, zh, both=True):
    p.box(x0, y0, x1, y1, (7, 7, 8), FIX, .03); h = y1 - y0; cy = (y0 + y1) / 2
    if not en: p.text((x0 + x1) / 2, cy, num, h * .72, LED, 'k'); return
    nw = h * 1.35; p.text(x0 + nw * .55, cy, num, h * .66, LED, 'k'); p.text((x0 + nw + x1) / 2, cy + h * .20, zh, h * .40, LED, 'c'); p.text((x0 + nw + x1) / 2, cy - h * .24, en, h * .25, LED, 'k')
def arch(p, x, R=.60):
    p.disc(x, .50, R + .045, (60, 60, 60), PAINT); p.disc(x, .50, R, (5, 5, 5)); p.box(x - R, 0, x + R, .50, (5, 5, 5))
def advert(p, x0, y0, x1, y1, art):
    k = p.k; W, H = round((x1 - x0) * k), round((y1 - y0) * k); g = np.zeros((H, W, 3)); u = np.linspace(0, 1, W)[None, :, None]; v = np.linspace(0, 1, H)[:, None, None]
    A = {'harbour': ((14, 30, 74), (240, 96, 60)), 'market': ((150, 10, 40), (250, 150, 30)), 'tea': ((12, 74, 52), (190, 214, 120)), 'sky': ((20, 90, 170), (150, 220, 240))}[art]; g[:] = np.array(A[0]) * (1 - (u * .8 + v * .2)) + np.array(A[1]) * (u * .8 + v * .2); im = Image.fromarray(g.astype(np.uint8)); d = ImageDraw.Draw(im); r = np.random.default_rng(len(art) * 7)
    if art == 'harbour':
        x = W * .42
        while x < W: b = int(r.integers(14, 40) * SS * PPM / 256); hh = H * r.uniform(.25, .8); d.rectangle([x, H - hh, x + b, H], fill=(10, 14, 34)); [d.rectangle([x + 4 + q % 3 * b / 3, H - hh + 5 + q // 3 * 10, x + 7 + q % 3 * b / 3, H - hh + 9 + q // 3 * 10], fill=(255, 214, 130)) for q in range(int(hh / 10) * 3) if r.random() < .5]; x += b + 2
    if art == 'market':
        for q in range(9): x = W * (.5 + q * .058); y = H * (.35 + .2 * np.sin(q)); d.line([x, 0, x, y], fill=(60, 10, 10), width=3); d.ellipse([x - H * .16, y, x + H * .16, y + H * .38], fill=(255, 190, 60), outline=(180, 30, 10), width=4)
    if art == 'tea': [d.ellipse([W * .55 + q * H * .5, H * .2 + (q % 2) * H * .2, W * .55 + q * H * .5 + H * .7, H * .2 + (q % 2) * H * .2 + H * .3], fill=(60, 150 + q * 8, 70)) for q in range(7)]
    if art == 'sky': d.ellipse([W * .82 - H * .3, H * .15, W * .82 + H * .3, H * .75], fill=(255, 240, 170)); d.polygon([(W * .5, H), (W * .66, H * .3), (W * .8, H)], fill=(20, 80, 90)); d.polygon([(W * .62, H), (W * .84, H * .45), (W, H)], fill=(14, 60, 74))
    t = {'harbour': ('HARBOUR NIGHTS', '夜色維港'), 'market': ('LANTERN MARKET', '花燈夜市'), 'tea': ('JADE LEAF TEA', '翠葉香茶'), 'sky': ('PEAK TRAIL', '山頂漫步')}[art]
    z = min(1, W / H / 3.3); d.text((W * .04, H * .36), t[1], font=font(H * .42 * z, 'c'), fill=(255, 250, 240), anchor='lm'); d.text((W * .04, H * .74), t[0], font=font(H * .22 * z, 'b'), fill=(255, 240, 210), anchor='lm')
    X, Y = p.q(x0, y1); p.c.paste(im, (int(X), int(Y))); p.e.rectangle([X, Y, X + W, Y + H], fill=FIX); p.box(x0, y0, x1, y1, (170, 170, 170), FIX, .02, .015)
def seams(p, xs, y0, y1):
    for x in xs: p.line([(x, y0), (x, y1)], (120, 120, 120), .010, PAINT)
def door(p, x0, x1, y0=.32, y1=2.12):
    p.box(x0 - .04, y0 - .05, x1 + .04, y1 + .05, BLK, FIX, .05); m = (x0 + x1) / 2
    for a, b in ((x0, m - .012), (m + .012, x1)): p.pane(a + .035, y0 + .08, b - .035, y1 - .05, .04); p.line([(b - .09 if a == x0 else a + .09, .95), (b - .09 if a == x0 else a + .09, 1.7)], (225, 180, 30), .028)

# the side of a vehicle. front: which end of the picture is the front (near side of a left-driving town: the doors)
def side(L, H, near, k):
    p = Panel(L, H); X = (lambda z: L / 2 + z) if not near else (lambda z: L / 2 - z); R = lambda a, y0, b, y1, *r, **q: p.box(min(X(a), X(b)), y0, max(X(a), X(b)), y1, *r, **q); f = L / 2
    if k == 'bus':
        # second colour: a sweep rising to the back
        P = [(X(-f), .25), (X(1.2), .25)] + [(X(1.2 - 7.2 * t), .25 + (H - .25) * t ** 1.7) for t in np.linspace(0, 1, 24)]; p.poly(P, (236, 234, 226)); P2 = [(X(1.55 - 7.2 * t), .25 + (H - .25) * t ** 1.7) for t in np.linspace(0, 1, 24)]; p.line(P2, (240, 176, 30), .10)
        R(-f, 0, f, .30, RUB); R(-f, .30, f, .325, (90, 90, 90)); seams(p, [X(z) for z in (-4.6, -1.2, 1.3, 2.4)], .32, 1.05)
        R(-5.62, 1.12, 5.93, 2.12, BLK, r=.10); R(-5.86, 2.80, 6.0, 3.72, BLK, r=.12)
        z = [-5.5, -4.12, -2.74, -1.36] if near else [-5.5, -4.1, -2.7, -1.3, .1, 1.5, 2.9]
        for a in z: q = (X(a), X(a + 1.30)); p.pane(min(q), 1.18, max(q), 2.06, .06, True)
        if near: q = (X(1.42), X(2.62)); p.pane(min(q), 1.18, max(q), 2.06, .06, True); q = (X(2.70), X(4.30)); p.pane(min(q), 1.18, max(q), 2.06, .06)
        else: q = (X(4.35), X(5.72)); p.pane(min(q), .98, max(q), 2.06, .08); R(4.28, .92, 5.80, 2.12, BLK, r=.08, w=.04)
        for i in range(8): a = -5.72 + i * 1.46; q = (X(a), X(a + 1.39)); p.pane(min(q), 2.87, max(q), 3.65, .06, i % 2 == 0)
        if near: door(p, *sorted((X(4.52), X(5.72)))); door(p, *sorted((X(-.02), X(1.28))))
        advert(p, *(lambda a, b: (a, 2.17, b, 2.76))(*sorted((X(-4.4), X(3.9)))), 'harbour' if near else 'market')
        for q in (3.40, -2.55, -3.85): arch(p, X(q))
        # the engine: louvres, flaps; a filler cap; lamps along the skirt
        R(-5.9, .45, -4.7, 1.02, (70, 72, 74), r=.03); [R(-5.86, .50 + i * .062, -4.74, .53 + i * .062, (18, 19, 20)) for i in range(8)]; R(-1.0, .5, -.6, .85, (150, 150, 150), PAINT, .03, .012)
        [R(q, .44, q + .10, .49, (230, 120, 20)) for q in (-4.4, -1.6, .6, 2.3, 4.2)]; p.text(X(-1.55), .80, 'HB 1204', .10, (60, 60, 60), 'n'); p.text(X(2.05 if near else 1.75), .84, 'HARBOUR BUS', .165, (250, 248, 240)); p.text(X(2.05 if near else 1.75), .60, '維港巴士', .17, (250, 248, 240), 'c')
        led(p, *(lambda a, b: (a, 2.18, b, 2.42))(*sorted((X(4.45), X(5.75)))), '15C', 'CENTRAL PIERS', '中環碼頭')
        R(-f, 4.02, f, 4.05, (150, 150, 150), PAINT)
    if k == 'coach':
        p.poly([(X(-f), .3), (X(3.4), .3), (X(1.4), 1.05), (X(-1.0), 1.32), (X(-f), 1.38)], (238, 238, 234)); p.poly([(X(-f), 1.38), (X(-1.0), 1.32), (X(1.4), 1.05), (X(3.4), .3), (X(3.75), .3), (X(1.6), 1.14), (X(-1.0), 1.42), (X(-f), 1.50)], (236, 160, 24))
        R(-f, 0, f, .30, RUB); R(-5.8, 1.62, 5.9, 2.78, BLK, r=.14)
        for i in range(7): a = -5.68 + i * 1.46; q = (X(a), X(a + 1.40)); p.pane(min(q), 1.70, max(q), 2.70, .08)
        if near: door(p, *sorted((X(4.72), X(5.62))), .34, 2.62)
        else: q = (X(4.62), X(5.74)); p.pane(min(q), 1.30, max(q), 2.70, .08)
        for a, b in ((-1.9, -.4), (-.35, 1.15), (1.2, 2.55)): R(a, .42, b, 1.10, (150, 150, 150), PAINT, .04, .014); R((a + b) / 2 - .08, .98, (a + b) / 2 + .08, 1.02, (50, 50, 50))
        for q in (3.45, -3.0): arch(p, X(q), .56)
        R(-5.75, .5, -4.2, 1.1, (80, 82, 84), r=.03); [R(-5.7, .55 + i * .065, -4.25, .58 + i * .065, (20, 21, 22)) for i in range(8)]; p.text(X(-1.7), 1.24, 'PEARL DELTA TOURS', .15, (30, 60, 110)); p.text(X(-3.2 if near else -3.4), 1.24, '珠灣旅遊', .16, (30, 60, 110), 'c'); [R(q, .40, q + .1, .44, (230, 120, 20)) for q in (-3.9, -2.2, .3, 2.6, 4.3)]
    if k == 'mini':
        R(-f, 0, f, .24, RUB); R(-f, .24, f, 1.02, (240, 234, 206)); R(-f, 2.18, f, H, (205, 205, 205), PAINT); R(-3.36, 1.06, 3.1, 1.98, BLK, r=.08)
        for i in range(5): a = -3.28 + i * 1.02; (near and i == 4) or (lambda q: p.pane(min(q), 1.13, max(q), 1.92, .06, i % 2 == 0))((X(a), X(a + .97)))
        if near: door(p, *sorted((X(.86), X(1.72))), .30, 1.98)
        q = (X(1.90), X(3.0)); p.pane(min(q), 1.06, max(q), 1.92, .10); R(1.84, .34, 3.02, 1.99, (110, 106, 90), r=.06, w=.012); R(1.92, .98, 2.08, 1.02, BLK)
        for q in (2.42, -1.95): arch(p, X(q), .44)
        p.text(X(-.55), .70, 'PUBLIC LIGHT BUS', .16, (150, 20, 20)); p.text(X(-.55), .44, '16 SEATS', .11, (150, 20, 20)); p.text(X(-2.75), .72, '公共小巴', .17, (150, 20, 20), 'c'); seams(p, [X(z) for z in (-1.2, .5)], .25, 1.0)
    if k == 'tram':
        R(-f, 0, f, .42, (30, 30, 31)); R(-f, 2.06, f, 2.66, (236, 230, 208)); R(-f, .42, f, .47, (236, 230, 208)); R(-f, 2.02, f, 2.05, (190, 150, 60)); R(-f, 2.67, f, 2.70, (190, 150, 60))
        n = 8; st = (L - .5) / n
        for i in range(n):
            a = -f + .25 + i * st
            for y0, y1 in ((1.15, 1.96), (2.92, 3.78)):
                if near and y0 < 2 and i in (0, n - 1): continue
                R(a + .03, y0 - .05, a + st - .03, y1 + .05, (120, 84, 44), r=.04); q = (X(a + .07), X(a + st - .07)); p.pane(min(q), y0, max(q), y1, .03); y = y0 + (y1 - y0) * .5; R(a + .07, y - .015, a + st - .07, y + .015, (120, 84, 44))
        if near:
            for i in (0, n - 1): a = -f + .25 + i * st; R(a + .02, .42, a + st - .02, 2.0, (40, 26, 16)); q = (X(a + .06), X(a + st - .06)); p.pane(min(q), .50, max(q), 1.95, .03); R(a + st / 2 - .02, .5, a + st / 2 + .02, 1.95, (190, 150, 60))
        advert(p, *(lambda a, b: (a, 2.10, b, 2.62))(*sorted((X(-2.9), X(2.9)))), 'tea' if near else 'sky'); p.text(X(-3.6), 2.36, 'HARBOUR TRAMWAYS', .10, (30, 70, 40)); p.text(X(3.7), 2.36, 'No. 88', .16, (30, 70, 40), 's'); p.text(X(0), .82, '88', .34, (236, 214, 140), 's'); seams(p, [X(z) for z in (-2.2, 2.2)], .5, 1.05)
        R(-1.9, .02, 1.9, .30, (14, 14, 14)); [p.disc(X(z), .34, .33, (44, 42, 40)) for z in (-1.35, 1.35)]; [p.disc(X(z), .34, .12, (90, 86, 80)) for z in (-1.35, 1.35)]
    return p

def end(W, H, front, k):
    p = Panel(W, H); c = W / 2; h = W / 2
    if k == 'bus' and front:
        p.box(0, 0, W, .30, RUB); p.box(.0, .30, W, .34, (90, 90, 90)); p.box(.10, 1.02, W - .10, 2.36, BLK, FIX, .16); p.pane(.17, 1.09, W - .17, 2.30, .14); p.box(.18, 2.40, W - .18, 2.84, (7, 7, 8), FIX, .05); led(p, .24, 2.44, W - .24, 2.80, '15C', 'CENTRAL PIERS', '中環碼頭'); p.box(.06, 2.90, W - .06, 3.86, BLK, FIX, .20); p.pane(.13, 2.96, c - .015, 3.80, .16); p.pane(c + .015, 2.96, W - .13, 3.80, .16)
        p.poly([(0, .34), (0, 1.0), (.62, .92), (.80, .62), (1.0, .50), (W - 1.0, .50), (W - .80, .62), (W - .62, .92), (W, 1.0), (W, .34)], (236, 234, 226)); p.box(.86, .66, W - .86, .92, (30, 31, 32), FIX, .04); [p.box(.90, .69 + i * .055, W - .90, .705 + i * .055, (90, 92, 94)) for i in range(4)]; p.text(c, .80, 'HB', .15, (235, 235, 235)); p.box(c - .27, .40, c + .27, .52, (245, 245, 240), FIX, .01); p.text(c, .46, 'HB 1204', .095, (15, 15, 15), 'k')
        for s in (0, 1): x = lambda a: a if not s else W - a; p.box(min(x(.09), x(.60)), .52, max(x(.09), x(.60)), .80, (18, 19, 20), FIX, .09); p.disc(x(.24), .66, .095, (225, 228, 230)); p.disc(x(.45), .66, .080, (225, 228, 230)); p.box(min(x(.12), x(.56)), .82, max(x(.12), x(.56)), .86, (240, 140, 30), FIX, .01); p.disc(x(.30), .22, .05, (210, 210, 200))
    if k == 'bus' and not front:
        p.box(0, 0, W, .30, RUB); p.box(.14, .42, W - .14, 1.62, (52, 54, 56), PAINT, .05); [p.box(.22, .50 + i * .055, W - .22, .525 + i * .055, (14, 15, 16)) for i in range(11)]; p.box(.14, .42, W - .14, 1.62, (90, 92, 94), FIX, .05, .014); p.text(c, 1.34, '15C  維港巴士', .16, (240, 238, 230), 'c'); advert(p, .16, 1.72, W - .16, 2.72, 'market'); p.box(.18, 2.84, W - .18, 3.72, BLK, FIX, .14); p.pane(.25, 2.91, W - .25, 3.40, .10); led(p, c - .45, 3.44, c + .45, 3.70, '15C', '', '')
        for s in (0, 1): x = W - .11 if s else .11; p.box(x - .07, .62, x + .07, 1.58, (20, 20, 21), FIX, .05); [p.disc(x, yy, .055, col) for yy, col in ((1.48, (205, 20, 16)), (1.33, (205, 20, 16)), (1.18, (240, 140, 24)), (1.03, (235, 235, 230)), (.88, (205, 20, 16)), (.73, (150, 16, 14)))]
        p.box(c - .27, .33, c + .27, .45, (250, 205, 30), FIX, .01); p.text(c, .39, 'HB 1204', .095, (15, 15, 15), 'k')
    if k == 'coach' and front:
        p.box(0, 0, W, .30, RUB); p.box(.06, 1.02, W - .06, 2.72, BLK, FIX, .22); p.pane(.13, 1.10, W - .13, 2.36, .18); led(p, .55, 2.42, W - .55, 2.66, '', 'PEARL DELTA TOURS', '珠灣旅遊'); p.box(0, .30, W, .98, (238, 238, 234)); p.box(.80, .60, W - .80, .90, (26, 27, 28), FIX, .05); [p.box(.84, .64 + i * .06, W - .84, .655 + i * .06, (130, 132, 134)) for i in range(4)]; p.box(c - .27, .40, c + .27, .52, (245, 245, 240)); p.text(c, .46, 'PD 268', .095, (15, 15, 15), 'k')
        for s in (0, 1): x = lambda a: a if not s else W - a; p.poly([(x(.06), .92), (x(.70), .80), (x(.66), .58), (x(.10), .56)], (18, 19, 20)); p.disc(x(.24), .73, .09, (225, 228, 230)); p.disc(x(.46), .71, .075, (225, 228, 230)); p.disc(x(.28), .20, .05, (210, 210, 200))
    if k == 'coach' and not front:
        p.box(0, 0, W, .30, RUB); p.box(0, .30, W, 1.40, (238, 238, 234)); p.box(.25, 1.70, W - .25, 2.55, BLK, FIX, .14); p.pane(.32, 1.77, W - .32, 2.48, .10); p.box(.40, .55, W - .40, 1.30, (60, 62, 64), FIX, .04); [p.box(.46, .60 + i * .062, W - .46, .63 + i * .062, (16, 17, 18)) for i in range(11)]; p.text(c, 1.50, 'PEARL DELTA TOURS', .15, (30, 60, 110)); p.box(c - .27, .36, c + .27, .48, (250, 205, 30)); p.text(c, .42, 'PD 268', .095, (15, 15, 15), 'k')
        for s in (0, 1): x = W - .17 if s else .17; p.box(x - .08, .55, x + .08, 1.35, (24, 20, 20), FIX, .05); p.box(x - .06, 1.0, x + .06, 1.31, (205, 20, 16), FIX, .03); p.box(x - .06, .80, x + .06, .97, (240, 140, 24), FIX, .03); p.box(x - .06, .60, x + .06, .77, (235, 235, 230), FIX, .03)
    if k == 'mini' and front:
        p.box(0, 0, W, .30, RUB); p.box(0, .30, W, 1.02, (240, 234, 206)); p.box(.06, 1.02, W - .06, 2.02, BLK, FIX, .16); p.pane(.12, 1.08, W - .12, 1.96, .13); led(p, .30, 2.12, W - .30, 2.42, '16M', 'QUARRY LANE', '石礦里'); p.box(.55, .56, W - .55, .86, (22, 23, 24), FIX, .06); [p.box(.58, .60 + i * .06, W - .58, .62 + i * .06, (150, 152, 154)) for i in range(4)]; p.box(c - .26, .34, c + .26, .46, (245, 245, 240)); p.text(c, .40, 'LB 6816', .095, (15, 15, 15), 'k')
        for s in (0, 1): x = lambda a: a if not s else W - a; p.box(min(x(.10), x(.48)), .56, max(x(.10), x(.48)), .84, (18, 19, 20), FIX, .06); p.disc(x(.27), .70, .10, (225, 228, 230)); p.box(min(x(.04), x(.09)), .58, max(x(.04), x(.09)), .82, (240, 140, 30))
    if k == 'mini' and not front:
        p.box(0, 0, W, .30, RUB); p.box(0, .30, W, 1.02, (240, 234, 206)); p.box(.18, 1.12, W - .18, 1.92, BLK, FIX, .10); p.pane(.24, 1.18, W - .24, 1.86, .08); led(p, c - .3, 2.10, c + .3, 2.30, '16M', '', ''); p.box(c - .26, .56, c + .26, .68, (250, 205, 30)); p.text(c, .62, 'LB 6816', .095, (15, 15, 15), 'k'); p.text(c, .84, 'PUBLIC LIGHT BUS  公共小巴', .10, (150, 20, 20), 'c')
        for s in (0, 1): x = W - .14 if s else .14; p.box(x - .07, .50, x + .07, .98, (24, 20, 20), FIX, .04); p.box(x - .05, .80, x + .05, .95, (205, 20, 16)); p.box(x - .05, .67, x + .05, .78, (240, 140, 24)); p.box(x - .05, .54, x + .05, .65, (235, 235, 230))
    if k == 'tram':
        p.box(0, 0, W, .42, (30, 30, 31)); p.box(0, 2.06, W, 2.66, (236, 230, 208)); p.box(0, 2.02, W, 2.05, (190, 150, 60)); p.box(0, 2.67, W, 2.70, (190, 150, 60))
        for y0, y1 in ((1.15, 1.98), (2.92, 3.80)):
            for a, b in ((.16, .68), (.72, W - .72), (W - .68, W - .16)): p.box(a, y0 - .05, b, y1 + .05, (120, 84, 44), FIX, .04); p.pane(a + .045, y0, b - .045, y1, .03)
        p.box(.34, 2.14, W - .34, 2.60, (8, 8, 9), FIX, .03); p.text(c, 2.47, '筲箕灣' if front else '堅尼地城', .19, (250, 240, 200), 'c'); p.text(c, 2.25, 'EAST SHORE' if front else 'WEST TOWN', .12, (250, 240, 200)); p.text(c, .92, '88', .24, (236, 214, 140), 's'); p.disc(c, .64, .13, (30, 30, 30)); p.disc(c, .64, .10, (225, 228, 230)); p.box(.05, .30, W - .05, .40, (90, 86, 80))
        for s in (0, 1): x = W - .28 if s else .28; p.disc(x, .64, .06, (205, 20, 16) if not front else (240, 140, 24))
    return p

SPEC = {   # length, width, height; lean of the front at each height; wheels
    'bus': (12.0, 2.5, 4.4, [(0, 0), (.34, 0), (1.0, .02), (1.7, .10), (2.36, .16), (2.6, .13), (2.9, .15), (3.4, .22), (3.9, .34), (4.4, .50)], [(3.40, .50, 1), (-2.55, .50, 1), (-3.85, .50, 1)]),
    'coach': (11.8, 2.5, 3.3, [(0, .05), (.34, .0), (.98, .03), (1.6, .18), (2.3, .40), (2.72, .56), (3.3, .72)], [(3.45, .50, 1), (-3.0, .50, 1)]),
    'mini': (6.9, 2.04, 2.62, [(0, .04), (.34, 0), (.90, .06), (1.10, .16), (1.6, .40), (2.0, .56), (2.3, .60), (2.62, .66)], [(2.42, .38, .8), (-1.95, .38, .8)]),
    'tram': (9.1, 2.0, 4.5, [(0, .10), (.42, .02), (2.0, 0), (2.7, .02), (3.8, .08), (4.5, .20)], [])}
AT = {}; y = 0; col = {}
def put(k, name, p, x, yy): AT[k, name] = p.done(x, yy)
pack = [('bus', 'near', 0, 0), ('bus', 'far', 0, 566), ('coach', 'near', 0, 1132), ('coach', 'far', 0, 1558), ('tram', 'near', 0, 1984), ('tram', 'far', 0, 2564), ('mini', 'near', 0, 3144), ('mini', 'far', 890, 3144),
        ('bus', 'front', 1560, 0), ('bus', 'back', 1560, 566), ('coach', 'front', 1560, 1132), ('coach', 'back', 1560, 1558), ('tram', 'front', 1180, 1984), ('tram', 'back', 1180, 2564), ('mini', 'front', 1780, 3144 + 0), ('mini', 'back', 1780, 3490)]
for k, n, x, yy in pack:
    L, W, H = SPEC[k][:3]; put(k, n, side(L, H, n == 'near', k) if n in ('near', 'far') else end(W, H, n == 'front', k), x, yy)
# a wheel, and patches of plain paint, black and grey for roofs and fittings
w = Panel(1.2, 1.2, (16, 16, 17), FIX); w.disc(.6, .6, .60, (15, 15, 16)); [w.disc(.6, .6, r, c) for r, c in ((.585, (26, 26, 27)), (.56, (20, 20, 21)), (.40, (40, 41, 42)), (.385, (172, 175, 178)), (.33, (120, 123, 126)), (.30, (158, 161, 164)), (.17, (92, 94, 96)), (.15, (186, 189, 192)), (.07, (120, 122, 124)))]
for i in range(10): a = i * .6283; w.disc(.6 + .235 * np.cos(a), .6 + .235 * np.sin(a), .024, (60, 62, 64)); w.disc(.6 + .235 * np.cos(a), .6 + .235 * np.sin(a), .015, (210, 212, 214))
for i in range(5): a = i * 1.2566 + .3; w.disc(.6 + .345 * np.cos(a), .6 + .345 * np.sin(a), .030, (24, 24, 25))
AT['wheel'] = w.done(1560, 3560)
def patch(n, x, col, a): p = Panel(.5, .5, col, a); AT[n] = p.done(x, 3760)
patch('paint', 1480, (196, 196, 196), PAINT); patch('dark', 1546, (20, 21, 22), FIX); patch('grey', 1612, (150, 152, 154), FIX); patch('cream', 1678, (222, 218, 204), FIX)
sheet = sheet.crop((0, 0, TW, 3840)) if False else sheet; sheet.save(S + 'buses.webp', lossless=False, quality=90, alpha_quality=100, method=6, exact=True)

# ---------------------------------------------------------------- bodies
class Mesh:
    def __init__(s): s.P, s.N, s.C, s.U, s.K, s.I = [], [], [], [], [], []
    def add(s, P, N, U, I, k, col=(1, 1, 1), ao=1., rough=.5):
        b = len(s.P); n = len(P); s.P += [tuple(p) for p in P]; s.N += [tuple(q) + (rough,) for q in N]; s.U += [tuple(u) for u in U]; s.C += [tuple(col) + (ao,)] * n; s.K += [k] * n; s.I += [b + i for i in I]
def uv(k, x, y): X, Y, w, h, W, H = AT[k]; e = .6; return ((X + min(w - e, max(e, x / W * w))) / TW, (Y + min(h - e, max(e, (H - y) / H * h))) / TH)
def grid(m, P, UV, col, kind=16):      # P: [rows][cols] points
    P = np.array(P, float); r, c = P.shape[:2]; du = np.gradient(P, axis=1); dv = np.gradient(P, axis=0); N = np.cross(du, dv); l = np.linalg.norm(N, axis=2, keepdims=True); N = N / np.maximum(l, 1e-9); ctr = np.array([0, P[..., 1].mean(), 0]); 
    if (N * (P - ctr) * [1, 0, 1]).sum() < 0: N = -N; flip = 1
    else: flip = 0
    I = []
    for i in range(r - 1):
        for j in range(c - 1): a, b, d, e = i * c + j, i * c + j + 1, (i + 1) * c + j, (i + 1) * c + j + 1; I += [a, d, b, b, d, e] if flip else [a, b, d, b, e, d]
    m.add(P.reshape(-1, 3), N.reshape(-1, 3), np.array(UV).reshape(-1, 2), I, kind, col)
def body(m, k, lod):
    L, W, H, lean, wh = SPEC[k]; h = W / 2; f = L / 2; col = (h / 2, {'bus': 2.42, 'tram': 2.36}.get(k, H) / 5, H / 5); ys0 = [y for y, _ in lean]; R = {'bus': .16, 'coach': .22, 'mini': .20, 'tram': .10}[k]
    ys = sorted(set(ys0 + [H - R])) if lod < 2 else [0, H * .5, H - R]; ys = [y for y in ys if y <= H - R + 1e-6]; rows = [(y, 0.) for y in ys] + ([(H - R + R * np.sin(a), R * (1 - np.cos(a))) for a in np.linspace(0, np.pi / 2, 5 if lod == 0 else 3)[1:]] if lod < 2 else [(H, R * .6)])
    fo = lambda y: float(np.interp(y, ys0, [q for _, q in lean])); bo = (lambda y: .05 * max(0, y - 1.5)) if k != 'tram' else (lambda y: fo(y)); cf, cb = {'bus': (.42, .20), 'coach': (.46, .24), 'mini': (.34, .20), 'tram': (.30, .30)}[k]; n = (7, 4, 2)[lod]
    def ring(y, ins, part):
        w = h - ins; zf = f - fo(y) - ins; zb = -f + bo(y) + ins; rf = max(.05, cf - ins * .3); rb = max(.05, cb - ins * .3); a = np.linspace(0, np.pi / 4, n); b = np.linspace(np.pi / 4, np.pi / 2, n)
        if part == 'near': return [(w - rb + rb * np.cos(t), y, zb + rb - rb * np.sin(t)) for t in a[::-1]] + [(w - rf + rf * np.cos(t), y, zf - rf + rf * np.sin(t)) for t in a]
        if part == 'front': return [(w - rf + rf * np.cos(t), y, zf - rf + rf * np.sin(t)) for t in b] + [(-w + rf - rf * np.cos(t), y, zf - rf + rf * np.sin(t)) for t in b[::-1]]
        if part == 'far': return [(-w + rf - rf * np.cos(t), y, zf - rf + rf * np.sin(t)) for t in a[::-1]] + [(-w + rb - rb * np.cos(t), y, zb + rb - rb * np.sin(t)) for t in a]
        return [(-w + rb - rb * np.cos(t), y, zb + rb - rb * np.sin(t)) for t in b] + [(w - rb + rb * np.cos(t), y, zb + rb - rb * np.sin(t)) for t in b[::-1]]
    for part in ('near', 'front', 'far', 'back'):
        P = [ring(y, i, part) for y, i in rows]; UV = []
        for (y, i), r in zip(rows, P): UV.append([uv((k, part), (f - p[2]) if part == 'near' else (f + p[2]) if part == 'far' else (h + p[0]) if part == 'front' else (h - p[0]), y) for p in r])
        # the picture of the near side shows the front on the left (seen from outside)
        grid(m, P, UV, col)
    y, i = rows[-1]; Q = ring(y, i, 'near') + ring(y, i, 'front')[1:] + ring(y, i, 'far')[1:] + ring(y, i, 'back')[1:-1]; C = [(0, y + .02, 0)] + Q; I = []
    for j in range(len(Q)): I += [0, 1 + (j + 1) % len(Q), 1 + j]
    m.add(C, [(0, 1, 0)] * len(C), [uv('paint', .25, .25)] * len(C), I, 16, col); return col
def bx(m, c, s, tex, col, r=.03, kind=16, ang=0):
    X, Y, Z = [q / 2 for q in s]; P, N, I = [], [], []
    for ax in range(3):
        for sg in (1, -1):
            n = [0, 0, 0]; n[ax] = sg; a, b = [(1, 2), (2, 0), (0, 1)][ax]; k = len(P)
            for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)): q = [0, 0, 0]; q[ax] = sg; q[a] = u; q[b] = v; P.append((c[0] + q[0] * X * (1 - r * abs(q[1])), c[1] + q[1] * Y, c[2] + q[2] * Z * (1 - r * abs(q[1])))); N.append([.85 * n[i] + .15 * q[i] for i in range(3)])
            I += [k, k + 1, k + 2, k, k + 2, k + 3] if sg > 0 else [k, k + 2, k + 1, k, k + 3, k + 2]
    if ang: P = [(p[0], c[1] + (p[1] - c[1]) * np.cos(ang) - (p[2] - c[2]) * np.sin(ang), c[2] + (p[1] - c[1]) * np.sin(ang) + (p[2] - c[2]) * np.cos(ang)) for p in P]
    m.add(P, N, [uv(tex, .25, .25)] * len(P), I, kind, col)
def wheel(m, x, z, r, sg, W, col, lod):
    n = (20, 12, 8)[lod]; w = .28; a = np.linspace(0, 2 * np.pi, n + 1); xo = x * sg; P, N, U, I = [], [], [], []; prof = [(-w, r * .93), (-w * .9, r), (-.02, r), (0, r * .96), (0, r * .70)] if lod == 0 else [(-w, r), (0, r)]
    for d, q in prof:
        for t in a: P.append((xo + d * sg, r + q * np.cos(t), z + q * np.sin(t))); N.append((.3 * sg, np.cos(t), np.sin(t))); U.append(uv('dark', .25, .25))
    c = n + 1
    for i in range(len(prof) - 1):
        for j in range(n): A = i * c + j; I += [A, A + 1, A + c, A + 1, A + c + 1, A + c] if sg > 0 else [A, A + c, A + 1, A + 1, A + c, A + c + 1]
    m.add(P, N, U, I, 16, col, rough=.9); q = prof[-1][1]; dx = -.05 * sg if lod == 0 else 0; P = [(xo + dx * 1.0, r, z)] + [(xo + (0 if lod else 0), r + q * np.cos(t), z + q * np.sin(t)) for t in a[:-1]]; U = [uv('wheel', .6, .6)] + [uv('wheel', .6 + .6 * q / r * np.sin(t), .6 + .6 * q / r * np.cos(t)) for t in a[:-1]]; I = []
    for j in range(n): I += [0, 1 + j, 1 + (j + 1) % n] if sg > 0 else [0, 1 + (j + 1) % n, 1 + j]
    m.add(P, [(sg, 0, 0)] * len(P), U, I, 16, col)
def lens(m, x, y, z, r, k, n=8):
    a = np.linspace(0, 2 * np.pi, n + 1)[:-1]; P = [(x, y, z + .025 * np.sign(z))] + [(x + r * np.cos(t), y + r * np.sin(t), z) for t in a]; I = []
    for j in range(n): I += [0, 1 + j, 1 + (j + 1) % n] if z > 0 else [0, 1 + (j + 1) % n, 1 + j]
    m.add(P, [(0, 0, np.sign(z))] * len(P), [(0, 0)] * len(P), I, k, (.9, .9, .9))
def build(k, lod):
    m = Mesh(); L, W, H, lean, wh = SPEC[k]; col = body(m, k, lod); h = W / 2; f = L / 2
    for z, r, s in wh:
        for sg in (1, -1): wheel(m, h + .015, z, r, sg, W, col, lod)
    if k == 'tram' and lod < 2: bx(m, (0, .22, 0), (1.5, .4, 4.4), 'dark', col); [bx(m, (s * .62, .33, z), (.1, .62, .62), 'dark', col) for s in (1, -1) for z in (-1.35, 1.35)]; bx(m, (0, H + .12, 0), (.9, .2, 1.6), 'grey', col); [bx(m, (s * .35, H + .62, 0), (.03, .95, .03), 'dark', col) for s in (1, -1)]; bx(m, (0, H + 1.1, 0), (1.5, .04, .06), 'dark', col); [bx(m, (0, .42, s * (f + .06)), (W - .3, .10, .14), 'dark', col) for s in (1, -1)]
    if lod < 2 and k != 'tram':
        # mirrors on arms, wipers, a pod for the cooler, hatches
        y = {'bus': 2.05, 'coach': 2.30, 'mini': 1.62}[k]; z = f - .10
        for s in (1, -1): bx(m, (s * (h + .10), y + .22, z + .16), (.30, .035, .035), 'dark', col); bx(m, (s * (h + .22), y - .06, z + .18), (.20, .44 if k != 'mini' else .30, .11), 'dark', col, .12)
        if lod == 0:
            fr = lambda yy: f - float(np.interp(yy, [q for q, _ in lean], [q for _, q in lean])) + .02
            for x, a in ((-.45, .0), (.45, .0)) if k != 'mini' else ((-.3, 0), (.35, 0)): y0, y1 = (1.10, 1.85) if k == 'bus' else (1.12, 1.9) if k == 'coach' else (1.10, 1.6); an = np.arctan2(fr(y1) - fr(y0), y1 - y0); bx(m, (x, (y0 + y1) / 2, (fr(y0) + fr(y1)) / 2), (.03, y1 - y0, .025), 'dark', col, 0, 16, an)
        if k == 'bus': bx(m, (0, H + .09, -4.6), (1.7, .20, 1.9), 'cream', col, .10); [bx(m, (0, H + .035, zz), (.75, .06, .62), 'grey', col, .06) for zz in (-1.6, 2.2)]
        if k == 'coach': bx(m, (0, H + .11, -.6), (1.7, .24, 3.0), 'cream', col, .12); bx(m, (0, H + .035, 3.0), (.7, .06, .6), 'grey', col, .06)
        if k == 'mini': bx(m, (0, H + .09, -.8), (1.2, .18, 1.5), 'cream', col, .12)
    # lamps that shine
    zf = lambda yy: f - float(np.interp(yy, [q for q, _ in lean], [q for _, q in lean])) + .012; Z = {'bus': ([(1.01, .66, .085), (.80, .66, .07)], [(1.14, 1.48, .05), (1.14, 1.33, .05)]), 'coach': ([(1.01, .73, .08), (.79, .71, .068)], [(1.08, 1.15, .07)]), 'mini': ([(.75, .70, .09)], [(.88, .87, .055)]), 'tram': ([(0, .64, .09)], [(.72, .64, .05)])}[k]; cf = {'bus': .42, 'coach': .46, 'mini': .34, 'tram': .30}[k]; cb = {'bus': .20, 'coach': .24, 'mini': .20, 'tram': .30}[k]
    crv = lambda x, c: c - np.sqrt(max(0, c * c - max(0, abs(x) - (h - c)) ** 2))
    for x, yy, r in Z[0]:
        for s in ((1, -1) if x else (1,)): lens(m, s * x, yy, zf(yy) - crv(x, cf) * .8, r, 3, 8 if lod == 0 else 5)
    for x, yy, r in Z[1]:
        for s in (1, -1): lens(m, s * x, yy, -(f - .012 - (.05 * max(0, yy - 1.5) if k != 'tram' else .02)) + crv(x, cb) * .7 - .02, r, 4, 8 if lod == 0 else 5)
    return m

J = json.load(open(S + 'vehicles.json')); B = np.fromfile(S + 'vehicles.bin', np.uint8); V = [B[:J['verts'] * 20].reshape(-1, 20)]; X = [B[J['verts'] * 20:J['verts'] * 20 + J['inds'] * 2].view(np.uint16)]; nv, ni = J['verts'], J['inds']
if J.get('own'): nv, ni = J['own']; V[0] = V[0][:nv]; X[0] = X[0][:ni]       # (made before: its own part is made anew)
J['own'] = [nv, ni]
def push(m):
    global nv, ni
    n = len(m.P); o = np.zeros((n, 20), np.uint8); p = np.zeros((n, 4), np.int16); p[:, :3] = np.round(np.array(m.P) / 12 * 32767); p[:, 3] = m.K; o[:, :8] = p.view(np.uint8).reshape(n, 8); q = np.array(m.N, float); q[:, :3] /= np.maximum(np.linalg.norm(q[:, :3], axis=1, keepdims=True), 1e-9); o[:, 8:12] = np.round(np.clip(q, -1, 1) * 127).astype(np.int8).view(np.uint8); c = np.array(m.C, float); c[:, :3] = np.sqrt(np.clip(c[:, :3], 0, 1)); o[:, 12:16] = np.round(c * 255).astype(np.uint8); u = np.round(np.clip(np.array(m.U), 0, 1) * 65535).astype(np.uint16); o[:, 16:20] = u.view(np.uint8).reshape(n, 4); I = np.array(m.I, np.uint16); assert n < 65536; e = [nv, n, ni, len(I)]; V.append(o); X.append(I); nv += n; ni += len(I); return e
for k in SPEC: es = [push(build(k, l)) for l in range(3)]; J['h'][k] = es[0]; J['m'][k] = [es[0], es[1], es[2]]; print(k, [(e[1], e[3] // 3) for e in es])
J['verts'], J['inds'] = nv, ni; V, X = np.concatenate(V), np.concatenate(X); (V.tobytes() + X.tobytes()); open(S + 'vehicles.bin', 'wb').write(V.tobytes() + X.tobytes()); json.dump(J, open(S + 'vehicles.json', 'w'), separators=(',', ':')); print(nv, ni, V.nbytes + X.nbytes)
