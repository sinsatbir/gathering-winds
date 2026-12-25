"""Bird modelling kit: builds a flying bird feather by feather and paints it, no scans and no AI generator.

A bird is made of
  loft   bodies, bills, legs, train roots: a smooth tube through measured cross-sections
  sheet  the fleshy arm of the wing with its rows of coverts, a thin aerofoil, top and underside painted apart
  card   every flight, tail, scapular and train feather: a cambered strip with its own painted, cut-out vane
all in one mesh with one texture (webp with alpha), saved in the game's glTF JSON.
Units: half the wingspan = 1; x out along the right wing, y up, z towards the tail.
_PART per vertex: 0 body, 1 wing, 2 tail (the wing joints in src/bird-models.js read it).
"""
import json, base64, io, numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter, zoom
import ctypes, os, subprocess, cv2
import photo
_so = '/tmp/bird_ao.so'
if not os.path.exists(_so): subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ao.c'), '-o', _so, '-lm'], check=True)
_ao = ctypes.CDLL(_so)
_barbs = None
def barbs(w, h):
    """the vanes of a real feather (iNaturalist photo 304429172 by Jackson Hu, CC BY), as light and shade only: narrow vane on the left"""
    global _barbs
    if _barbs is None:
        f = photo.feather('magpie-101', [440, 520, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1440], [425, 410, 392, 360, 350, 350, 354, 364, 380, 404, 448, 495], [455, 432, 424, 419, 418, 420, 425, 434, 446, 464, 488, 500], [480, 505, 535, 545, 565, 595, 606, 604, 594, 565, 525, 504], 256, 1200)[150:1110]
        L = photo.lum(f); L = L / cv2.GaussianBlur(L, (0, 0), 22); _barbs = np.clip(L, 0.55, 1.6)
    return cv2.resize(_barbs, (w, h), interpolation=cv2.INTER_AREA)

# ---------------------------------------------------------------- small helpers
def ss(a, b, x): t = np.clip((x - a) / (b - a + 1e-12), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): t = np.asarray(t)[..., None] if np.ndim(a) and np.ndim(t) == np.ndim(a) - 1 or np.ndim(a) == 1 and np.ndim(t) else t; return np.asarray(a) * (1 - t) + np.asarray(b) * t
def C(*c): return np.array(c, float)
def hsh(a, b=0.0, k=0.0): v = np.sin(np.asarray(a) * 127.1 + np.asarray(b) * 311.7 + k * 74.7) * 43758.5453; return v - np.floor(v)
def noise(x, y, k=0.0):
    i, j = np.floor(x), np.floor(y); f, g = x - i, y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g)
    return (hsh(i, j, k) * (1 - f) + hsh(i + 1, j, k) * f) * (1 - g) + (hsh(i, j + 1, k) * (1 - f) + hsh(i + 1, j + 1, k) * f) * g
def fbm(x, y, k=0.0): return noise(x, y, k) * 0.5 + noise(x * 2.1, y * 2.1, k + 1) * 0.3 + noise(x * 4.3, y * 4.3, k + 2) * 0.2

def coverts(q, small, big, split, face, long=2.2, k=0.0, soft=1.0, sa=None):
    """the wing's coverts: small feathers in many rows over the front, then one row of long greater coverts whose bases they hide. face(P, g): colour of the feathers P, g 0 small .. 1 greater"""
    A = Plume(q['x'], q['l'], small * (0.75 + 0.5 * ss(0, split, q['c'])), small * 0.72, long=long, k=k); lb = q['L'] * split; g = ss(-0.004, 0.004, q['l'] - lb - small * 0.55 * np.sqrt(np.clip(1 - (A.a * 0.95) ** 2, 0, 1)) - small * 0.25 * (A.id - 0.5))
    B = Plume(q['x'] + (q['l'] - lb) * 0.10, q['l'] - lb + big * 3, big, q['L'] * (1 - split) * 0.55 + 1e-4, long=1.9, k=k + 3, wob=0.05, round_=0.35)
    sa = soft if sa is None else sa; a = face(A, 0.0) * (A.shade(0.07 * sa, 0.30 * sa, 0.05 * sa, 0.12 * sa) if sa else np.ones_like(A.a))[..., None]; b = face(B, 1.0) * B.shade(0.06 * soft, 0.22 * soft, 0.07)[..., None] * (0.72 + 0.28 * ss(0, small * 1.6, q['l'] - lb))[..., None]; al = 1 - ss(-0.002, 0.001, q['l'] - q['L'] + big * (0.10 + 0.35 * B.id * 0.6 + 0.55 * (1 - np.sqrt(np.clip(1 - B.a ** 2, 0, 1))))); return mix(a, b, g), al

class Plume:
    """overlapping feathers in rows, tips along +v: which feather is on top at (u, v), and where in it we are"""
    def __init__(self, u, v, su, sv, long=2.3, round_=0.5, k=0.0, wob=0.25):
        # u, v in the same unit; su, sv: feather width and row spacing (arrays allowed)
        U = u / su; V = v / sv; V = V + wob * (noise(U * 0.7, V * 0.35, k + 5) - 0.5) * 2
        r0 = np.floor(V); self.id = np.zeros(U.shape); self.a = np.zeros(U.shape); self.t = np.zeros(U.shape); self.edge = np.zeros(U.shape); done = np.zeros(U.shape, bool)
        for d in range(int(np.ceil(long)), -1, -1):
            r = r0 - d; x = U + 0.5 * np.mod(r, 2) + 0.18 * (hsh(r, 3.0, k) - 0.5); c = np.floor(x); a = (x - c - 0.5) * 2          # -1..1 across
            h = hsh(c, r, k); L = long * (0.94 + 0.12 * h); t = (V - r) / L
            tip = 1.0 - round_ * (1 - np.sqrt(np.clip(1 - np.abs(a) ** 2.2, 0, 1))) - 0.0; ins = (t < tip) & (t >= 0) & ~done if d else ~done
            self.id = np.where(ins, h, self.id); self.a = np.where(ins, a, self.a); self.t = np.where(ins, np.clip(t / np.maximum(tip, 0.2), 0, 1), self.t); self.edge = np.where(ins, tip - t, self.edge); done |= ins
        self.vis = np.clip((self.t - (1 - 1.25 / long)) / (1.25 / long), 0, 1)                                                        # 0 where it comes out from under the row in front, 1 at its tip
    def shade(self, fringe=0.1, gap=0.3, barb=0.05, tone=0.12):
        """light and shadow of the laid feathers: dark where one slips under the next, a lit rounded middle, a thin pale fringe"""
        s = (1 - tone / 2 + tone * self.id) * (1 - gap * (1 - ss(0.0, 0.35, self.vis))) * (1 - 0.10 * np.abs(self.a) ** 2)
        s = s * (1 + fringe * ss(0.16, 0.05, self.edge)) * (1 - 0.35 * gap * ss(0.035, 0.0, self.edge))
        return s * (1 - barb * 0.5 + barb * (0.5 + 0.5 * np.sin((self.t * 60 + np.abs(self.a) * 16) * 3.14159))) * (1 + 0.05 * np.exp(-(self.a / 0.09) ** 2))

# ---------------------------------------------------------------- the atlas and the mesh
class Bird:
    def __init__(self, size=2048, k=1.0):
        self.N = size; self.k = k; self.free = [(0, 0, size, size)]; self.img = np.zeros((size, size, 4), np.float32); self.V = []; self.Nn = []; self.UV = []; self.F = []; self.PT = []; self.n = 0; self.pad = 4; self.relief = 2.2
    def region(self, w, h):
        """room in the texture: best short-side fit among the free rectangles"""
        w, h = int(w * self.k), int(h * self.k); p = self.pad; W, H = w + 2 * p, h + 2 * p; fit = [(min(r[2] - W, r[3] - H), i) for i, r in enumerate(self.free) if r[2] >= W and r[3] >= H]; assert fit, 'texture full'
        X, Y = self.free[min(fit)[1]][:2]; new = []
        for (x, y, a, b) in self.free:
            if X >= x + a or X + W <= x or Y >= y + b or Y + H <= y: new.append((x, y, a, b)); continue
            new += [q for q in ((x, y, X - x, b), (X + W, y, x + a - X - W, b), (x, y, a, Y - y), (x, Y + H, a, y + b - Y - H)) if q[2] > 12 and q[3] > 12]
        self.free = [q for i, q in enumerate(new) if not any(j != i and o[0] <= q[0] and o[1] <= q[1] and o[0] + o[2] >= q[0] + q[2] and o[1] + o[3] >= q[1] + q[3] and (o != q or j < i) for j, o in enumerate(new))]; return (X + p, Y + p, w, h)
    def put(self, r, rgb, a=None):
        x, y, w, h = r; p = self.pad; rgba = np.dstack([np.clip(rgb, 0, 1), np.ones((h, w)) if a is None else np.clip(a, 0, 1)])
        self.img[y - p:y + h + p, x - p:x + w + p] = np.pad(rgba, ((p, p), (p, p), (0, 0)), 'edge')
    def uv(self, r, s, t): x, y, w, h = r; return np.stack([(x + 0.5 + s * (w - 1)) / self.N, (y + 0.5 + t * (h - 1)) / self.N], -1)      # s across, t down
    def add(self, P, UV, F, part, N=None):
        P = np.asarray(P, float).reshape(-1, 3); F = np.asarray(F, int).reshape(-1, 3)
        if N is None:
            fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P)
            for k in range(3): np.add.at(N, F[:, k], fn)
        N = np.asarray(N, float).reshape(-1, 3); N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        flip = ((np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]) * N[F].sum(1)).sum(1) < 0); F = np.where(flip[:, None], F[:, ::-1], F)     # winding follows the normals (both sides are lit)
        self.V.append(P); self.Nn.append(N); self.UV.append(np.asarray(UV, float).reshape(-1, 2)); self.F.append(F + self.n); self.PT.append(np.full(len(P), part, float) if np.isscalar(part) else np.asarray(part, float).ravel()); self.n += len(P)
    @staticmethod
    def grid(a, b, flip=False):
        i = np.arange(a - 1)[:, None] * b + np.arange(b - 1)[None]; i = i.ravel(); q = np.stack([i, i + 1, i + b, i + 1, i + b + 1, i + b], 1).reshape(-1, 3); return q[:, ::-1] if flip else q

    # ---- a tube through stations [z, yc, half width, up, down], painted by col(x, y, z, th, s) on its right half (both halves share the paint)
    def loft(self, st, col, res, nz=48, nr=14, part=0, power=2.0, x0=0.0, mirror=False, close=True, bend=None):
        st = np.array(st, float); s = np.r_[0, np.cumsum(np.hypot(np.diff(st[:, 0]), np.diff(st[:, 1])) + 1e-6)]; s /= s[-1]; f = PchipInterpolator(s, st, axis=0)
        def at(S, T):                                                                       # T 0 top .. 1 bottom of the right half
            q = f(S); a = T * np.pi; c, k = np.sin(a), np.cos(a); w = np.sign(c) * np.abs(c) ** (2 / power); v = np.sign(k) * np.abs(k) ** (2 / power)
            P = np.stack([q[..., 2] * w, q[..., 1] + np.where(v > 0, q[..., 3], q[..., 4]) * v, q[..., 0]], -1); return bend(P) if bend else P
        r = self.region(*res); W, H = r[2], r[3]; T, S = np.meshgrid(np.linspace(0, 1, W), np.linspace(0, 1, H)); P = at(S, T)
        dT = np.linalg.norm(np.gradient(P, axis=1), axis=-1) * (W - 1); girth = np.cumsum(np.linalg.norm(np.diff(P, axis=1, prepend=P[:, :1]), axis=-1), 1); along = np.cumsum(np.linalg.norm(np.diff(P, axis=0, prepend=P[:1]), axis=-1), 0)
        out = col(dict(x=P[..., 0], y=P[..., 1], z=P[..., 2], T=T, S=S, g=girth, l=along.mean(1, keepdims=True) + 0 * T, half=dT)); self.put(r, *(out if isinstance(out, tuple) else (out,)))
        zs = np.linspace(0, 1, nz); zs = zs if len(st) < 4 else np.sort(np.r_[zs[1:-1], 0, 1, 0.004, 0.996])
        nz = len(zs); th = np.linspace(-1, 1, nr * 2 + 1); SS, TT = np.meshgrid(zs, th, indexing='ij'); X = at(SS, np.abs(TT)); X[..., 0] *= np.sign(TT) + (TT == 0)
        e = 1e-3; ds = at(np.clip(SS + e, 0, 1), np.abs(TT)) - at(np.clip(SS - e, 0, 1), np.abs(TT)); dt = at(SS, np.abs(TT) + e) - at(SS, np.abs(TT) - e); Nn = np.cross(ds, dt); sg = np.where(TT < 0, -1, 1); Nn[..., 0] *= sg
        cen = f(SS)[..., :2]; outw = np.stack([X[..., 0], X[..., 1] - cen[..., 1], 0 * SS], -1); fl = np.sign((Nn * outw).sum(-1)); fl[fl == 0] = 1; Nn *= fl[..., None]
        for sd in ([1, -1] if mirror else [1]):
            Y = X.copy(); M = Nn.copy(); Y[..., 0] = (Y[..., 0] + x0) * sd; M[..., 0] *= sd; self.add(Y, self.uv(r, np.abs(TT), SS), self.grid(nz, nr * 2 + 1, sd > 0), part, M)
        return f, at

    # ---- one painted feather: returns a region to be used by any number of cards
    def vane(self, w, h, col, wid=None, lead=0.4, tip=0.35, notch=6, barbs=1.0, ragged=0.02, shaft=0.5, k=0.0, loose=0.0):
        """col(a, t) -> rgb, a -1..1 over the full vane, t 0 base..1 tip. wid(t): share of the card's width. lead: where the shaft runs (0..1)."""
        r = self.region(w, h); w, h = r[2:]; A, Tt = np.meshgrid(np.linspace(-1, 1, w), np.linspace(0, 1, h)); W = np.ones_like(Tt) if wid is None else wid(Tt)
        W = W * np.sqrt(np.clip(1 - np.clip((Tt - (1 - tip)) / tip, 0, 1) ** 2.4, 0, 1)); sh = (lead * 2 - 1) * (0.35 + 0.65 * W); side = A - sh; hw = np.where(side > 0, W * (1 - lead) * 2, W * lead * 2); a = side / np.maximum(hw, 1e-4)
        rgb = np.array(np.broadcast_to(col(a, Tt), (h, w, 3)), float); ang = Tt * h / 3.2 - np.abs(side) * w * 0.22; bb = globals()['barbs'](256, h); ix = np.clip((a * np.where(a > 0, 1 - 0.40, 0.40) + 0.40) * 255, 0, 255); bb = photo.look(bb, ix, np.repeat(np.arange(h)[:, None], w, 1)); rgb *= (bb ** (1.25 * barbs))[..., None]; rgb *= (0.90 + 0.2 * fbm(a * 2 + k, Tt * 9, k))[..., None]
        rgb *= (0.86 + 0.14 * ss(0, 0.5, 1 - np.abs(a)))[..., None] * (0.8 + 0.2 * ss(0.0, 0.25, Tt))[..., None]
        s = np.exp(-(side * w / 2 / (0.7 + 1.1 * (1 - Tt))) ** 2) * shaft; rgb = rgb * (1 - s[..., None]) + (rgb * 1.3 + 0.04) * s[..., None]
        cut = ragged * (noise(Tt * notch * 3, np.sign(side) * 3 + k, k) - 0.3) + ragged * 1.5 * (noise(Tt * h / 4, np.sign(side) * 7 + k, k + 2) - 0.5); al = ss(1.0, 1.0 - 5.0 / np.maximum(w * W, 4), np.abs(a) + cut)
        if loose: al = np.where(np.abs(side) * w / 2 < 1.6, np.maximum(al, ss(1.0, 0.985, Tt)), al * (1 - loose * ss(0.25, 0.9, np.abs(a)) * (hsh(np.floor(ang * 0.42 + 0.5 * np.sign(side)), k) > 0.42)))
        self.put(r, rgb, al); return r
    # ---- a card along a curved shaft: base, tip (3-vectors), full width; bow: how far the shaft bends sideways and down; up: the card's upper side
    def card(self, r, base, tip, width, n=6, bow=0.0, droop=0.0, camber=0.06, twist=0.0, up=(0, 1, 0), part=1, both=True, v0=0.0, flipu=False, across=3):
        base, tip, up = map(lambda q: np.asarray(q, float), (base, tip, up)); d = tip - base; L = np.linalg.norm(d); d = d / L; side = np.cross(up, d); side /= np.linalg.norm(side); u = np.cross(d, side)
        if twist: side, u = side * np.cos(twist) + u * np.sin(twist), u * np.cos(twist) - side * np.sin(twist)
        t = np.linspace(0, 1, n)[:, None]; a = np.linspace(-1, 1, across)[None]; b = 4 * t * (1 - t); P = base + d * (t * L)[..., None] + side * (bow * L * b)[..., None] - u * (droop * L * t ** 2)[..., None]
        P = P + side * (a * width / 2)[..., None] - u * (camber * width * a ** 2)[..., None]; Nn = u + side * (2 * camber * 2 * a * np.ones_like(t))[..., None]
        for sd in ([1, -1] if both else [1]):
            Q = P * [sd, 1, 1]; M = Nn * [sd, 1, 1]; s = (a * np.ones_like(t) + 1) / 2; s = 1 - s if flipu else s
            self.add(Q, self.uv(r, s, v0 + (1 - v0) * t * np.ones_like(a)), self.grid(n, across, sd < 0), part, M)

    # ---- the arm of the wing: LE(u), TE(u) in z, thickness th(u), height y(u); painted by top(u, c, x, l) and under(...)
    def sheet(self, xs, LE, TE, th, yy, top, under, res, nu=26, nc=9):
        c = np.linspace(0, 1, nc) ** 1.3; prof = lambda c: 1.9 * np.sqrt(np.clip(c, 0, 1)) * (1 - c) ** 1.15
        for sg, paint in ((1, top), (-1, under)):
            r = self.region(*res); U, Tq = np.meshgrid(np.linspace(0, 1, r[2]), np.linspace(0, 1, r[3])); Cc = Tq ** 1.7; X = np.interp(U, np.linspace(0, 1, 200), xs(np.linspace(0, 1, 200))); chord = TE(U) - LE(U); hy = th(U) * prof(Cc) * (1.0 if sg > 0 else 0.45); l = np.cumsum(np.hypot(np.diff(Cc * chord, axis=0, prepend=0), np.diff(hy, axis=0, prepend=0)), 0); o = paint(dict(u=U, c=Cc, x=X, l=l, chord=chord, L=l[-1:])); self.put(r, *(o if isinstance(o, tuple) else (o,)))
            uu = np.linspace(0, 1, nu); u, cc = np.meshgrid(uu, c, indexing='ij'); z = LE(u) + (TE(u) - LE(u)) * cc; t = th(u); y = yy(u) + sg * t * prof(cc) * (1.0 if sg > 0 else 0.45) + 0.35 * t * np.sin(np.pi * np.clip(cc * 1.1, 0, 1)); P = np.stack([xs(u), y, z], -1)
            du = np.gradient(P, axis=0); dc = np.gradient(P, axis=1); M = np.cross(dc, du); M *= np.where(M[..., 1:2] * sg < 0, -1, 1)
            for sd in (1, -1): self.add(P * [sd, 1, 1], self.uv(r, u, cc ** (1 / 1.7)), self.grid(nu, nc), 1, M * [sd, 1, 1])

    def tuft(self, w, h, sheet, hairs=70, spread=0.8, k=0, thick=3):
        """a lock of loose filaments cut out of a sheet of plumage"""
        r = self.region(w, h); w, h = r[2:]; q = 4; a = np.zeros((h * q, w * q), np.uint8); rng = np.random.default_rng(k)
        for _ in range(hairs):
            x0 = w * q * (0.5 + rng.normal(0, 0.13)); L = h * q * rng.uniform(0.55, 0.99); dx = w * q * 0.5 * spread * rng.normal(0, 0.45) + (x0 - w * q / 2) * 1.1; c = rng.normal(0, 0.12) * w * q; t = np.linspace(0, 1, 14); pts = np.stack([x0 + dx * t + c * np.sin(np.pi * t), L * t], 1)
            for i in range(13): cv2.line(a, tuple(int(v) for v in pts[i]), tuple(int(v) for v in pts[i + 1]), 255, max(1, int(thick * q * (1 - 0.75 * t[i]))), cv2.LINE_AA)
        al = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA) / 255.0; X, Yy = np.meshgrid(np.arange(w), np.arange(h)); rgb = photo.look(sheet, X + 40 * k, Yy) * (0.72 + 0.4 * Yy / h)[..., None]; self.put(r, rgb, al ** 0.7); return r
    def ball(self, c, rad, col, res=48, squash=0.5, both=True, part=0, axis=None):
        r = self.region(res, res); res = r[2]; a, b = np.meshgrid(np.linspace(-1, 1, res), np.linspace(-1, 1, res)); self.put(r, col(a, b)); n = 9; th, ph = np.meshgrid(np.linspace(0, np.pi / 2, n // 2 + 2), np.linspace(0, 2 * np.pi, 15), indexing='ij'); ax = np.asarray(axis if axis is not None else (1, 0.1, -0.12), float); ax /= np.linalg.norm(ax)
        e1 = np.cross([0, 1, 0], ax); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1); u, v = np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph); P = np.asarray(c) + rad * (e1 * u[..., None] + e2 * v[..., None] + ax * (np.cos(th) * squash)[..., None]); M = e1 * u[..., None] + e2 * v[..., None] + ax * np.cos(th)[..., None]
        for sd in ([1, -1] if both else [1]): self.add(P * [sd, 1, 1], self.uv(r, (u + 1) / 2, (1 - v) / 2), self.grid(*u.shape, sd < 0), part, M * [sd, 1, 1])

    def save(self, path, title, quality=84, size=None):
        V, N, UV, F, PT = (np.concatenate(q) for q in (self.V, self.Nn, self.UV, self.F, self.PT)); h = np.abs(V[:, 0]).max(); V = V / h
        ao = np.ones(len(V), np.float32); f32 = lambda q: np.ascontiguousarray(q, np.float32).ctypes.data_as(ctypes.POINTER(ctypes.c_float)); Fi = np.ascontiguousarray(F, np.int32); _ao.ao.argtypes = [ctypes.c_int, ctypes.POINTER(ctypes.c_float), ctypes.POINTER(ctypes.c_float), ctypes.c_int, ctypes.POINTER(ctypes.c_int), ctypes.c_int, ctypes.c_float, ctypes.POINTER(ctypes.c_float)]
        VV, NN = np.ascontiguousarray(V, np.float32), np.ascontiguousarray(N, np.float32); _ao.ao(len(V), f32(VV), f32(NN), len(F), Fi.ctypes.data_as(ctypes.POINTER(ctypes.c_int)), 72, 0.30, ao.ctypes.data_as(ctypes.POINTER(ctypes.c_float)))
        im = self.img.copy(); nrm = photo.normals(im[..., :3], im[..., 3], self.relief); a = im[..., 3:]; hole = a < 0.5; rgb = im[..., :3]                                       # colour bleeds out under the cut-outs, so no dark fringe
        w = gaussian_filter((~hole).astype(np.float32), (3, 3, 0)); bl = gaussian_filter(np.where(hole, 0, rgb), (3, 3, 0)) / np.maximum(w, 1e-3); im[..., :3] = np.where(hole & (w > 0.002), bl, rgb)
        im = Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA'); im = im if not size else im.resize((size, size), Image.LANCZOS); bb = io.BytesIO(); im.save(bb, 'WEBP', quality=quality, alpha_quality=80, method=6, exact=True); nb = io.BytesIO(); Image.fromarray(((nrm * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8), 'RGB').resize((self.N // 2,) * 2, Image.BOX).save(nb, 'WEBP', quality=82, method=6)
        idx = F.astype(np.uint16 if len(V) < 65536 else np.uint32); blobs = [V.astype(np.float32).tobytes(), N.astype(np.float32).tobytes(), UV.astype(np.float32).tobytes(), idx.tobytes(), PT.astype(np.float32).tobytes(), ao.tobytes()]; off = []; o = 0
        for b in blobs: off.append(o); o = (o + len(b) + 3) // 4 * 4
        data = bytearray(o)
        for b, f in zip(blobs, off): data[f:f + len(b)] = b
        n = len(V); acc = lambda i, t, c, k, **e: dict(bufferView=i, componentType=c, count=k, type=t, **e)
        js = dict(asset=dict(version='2.0', generator='Gathering Winds tools/birds (' + title + ')'), buffers=[dict(byteLength=len(data), uri='data:application/octet-stream;base64,' + base64.b64encode(bytes(data)).decode())], bufferViews=[dict(buffer=0, byteOffset=f, byteLength=len(b)) for b, f in zip(blobs, off)],
                  accessors=[acc(0, 'VEC3', 5126, n, min=V.min(0).tolist(), max=V.max(0).tolist()), acc(1, 'VEC3', 5126, n), acc(2, 'VEC2', 5126, n), acc(3, 'SCALAR', 5123 if idx.dtype == np.uint16 else 5125, idx.size), acc(4, 'SCALAR', 5126, n), acc(5, 'SCALAR', 5126, n)],
                  images=[dict(mimeType='image/webp', uri='data:image/webp;base64,' + base64.b64encode(q.getvalue()).decode()) for q in (bb, nb)], textures=[dict(source=0), dict(source=1)], materials=[dict(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0), normalTexture=dict(index=1), alphaMode='MASK', doubleSided=True)],
                  meshes=[dict(primitives=[dict(attributes=dict(POSITION=0, NORMAL=1, TEXCOORD_0=2, _PART=4, _AO=5), indices=3, material=0)])], nodes=[dict(mesh=0)], scenes=[dict(nodes=[0])], scene=0)
        json.dump(js, open(path, 'w'), separators=(',', ':')); print(title, 'verts', n, 'tris', len(F), 'texture KB', len(bb.getvalue()) // 1024, len(nb.getvalue()) // 1024, 'ao', ao.min().round(2), ao.mean().round(2), 'z', V[:, 2].min().round(2), V[:, 2].max().round(2)); return im

# ---------------------------------------------------------------- a whole wing from a few measurements
def wing(B, sh=(0.05, 0.02, -0.10), elbow=(0.24, 0.045, 0.02), wrist=(0.50, 0.03, -0.10), hand=(0.70, 0.02, -0.06), np_=10, a0=8, a1=74, plen=None, ns=13, sec_te=None, pcol=None, scol=None, top=None, under=None, cov=0.5, covh=0.3,
         pw=0.075, sw=0.075, thick=0.05, finger=0.55, strip=(40, 384), res=(900, 300), round_hand=False, seed=1.0, sag=0.02, body_te=0.22, tert=None, pstrips=None, root=0.8, rdrop=0.03):
    """primaries fan from the hand (outermost first, a0..a1 degrees back from straight out, lengths plen), secondaries hang from the forearm to the trailing edge sec_te(x); the arm with its coverts covers their roots"""
    sh, elbow, wrist, hand = map(np.array, (sh, elbow, wrist, hand)); plen = np.interp(np.linspace(0, 1, np_), np.linspace(0, 1, len(plen)), plen); rng = np.random.default_rng(int(seed * 100))
    lead = lambda q: 0.24 + 0.22 * q; emarg = lambda q: (lambda t: 1 - finger * (1 - ss(0.35, 0.9, q)) * ss(0.36, 0.55, t))
    base = []; tips = []
    for i in range(np_):
        q = i / (np_ - 1); b = hand + (wrist - hand) * (0.08 + 0.92 * q) + [0, -0.004, 0.012]; a = np.radians(a0 + (a1 - a0) * q ** 0.92 + rng.normal(0, 0.7)); L = plen[i] * (1 + rng.normal(0, 0.012)); base.append(b); tips.append(b + [np.cos(a) * L, 0.012 * (1 - q) - sag * (1 - q), np.sin(a) * L])
        r = B.vane(strip[0], strip[1], lambda A, t, q=q, i=i: pcol(A, t, q, i), wid=emarg(q), lead=lead(q), tip=0.16 + 0.12 * q, k=seed + i)
        B.card(r, base[-1] + [0, 0.0012 * i, 0], tips[-1] + [0, 0.0012 * i, 0], pw * (1.0 + 0.25 * q), n=10, bow=-0.045 * (1 - 0.5 * q) + rng.normal(0, 0.006), droop=-0.05 * (1 - 0.75 * q) + rng.normal(0, 0.012), twist=0.09, camber=0.08, flipu=True)
    last_te = tips[-1]
    for j in range(ns):
        q = j / (ns - 1); f = elbow + (wrist - elbow) * (1 - q * 1.0) if q < 0.72 else elbow + (sh + [0.05, 0, 0.05] - elbow) * ((q - 0.72) / 0.28)
        f = np.array([np.interp(q, [0, 0.72, 1], [wrist[0], elbow[0], sh[0] + 0.045]), np.interp(q, [0, 0.72, 1], [wrist[1], elbow[1], sh[1] + 0.02]), np.interp(q, [0, 0.72, 1], [wrist[2] + 0.02, elbow[2] + 0.0, sh[2] + 0.12])]); lean = np.radians(np.interp(q, [0, 0.5, 1], [90 - a1 - 4 if a1 < 86 else 4, 6, -2])); zt = sec_te(f[0]) + rng.normal(0, 0.0075)
        t = np.array([f[0] + np.tan(lean) * (zt - f[2]), f[1] - 0.022 - 0.008 * q, zt]); key = j % 4; r = B.vane(strip[0], int(strip[1] * 0.7), lambda A, t_, q=q, j=j: scol(A, t_, q, j), lead=0.42, tip=0.2, k=seed + 20 + j) if j < 9 or j % 2 == 0 else r
        B.card(r, f + [0, 0.012 + 0.0012 * j - 0.012, 0], t + [0, 0.0012 * j, 0], sw * (1 + rng.normal(0, 0.04)), n=6, bow=-0.03 + rng.normal(0, 0.008), droop=0.05 + rng.normal(0, 0.015), twist=0.09, camber=0.09, flipu=True)
    ub = np.array([0, 0.3, 0.62, 0.86, 1.0]); xk = np.array([sh[0] - 0.045, elbow[0], wrist[0], hand[0], hand[0] + 0.12]); X = PchipInterpolator(ub, xk)
    mid = elbow[2] - 0.0; LE = PchipInterpolator(ub, [sh[2] - 0.02, (sh[2] + wrist[2]) / 2 + 0.015, wrist[2] - 0.028, hand[2] - 0.022, hand[2] + 0.004]); wt = np.interp(0, [0, 1], [0, 0]); zr = sec_te(wrist[0]); pt = base[3] + (tips[3] - base[3]) * covh
    TE = PchipInterpolator(ub, [sh[2] + (sec_te(sh[0]) - sh[2]) * (cov + 0.1), LE(0.3) + (sec_te(elbow[0]) - LE(0.3)) * (cov + 0.02), LE(0.62) + (zr - LE(0.62)) * cov, hand[2] + (0.12 if not round_hand else 0.13), hand[2] + 0.03])
    Th = PchipInterpolator(ub, [thick * root, thick * 0.8, thick * 0.5, thick * 0.28, thick * 0.1]); Y = PchipInterpolator(ub, [sh[1] - rdrop, elbow[1], wrist[1], hand[1], hand[1] - 0.002]); B.sheet(X, LE, TE, Th, Y, top, under, res)
    return dict(X=X, LE=LE, TE=TE, tips=tips)

def tail(B, col, n=12, z0=0.2, y0=0.0, L=0.22, spread=24, w=0.07, prof=None, tip=0.25, strip=(44, 320), droop=0.03, x0=0.012, ragged=0.02, up=0.0, k=60.0, loose=0.0, part=2, bow=0.0):
    """n tail feathers, the middle pair on top"""
    h = n // 2
    for i in range(h):                                         # 0 middle .. h-1 outermost
        q = i / max(1, h - 1); a = np.radians(spread * (0.06 + 0.94 * q)); l = L * (prof(q) if prof else 1); b = np.array([x0 + 0.02 * q, y0 - 0.0035 * i, z0]); t = b + [np.sin(a) * l, up * l, np.cos(a) * l]
        r = B.vane(strip[0], strip[1], lambda A, T, q=q, i=i: col(A, T, q, i), lead=0.5 - 0.20 * q, tip=tip, ragged=ragged, k=k + i, loose=loose); B.card(r, b, t, w, n=7, twist=0.07, camber=0.09, droop=droop, part=part, bow=bow * q, flipu=True)
