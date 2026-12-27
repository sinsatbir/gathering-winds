"""Feathers you can feel, for the birds that came with a flat painted skin.
What is painted becomes relief (a dark line between two feathers is a groove); where the paint is plain, feathers are laid the way they grow:
small round ones over the body, rows of coverts on the arm, long vanes with a shaft fanning from the wrist and the tail. Also how much sky each point sees.
Usage: python3 relief.py in.gltf.json out.gltf.json shoulder tailZ       (always from the flat model: running it on its own output would double the effect)"""
import sys, json, base64, io, os, ctypes, subprocess, numpy as np, cv2
from PIL import Image
src, dst, SH, TZ = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]); here = os.path.dirname(os.path.abspath(__file__)); N = 1024
g = json.load(open(src)); assert len(g['images']) == 1, 'already has relief'
buf = base64.b64decode(g['buffers'][0]['uri'].split(',', 1)[1])
def acc(i): a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; return np.frombuffer(buf, {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a['componentType']], a['count'] * {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], -1)
pr = g['meshes'][0]['primitives'][0]; at = pr['attributes']; P = acc(at['POSITION']).astype(np.float32); NO = acc(at['NORMAL']).astype(np.float32); UV = acc(at['TEXCOORD_0']); F = acc(pr['indices']).reshape(-1, 3).astype(np.int32)
S = np.abs(P[:, 0]).max(); Q = P / S
# ---- where on the bird is each dot of the skin
pos = np.zeros((N, N, 3), np.float32); hit = np.zeros((N, N), bool); T = UV * N - 0.5
for f in F:
    t = T[f]; x0, y0 = np.floor(t.min(0)).astype(int); x1, y1 = np.ceil(t.max(0)).astype(int); x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, N - 1), min(y1, N - 1)
    if x1 < x0 or y1 < y0: continue
    X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); a, b, c = t; d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(d) < 1e-9: continue
    u = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d; v = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d; w = 1 - u - v; m = (u > -0.03) & (v > -0.03) & (w > -0.03)
    p = u[..., None] * Q[f[0]] + v[..., None] * Q[f[1]] + w[..., None] * Q[f[2]]; pos[y0:y1 + 1, x0:x1 + 1][m] = p[m]; hit[y0:y1 + 1, x0:x1 + 1] |= m
x, y, z = np.abs(pos[..., 0]), pos[..., 1], pos[..., 2]; rng = np.random.default_rng(7); R = rng.random((512, 512)).astype(np.float32)
hsh = lambda i, j: R[np.mod(np.floor(i).astype(int), 512), np.mod(np.floor(j).astype(int), 512)]; ss = lambda a, b, t: (lambda q: q * q * (3 - 2 * q))(np.clip((t - a) / (b - a), 0, 1))
# ---- anatomy, read off the mesh: leading and trailing edge along the span, the wrist, the body's axis and girth
ax = np.abs(Q[:, 0]); B = np.linspace(SH, 0.98, 26); tail = (Q[:, 2] > TZ) & (ax < 0.5); le, te = [], []
for b in B:
    m = (np.abs(ax - b) < 0.035) & ~tail; m = m if m.sum() > 3 else np.abs(ax - b) < 0.06; le.append(np.percentile(Q[m, 2], 3)); te.append(np.percentile(Q[m, 2], 97))
sm = lambda a: np.convolve(np.pad(a, 2, 'edge'), np.ones(5) / 5, 'valid'); le, te = sm(np.array(le)), sm(np.array(te)); LE, TE = np.interp(x, B, le), np.interp(x, B, te); c = np.clip((z - LE) / np.maximum(TE - LE, 0.02), 0, 1.1)
k = (B > 0.32) & (B < 0.7); xw = float(B[k][np.argmin(le[k])]); xw = float(np.clip(xw, 0.36, 0.62)); zw = float(np.interp(xw, B, le) + 0.3 * (np.interp(xw, B, te) - np.interp(xw, B, le)))
zb = np.linspace(Q[:, 2].min(), Q[:, 2].max(), 60); cy, rad = [], []
for q in zb: m = (np.abs(Q[:, 2] - q) < 0.025) & (ax < SH * 1.1); m = m if m.any() else np.abs(Q[:, 2] - q) < 0.08; cy.append((Q[m, 1].min() + Q[m, 1].max()) / 2 if m.any() else 0); rad.append((Q[m, 1].max() - Q[m, 1].min()) / 2 if m.any() else 0)
CY, RA = np.interp(z, zb, sm(np.array(cy))), np.interp(z, zb, sm(np.array(rad)))
isT = (z > TZ - 0.02) & (x < 0.5); isW = (x > SH) & ~isT
# ---- the feathers
def scales(i, j):      # i across, j towards the tip; rounded feathers, each lying over the next one down
    j0 = np.floor(j); i = i + 0.5 * np.mod(j0, 2) + 0.18 * hsh(j0, j0 * 0 + 3); f, r = i - np.floor(i), j - j0; tip = 0.68 + 0.27 * np.cos((f - 0.5) * 3.0) + 0.05 * (hsh(i, j) - 0.5); return np.where(r < tip, 0.35 + 0.65 * r / tip + 0.07 * np.exp(-((f - 0.5) / 0.07) ** 2), 0.35 * (r - tip) / (1.02 - tip + 1e-3)) + 0.12 * (hsh(i, j + 9) - 0.5)
def vanes(s, along):      # side by side, each one tucked under its neighbour, with a shaft
    s = s + 0.10 * np.sin(s * 1.7) * 0.5; f = s - np.floor(s); return 0.75 * ss(0.0, 0.14, f) * (1 - 0.45 * f) + 0.34 * np.exp(-((f - 0.42) / 0.05) ** 2) * (1 - 0.6 * along) + 0.10 * (hsh(s, s * 0 + 5) - 0.5)
th = np.arctan2(z - zw, np.maximum(x - xw, -0.02) + 0.02); hand = (x > xw - 0.03) & (z > zw - 0.02 + 0.1 * (x - xw)); s1 = th / (np.pi / 2) * 10; s2 = (x + 0.10 * c) * 26
cc = 0.50 - 0.16 * ss(xw - 0.1, 0.95, x); H = np.zeros((N, N), np.float32)
fl = np.where(hand, vanes(s1, c), vanes(s2 + 100, c)); cov = scales(x * 30, c / cc * 5.2)
body_r = np.maximum(RA, 0.02); phi = np.arctan2(pos[..., 0], y - CY); size = 0.020 + 0.022 * ss(0.03, 0.12, RA); zr = np.cumsum(1 / np.interp(np.linspace(-2, 2, 4000), zb, 0.020 + 0.022 * ss(0.03, 0.12, sm(np.array(rad))))) * (4 / 4000); bod = scales(phi / (2 * np.pi) * 26 + 200, np.interp(z, np.linspace(-2, 2, 4000), zr))
tw = np.arctan2(pos[..., 0], z - (TZ - 0.16)); tm = isT & hit; tmax = np.percentile(np.abs(tw[tm]), 97) if tm.sum() > 50 else 0.3; tl = vanes(tw / max(tmax, 0.08) * 6 + 300, np.clip((z - TZ) / 0.3, 0, 1))
H = np.where(isW, cov * (1 - ss(cc - 0.02, cc + 0.02, c)) + fl * ss(cc - 0.02, cc + 0.02, c), bod); H = np.where(isT, tl, H).astype(np.float32); feathered = np.where(isW | isT, 1.0, ss(0.018, 0.036, RA)).astype(np.float32) * hit
# ---- what the paint already shows
im = np.asarray(Image.open(io.BytesIO(base64.b64decode(g['images'][0]['uri'].split(',', 1)[1]))).convert('RGB').resize((N, N), Image.LANCZOS)).astype(np.float32) / 255; L = np.log(im @ np.float32([0.3, 0.55, 0.15]) + 0.05); gb = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
hp = gb(L, 0.8) - gb(L, 11); en = np.sqrt(gb(hp * hp, 14)); plain = (1 - ss(0.05, 0.15, en)).astype(np.float32); painted = np.tanh(hp / np.maximum(en, 0.05) * 0.7)
inner = cv2.erode(hit.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32); add = plain * feathered
def grad(h): return cv2.Sobel(h, cv2.CV_32F, 1, 0, scale=0.125), cv2.Sobel(h, cv2.CV_32F, 0, 1, scale=0.125)
hs = gb(H, 0.7); a, b = grad(hs); a2, b2 = grad(painted.astype(np.float32)); lim = lambda q, m: np.tanh(q * m) ; w1, w2 = add * inner, (1 - 0.75 * add) * inner
gx, gy = lim(a, 3.4) * w1 * 0.8 + lim(a2, 1.5) * w2 * 0.75, lim(b, 3.4) * w1 * 0.8 + lim(b2, 1.5) * w2 * 0.75; nn = np.dstack([-gx, gy, np.ones_like(gx)]); nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
col = im * (1 + (add * inner * 0.26)[..., None] * (hs - gb(hs, 9))[..., None]); col = np.clip(col, 0, 1)
def web(a, q): bb = io.BytesIO(); Image.fromarray((a * 255 + 0.5).astype(np.uint8)).save(bb, 'WEBP', quality=q, method=6); return 'data:image/webp;base64,' + base64.b64encode(bb.getvalue()).decode()
g['images'] = [dict(mimeType='image/webp', uri=web(col, 90)), dict(mimeType='image/webp', uri=web(nn * 0.5 + 0.5, 82))]
# ---- the sky each point sees
so = '/tmp/ao.so'
if not os.path.exists(so): subprocess.run(['gcc', '-O3', '-march=native', '-shared', '-fPIC', f'{here}/ao.c', '-o', so, '-lm'], check=True)
ao = np.zeros(len(P), np.float32); fp = lambda a: a.ctypes.data_as(ctypes.c_void_p); q32 = np.ascontiguousarray(Q); ctypes.CDLL(so).ao(len(P), fp(q32), fp(np.ascontiguousarray(NO)), len(F), fp(np.ascontiguousarray(F)), 96, ctypes.c_float(0.35), fp(ao))
data = bytearray(buf); data += b'\0' * (-len(data) % 4); o = len(data); data += ao.tobytes(); g['bufferViews'].append(dict(buffer=0, byteOffset=o, byteLength=ao.nbytes)); g['accessors'].append(dict(bufferView=len(g['bufferViews']) - 1, componentType=5126, count=len(ao), type='SCALAR')); at['_AO'] = len(g['accessors']) - 1
g['buffers'] = [dict(byteLength=len(data), uri='data:application/octet-stream;base64,' + base64.b64encode(bytes(data)).decode())]; g['textures'] = [dict(source=0, sampler=0), dict(source=1, sampler=0)]; g['materials'][0]['normalTexture'] = dict(index=1); g['asset']['generator'] += '; relief: Gathering Winds tools/birds'
json.dump(g, open(dst, 'w'), separators=(',', ':')); print(os.path.basename(dst), f'{os.path.getsize(src) >> 10} -> {os.path.getsize(dst) >> 10} KB  plain {add[hit].mean():.2f}  sky {ao.mean():.2f}  wrist {xw:.2f}')
