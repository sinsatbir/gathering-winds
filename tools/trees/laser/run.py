"""Every tree of the Lake Thun map, from the Swiss laser survey: swissSURFACE3D raster (the surface, 0.5 m) minus swissALTI3D (the ground), (c) swisstopo.
A tile is fetched, its treetops found, measured and coloured from the photo, and the survey file thrown away again. -> out/{h,l}/<tile>.bin
9 bytes a tree: x, z (1/64 m), crown radius (1/24 m) + conifer bit, colour r g b, height (1/4 m)"""
import sys,os,gzip,rasterio
from multiprocessing import Pool
from scipy.spatial import cKDTree
from find import *; from lib import *
def pack(x,z,h,rad,con,C):
    X=np.clip(np.round(x*64),0,65535).astype('<u2'); Z=np.clip(np.round(z*64),0,65535).astype('<u2'); o=np.lexsort((X,Z//256)); r=np.round(rad*24).clip(0,127).astype('u1')|con.astype('u1')<<7; c=np.round(C).clip(0,255).astype('u1'); H=np.round(h*4).clip(1,255).astype('u1')
    return gzip.compress(b''.join([X[o].tobytes(),Z[o].tobytes(),r[o].tobytes(),c[o,0].tobytes(),c[o,1].tobytes(),c[o,2].tobytes(),H[o].tobytes()]),9,mtime=0)
def job(k):
    E,N=k
    if os.path.exists(f'out/{E}-{N}.txt'): return
    im=photo(E,N)
    if im is None: return
    try:
        a,b=items('ch.swisstopo.swisssurface3d-raster',E,N),items('ch.swisstopo.swissalti3d',E,N,'_2_2056')
        if not a or not b: print('no survey',E,N,flush=True); return
        f=f'/tmp/ch{os.getpid()}'
        for u,g in ((a,f+'s.tif'),(b,f+'t.tif')):
            for q in range(5):
                try: open(g,'wb').write(urllib.request.urlopen(u,timeout=90).read()); break
                except Exception as e: time.sleep(3+4*q)
        S=rasterio.open(f+'s.tif').read(1); D=rasterio.open(f+'t.tif').read(1); os.remove(f+'s.tif'); os.remove(f+'t.tif')
    except Exception as e: print('failed',E,N,str(e)[:80],flush=True); return
    x,z,h,rad,dr,d2,c=trees(E,N,S,D,im)
    if not len(x): open(f'out/{E}-{N}.txt','w').write('0 0'); return
    C=colour(im,x,z,rad); asl=D[(z/2).astype(int).clip(0,499),(x/2).astype(int).clip(0,499)]
    s=(d2*np.clip(16/h,1,1.6)-2.2)/1.0+(12-(C[:,1]-C[:,2]))/8+np.clip((asl-1050)/350,-1.6,2.4); con=s>0
    open(f'out/h_{E}-{N}.bin','wb').write(pack(x,z,h,rad,con,C))
    o=np.argsort(-h); keep=np.zeros(len(x),bool); T=cKDTree(np.c_[x,z]); dead=np.zeros(len(x),bool)      # phones: the tall ones, five metres apart
    for i in o:
        if dead[i] or h[i]<5: continue
        keep[i]=True; dead[T.query_ball_point((x[i],z[i]),5.0)]=True
    if keep.any(): open(f'out/l_{E}-{N}.bin','wb').write(pack(x[keep],z[keep],h[keep],rad[keep],con[keep],C[keep]))
    open(f'out/{E}-{N}.txt','w').write(f'{len(x)} {keep.sum()} {np.median(h):.1f} {con.mean():.2f}')
if __name__=='__main__':
    houses(); M=json.load(open(G+'meta.json')); K=[(E,N) for N in range(M['n1']-M['tilesZ'],M['n1']) for E in range(M['e0'],M['e0']+M['tilesX'])]
    with Pool(3) as p: 
        for i,_ in enumerate(p.imap_unordered(job,K)): pass
    print('done',flush=True)
