# Hong Kong: the ground close up. The Lands Department's own ground photo (one picture per 750 x 600 m sheet, 10 cm a dot; outside the photographed heart 20 cm)
#   hongkong_ground.py <raw> <city dir>      raw: sheets.json, <sheet>.terr.jpg, core.json, H.npy (5 m heights), pics.json
#   -> city/g/<i>-<j>.webp (squares of 100 m), g/list.json; city/{a,b}/<sheet picture>.webp without its blue shadows; the land of the sheets round the heart as meshes (land.json, read by hongkong_lod.mjs)
import sys, os, json, glob, numpy as np, cv2
W = np.array([.11, .59, .30], np.float32)
def unshade(a, px, aim=0.15, power=0.80):      # a: BGR, px: metres a dot. Shade painted into the photo is lifted towards sunlit ground and loses its blue
    f = (a / 255.0).astype(np.float32) ** 2.2; k = max(1, int(round(0.4 / px))); s = cv2.resize(f, None, fx=1 / k, fy=1 / k, interpolation=cv2.INTER_AREA) if k > 1 else f
    s = cv2.max(cv2.bilateralFilter(np.clip(s, 0, .6) ** (1 / 2.2), 9, 0.10, 3.0), 0.02) ** 2.2      # (edges of shadows stay where they are)
    L = s @ W; b, g, r = [s[..., i] for i in range(3)]; leaf = np.clip((g / np.maximum(np.maximum(r, b), 1e-3) - 1.03) * 9, 0, 1); leaf = cv2.GaussianBlur(leaf, (0, 0), 2.0)
    k1 = np.clip(aim / np.maximum(L, 0.012), 1, 5.0) ** (power * (1 - 0.72 * leaf)); sh = np.clip((k1 - 1) / 1.2, 0, 1) * (1 - leaf)
    grey = (L[..., None] / np.maximum(s, 1e-3)) * np.array([0.93, 0.99, 1.05], np.float32); hue = 1 + (np.clip(grey, 0.6, 1.8) - 1) * (sh * 0.55)[..., None]
    G = cv2.resize((k1[..., None] * hue).astype(np.float32), (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR); return (np.clip(f * G, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)
if __name__ == "__main__":
    RAW, CITY = sys.argv[1], sys.argv[2]; os.makedirs(CITY + "/g", exist_ok=True)
    S = json.load(open(RAW + '/sheets.json')); core = json.load(open(RAW + '/core.json')); H = np.load(RAW + '/H.npy'); n = 60; done = set(json.load(open(CITY + '/g/list.json'))) if os.path.exists(CITY + '/g/list.json') and '--more' in sys.argv else set()
    box = {}
    for p in sorted(glob.glob(RAW + '/*.terr.jpg')): s = os.path.basename(p)[:-9]; e0, n0, e1, n1 = S[s]['bb']; box[s] = (e0 - 834875, 815600 - n1, e1 - 834875, 815600 - n0)
    acc, cnt = {}, {}; ROUTE = np.array(json.load(open(CITY + '/../meta.json'))['route'], float); ROUTE = np.concatenate([ROUTE[k] + (ROUTE[k + 1] - ROUTE[k]) * np.linspace(0, 1, 30)[:, None] for k in range(len(ROUTE) - 1)]); close = lambda i, j: np.hypot(ROUTE[:, 0] - (i * 100 - 2950), ROUTE[:, 1] - (j * 100 - 2950)).min() < 650      # (where the birds are led)
    for s, (x0, z0, x1, z1) in box.items():
        if all(j * n + i in done for j in range(int((z0 + 3000) // 100), int(-(-(z1 + 3000) // 100))) for i in range(int((x0 + 3000) // 100), int(-(-(x1 + 3000) // 100))) if 0 <= i < n and 0 <= j < n): continue
        a = cv2.imread(f'{RAW}/{s}.terr.jpg'); px = 750 / a.shape[1]; a = unshade(a, px); full = px < 0.15; P = 1024 if full else 512; print(s, a.shape, round(px, 3), flush=True)
        cv2.imwrite(f'{RAW}/{s}.flat.jpg', cv2.resize(a, (2048, 1638), interpolation=cv2.INTER_AREA), [1, 92])
        for j in range(int((z0 + 3000) // 100), int(-(-(z1 + 3000) // 100))):
            for i in range(int((x0 + 3000) // 100), int(-(-(x1 + 3000) // 100))):
                if not (0 <= i < n and 0 <= j < n) or not close(i, j): continue
                X, Z, m = i * 100 - 3000, j * 100 - 3000, 100 / P; u = ((X + (np.arange(P) + .5) * m - x0) / 750 * a.shape[1] - .5).astype(np.float32); v = ((Z + (np.arange(P) + .5) * m - z0) / 600 * a.shape[0] - .5).astype(np.float32)
                iu, iv = np.nonzero((u >= -1) & (u <= a.shape[1]))[0], np.nonzero((v >= -1) & (v <= a.shape[0]))[0]
                if len(iu) < 2 or len(iv) < 2: continue
                mu, mv = np.meshgrid(u[iu], v[iv]); q = cv2.remap(a, mu, mv, cv2.INTER_AREA if px < m * .8 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); k = j * n + i; whole = len(iu) == P and len(iv) == P
                if whole: T = q
                else:      # a square that lies on two or four sheets
                    if k not in acc: acc[k] = np.zeros((1024, 1024, 3), np.uint8); cnt[k] = np.zeros((1024, 1024), bool)
                    f = 1024 // P; q = cv2.resize(q, None, fx=f, fy=f, interpolation=cv2.INTER_CUBIC) if f > 1 else q; y, x = iv[0] * f, iu[0] * f; new = ~cnt[k][y:y + q.shape[0], x:x + q.shape[1]] if not full else np.ones(q.shape[:2], bool)
                    acc[k][y:y + q.shape[0], x:x + q.shape[1]][new] = q[new]; cnt[k][y:y + q.shape[0], x:x + q.shape[1]] = True
                    if cnt[k].mean() < 0.999: continue
                    T = acc.pop(k); cnt.pop(k)
                if T.std() < 2 or (H[j * 20:j * 20 + 20, i * 20:i * 20 + 20] < -5).all(): continue      # (only sea)
                cv2.imwrite(f'{CITY}/g/{i}-{j}.webp', T, [cv2.IMWRITE_WEBP_QUALITY, 76]); done.add(k)
    for k in acc:      # at the rim of what is known: the coarse photo fills the rest
        i, j = k % n, k // n; t = cv2.imread(f'{CITY}/../tiles_hi/{i // 10}-{5 - j // 10}.webp')
        if t is None or cnt[k].mean() < 0.3: continue
        q = t.shape[0] / 10; c = cv2.resize(t[int((j % 10) * q):int((j % 10 + 1) * q), int((i % 10) * q):int((i % 10 + 1) * q)], (1024, 1024), interpolation=cv2.INTER_CUBIC); c[cnt[k]] = acc[k][cnt[k]]; cv2.imwrite(f'{CITY}/g/{i}-{j}.webp', c, [cv2.IMWRITE_WEBP_QUALITY, 76]); done.add(k)
    json.dump(sorted(int(k) for k in done), open(CITY + '/g/list.json', 'w'))
    print(len(done), 'squares', sum(os.path.getsize(p) for p in glob.glob(CITY + '/g/*.webp')) / 1e6, 'MB')
