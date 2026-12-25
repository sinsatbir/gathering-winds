# packs bake.c's pictures: sky.png (2048 x 2048 atlas, light only; saved as sky.jpg) and galaxy.jpg
import sys, numpy as np, cv2
d, out = sys.argv[1], sys.argv[2]
def load(n, w, h): return np.fromfile(f'{d}/{n}.f32', np.float32).reshape(h, w, 4)
at = np.zeros((2048, 2048, 4), np.float32)
for n, N, x, y, s in [('giant', 2048, 0, 0, 1024), ('ringed', 2048, 1024, 0, 1024), ('blue', 1536, 0, 1024, 1024), ('moon1', 1024, 1024, 1024, 512), ('moon2', 1024, 1536, 1024, 512), ('moon3', 1024, 1024, 1536, 512), ('moon4', 1024, 1536, 1536, 512)]:
    at[y+4:y+s-4, x+4:x+s-4] = cv2.resize(load(n, N, N), (s - 8, s - 8), interpolation=cv2.INTER_AREA)
rgb = np.clip(at[..., :3], 0, 1) ** (1 / 2.2)          # premultiplied, gamma 2.2
cv2.imwrite(f'{out}/sky.png', (np.dstack([rgb[..., ::-1], np.clip(at[..., 3], 0, 1)]) * 255 + .5).astype(np.uint8))
g = load('galaxy', 2048, 512)[..., :3]; g = cv2.resize(g, (1024, 256), interpolation=cv2.INTER_AREA) / 2.2
cv2.imwrite(f'{out}/galaxy.jpg', (np.clip(g[..., ::-1], 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 92])
