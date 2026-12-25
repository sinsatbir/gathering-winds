# Stage 3 scene for data/normandy -> scene.json (game coords):
#   buildings of the old village and town cores (IGN BD TOPO footprints and heights; about a third of
#   Carentan's in ruins, fewer elsewhere), the churches (BD TOPO 'Religieux'/'Église' footprints, built
#   as churches with towers), the causeway (D974, the old N13) with its bridges as Bailey bridges,
#   vehicles and wrecks along the roads, and the invasion fleet offshore.
#   python3 normandy_scene.py <work> <out>
import sys, os, json, math, subprocess, numpy as np
from PIL import Image
WORK, OUT = sys.argv[1], sys.argv[2]
meta = json.load(open(OUT + '/meta.json')); OE, ON = meta['origin']
rng = np.random.default_rng(6)
WFS = 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&SRSNAME=EPSG:2154&OUTPUTFORMAT=application/json&COUNT=5000'
def wfs(layer, bbox, name):
    f = f'{WORK}/wfs_{name}.json'
    if not os.path.exists(f) or os.path.getsize(f) < 100:
        subprocess.run(['curl', '-s', '-m', '300', '-o', f, f'{WFS}&TYPENAMES={layer}&BBOX={bbox},EPSG:2154'])
    return json.load(open(f))['features']
G = lambda e, n: [round(e - OE, 1), round(ON - n, 1)]

# ---- the old cores: (name, centre E, N, radius m, share in ruins)
CORES = [('Carentan', 391050, 6919950, 520, 0.38), ('Saint-Come-du-Mont', 389800, 6923480, 260, 0.25),
         ('Sainte-Marie-du-Mont', 393150, 6928150, 300, 0.12), ('Pouppeville', 395990, 6929010, 160, 0.2),
         ('La Madeleine', 397350, 6930350, 170, 0.45), ('Hiesville', 391760, 6926420, 180, 0.1),
         ('Vierville', 390860, 6925200, 180, 0.15), ('Saint-Martin-de-Varreville', 395320, 6932400, 220, 0.15)]
buildings, churches = [], []
for name, ce, cn, R, ruin in CORES:
    feats = wfs('BDTOPO_V3:batiment', f'{ce - R},{cn - R},{ce + R},{cn + R}', 'bat_' + name)
    for f in feats:
        p = f['properties']; geom = f['geometry']
        if p.get('construction_legere') or p.get('etat_de_l_objet') != 'En service': continue
        ring = np.array(geom['coordinates'][0][0])[:, :2] if geom['type'] == 'MultiPolygon' else np.array(geom['coordinates'][0])[:, :2]
        c = ring.mean(0)
        if math.hypot(c[0] - ce, c[1] - cn) > R: continue
        area = abs(np.sum(ring[:-1, 0] * ring[1:, 1] - ring[1:, 0] * ring[:-1, 1])) / 2
        if area < 25: continue
        h = p.get('hauteur') or 6.0
        if p.get('nature') in ('Religieux', 'Église', 'Eglise', 'Chapelle') or (p.get('usage_1') == 'Religieux' and area > 150):
            # the church: its long axis from the footprint
            d = ring - c; cov = d.T @ d; w, v = np.linalg.eigh(cov); ax = v[:, 1]
            L = np.ptp(d @ ax); W = np.ptp(d @ v[:, 0])
            churches.append({'name': name, 'c': G(*c), 'rot': round(float(math.atan2(ax[0], -ax[1])), 3), 'len': round(float(L), 1), 'w': round(float(W), 1), 'h': round(float(h), 1)})
            continue
        if area > 2500: continue                                     # modern sheds and halls
        pts = [G(x, y) for x, y in ring[:-1]]
        if len(pts) > 14: pts = pts[::math.ceil(len(pts) / 14)]
        buildings.append({'p': pts, 'h': round(float(min(max(h, 3.5), 16)), 1), 'r': int(rng.random() < ruin), 'k': name[:3]})
print('buildings', len(buildings), 'churches', [(c['name'], c['len']) for c in churches])

# ---- the causeway (D974) and its bridges
roads = wfs('BDTOPO_V3:troncon_de_route', '389400,6919700,391500,6923800', 'roads_causeway')
causeway, bridges = [], []
for f in roads:
    p = f['properties']
    if p.get('cpx_numero') != 'D974': continue
    gm = f['geometry']; lines = gm['coordinates'] if gm['type'] == 'MultiLineString' else [gm['coordinates']]
    for ln in lines:
        a = np.array(ln)[:, :2]
        causeway.append([G(x, y) for x, y in a])
        if p.get('position_par_rapport_au_sol') == '1':
            s, e = a[0], a[-1]; L = float(np.hypot(*(e - s)))
            bridges.append({'c': G(*((s + e) / 2)), 'rot': round(float(math.atan2(e[0] - s[0], -(e[1] - s[1]))), 3), 'len': round(max(L, 18.0) + 6, 1)})
# the exit 2 causeway (D913) from Utah to Sainte-Marie-du-Mont
roads2 = wfs('BDTOPO_V3:troncon_de_route', '393000,6927800,397600,6930500', 'roads_exit2')
exit2 = []
for f in roads2:
    if f['properties'].get('cpx_numero') != 'D913': continue
    gm = f['geometry']; lines = gm['coordinates'] if gm['type'] == 'MultiLineString' else [gm['coordinates']]
    for ln in lines: exit2.append([G(x, y) for x, y in np.array(ln)[:, :2]])
print('causeway pieces', len(causeway), 'bridges', len(bridges), 'exit2 pieces', len(exit2))

def along(lines, step, every, jitter=0.0, side=0.0):
    """points every `every` m along a set of road pieces, with their heading (rot about y)"""
    out = []
    for ln in lines:
        a = np.array(ln); seg = np.hypot(*np.diff(a, axis=0).T); cum = np.concatenate([[0], np.cumsum(seg)])
        for s in np.arange(step, cum[-1], every):
            x = np.interp(s, cum, a[:, 0]); z = np.interp(s, cum, a[:, 1])
            i = min(len(seg) - 1, np.searchsorted(cum, s) - 1); d = a[i + 1] - a[i]; d = d / (np.linalg.norm(d) or 1)
            off = side + rng.normal(0, jitter)
            out.append([round(float(x - d[1] * off), 1), round(float(z + d[0] * off), 1), round(float(math.atan2(d[0], d[1])), 3)])
    return out

vehicles = []   # [kind, x, z, rot, state]  state 0 = whole, 1 = burnt-out wreck
# an American column on the causeway, heading for Carentan, and wrecks pushed off the road
for p in along(causeway, 40, 55, 0.3):
    vehicles.append(['sherman' if rng.random() < 0.45 else 'truck' if rng.random() < 0.6 else 'jeep', p[0], p[1], p[2], 0])
for p in along(causeway, 300, 420, 1.0, 7.5):
    vehicles.append([rng.choice(['truck_de', 'stug', 'panzer4']), p[0], p[1], p[2] + rng.normal(0, 0.5), 1])
# traffic inland from Utah along exit 2
for p in along(exit2, 60, 70, 0.3):
    vehicles.append(['sherman' if rng.random() < 0.35 else 'truck' if rng.random() < 0.6 else 'jeep', p[0], p[1], p[2], 0])
# German armour knocked out around Carentan and Bloody Gulch (13 June)
for e, n, k in ((389100, 6918500, 'stug'), (389180, 6918420, 'panzer4'), (388990, 6918560, 'truck_de'), (390600, 6919600, 'stug'), (391700, 6919300, 'truck_de'), (389500, 6919250, 'panzer4')):
    vehicles.append([k, *G(e, n), round(float(rng.uniform(0, 6.28)), 2), 1])
# on the beach: landed tanks and trucks at the exits
for e, n, k, s in ((397560, 6930200, 'sherman', 0), (397610, 6930320, 'dd', 0), (397590, 6930080, 'truck', 0), (397520, 6929300, 'sherman', 0), (397700, 6931000, 'dd', 1), (397620, 6929950, 'jeep', 0)):
    vehicles.append([k, *G(e, n), round(float(-math.pi / 2 + rng.normal(0, 0.4)), 2), s])

# ---- the fleet: transport area and fire-support ships off Utah, landing craft between ships and beach
ter = np.array(Image.open(OUT + '/terrain.png'))
sea = ter[..., 2] == 100
def wet(e, n, r=60):
    c, rr = int((e - 388000) / 8), int((6934000 - n) / 8); k = int(r / 8)
    return sea[max(0, rr - k):rr + k + 1, max(0, c - k):c + k + 1].all()
ships = []    # [kind, x, z, rot]
spots = {'battleship': [(402300, 6932200)], 'cruiser': [(401600, 6933000), (402700, 6931200)],
         'destroyer': [(399900, 6932300), (400300, 6931000), (400900, 6933100), (399700, 6930600)],
         'liberty': [(401300, 6931900), (402100, 6930500), (401000, 6930300), (402900, 6932700), (401800, 6933300), (400500, 6929700)]}
for kind, L in spots.items():
    for e, n in L:
        tries = 0
        while not wet(e, n, 120) and tries < 60: e += rng.uniform(-200, 300); n += rng.uniform(-200, 200); tries += 1
        ships.append([kind, *G(e, n), round(float(-0.4 + rng.normal(0, 0.25)), 2)])
craft = []    # [kind, x0, z0, x1, z1]: shuttles from the ship line to the beach (moving)
for i in range(30):
    kind = 'lcvp' if i < 18 else 'lct' if i < 24 else 'dukw'
    n = 6929300 + rng.uniform(0, 3500)
    e0 = 399800 + rng.uniform(0, 2200)
    # the beach end: where this line of northing meets the sea's edge
    e1 = e0
    while e1 > 397000 and wet(e1 - 30, n, 20): e1 -= 30
    craft.append([kind, *G(e0, n), *G(e1 + 25, n)])
json.dump({'buildings': buildings, 'churches': churches, 'causeway': causeway, 'bridges': bridges, 'vehicles': vehicles, 'ships': ships, 'craft': craft},
          open(OUT + '/scene.json', 'w'), separators=(',', ':'))
print('vehicles', len(vehicles), 'ships', len(ships), 'craft', len(craft), 'bytes', os.path.getsize(OUT + '/scene.json'))
