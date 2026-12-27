import json,urllib.request,time
from pyproj import Transformer
T=Transformer.from_crs(2056,4326,always_xy=True)
def items(c,E,N,must=''):
    a,b=T.transform(E*1000+450,N*1000+450); u=f'https://data.geo.admin.ch/api/stac/v0.9/collections/{c}/items?bbox={a:.5f},{b:.5f},{a+0.001:.5f},{b+0.001:.5f}&limit=20'
    for k in range(5):
        try: d=json.load(urllib.request.urlopen(u,timeout=40)); break
        except Exception as e: time.sleep(2+3*k)
    else: return None
    r=sorted((f['id'],v['href']) for f in d['features'] for k,v in f['assets'].items() if k.endswith('.tif') and f'{E}-{N}' in k and must in k); return r[-1][1] if r else None
