# Close-up ground: four scanned surfaces (Poly Haven, CC0) made into one grey picture of 2 x 2 panels: meadow, forest floor, gravel, scree.
# Each keeps only its detail (0.5 = no change), so the aerial photo gives the colour and the scan the blades, needles and stones.
# python3 pack.py <folder with d_/ao_/disp_<name>.jpg> <out.webp> [ground | house]
import sys, numpy as np, cv2
src, out = sys.argv[1], sys.argv[2]; N = 1024
def grey(p): return cv2.imread(f'{src}/{p}.jpg', 0)
def blur(a, s): return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * s) ** 2 * (np.fft.fftfreq(N)[:, None] ** 2 + np.fft.rfftfreq(N)[None] ** 2)), (N, N)).astype(np.float32)      # wraps round, so the tile stays seamless
def panel(n, over=None, ao=0.7, relief=0.5, amp=0.17, even=90):
    a = grey('d_' + n).astype(np.float32) / 255; a = a ** 2.2 + 0.004; o = grey('ao_' + n).astype(np.float32) / 255
    h = grey('disp_' + n).astype(np.float32) / 255; v = np.log(a) + ao * np.log(o + 0.05)
    if over: v = v * 0.7 + 0.8 * np.log((grey('d_' + over).astype(np.float32) / 255) ** 2.2 + 0.004)
    h = h - blur(h, min(40, even)); v = v - blur(v, even); v = v / v.std() + relief * h / (h.std() + 1e-6); v = v / v.std()
    v = v / np.sqrt(blur(v * v, 70) + 0.25); v = v / v.std()                               # as lively in one corner as in the next: no spot that repeats
    return np.clip(0.5 + amp * np.tanh(v / 2.6) * 2.6, 0, 1)
SETS = {      # which four: the land, or the houses (tiles, plaster, boards, stone)
    'ground': lambda: [panel('leafy_grass', 'sparse_grass'), panel('forest_leaves_04'), panel('gravel_ground_01', even=16), panel('rocky_trail', relief=0.8)],
    'house': lambda: [panel('clay_roof_tiles_03', relief=1.0), panel('grey_plaster_03', relief=0.3, even=34), panel('weathered_brown_planks', relief=0.8), panel('stone_wall', relief=0.8)]}
P = SETS[sys.argv[3] if len(sys.argv) > 3 else 'ground']()
for p in P: print(round(float(p.mean()), 3), round(float(p.std()), 3))
A = np.vstack([np.hstack(P[:2]), np.hstack(P[2:])]); A = (A * 255 + 0.5).astype(np.uint8)
cv2.imwrite(out, cv2.merge([A, A, A]), [cv2.IMWRITE_WEBP_QUALITY, 80]); cv2.imwrite('/tmp/ground.jpg', cv2.resize(A, (1024, 1024), interpolation=cv2.INTER_AREA))
