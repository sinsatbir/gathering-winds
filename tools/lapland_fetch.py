# Fetches the survey's tiles for the Lapland map (run in the folder that is to hold raw/): python3 lapland_fetch.py
import os,sys,time,numpy as np,rasterio
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); os.makedirs('raw',exist_ok=True)
from rasterio.windows import from_bounds
from rasterio.enums import Resampling
from concurrent.futures import ThreadPoolExecutor
from lapland_frame import *
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_MAX_RETRY='4',GDAL_HTTP_RETRY_DELAY='2',VSI_CACHE='TRUE')
B='/vsicurl/https://www.nic.funet.fi/index/geodata/mml/'
g=[to_old(x,z) for x in np.arange(X0-60,X0+W+61,100) for z in np.arange(Z0-60,Z0+H+61,100)]; T=sorted({(int((379500+x)//1000)*1000,int((7554000-z)//1000)*1000) for x,z in g})
def job(a):
    kind,e,n=a; f=f'raw/{kind}_{e}_{n}.npy'
    if os.path.exists(f): return
    for k in range(5):
        try:
            if kind=='dem':
                with rasterio.open(B+'dem2m/dem2m_direct.vrt') as s: d=s.read(1,window=from_bounds(e,n,e+1000,n+1000,s.transform),boundless=True,fill_value=-9999).astype(np.float32)
            else:
                with rasterio.open(B+'orto/normal_color_3067/orto_newest.vrt') as s: d=s.read([1,2,3],window=from_bounds(e,n,e+1000,n+1000,s.transform),out_shape=(3,1000,1000),resampling=Resampling.average).transpose(1,2,0)
            np.save(f,d); return
        except Exception as x: err=x; time.sleep(3)
    print(a,err,flush=True)
print(len(T),'tiles',flush=True)
for kind in ('dem','ort'):
    s=time.time(); J=[(kind,e,n) for e,n in T]
    with ThreadPoolExecutor(14) as p: list(p.map(job,J))
    print(kind,sum(os.path.exists(f'raw/{kind}_{e}_{n}.npy') for e,n in T),round(time.time()-s),'s',flush=True)
