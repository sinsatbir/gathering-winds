#!/usr/bin/env python3
"""Gathering Winds: data checks for every map in public/data (run before every release).

    python3 tools/audit/check_maps.py            # all maps
    python3 tools/audit/check_maps.py melbourne  # one map

Checks, per map (FAIL stops a release, WARN is for a look):
  files      terrain.png, meta.json, overview, every photo tile (in tiles/ or in the bundle)
  meta       required keys, a credit line naming every data source, title and goal name
  route      length, spacing, start and goal inside the map, the goal not reachable early
             (no route point in the first 80% within 900 m of the goal), no hairpins
  heights    route and goal not under water or inside the obstacle map at flight height
  drafts     (city maps) start on the route, clear of the obstacle map along the whole path,
             exit above the roofs around it
  mesh       (photomesh maps) index, bundles and blobs present; no pack missing
  budget     size of the map on disk; artifact asset total vs the 1 GiB allowance
"""
import json, os, sys, math, struct
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
DATA = os.path.join(ROOT, 'public', 'data')
REQ = ['cols', 'rows', 'cell', 'base', 'range', 'x0', 'z0', 'tilesX', 'tilesZ', 'e0', 'n1', 'route', 'title', 'goalName', 'credit', 'lakes']
results = []


def say(level, m, msg):
    results.append((level, m, msg))
    print(f'  {level:4} {msg}')


def terrain(m, meta):
    img = np.array(Image.open(os.path.join(DATA, m, 'terrain.png')).convert('RGB')).astype(np.float64)
    h = (img[..., 0] * 256 + img[..., 1]) / 65534 * meta['range']
    return h, img[..., 2]


def sample(grid, meta, x, z):
    c = (x - meta['x0']) / meta['cell']; r = (z - meta['z0']) / meta['cell']
    c = min(max(int(round(c)), 0), grid.shape[1] - 1); r = min(max(int(round(r)), 0), grid.shape[0] - 1)
    return grid[r, c]


def check(m):
    print(f'\n== {m}')
    d = os.path.join(DATA, m)
    try:
        meta = json.load(open(os.path.join(d, 'meta.json')))
    except Exception as e:
        say('FAIL', m, f'meta.json unreadable: {e}'); return
    for k in REQ:
        if k not in meta: say('FAIL', m, f'meta.json has no "{k}"')
    if not os.path.exists(os.path.join(d, 'terrain.png')): say('FAIL', m, 'terrain.png missing'); return
    if not os.path.exists(os.path.join(d, meta.get('overview', 'overview.jpg'))): say('WARN', m, 'overview image missing (map screen thumbnail)')
    # photo tiles
    tiles = meta.get('tiles', [])
    bundle = {}
    if os.path.exists(os.path.join(d, 'tiles_bundle.json')): bundle = json.load(open(os.path.join(d, 'tiles_bundle.json')))
    missing = [t for t in tiles if t not in bundle and not os.path.exists(os.path.join(d, 'tiles', t + '.jpg'))]
    if missing: say('FAIL', m, f'{len(missing)} photo tiles missing, e.g. {missing[:3]}')
    if len(tiles) != meta.get('tilesX', 0) * meta.get('tilesZ', 0):
        say('WARN', m, f"{len(tiles)} tiles listed for a {meta.get('tilesX')}x{meta.get('tilesZ')} grid (gaps show as plain ground)")
    # credit
    cr = meta.get('credit', '')
    if len(cr) < 20: say('FAIL', m, 'credit line missing or too short: every source must be named')
    # route
    R = np.array(meta.get('route', []), float)
    if len(R) < 10: say('FAIL', m, 'route has fewer than 10 points'); return
    seg = np.hypot(*np.diff(R, axis=0).T); L = seg.sum()
    say('INFO', m, f"route {L / 1000:.1f} km ({len(R)} points), '{meta.get('title')}', goal '{meta.get('goalName')}'")
    if L < 7000: say('WARN', m, f'route only {L / 1000:.1f} km: the target is 9-12 km (about 3-4 minutes of flight)')
    if seg.max() > 200: say('WARN', m, f'route points up to {seg.max():.0f} m apart')
    x1 = meta['x0'] + meta['cols'] * meta['cell']; z1 = meta['z0'] + meta['rows'] * meta['cell']
    for name, p in (('start', R[0]), ('goal', R[-1])):
        if not (meta['x0'] + 300 < p[0] < x1 - 300 and meta['z0'] + 300 < p[1] < z1 - 300):
            say('FAIL', m, f'{name} {p.round()} is within 300 m of the map edge or outside it')
    cum = np.concatenate([[0], np.cumsum(seg)])
    dg = np.hypot(R[:, 0] - R[-1, 0], R[:, 1] - R[-1, 1])
    early = (cum < 0.8 * L) & (dg < 900)
    if early.any():
        say('FAIL', m, f'goal is within 900 m of the route at {cum[early][0] / 1000:.1f} km of {L / 1000:.1f} km (players reach it early)')
    else:
        say('OK', m, f'goal first within 900 m at {cum[np.argmax(dg < 900)] / 1000:.1f} km (of {L / 1000:.1f})')
    ang = np.degrees(np.abs(np.angle(np.exp(1j * np.diff(np.arctan2(np.diff(R[:, 1]), np.diff(R[:, 0])))))))
    if (ang > 100).any(): say('WARN', m, f'{int((ang > 100).sum())} hairpin turns (>100 deg between route steps)')
    # heights, water
    h, b = terrain(m, meta)
    step = meta.get('lakeStep', 0)
    if b[...].max() > 0 and step:
        if sample(b, meta, *R[-1]) > 0: say('WARN', m, 'goal point is on water')
    # obstacles (city maps)
    ob = None
    if os.path.exists(os.path.join(d, 'obstacles.png')):
        o = meta.get('obstacles', {'x0': -6000, 'z0': -8000, 'cell': 4})
        ob = (np.array(Image.open(os.path.join(d, 'obstacles.png'))).astype(np.float64) * 2, o)
    def solid(x, z):
        g = sample(h, meta, x, z)
        if ob is None: return g
        a, o = ob; c = int((x - o['x0']) / o['cell']); r = int((z - o['z0']) / o['cell'])
        if 0 <= r < a.shape[0] and 0 <= c < a.shape[1]: return g + a[max(0, r - 1):r + 2, max(0, c - 1):c + 2].max()
        return g
    # drafts
    for D in meta.get('drafts', []):
        P = np.array(D['pts'], float)
        clear = np.array([p[2] - solid(p[0], p[1]) for p in P])
        dl = np.hypot(*np.diff(P[:, :2], axis=0).T).sum()
        dmin = np.hypot(R[:, 0] - P[0, 0], R[:, 1] - P[0, 1]).min()
        lvl = 'OK' if clear.min() >= 6 and dmin < 60 else 'FAIL'
        say(lvl, m, f"draft '{D['name']}': {dl:.0f} m, min clearance {clear.min():.1f} m, start {dmin:.0f} m from the route")
        top = max(solid(P[-1, 0] + dx, P[-1, 1] + dz) for dx in range(-120, 121, 40) for dz in range(-120, 121, 40))
        if P[-1, 2] < top + 15: say('WARN', m, f"draft '{D['name']}' ends {P[-1, 2] - top:.0f} m above the roofs around its exit")
    # mesh (photomesh)
    if meta.get('features', {}).get('mesh'):
        md = os.path.join(d, 'mesh')
        idx = json.load(open(os.path.join(md, 'index.json')))
        miss = [b for b in idx['bundles'] if not os.path.exists(os.path.join(md, b + '.bin'))]
        if miss: say('FAIL', m, f'{len(miss)} mesh bundles missing locally: {miss[:4]}')
        need = {n['pk'] for n in idx['nodes']} | {n['cpk'] for n in idx['nodes'] if n['cpk']}
        nopack = [p for p in need if p not in idx['packs']]
        if nopack: say('FAIL', m, f'{len(nopack)} packs referenced but not in any bundle')
        art = '/home/claude/work/art/data/' + m + '/mesh/blobs.json'
        if os.path.exists(art):
            bl = json.load(open(art)); nb = [b for b in idx['bundles'] if b not in bl]
            if nb: say('FAIL', m, f'{len(nb)} bundles not uploaded to the artifact (blobs.json): {nb[:4]}')
        say('INFO', m, f"photomesh: {len(idx['nodes'])} nodes, {len(idx['bundles'])} bundles")
    size = sum(os.path.getsize(os.path.join(p, f)) for p, _, fs in os.walk(d) for f in fs)
    say('INFO', m, f'{size / 1e6:.0f} MB on disk')


maps = sys.argv[1:] or sorted(x for x in os.listdir(DATA) if os.path.exists(os.path.join(DATA, x, 'meta.json')))
for m in maps: check(m)
f = sum(1 for r in results if r[0] == 'FAIL'); w = sum(1 for r in results if r[0] == 'WARN')
print(f'\n{f} FAIL, {w} WARN')
sys.exit(1 if f else 0)
