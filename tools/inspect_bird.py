import json,base64,io,sys,numpy as np
from PIL import Image
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
def load(p):
    g=json.load(open(p)); buf=base64.b64decode(g['buffers'][0]['uri'].split(',')[1]); bv=g['bufferViews']; n=g['accessors'][0]['count']
    P=np.frombuffer(buf,np.float32,n*3,bv[0]['byteOffset']).reshape(-1,3); UV=np.frombuffer(buf,np.float32,n*2,bv[2]['byteOffset']).reshape(-1,2)
    img=np.array(Image.open(io.BytesIO(base64.b64decode(g['images'][0]['uri'].split(',')[1]))).convert('RGB')); H,W,_=img.shape
    c=img[np.clip((UV[:,1]*H).astype(int),0,H-1),np.clip((UV[:,0]*W).astype(int),0,W-1)]/255.
    return P,c
keys=sys.argv[1:]
fig,axs=plt.subplots(len(keys),3,figsize=(12,3.2*len(keys)))
axs=np.atleast_2d(axs)
for r,k in enumerate(keys):
    P,c=load(f'public/data/birds/{k}.gltf.json')
    for j,(a,b,t,inv) in enumerate([(0,2,'top (x right, z down=back)',False),(2,1,'side (z right=back, y up)',False),(0,1,'front (x, y up)',False)]):
        ax=axs[r,j]; o=np.argsort(P[:,[1,1,2][j]]*(1 if j<2 else -1)) if j!=1 else np.argsort(P[:,0])
        ax.scatter(P[o,a],P[o,b],c=c[o],s=1); ax.set_aspect('equal'); ax.set_title(f'{k}: {t}',fontsize=8); ax.set_facecolor('#88a')
        if j==0: ax.invert_yaxis()
plt.tight_layout(); plt.savefig('/tmp/inspect.png',dpi=70)
