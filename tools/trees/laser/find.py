import numpy as np,cv2,gzip,json,os
from collections import defaultdict
G='/home/claude/game/public/data/kander/'; O=(2619.5,1159.5)
_h=None
def houses():
    """plan outlines of the real houses by square kilometre, in metres from its north-west corner"""
    global _h
    if _h is None:
        r=gzip.open(G+'houses.bin').read(); h=np.frombuffer(r,np.int32,7); n,w,nv,nf,nn,nk=h[1:]; o=28; H=np.frombuffer(r,np.int32,n*w,o).reshape(w,n); o+=n*w*4+nk*4; X=np.frombuffer(r,np.int16,nv*3,o).reshape(3,nv); o+=nv*6; F=np.frombuffer(r,np.uint16,nf,o); o+=nf*2; N=np.frombuffer(r,np.uint16,nn,o); _h=defaultdict(list); v=f=q=0
        for i in range(n):
            nr,nw,ne=H[8,i],H[9,i],H[10,i]; k=int(N[q:q+nr].sum())*3; idx=F[f:f+k]; x=H[0,i]/10+X[0,v+idx]*0.02; z=H[1,i]/10+X[2,v+idx]*0.02; f+=int(N[q:q+nr+nw].sum())*3+ne*2; q+=nr+nw; v+=H[7,i]
            E=x/1000+O[0]; M=z/1000-O[1]; 
            for tx,tz in {(int(np.floor(a)),int(np.floor(b))) for a,b in ((E.min(),M.min()),(E.max(),M.max()),(E.min(),M.max()),(E.max(),M.min()))}: _h[(tx,-tz-1)].append(np.c_[(E-tx)*2000,(M-tz)*2000].reshape(-1,3,2))
    return _h
def photo(E,N,size=2000):
    k=f'{E}-{N}'; f=G+f'tiles_hi/{k}.webp'; f=f if os.path.exists(f) else G+f'tiles/{k}.jpg'; return cv2.resize(cv2.imread(f),(size,size),interpolation=cv2.INTER_AREA)[...,::-1] if os.path.exists(f) else None
def old(E,N):
    f=G+f'crowns/h/{E}-{N}.bin'
    if not os.path.exists(f): return None
    b=gzip.open(f).read(); b=b if len(b)%9 or True else b; n=len(b)//8; x=np.frombuffer(b,'<u2',n); z=np.frombuffer(b,'<u2',n,2*n); r=np.frombuffer(b,np.uint8,n,4*n); c=np.frombuffer(b,np.uint8,3*n,5*n).reshape(3,n).T; return x/64,z/64,(r&127)/24,r>>7,c
def trees(E,N,S,D,im=None):
    """tops of the laser's surface over the ground: x, z (metres in the tile), height, crown radius, how pointed"""
    d=cv2.resize(D,(2000,2000),interpolation=cv2.INTER_LINEAR); c=S-d; c[(S<-100)|(d<-100)]=0; c=np.clip(c,0,60).astype(np.float32)
    m=np.zeros((2000,2000),np.uint8)
    for t in houses().get((E,N),[]): cv2.fillPoly(m,[np.round(p).astype(np.int32) for p in t],1)
    m=cv2.dilate(m,np.ones((3,3),np.uint8)); c[m>0]=0; c=np.where(c-cv2.erode(c,np.ones((5,5),np.uint8))>28,cv2.medianBlur(c,5),c)      # (a wire or a bird)
    g=cv2.GaussianBlur(c,(0,0),1.15); top=np.zeros_like(m)
    for lo,hi,r in ((2.5,6,1.0),(6,12,1.35),(12,20,1.75),(20,30,2.1),(30,61,2.5)):
        q=int(round(r*2)); K=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*q+1,2*q+1)); top|=((g>=cv2.dilate(g,K)-1e-6)&(g>=lo)&(g<hi)).astype(np.uint8)
    n,_,_,ct=cv2.connectedComponentsWithStats(top); x,y=ct[1:,0],ct[1:,1]; xi,yi=np.round(x).astype(int),np.round(y).astype(int); h=cv2.dilate(c,np.ones((3,3),np.uint8))[yi,xi]
    # crown radius and shape: how far down the surface is at 1, 2 and 3 metres out
    a=np.arange(16)/16*2*np.pi; P=[]
    for r in (1,2,3,4): X=np.clip(np.round(x[:,None]+np.cos(a)*r*2),0,1999).astype(int); Y=np.clip(np.round(y[:,None]+np.sin(a)*r*2),0,1999).astype(int); P.append(np.median(g[Y,X],1))
    P=np.array(P); drop=(g[yi,xi]-P)/np.maximum(h,3); rad=0.6+(drop<0.32).sum(0)*0.95; ok=h>=2.5
    if im is not None:      # it must be green somewhere, not concrete, rails or a roof the map does not know
        q=im.astype(np.float32); G1=((q[...,1]>=np.maximum(q[...,0],q[...,2])+2)&(q.sum(2)<560)).astype(np.float32); gn=cv2.boxFilter(G1,-1,(7,7))[yi,xi]; flat=(drop[1]<0.10)&(drop[2]<0.16)&(h<14); ok&=gn>np.where(flat,0.62,np.where(h>16,0.10,0.28))
    d2=(g[yi,xi]-P[1])
    return x[ok]/2,y[ok]/2,h[ok],rad[ok],drop[1][ok],d2[ok],c

def colour(im,x,z,rad):
    """the crown's own colour: the mean of its sunlit half"""
    xi,yi=np.round(x*2).astype(int),np.round(z*2).astype(int); o=[(a,b) for a in range(-4,5) for b in range(-4,5)]; q=np.stack([im[np.clip(yi+b,0,1999),np.clip(xi+a,0,1999)] for a,b in o],1).astype(np.float32); r=np.array([np.hypot(a,b)/2 for a,b in o]); L=q@np.float32([.3,.59,.11]); L=np.where(r[None]<=np.minimum(rad,2.2)[:,None]*0.9+0.3,L,np.nan)
    md=np.nanmedian(L,1); w=(L>=md[:,None]).astype(np.float32); return (q*w[...,None]).sum(1)/w.sum(1,keepdims=True)
