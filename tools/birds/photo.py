"""Plumage from photographs: cuts patches of feathers out of pictures, evens out their light, grows them into larger
sheets that never repeat (image quilting), and lays side views of heads and bills on the model by matched outlines.
Photographs: iNaturalist, CC0 and CC BY only; who took which is in SOURCES (and in the game's credits)."""
import os, numpy as np, cv2
from scipy.interpolate import RBFInterpolator, PchipInterpolator
DIR = os.environ.get('BIRD_PHOTOS', '/home/claude/work/newbirds/orig')
SOURCES = {}
_c = {}
def img(n):
    if n not in _c: _c[n] = cv2.cvtColor(cv2.imread(f'{DIR}/{n}.jpg'), cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    return _c[n]
def lum(a): return a @ np.array([0.30, 0.59, 0.11], np.float32)
def quad(n, q, w, h):
    """patch between four corners: base left, base right, tip right, tip left; feather tips end up pointing down"""
    M = cv2.getPerspectiveTransform(np.float32(q), np.float32([[0, 0], [w, 0], [w, h], [0, h]])); return np.clip(cv2.warpPerspective(img(n), M, (w, h), flags=cv2.INTER_AREA if w < 300 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), 0, 1)
def flat(p, sigma=60, k=0.75):
    """take the photo's own light and shade out, keep the feathers"""
    L = lum(p); b = cv2.GaussianBlur(L, (0, 0), sigma, borderType=cv2.BORDER_REFLECT); return np.clip(p * ((b.mean() / np.maximum(b, 0.02)) ** k)[..., None], 0, 1)
def tone(p, gain=1.0, sat=1.0, gamma=1.0, to=None, k=0.0):
    L = lum(p)[..., None]; p = np.clip(L + (p - L) * sat, 0, 1) ** gamma * gain
    if to is not None: m = p.reshape(-1, 3).mean(0); p = p * (1 - k + k * np.asarray(to, np.float32) / np.maximum(m, 0.02))
    return np.clip(p, 0, 1)
def quilt(srcs, W, H, B=96, seed=0, tries=160, scale=1.0, mirror=False):
    """grow a W x H sheet from patches: blocks picked to agree with their neighbours, joined along the least visible seam"""
    srcs = [cv2.resize(s, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA) if scale != 1 else s for s in srcs]; srcs = [np.asarray(s, np.float32) for s in srcs] + ([np.asarray(s[:, ::-1], np.float32) for s in srcs] if mirror else []); B = min(B, min(min(s.shape[:2]) for s in srcs) - 2)
    ov = max(8, B // 4); st = B - ov; rng = np.random.default_rng(seed); out = np.zeros((H + B, W + B, 3), np.float32)
    def cut(e):                                                      # least-cost path down e
        c = e.copy()
        for i in range(1, len(c)): p = np.pad(c[i - 1], 1, constant_values=1e9); c[i] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
        j = int(c[-1].argmin()); m = np.zeros_like(e)
        for i in range(len(c) - 1, -1, -1):
            m[i, j + 1:] = 1; m[i, j] = 0.5
            if i: lo = max(0, j - 1); j = lo + int(c[i - 1, lo:j + 2].argmin())
        return m
    for y in range(0, H, st):
        for x in range(0, W, st):
            best = None; tgt = out[y:y + B, x:x + B]
            for _ in range(tries if x or y else 1):
                s = srcs[rng.integers(len(srcs))]; j, i = rng.integers(s.shape[0] - B + 1), rng.integers(s.shape[1] - B + 1); b = s[j:j + B, i:i + B]; e = 0
                if x: e += ((b[:, :ov] - tgt[:, :ov]) ** 2).sum()
                if y: e += ((b[:ov] - tgt[:ov]) ** 2).sum()
                if best is None or e < best[0]: best = (e, b)
            b = best[1]; m = np.ones((B, B), np.float32)
            if x: m[:, :ov] = np.minimum(m[:, :ov], cut(((b[:, :ov] - tgt[:, :ov]) ** 2).sum(-1)))
            if y: m[:ov] = np.minimum(m[:ov], cut(((b[:ov] - tgt[:ov]) ** 2).sum(-1).T).T)
            m = cv2.GaussianBlur(m, (0, 0), 0.8)[..., None] if x or y else m[..., None]; out[y:y + B, x:x + B] = tgt * (1 - m) + b * m
    return out[:H, :W]
def look(p, u, v):
    """sample a sheet at u, v in pixels"""
    return cv2.remap(np.asarray(p, np.float32), np.asarray(u, np.float32), np.asarray(v, np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
def side(n, pairs, extra=()):
    """pairs: ((z, y top, y bottom), (px, py) of the top edge, (px, py) of the bottom edge) along the head; returns f(z, y) -> colour"""
    A, P = [], []
    for (z, a, b), t, d in pairs:
        t, d = np.array(t, float), np.array(d, float)
        for k in (0.0, 0.33, 0.67, 1.0): A.append((z, a + (b - a) * k)); P.append(t + (d - t) * (0.04 + 0.92 * k))
    for (z, y), p in extra: A.append((z, y)); P.append(p)
    A = np.array(A); s = 1 / np.ptp(A[:, 0]); f = RBFInterpolator(A * s, np.array(P, float), kernel='thin_plate_spline', smoothing=1e-3)
    def g(z, y):
        c = np.stack([np.ravel(z)[::1], np.ravel(y)], 1) * s; sh = np.shape(z); st = 3; q = f(np.stack([z[::st, ::st].ravel(), y[::st, ::st].ravel()], 1) * s).reshape(*z[::st, ::st].shape, 2).astype(np.float32); q = cv2.resize(q, (sh[1], sh[0]), interpolation=cv2.INTER_LINEAR); return look(img(n), q[..., 0], q[..., 1])
    g.at = lambda z, y: f(np.stack([z.ravel(), y.ravel()], 1) * s).reshape(*z.shape, 2)
    return g
def feather(n, y, left, mid, right, w, h):
    """one lying feather straightened out: outlines and shaft given at heights y; returns w x h, base up"""
    Y = np.linspace(y[0], y[-1], h); l, m, r = (PchipInterpolator(y, q)(Y)[:, None] for q in (left, mid, right)); a = np.linspace(-1, 1, w)[None]; X = np.where(a < 0, m + (m - l) * a, m + (r - m) * a); return look(img(n), X, np.repeat(Y[:, None], w, 1))
def normals(rgb, alpha, k=2.2):
    """a relief for the light to catch: brighter reads as higher, fine detail only"""
    L = lum(rgb).astype(np.float32); L = np.log(L + 0.06); hp = cv2.GaussianBlur(L, (0, 0), 0.9) - cv2.GaussianBlur(L, (0, 0), 14); hp = np.tanh(hp * 1.6) * (alpha > 0.5); gx, gy = cv2.Sobel(hp, cv2.CV_32F, 1, 0, scale=0.25), cv2.Sobel(hp, cv2.CV_32F, 0, 1, scale=0.25); N = np.dstack([-gx * k, gy * k, np.ones_like(gx)]); return N / np.linalg.norm(N, axis=-1, keepdims=True)
