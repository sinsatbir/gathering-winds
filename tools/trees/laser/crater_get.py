import urllib.request,time,os,numpy as np,cv2,rasterio,io
from concurrent.futures import ThreadPoolExecutor
B='https://gis.dogami.oregon.gov/arcgis/rest/services/lidar/CANOPY_HEIGHT_MODEL_MOSAIC/ImageServer/exportImage'
def job(k):
    E,N=k; f=f'chm/{E}-{N}.png'
    if os.path.exists(f): return
    # 1 m cells with a 10 m margin
    u=f'{B}?bbox={E*1000-10},{N*1000-10},{E*1000+1010},{N*1000+1010}&bboxSR=26910&imageSR=26910&size=1020,1020&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image'
    for q in range(5):
        try:
            b=urllib.request.urlopen(u,timeout=150).read(); a=rasterio.open(io.BytesIO(b)).read(1); break
        except Exception as e: err=str(e)[:80]; time.sleep(5+8*q)
    else: print('failed',k,err,flush=True); return
    a=np.where(np.isfinite(a)&(np.abs(a)<400),a,0)*0.3048; cv2.imwrite(f,(np.clip(a,0,63.75)*4).round().astype(np.uint8)); print(E,N,round(float(np.percentile(a,90)),1),flush=True)
# nearest to the route first
import json; M=json.load(open(''+__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/../../../public/data/crater/meta.json')); R=np.array(M['route']); K=[(E,N) for E in range(565,583) for N in range(4744,4760)]
K.sort(key=lambda k: np.hypot(R[:,0]-((k[0]+.5)*1000-574000),R[:,1]-(4752000-(k[1]+.5)*1000)).min())
with ThreadPoolExecutor(3) as p: list(p.map(job,K))
print('done',flush=True)
