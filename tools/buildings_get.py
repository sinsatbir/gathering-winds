# downloads the swissBUILDINGS3D 3.0 CityGML tiles of the map (idx.json: the items of the STAC collection ch.swisstopo.swissbuildings3d_3_0 round it)
import json,urllib.request,os
from pyproj import Transformer
I=json.load(open('idx.json')); T=Transformer.from_crs(4326,2056,always_xy=True); n=0
for k,(b,a) in I.items():
    if '_2021_' not in k: continue
    e0,n0=T.transform(b[0],b[1]); e1,n1=T.transform(b[2],b[3])
    if e1<2614000 or e0>2625000 or n1<1147000 or n0>1172000: continue
    u=next(v for v in a.values() if 'citygml' in v); f='z/'+k.split('_')[-1]+'.gml.zip'
    if not os.path.exists(f): urllib.request.urlretrieve(u,f)
    n+=os.path.getsize(f); print(k.split('_')[-1],round(e0),round(n0),os.path.getsize(f)>>10,end=' | ')
print(n>>20,'MB')
