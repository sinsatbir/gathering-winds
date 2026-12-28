"""Every tree of the Crater Lake map, from the canopy heights of the 2010 laser survey (Oregon Lidar Consortium, published by DOGAMI's image server, 3 ft cells).
crater_get.py fetches them kilometre by kilometre into chm/ (1 m cells, quarter metres, 10 m margin); this finds and measures the treetops with the same
finder as round Lake Thun and writes crowns/{h,l}/<tile>.bin: 9 bytes a tree (x, z, crown radius + conifer bit, colour, height).
python3 crater.py [E N check.jpg]"""
import sys,os,gzip,json,glob,numpy as np,cv2
from multiprocessing import Pool
from scipy.spatial import cKDTree
import find
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../public/data/crater/'); CHM=os.environ.get('CHM','chm/'); find.houses=lambda: {}
M=json.load(open(D+'meta.json')); TER=cv2.imread(D+'terrain.png',cv2.IMREAD_UNCHANGED); H=((TER[...,2].astype(int)<<8)|TER[...,1])/65534*M['range']; L=TER[...,0]>0
def photo(E,N):
    for t,e in (('tiles_ultra','webp'),('tiles_hi','webp'),('tiles','jpg')):
        f=f'{D}{t}/{E}-{N}.{e}'
        if os.path.exists(f): return cv2.resize(cv2.imread(f),(2000,2000),interpolation=cv2.INTER_AREA)[...,::-1]
def tile(E,N):
    f=f'{CHM}{E}-{N}.png'; im=photo(E,N)
    if im is None or not os.path.exists(f): return None
    c=cv2.imread(f,0).astype(np.float32)/4; g=cv2.resize(c,(2040,2040),interpolation=cv2.INTER_CUBIC)[20:2020,20:2020]
    # a cliff edge leaves tall false walls: bright bare rock carries no tree
    q=cv2.blur(im,(9,9)).astype(np.float32); bare=(q.mean(2)>150)&(np.abs(q[...,0]-q[...,2])<40)&(q[...,1]<q[...,0]+4); g[bare]=np.minimum(g[bare],0)
    x,z,h,rad,dr,d2,_=find.trees(E,N,np.maximum(g,0),np.zeros((500,500),np.float32),None)
    kx,kz=E-M['e0'],M['n1']-1-N; i=np.clip(np.round((z+kz*1000)/8).astype(int),0,H.shape[0]-1); j=np.clip(np.round((x+kx*1000)/8).astype(int),0,H.shape[1]-1)
    s=((np.roll(H,-1,0)-np.roll(H,1,0))**2+(np.roll(H,-1,1)-np.roll(H,1,1))**2)**.5/16; ok=~L[i,j]&~((s[i,j]>1.15)&(dr>0.45)); 
    # low things on steep ground are mostly rock: they must look green in the photo
    f=im.astype(np.float32); gr=cv2.boxFilter(((f[...,1]>=f[...,0])&(f[...,1]>f[...,2]+7)&(f.sum(2)>70)).astype(np.float32),-1,(7,7))[np.clip(np.round(z*2).astype(int),0,1999),np.clip(np.round(x*2).astype(int),0,1999)]
    ok&=(gr>0.3)|(h>np.where(s[i,j]>0.55,9.0,4.5)); x,z,h,rad=x[ok],z[ok],h[ok],rad[ok]
    return im,x,z,h,rad,g
def pack(x,z,h,rad,C):
    X=np.clip(np.round(x*64),0,65535).astype('<u2'); Z=np.clip(np.round(z*64),0,65535).astype('<u2'); o=np.lexsort((X,Z//256)); r=np.round(rad*24).clip(0,127).astype('u1')|128; c=np.round(C).clip(0,255).astype('u1'); q=np.round(h*4).clip(1,255).astype('u1')
    return gzip.compress(b''.join([X[o].tobytes(),Z[o].tobytes(),r[o].tobytes(),c[o,0].tobytes(),c[o,1].tobytes(),c[o,2].tobytes(),q[o].tobytes()]),9,mtime=0)
def far(x,z,h,lo,gap):      # the tallest first; whatever stands within gap (metres: one number, or one for each tree) of a taller one goes
    gap=np.broadcast_to(gap,len(x))
    k=np.zeros(len(x),bool); dead=h<lo; T=cKDTree(np.c_[x,z])
    for i in np.argsort(-h,kind='stable'):
        if dead[i]: continue
        k[i]=True; dead[T.query_ball_point((x[i],z[i]),gap[i])]=True
    return k
def job(k):
    t=tile(*k)
    if t is None or not len(t[1]): return k,None
    im,x,z,h,rad,_=t; k0=far(x,z,h,2.5,2.0+0.72*rad); x,z,h,rad=x[k0],z[k0],h[k0],rad[k0]      # (what is lost under a bigger crown is never seen from the air)
    C=find.colour(im,x,z,rad); l=far(x,z,h,6,9.0); return k,pack(x,z,h,rad,C),pack(x[l],z[l],h[l],rad[l],C[l]) if l.any() else None,len(x),int(l.sum()),float(np.median(h))
if __name__=='__main__':
    if len(sys.argv)>1:
        im,x,z,h,rad,g=tile(int(sys.argv[1]),int(sys.argv[2])); print(len(x),np.percentile(h,[5,50,95,100]),np.percentile(rad,[5,50,95])); a=im[700:1100,700:1100,::-1].copy(); a=cv2.resize(a,(1200,1200)); b=a.copy(); c=cv2.applyColorMap((np.clip(g[700:1100,700:1100]/45,0,1)*255).astype(np.uint8),cv2.COLORMAP_VIRIDIS); c=cv2.resize(c,(1200,1200))
        for X,Z,R in zip(x*2,z*2,rad*2):
            if 700<X<1100 and 700<Z<1100:
                for q in (b,c): cv2.circle(q,(int((X-700)*3),int((Z-700)*3)),max(2,int(R*3)),(0,0,255),1)
        cv2.imwrite(sys.argv[3],np.hstack([a,b,c])); sys.exit()
    ix={'h':[],'l':[],'w':9}; n=m=b=0; K=[(E,N) for E in range(M['e0'],M['e0']+M['tilesX']) for N in range(M['n1']-M['tilesZ'],M['n1'])]
    for s in 'hl':
        for f in glob.glob(D+f'crowns/{s}/*.bin'): os.remove(f)
    with Pool(2) as p:
        for r in p.imap(job,K):
            if r[1] is None: continue
            k=f'{r[0][0]}-{r[0][1]}'; open(D+f'crowns/h/{k}.bin','wb').write(r[1]); ix['h'].append(k); n+=r[3]; b+=len(r[1])
            if r[2]: open(D+f'crowns/l/{k}.bin','wb').write(r[2]); ix['l'].append(k); m+=r[4]
    json.dump(ix,open(D+'crowns/index.json','w'),separators=(',',':')); print(n,'trees',m,'on phones',len(ix['h']),'tiles',b/1e6,'MB')
