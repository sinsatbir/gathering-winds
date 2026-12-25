# German defences on and behind Utah Beach, June 1944 -> data/normandy/defences.json (game coords).
# Placed from the RGE ALTI heights of today's beach (the shore is close to its 1944 line):
#   Belgian gates (element C) in a near-continuous line at the low-water mark, wooden ramps and
#   stakes topped with mines above them, Czech hedgehogs scattered up the sand, a low sea wall at
#   the foot of the dunes with barbed wire on the dune behind, concrete casemates on the dune
#   (the Widerstandsnester), and "Rommel's asparagus" (anti-glider poles) in the big open fields
#   inland where the airborne landed. Field openness comes from the traced hedges (hedges.bin).
#   python3 normandy_defences.py <work> <out>
import sys, json, struct, numpy as np, cv2
from PIL import Image
WORK, OUT = sys.argv[1], sys.argv[2]
meta = json.load(open(OUT + '/meta.json'))
OE, ON = meta['origin']
E0, N1, C = 388000, 6934000, 4.0
A = np.load(WORK + '/dem4.npy')
rng = np.random.default_rng(1944)
g = lambda e, n: [round(float(e) - OE, 1), round(ON - float(n), 1)]
out = {k: [] for k in ('gate', 'stake', 'ramp', 'hedgehog', 'wire', 'bunker', 'pole')}
wall = []

def cross(row, c0, v):
    """first column east of c0 where the row drops below height v (sub-cell), or None"""
    for c in range(c0, len(row) - 1):
        if np.isnan(row[c + 1]): return None
        if row[c] >= v > row[c + 1]: return c + (row[c] - v) / max(1e-3, row[c] - row[c + 1])
    return None

crest = []
for N in np.arange(6928600, 6933400, 4.0):
    r = int((N1 - N) / C)
    row = A[r]
    cs = int((396800 - E0) / C)
    seg = row[cs:int((399800 - E0) / C)]
    land = np.where(seg >= 3.0)[0]
    if not len(land): continue
    cd = cs + land.max()                                   # the last dune cell before the beach
    if np.isnan(row[min(len(row) - 1, cd + 40)]) and np.isnan(row[cd + 1]): continue
    E = lambda c: E0 + (c + 0.5) * C
    toe = cross(row, cd, 2.7)
    if toe is not None: wall.append(g(E(toe) - 2, N))
    crest.append((N, E(cd)))
    for name, v, every, jit in (('gate', -0.3, 4, 0.6), ('stake', 0.35, 7, 2.0), ('ramp', 0.7, 11, 3.0), ('hedgehog', 1.5, 8, 5.0), ('hedgehog', 1.0, 9, 5.0)):
        if rng.random() > 4.0 / every: continue
        c = cross(row, cd, v)
        if c is None: continue
        e = E(c) + rng.normal(0, jit * 0.35)
        rot = rng.uniform(0, np.pi) if name == 'hedgehog' else 0.0
        out[name].append(g(e, N + rng.uniform(-1.5, 1.5)) + [round(float(rot), 2)])
    if (int(N) % 8) == 0:                                  # coils every 8 m on the dune behind the wall
        out['wire'].append(g(E(cd) - 14 + rng.normal(0, 1.0), N) + [0.0])

# the wall as a line (one point every ~12 m), and the beach's general facing for the ramps and gates
# smoothed along the beach (the 2.7 m contour wanders from one 4 m row to the next), a point every ~12 m
if len(wall) > 9:
    W = np.array(wall); k = 15
    xs = np.convolve(np.pad(W[:, 0], k // 2, mode='edge'), np.ones(k) / k, mode='valid')
    wall = [[round(float(x), 1), float(z)] for x, z in zip(xs, W[:, 1])]
wall = wall[::3]
# casemates and gun pits of the strongpoints, on the dune line (WN 3 to WN 10, roughly)
for Nb, kind in ((6929350, 0), (6930250, 1), (6930450, 0), (6931150, 1), (6931950, 0), (6932700, 1)):
    near = min(crest, key=lambda t: abs(t[0] - Nb))
    rot = -np.pi / 2 if kind == 0 else (np.pi if Nb % 2 else 0.0)   # 0: facing the sea; 1: casemate firing along the beach
    out['bunker'].append(g(near[1] - 22, Nb) + [round(float(rot), 2), kind])

# Rommel's asparagus in the open fields around Sainte-Marie-du-Mont and Hiesville (the airborne drop
# zones): poles 4 m tall every ~30 m in fields at least ~50 m from a hedge, on dry ground
hb = open(OUT + '/hedges.bin', 'rb').read()
nb = struct.unpack_from('<i', hb, 0)[0]; o = 4; heads = []
for i in range(nb): heads.append(struct.unpack_from('<iiii', hb, o)); o += 16
G = np.full((4000, 4000), 255, np.uint8)                 # 4 m raster: 0 on hedges
x0, z0 = meta['x0'], meta['z0']
for bx, bz, nl, npt in heads:
    cnt = np.frombuffer(hb, '<u2', nl, o); o += nl * 2
    pts = np.frombuffer(hb, '<i2', npt * 2, o).reshape(-1, 2).astype(np.float32) / 10; o += npt * 4
    k = 0
    for c in cnt:
        p = pts[k:k + c] + [bx - x0, bz - z0]; k += c
        cv2.polylines(G, [np.round(p / C).astype(np.int32)], False, 0, 1)
dist = cv2.distanceTransform(G, cv2.DIST_L2, 5) * C
ter = np.array(Image.open(OUT + '/terrain.png'))
wet = cv2.resize((ter[..., 2] > 0).astype(np.uint8), (4000, 4000), interpolation=cv2.INTER_NEAREST)
for Eb, Nb in ((392400, 6927400), (393600, 6928600), (391600, 6928800), (393800, 6926900), (394900, 6929700)):
    for e in np.arange(Eb - 900, Eb + 900, 30.0):
        for n in np.arange(Nb - 700, Nb + 700, 30.0):
            ee, nn = e + rng.uniform(-8, 8), n + rng.uniform(-8, 8)
            r, c = int((N1 - nn) / C), int((ee - E0) / C)
            if dist[r, c] < 50 or wet[r, c] or rng.random() < 0.15: continue
            out['pole'].append(g(ee, nn) + [round(float(rng.uniform(-0.12, 0.12)), 2)])
out['wall'] = wall
json.dump(out, open(OUT + '/defences.json', 'w'), separators=(',', ':'))
print({k: len(v) for k, v in out.items()})
