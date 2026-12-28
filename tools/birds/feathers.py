"""Real flight and tail feathers for the birds whose bodies were generated: python3 tools/birds/feathers.py <folder with the birds as they were> [name ...]
The body, the head and the arm of the wing with its coverts stay. Behind the coverts the smooth sheet of the wing, and the tail, are cut away (in the
texture's alpha, along a scalloped edge of covert tips) and every primary, secondary and tail feather is laid there as a card of its own (sculpt.py),
inside the same outline and in the bird's own colours, read off its wing from above and from below."""
import sys, os, io, json, base64, ctypes, subprocess, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sculpt, photo
from sculpt import Bird, ss, noise, C
from PIL import Image
from scipy.interpolate import PchipInterpolator
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'public', 'data', 'birds')
_so = '/tmp/bird_raster.so'; subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', os.path.join(HERE, 'raster.c'), '-o', _so, '-lm'], check=True); _r = ctypes.CDLL(_so); fp = ctypes.POINTER(ctypes.c_float)
def rastercut(xy, dep, at, W, H, al, thr=.4):
    f = lambda q: np.ascontiguousarray(q, np.float32); xy, dep, at, al = f(xy), f(dep), f(at), f(al); k = at.shape[-1]; zb = np.full((H, W), -1e9, np.float32); out = np.zeros((H, W, k), np.float32); q = lambda a: a.ctypes.data_as(fp); i = ctypes.c_int
    _r.rastercut(i(len(xy)), q(xy), q(dep), i(k), q(at), i(W), i(H), q(zb), q(out), q(al), i(al.shape[1]), i(al.shape[0]), ctypes.c_float(thr)); return out, zb > -1e8
def raster(xy, dep, at, W, H, grow=0.0):
    f = lambda q: np.ascontiguousarray(q, np.float32); xy, dep, at = f(xy), f(dep), f(at); n, k = len(xy), at.shape[-1]; zb = np.full((H, W), -1e9, np.float32); out = np.zeros((H, W, k), np.float32); q = lambda a: a.ctypes.data_as(fp)
    _r.raster(ctypes.c_int(n), q(xy), q(dep), ctypes.c_int(k), q(at), ctypes.c_int(W), ctypes.c_int(H), q(zb), q(out), ctypes.c_float(grow)); return out, zb > -1e8

# wr: where the wrist is; fin: how deeply the outer primaries are notched into fingers; ns: secondaries; cov: how much of the wing its coverts take; npr: primaries
# tail: tips of the right half from the middle out, zb where its feathers start, zc where the old tail is cut, n pairs, w: width
FAN = lambda *p, **k: dict(p=p, **k); T5 = FAN((.010, .640), (.045, .635), (.085, .595), zb=.38, zc=.455, n=6)
BIRDS = {
  'eagle': dict(p1=.86, wr=.50, fin=.52, ns=15, tail=FAN((.012, .425), (.075, .420), (.150, .385), zb=.17, zc=.245, n=6)),
  'swallowkite': dict(wr=.40, fin=.22, ns=14, tail=FAN((.030, .27), (.075, .42), (.122, .615), zb=.13, zc=.195, n=6, tip=.6, w=.55)),
  'amurfalcon': dict(wr=.40, fin=.06, ns=12, tail=FAN((.012, .410), (.045, .408), (.078, .392), zb=.15, zc=.225, n=6)),
  'peregrine': dict(wr=.40, fin=.06, ns=12, tail=FAN((.012, .410), (.045, .408), (.078, .392), zb=.15, zc=.225, n=6)),
  'albatross': dict(wr=.52, fin=.05, ns=22, tail=FAN((.012, .410), (.060, .400), (.098, .365), zb=.23, zc=.300, n=6)),
  'greyalbatross': dict(wr=.52, fin=.08, ns=20, tail=FAN((.012, .440), (.055, .430), (.095, .390), zb=.22, zc=.300, n=6)),
  'sootyshearwater': dict(wr=.47, fin=.05, ns=17, tail=FAN((.010, .535), (.045, .495), (.080, .430), zb=.27, zc=.365, n=6)),
  'shorttailshearwater': dict(wr=.47, fin=.05, ns=17, tail=FAN((.010, .535), (.045, .495), (.080, .430), zb=.27, zc=.365, n=6)),
  'arctictern': dict(wr=.35, fin=.04, ns=14, tail=FAN((.012, .35), (.030, .37), (.054, .43), (.072, .575), zb=.10, zc=.165, n=6, stream=.75, tip=.4, w=.8, all=1)),
  'tropicbird': dict(cx=.068, wr=.42, fin=.08, ns=14),
  'stork_meshy': dict(legs=1, mono=1, covi=.97, cove=.72, p1=.93, wr=.54, fin=.55, ns=18, cov=.50, tail=FAN((.015, .262), (.080, .262), (.142, .240), zb=.09, zc=.155, n=6)),
  'crane': dict(legs=1, p1=.95, wr=.52, fin=.50, ns=18, tail=FAN((.012, .250), (.040, .247), (.066, .235), zb=.10, zc=.180, n=6)),
  'siberiancrane': dict(legs=1, mono=1, p1=.92, wr=.52, fin=.50, ns=16, tail=FAN((.015, .425), (.085, .420), (.150, .385), zb=.23, zc=.320, n=6)),
  'flamingo': dict(legs=1, covi=.80, cove=.52, wr=.50, fin=.16, ns=17, cov=.50, tail=FAN((.012, .268), (.065, .240), (.120, .195), zb=.09, zc=.155, n=6)),
  'goose': dict(wr=.45, fin=.14, ns=15, tail=FAN((.012, .545), (.050, .540), (.095, .500), zb=.35, zc=.430, n=7)),
  'snowgoose': dict(mono=1, wr=.48, fin=.16, ns=15, tail=FAN((.012, .428), (.045, .420), (.088, .385), zb=.20, zc=.290, n=7)),
  'starling': dict(wr=.40, fin=.26, ns=9, tail=FAN((.018, .680), (.050, .690), (.090, .680), zb=.33, zc=.430, n=6)),
  'quelea': dict(p1=.95, belly=1, wr=.38, fin=.34, ns=9, tail=FAN((.018, .555), (.095, .560), (.182, .500), zb=.23, zc=.330, n=6)),
  'wheatear': dict(p1=.94, belly=1, wr=.38, fin=.34, ns=9, tail=FAN((.018, .555), (.095, .560), (.182, .500), zb=.23, zc=.330, n=6)),
  'swift': dict(wr=.24, fin=.0, ns=8, tail=FAN((.024, .315), (.055, .345), (.088, .410), zb=.12, zc=.200, n=5, all=1, tip=.5)),
  'beeeater': dict(wr=.38, fin=.05, ns=12, tail=FAN((.006, .660), (.018, .520), (.036, .515), (.052, .500), zb=.24, zc=.330, n=6, all=1, w=.62)),
  'dunlin': dict(wr=.40, fin=.05, ns=13, flare=1, tail=T5), 'redknot': dict(wr=.40, fin=.05, ns=13, flare=1, tail=T5), 'godwit': dict(wr=.40, fin=.05, ns=13, flare=1, tail=T5), 'pectoral': dict(wr=.40, fin=.05, ns=13, flare=1, tail=T5), 'greatsnipe': dict(wr=.40, fin=.05, ns=13, flare=1, tail=T5),
  'quetzal': dict(p1=.80, wr=.40, fin=.30, ns=10),
  'macaw': dict(p1=.95, wr=.42, fin=.30, ns=11, tail=FAN((.007, .720), (.017, .640), (.028, .600), (.048, .460), (.062, .405), zb=.17, zc=.300, n=6, all=1, tip=.4, w=.68, hue=((.80, .075, .055), (.075, .215, .54)))),
}
RES = 900                                                                         # planform pictures: pixels per half span
class Old:
    def __init__(self, path):
        j = json.load(open(path)); b = base64.b64decode(j['buffers'][0]['uri'].split(',')[1]); p = j['meshes'][0]['primitives'][0]; A = p['attributes']; self.j = j
        def v(i, n):
            a = j['accessors'][i]; w = j['bufferViews'][a['bufferView']]; t = {5125: np.uint32, 5123: np.uint16, 5126: np.float32}[a['componentType']]; return np.frombuffer(b, t, a['count'] * n, w.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n).copy()
        self.P = v(A['POSITION'], 3); self.S = np.abs(self.P[:, 0]).max(); self.P = self.P / self.S; self.N = v(A['NORMAL'], 3); self.UV = v(A['TEXCOORD_0'], 2); self.I = v(p['indices'], 1).reshape(-1, 3).astype(np.int64)
        im = [np.asarray(Image.open(io.BytesIO(base64.b64decode(q['uri'].split(',')[1]))).convert('RGB')) for q in j['images']]; self.im = im[0].astype(np.float32) / 255; self.rel = im[1].astype(np.float32) / 127.5 - 1 if len(im) > 1 else None
        self.z0, self.z1 = self.P[:, 2].min() - .02, self.P[:, 2].max() + .05
    def plan(self, sg):
        """the bird from above (sg 1) or below (-1), both wings laid on the right one: colour, height, where it is"""
        P = self.P; W, H = int(RES * 1.02), int((self.z1 - self.z0) * RES); T = P[self.I]; keep = T[..., 0].mean(1) > -1e-4; T = T[keep]; I = self.I[keep]; xy = np.stack([T[..., 0] * RES, (T[..., 2] - self.z0) * RES], -1).reshape(-1, 6)
        o, m = raster(xy, sg * T[..., 1], np.concatenate([self.UV[I], T[..., 1:2]], -1), W, H, 0.3); h, w = self.im.shape[:2]; c = cv2.remap(self.im, (o[..., 0] % 1 * w - .5).astype(np.float32), (o[..., 1] % 1 * h - .5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); return c, o[..., 2], m
def spread(c, m, s):
    """a blur that only knows the bird itself, and runs on past its edges"""
    m = m.astype(np.float32); a = cv2.GaussianBlur(c * (m[..., None] if c.ndim == 3 else m), (0, 0), s); b = cv2.GaussianBlur(m, (0, 0), s); a2 = cv2.GaussianBlur(cv2.resize(c * (m[..., None] if c.ndim == 3 else m), None, fx=.125, fy=.125, interpolation=cv2.INTER_AREA), (0, 0), 6); b2 = cv2.GaussianBlur(cv2.resize(m, None, fx=.125, fy=.125, interpolation=cv2.INTER_AREA), (0, 0), 6)
    a2, b2 = cv2.resize(a2, (c.shape[1], c.shape[0])), cv2.resize(b2, (c.shape[1], c.shape[0])); e = (lambda q: q[..., None]) if c.ndim == 3 else (lambda q: q); return (a + a2 * 1e-3) / e(b + b2 * 1e-3 + 1e-9)

def make(name, src, dst=OUT, look=None):
    o = Old(f'{src}/{name}.gltf.json'); D = BIRDS[name]
    if D.get('cx'): o.P[:, 0] -= D['cx'] * np.clip(1 - np.abs(o.P[:, 0]), 0, 1)
    z0 = o.z0; rng = np.random.default_rng(len(name) * 7 + 3)
    (ct, yt, mt), (cb, yb, mb) = o.plan(1), o.plan(-1); both = np.abs(ct - cb)[mt & mb].mean(); mid = spread((yt + yb) / 2, mt & mb, 9.0); m = mt.astype(np.uint8)
    H, W = m.shape; xs = (np.arange(W) + .5) / RES; zs = (np.arange(H) + .5) / RES + z0; px = lambda x, z: (np.clip(np.asarray(x) * RES - .5, 0, W - 1).astype(np.float32), np.clip((np.asarray(z) - z0) * RES - .5, 0, H - 1).astype(np.float32))
    at = lambda f, x, z: cv2.remap(f, *[np.atleast_2d(q) for q in np.broadcast_arrays(*px(x, z))], cv2.INTER_LINEAR)
    # ---- the outline: the gaps between the old fingers filled, the tail and the legs left out
    tl = D.get('tail'); wing = m.copy(); r = int(.045 * RES); wing = cv2.morphologyEx(np.pad(wing, r), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r * 2 - 1, r * 2 - 1)))[r:-r, r:-r]
    lab = lambda x: np.where(wing[:, min(W - 1, int(x * RES))])[0]; tipx = 1.0; xm = np.where(wing.any(0))[0].max() / RES; X = np.linspace(.10, xm - .004, 180); LE = np.zeros(180); TE = np.zeros(180)
    for i, x in enumerate(X):
        q = lab(x); s = np.split(q, np.where(np.diff(q) > 3)[0] + 1); s = max(s, key=len) if len(q) else np.array([0]); LE[i], TE[i] = zs[s[0]], zs[s[-1]]
    te0 = np.interp(.20, X, TE); inn = X < .20; TE[inn] = np.minimum(TE[inn], np.maximum.accumulate(TE[inn][::-1])[::-1]); lim = te0 + (te0 - np.interp(.28, X, TE)) * (.20 - X[inn]) / .08; TE[inn] = np.minimum(TE[inn], np.maximum(lim, te0 - .02))
    wr = D['wr']; le, te = PchipInterpolator(X, cv2.GaussianBlur(LE.astype(np.float32), (1, 0) if 0 else (1, 5), 1).ravel()), PchipInterpolator(X, cv2.GaussianBlur(TE.astype(np.float32), (1, 7), 2).ravel()); zt = (LE[-1] + TE[-1]) / 2
    y = lambda x, z: float(at(mid, x, z)[0, 0]); P3 = lambda x, z, up=0: np.array([x, y(x, z) + up, z])
    # ---- where the tips lie: along the trailing edge from the body to the wingtip, evenly by length
    fin = D['fin']; cov = D.get('cov', .55); hx = wr + (1 - wr) * D.get('hand', .26 if fin > .3 else .36); cw = te(wr) - le(wr)
    path = [(x, float(te(x))) for x in np.linspace(.085, xm - .014, 120)] + [(xm, float(zt))] + [(x, float(le(x)) + .004) for x in np.linspace(.99, D.get('p1', .985), 12) if D.get('p1', 1) < .985]; path = np.array(path); s = np.r_[0, np.cumsum(np.hypot(*np.diff(path, axis=0).T))]; on = lambda q: np.array([np.interp(q, s, path[:, 0]), np.interp(q, s, path[:, 1])]); sw = np.interp(wr + .035, path[:120, 0], s[:120]); npr, ns = D.get('npr', 10), D['ns']
    f = np.linspace(0, 1, npr); prim = [on(s[-1] + (sw - s[-1]) * q ** (1.0 if fin > .1 else 1.12)) for q in f]; second = [on(sw - (sw) * q) for q in (np.arange(ns) + .8) / ns]
    # ---- where the coverts end
    ub = np.array([.10, wr * .55, wr, hx, hx + .05]); vb = [float(le(.10)) + (float(te(.10)) - float(le(.10))) * D.get('covi', cov + .10), float(le(ub[1])) + (float(te(ub[1])) - float(le(ub[1]))) * D.get('cove', cov + .02), float(le(wr)) + cw * cov, float(le(hx)) + max(.045, .30 * (float(te(hx)) - float(le(hx)))), float(le(min(.99, hx + .05))) + .012]; edge = PchipInterpolator(ub, vb)
    past = lambda x, z: (z - edge(np.clip(x, .1, hx + .05))) if x < hx + .05 else .05
    # ---- the feather's colours: read along its shaft, from above and from below
    Cf = [spread(c, k, 2.2) for c, k in ((ct, mt), (cb, mb))]; Ct = [spread(c, k, 3.0) for c, k in ((ct, mt), (cb, mb))]; Cw = [spread(c, k, 16.0) for c, k in ((ct, mt), (cb, mb))]
    def paint(k, b, t, wd, show, dark=1.0, vary=.05, sx=1.0, hue=None):
        d = t - b; L = np.hypot(*d); d = d / L; n = np.array([-d[1], d[0]]); v = 1 + vary * (rng.random() * 2 - 1)
        def col(a, T, b=b):
            tt = np.linspace(0, 1, T.shape[0]); q = np.clip(tt, show, .965); acc = 0
            for e in ((-.55, -.25, 0, .25, .55) if not mono else (-.2, -.1, 0, .1, .2)): acc = acc + at(Ct[k], (b[0] + d[0] * L * q) * sx + n[0] * e * wd / 2, b[1] + d[1] * L * q + n[1] * e * wd / 2)[0]
            acc = acc / 5; acc = np.stack([np.convolve(np.pad(acc[:, i], 4, 'edge'), np.ones(9) / 9, 'valid') for i in range(3)], -1); wide = at(Cw[k], b[0] + d[0] * L * q[:, None] + n[0] * a[:1] * wd / 2, b[1] + d[1] * L * q[:, None] + n[1] * a[:1] * wd / 2); wc = wide[:, wide.shape[1] // 2][:, None]
            c = acc[:, None] * np.clip(wide / np.maximum(wc, .02), .8, 1.25); b = b * [sx, 1]; dx = d * [sx, 1]; fine = at(Cf[k], b[0] + dx[0] * L * q[:, None] + n[0] * a[:1] * wd / 2, b[1] + d[1] * L * q[:, None] + n[1] * a[:1] * wd / 2); c = c * .32 + fine * .68 if not mono else c * .9 + fine * .1; c = c if hue is None else hue(k, T); return c * v * (1 + .10 * ss(.55, 1.0, np.abs(a)) - .05 * ss(.0, .3, np.abs(a)))[..., None] * dark
        return col
    mono = D.get('mono'); B = Bird(size=1024); B.img = np.zeros((1024, 1024, 4), np.float32); sides = [0, 1] if both > .030 else [0]
    def lay(b2, t2, wd, n, px_, wid, lead, tip, bow, droop, twist, part, lift, k, rag=.012, ybase=None, sh=.32, hue_=None):
        L = np.hypot(*(np.array(t2) - b2)); b2, t2 = np.array(b2, float), np.array(t2, float)
        g = np.linspace(0, 1, 60); T0 = next((q for q in g if (past(*(b2 + (t2 - b2) * q)) > 0 if part == 1 else b2[1] + (t2[1] - b2[1]) * q + 6 * (b2[0] + (t2[0] - b2[0]) * q) ** 2 > tl['zc'])), .3); T0 = max(0., T0 - .042 / L); show = min(.6, T0 + .05 / L + .02); c2 = b2 + (t2 - b2) * T0
        for sd in sides:
            q = .62 if sd else 1.0; p = paint(sd, np.array(b2), np.array(t2), wd, show, sx=.78 if part == 2 else 1.0, hue=hue_); lum = float((p(np.zeros((8, 4)), np.repeat(np.linspace(0, 1, 8)[:, None], 4, 1)) @ [.3, .59, .11]).mean()); r = B.vane(int(px_[0] * q), int(px_[1] * q), p, wid=wid, lead=lead, tip=tip, ragged=rag * (.6 if sd else 1), k=k, shaft=sh * (1 - .5 * lum), barbs=.5 * (1 - .8 * float(ss(.25, .75, lum)))); dy = lift - (.0034 if sd else 0)
            yb_ = y(*c2) if ybase is None else ybase[0]; yt_ = y(*(b2 + (t2 - b2) * .93)) if ybase is None else ybase[1]; B.card(r, (c2[0], yb_ + dy, c2[1]), (t2[0], yt_ + dy, t2[1]), wd, n=n, bow=bow * (1 - T0), droop=droop, twist=twist, camber=.07, part=part, flipu=True, across=3, v0=T0)
    # ---- primaries, from the hand; the outermost first
    gap = [np.hypot(*(prim[i] - prim[i + 1])) for i in range(npr - 1)]; gap = [gap[0]] + gap
    for i, t in enumerate(prim):
        q = f[i]; bx = hx + (wr + .01 - hx) * q; b = np.array([bx, float(le(bx)) + .020 + .05 * cw * q]); L = np.hypot(*(t - b)); t = t + (t - b) / L * rng.normal(0, .004); wd = float(np.clip(1.0 * gap[i] + .16 * L * (.8 + .5 * q), .045, .115)); fg = fin * (1 - ss(.35, .9, q)); wid = (lambda T, fg=fg, pn=(.62 * (1 - q) ** .7 if fin <= .22 else 0): (1 - fg * ss(.36, .56, T)) * (1 - 1.1 * fg * ss(.60, 1.0, T)) * (1 - pn * ss(.45, 1.0, T)) * (.35 + .65 * ss(.0, .32, T)))
        lay(b, t, wd, 10, (44, 400), wid, .24 + .20 * q, (.20 if fin > .22 else .42 - .12 * q) + .10 * q, -.04 * (1 - .5 * q) * (1 if fin > .1 else .6) + rng.normal(0, .004), -.02 * (1 - q) + rng.normal(0, .006), .08, 1, -.0035 + .0003 * i, i)
    # ---- secondaries, from the forearm
    for j_, t in enumerate(second):
        q = (j_ + .5) / ns; bx = max(.05, wr * (1 - q) * 1.0 + .055 * q); c0 = float(le(max(.1, bx))); b = np.array([bx, c0 + .26 * (float(te(max(.1, bx))) - c0)]); wd = float(np.clip(2.25 * sw / ns, .035, .115))
        lay(b, t, wd, 6, (40, 270), lambda T: .5 + .5 * ss(.0, .3, T), .42, .22, -.03 + rng.normal(0, .006), .01 + rng.normal(0, .006), .08, 1, -.0035 + .0003 * (npr + j_ * .3), 20 + j_)
    # ---- the tail, the middle pair on top
    if tl:
        p = np.array(tl['p']); s2 = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; n = tl['n']; pp = [PchipInterpolator(s2, p[:, i]) if len(p) > 2 else (lambda q, i=i: np.interp(q, s2, p[:, i])) for i in (0, 1)]; ys = y(.02, tl['zb'] + .03), y(p[0][0], p[0][1] - .03); row = m[int((tl['zc'] - z0) * RES)]; ohw = np.where(row[:int(.2 * RES)] > 0)[0].max() / RES
        for i in range(n):
            q = i / (n - 1); t = np.array([float(pp[0](q * s2[-1])), float(pp[1](q * s2[-1]))]); L = t[1] - tl['zb']; wd = float(tl.get('w', 1) * np.clip(1.25 * s2[-1] / (n - 1) * (1 if not tl.get('stream') else .55) + .10 * L, .030, .085)); st = tl.get('stream', 0) * ss(.55, 1.0, q)
            g = (tl['zc'] - tl['zb']) / L; x = .003 + q * max(.004, ohw - .30 * wd - .003); b = np.array([(x - t[0] * g) / (1 - g), tl['zb']])
            lay(b, t, wd, 7, (40, 330), (lambda T, st=st, g=g: (1 - st * ss(.35, .75, T)) * (.55 + .45 * ss(g - .1, g + .30, T))), .5 - .20 * q, tl.get('tip', .28), (.05 if tl.get('stream') else .02) * q, .02, .06, 2, .006 - .0022 * i, 60 + i, ybase=ys, hue_=None if not tl.get('hue') else (lambda k, T, q=q: (np.array(tl['hue'][0]) * (1 - ss(.35, .75, q)) + np.array(tl['hue'][1]) * ss(.35, .75, q))[None, None] * (1 if not k else .8) * np.ones(T.shape + (1,))))
    if D.get('belly'):                      # (their belly had a hole through which the back showed)
        ZZ, XX = np.meshgrid(zs, xs, indexing='ij'); hole = (XX / .118) ** 2 + ((ZZ - .02) / .19) ** 2 < 1; ok = mb & ~hole & (XX < .17); yf, cf = spread(yb, ok, 26.0), spread(cb, ok & (np.abs(ZZ - .02) < .26), 48.0); r = B.region(110, 210); u, v = np.meshgrid(np.linspace(-1, 1, r[2]), np.linspace(-1, 1, r[3])); gx, gz = np.abs(u) * .128, .02 + v * .205
        n_ = (noise(u * 9, v * 22, 3) - .5) * .10 + (noise(u * 30, v * 60, 5) - .5) * .06; B.put(r, at(cf, gx, gz) * (1 + n_)[..., None], ss(1.0, .93, np.hypot(u, v))); a_, b_ = np.meshgrid(np.linspace(-1, 1, 11), np.linspace(-1, 1, 13), indexing='ij'); Px, Pz = a_ * .128, .02 + b_ * .205; Py = at(yf, np.abs(Px), Pz) - .010 * np.clip(1 - a_ ** 2 - b_ ** 2, 0, 1) ** .5 + .004 * (np.hypot(a_, b_) > .97); Q = np.stack([Px, Py, Pz], -1); M = np.cross(np.gradient(Q, axis=1), np.gradient(Q, axis=0)); M *= -np.sign(M[..., 1:2]); B.add(Q, B.uv(r, (a_ + 1) / 2, (b_ + 1) / 2), B.grid(11, 13), 0, M)
    # ---- cut the old sheet away in the texture: where does each of its points lie?
    h, w = o.im.shape[:2]; I = o.I; pm, cover = raster((o.UV[I] % 1 * [w, h]).reshape(-1, 6), np.zeros((len(I), 3)), o.P[I], w, h, 1.6); ax, zz, yy = np.abs(pm[..., 0]), pm[..., 2], pm[..., 1]
    sc = .030; sf = np.mod(ax / sc + 3 * noise(ax * 9, zz * 0, 2) * .3, 1) * 2 - 1; ed = edge(np.clip(ax, .1, hx + .05)) - .5 * sc * (1 - np.sqrt(np.clip(1 - sf * sf, 0, 1))); dw = np.where(ax < hx + .05, zz - ed, zz - le(np.clip(ax, .1, .995)) + .03 + 0 * zz); flat = ax > .085
    cutw = flat & (((dw > 0) & (zz < te(np.clip(ax, .1, xm - .004)) + (.05 if not D.get('flare') else .3))) | (ax > hx + .05)); legs = np.zeros_like(cutw); body = np.interp(ax, [.085, .16], [1, 0]); thick = np.abs(yy - at(mid, ax, zz).reshape(ax.shape)); cutw &= (thick < .030 + .03 * body) | (ax > .34)
    cut = cutw
    if tl:
        hwid = np.interp(zz, [tl['zc'], max(q[1] for q in tl['p'])], [max(.05, tl['p'][-1][0] * .75), tl['p'][-1][0] + .05]); sf = np.mod(ax / .022, 1) * 2 - 1; ts = zz - tl['zc'] + .010 * (1 - np.sqrt(np.clip(1 - sf * sf, 0, 1))) + 6 * ax * ax; ym = np.interp(zz, [tl['zc'], tl['p'][0][1]], ys); red = (o.im[..., 0] - o.im[..., 1]); low = (yy < ym - .018) if not tl.get('all') else np.zeros_like(cutw); cut = cut | ((ts > 0) & (ax < hwid + (.1 if tl.get('all') else .02)) & ~low)
    al = np.where(cover & cut, 0., 1.).astype(np.float32); al = cv2.GaussianBlur(al, (0, 0), .7)
    I2 = I[~(al[np.clip((o.UV[I][..., 1] % 1 * h).astype(int), 0, h - 1), np.clip((o.UV[I][..., 0] % 1 * w).astype(int), 0, w - 1)] < .1).all(1) | False]; tri = o.UV[I2]; cen = tri.mean(1); dead = al[np.clip((cen[:, 1] % 1 * h).astype(int), 0, h - 1), np.clip((cen[:, 0] % 1 * w).astype(int), 0, w - 1)] < .1
    ok = ~dead | (al[np.clip((tri[..., 1] % 1 * h).astype(int), 0, h - 1), np.clip((tri[..., 0] % 1 * w).astype(int), 0, w - 1)] > .1).any(1); I2 = I2[ok]; used = np.unique(I2); re = np.full(len(o.P), -1); re[used] = np.arange(len(used)); Pk, Nk, Uk = o.P[used], o.N[used], o.UV[used] % 1.0; I2 = re[I2]
    # ---- which part each old point belongs to (as the game used to work it out)
    xw = .08; part = np.where(np.abs(Pk[:, 0]) > xw, 1., 0.); tz = tl['zc'] - .10 if tl else 9; ztail = te(.12) - .0; part[(Pk[:, 2] > ztail) & (np.abs(Pk[:, 0]) < .5) & (Pk[:, 2] > tz)] = 2.; yh = float(np.median(mid[wing > 0][::50])); ya = np.array([y(min(.3, abs(a) + .0), c) for a, c in Pk[:, [0, 2]]]) if len(Pk) < 30000 else 0; hang = (np.abs(Pk[:, 0]) < .30) & (Pk[:, 1] < ya - .055) & (part == 1); part[hang] = 0.
    if not tl: part[(Pk[:, 2] > ztail + .02) & (np.abs(Pk[:, 0]) < .5)] = 2.
    if D.get('legs'): part[(Pk[:, 2] > tl['zc'] - .06) & (np.abs(Pk[:, 0]) < .09) & ((Pk[:, 1] < np.interp(Pk[:, 2], [tl['zc'], tl['p'][0][1]], ys) - .014) | (Pk[:, 2] > tl['p'][0][1] + .008))] = 3.      # (legs trail under the tail and do not fan with it)
    # ---- one bird again: the old picture on the left, the feathers on the right
    V, N, UV, F, PT = (np.concatenate(q) for q in (B.V, B.Nn, B.UV, B.F, B.PT)); fi = B.img; hole = fi[..., 3:] < .5; ww = cv2.GaussianBlur((~hole[..., 0]).astype(np.float32), (0, 0), 3); bl = cv2.GaussianBlur(np.where(hole, 0, fi[..., :3]).astype(np.float32), (0, 0), 3) / np.maximum(ww, 1e-3)[..., None]; fr = photo.normals(fi[..., :3].astype(np.float32), fi[..., 3].astype(np.float32), 2.0); fi = fi.copy(); fi[..., :3] = np.where(hole & (ww > .002)[..., None], bl, fi[..., :3])
    s0 = 1024; old = cv2.resize(o.im, (s0, s0), interpolation=cv2.INTER_AREA) if h != s0 else o.im; oa = cv2.resize(al, (s0, s0)); rel = o.rel if o.rel is not None else np.dstack([0 * oa, 0 * oa, 0 * oa + 1]); rel = cv2.resize(rel.astype(np.float32), (s0, s0)); rgba = np.concatenate([np.dstack([old, oa]), fi], 1); nrm = np.concatenate([rel, fr], 1)
    Uk = Uk * [.5, 1]; UV = UV * [.5, 1] + [.5, 0]; V = np.r_[Pk, V]; N = np.r_[Nk, N]; UV = np.r_[Uk, UV]; F = np.r_[I2, F + len(Pk)]; PT = np.r_[part, PT]
    save(f'{dst}/{name}.gltf.json', o, V * o.S, N, UV, F, PT, rgba, nrm); print(name, 'two sides' if len(sides) > 1 else 'one side', round(float(both), 3), 'tris', len(I), '->', len(F), 'of them old', len(I2), 'KB', os.path.getsize(f'{dst}/{name}.gltf.json') // 1024)

def save(path, o, V, N, UV, F, PT, rgba, nrm):
    Vn = V / o.S; ao = np.ones(len(V), np.float32); f32 = lambda q: q.ctypes.data_as(fp); Fi = np.ascontiguousarray(F, np.int32); A, M = np.ascontiguousarray(Vn, np.float32), np.ascontiguousarray(N, np.float32); sculpt._ao.ao.argtypes = [ctypes.c_int, fp, fp, ctypes.c_int, ctypes.POINTER(ctypes.c_int), ctypes.c_int, ctypes.c_float, fp]; sculpt._ao.ao(len(V), f32(A), f32(M), len(F), Fi.ctypes.data_as(ctypes.POINTER(ctypes.c_int)), 72, 0.30, f32(ao))
    a, b = io.BytesIO(), io.BytesIO(); Image.fromarray((np.clip(rgba, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(a, 'WEBP', quality=86, alpha_quality=80, method=6, exact=True); Image.fromarray(((np.clip(nrm, -1, 1) * .5 + .5) * 255 + .5).astype(np.uint8)).save(b, 'WEBP', quality=80, method=6)
    idx = F.astype(np.uint16 if len(V) < 65536 else np.uint32); blobs = [V.astype(np.float32).tobytes(), N.astype(np.float32).tobytes(), UV.astype(np.float32).tobytes(), idx.tobytes(), PT.astype(np.float32).tobytes(), ao.tobytes()]; off = []; q = 0
    for c in blobs: off.append(q); q = (q + len(c) + 3) // 4 * 4
    data = bytearray(q)
    for c, f in zip(blobs, off): data[f:f + len(c)] = c
    n = len(V); acc = lambda i, t, c, k, **e: dict(bufferView=i, componentType=c, count=k, type=t, **e)
    js = dict(asset=dict(version='2.0', generator='Gathering Winds tools/birds/feathers.py', extras=dict(feathers=1)), buffers=[dict(byteLength=len(data), uri='data:application/octet-stream;base64,' + base64.b64encode(bytes(data)).decode())], bufferViews=[dict(buffer=0, byteOffset=f, byteLength=len(c)) for c, f in zip(blobs, off)],
              accessors=[acc(0, 'VEC3', 5126, n, min=V.min(0).tolist(), max=V.max(0).tolist()), acc(1, 'VEC3', 5126, n), acc(2, 'VEC2', 5126, n), acc(3, 'SCALAR', 5123 if idx.dtype == np.uint16 else 5125, idx.size), acc(4, 'SCALAR', 5126, n), acc(5, 'SCALAR', 5126, n)],
              images=[dict(mimeType='image/webp', uri='data:image/webp;base64,' + base64.b64encode(c.getvalue()).decode()) for c in (a, b)], textures=[dict(source=0), dict(source=1)], materials=[dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0), normalTexture=dict(index=1), alphaMode='MASK', alphaCutoff=.4, doubleSided=True)],
              meshes=[dict(primitives=[dict(attributes=dict(POSITION=0, NORMAL=1, TEXCOORD_0=2, _PART=4, _AO=5), indices=3, material=0)])], nodes=[dict(mesh=0)], scenes=[dict(nodes=[0])], scene=0)
    json.dump(js, open(path, 'w'), separators=(',', ':'))
if __name__ == '__main__':
    for k in sys.argv[2:] or BIRDS: make(k, sys.argv[1])
