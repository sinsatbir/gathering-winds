# where woods stand, as a small grey picture of each map (8 m a dot), from its list of trees: the ground lays needles and moss there, and takes
# a dark place anywhere else for what it is, a shadow in the photo.   python3 wood.py kander crater normandy
import sys,json,gzip,glob,os,numpy as np,cv2
for m in sys.argv[1:]:
    d=f'public/data/{m}'; M=json.load(open(d+'/meta.json')); W,H=M['tilesX']*250,M['tilesZ']*250; a=np.zeros((H,W),np.float32); w=json.load(open(d+'/crowns/index.json')).get('w',8)
    for f in glob.glob(d+'/crowns/h/*.bin'):
        E,N=map(int,os.path.basename(f)[:-4].split('-')); b=gzip.open(f).read(); n=len(b)//w; x=np.frombuffer(b,'<u2',n)/256+(E-M['e0'])*250; z=np.frombuffer(b,'<u2',n,2*n)/256+(M['n1']-1-N)*250; r=(np.frombuffer(b,'u1',n,4*n)&127)/24; h=np.frombuffer(b,'u1',n,8*n)/4 if w>8 else 8+r*3
        q=np.clip((0.9+0.13*h)/4,0.4,1.6)      # crown radius in 4 m dots
        for X,Z,R in zip(x,z,q): 
            i,j=int(X),int(Z); 
            for dj in (-1,0,1):
                for di in (-1,0,1):
                    u,v=i+di,j+dj
                    if 0<=u<W and 0<=v<H: a[v,u]+=max(0.0,min(1.0,R+0.5-np.hypot(u+.5-X,v+.5-Z)))
    a=cv2.GaussianBlur(np.minimum(a,1),(0,0),2.0); a=cv2.resize(a,(W//2,H//2),interpolation=cv2.INTER_AREA); a=(np.clip(a*1.25,0,1)*255).astype(np.uint8); cv2.imwrite(d+'/wood.webp',cv2.merge([a,a,a]),[cv2.IMWRITE_WEBP_QUALITY,78]); print(m,a.shape,round(a.mean()/255,2),os.path.getsize(d+'/wood.webp')>>10,'KB')
