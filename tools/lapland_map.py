# Lapland: the picture under the full map. The game's own "overview" of that map holds masks (forest, rock, ice), not colours: here they become a winter map,
# with the light of a low sun from the north-west over the land.   lapland_map.py <data/lapland> -> map.webp
import sys, json, cv2, numpy as np
D = sys.argv[1] + '/'; M = json.load(open(D + 'meta.json')); W, H = 1000, int(round(1000 * M['rows'] / M['cols'])); b = cv2.resize(cv2.imread(D + 'ground_b.webp'), (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255; forest, rock, ice = b[:, :, 2], b[:, :, 1], b[:, :, 0]
t = cv2.imread(D + 'terrain.png', cv2.IMREAD_UNCHANGED).astype(np.float32); h = (t[:, :, 2] * 256 + t[:, :, 1]) / 65535 * M['range'] + M['base']; h = cv2.GaussianBlur(cv2.resize(h, (W, H), interpolation=cv2.INTER_CUBIC), (0, 0), 1.2); px = M['cols'] * M['cell'] / W
gx, gz = np.gradient(h, px, axis=1) * 1.6, np.gradient(h, px, axis=0) * 1.6; n = np.sqrt(gx * gx + gz * gz + 1); L = np.array([-0.55, 0.62, -0.56]); s = (-gx * L[0] + L[1] - gz * L[2]) / n; s = np.clip(s / 0.62, 0.25, 1.5)[:, :, None]
mix = lambda a, c, k: a + (np.array(c[::-1], np.float32) - a) * k[:, :, None]
c = np.ones((H, W, 3), np.float32) * np.array([0.90, 0.82, 0.77], np.float32); c = mix(c, (0.20, 0.29, 0.31), np.clip(forest * 1.05, 0, 0.9)); c = mix(c, (0.50, 0.51, 0.55), np.clip(rock * 1.2, 0, 0.75)); i = np.clip(ice * 1.4, 0, 1); c = c * (0.30 + 0.70 * s) * (1 - i[:, :, None]) + np.array([0.86, 0.72, 0.58], np.float32) * i[:, :, None]
cv2.imwrite(D + 'map.webp', np.clip(c * 235, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 80]); print(W, H)
