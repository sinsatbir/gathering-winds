import numpy as np,os;from PIL import Image
K='broadleaf spruce fir larch hemlock ponderosa lodgepole whitebark stonepine oak elm poplar apple willow'.split(); S=128
A=np.zeros((S*14,S*12,4),np.float32)
for k,n in enumerate(K):
    if not os.path.exists(f'raw-{n}.npy'): print('missing',n); continue
    a=np.load(f'raw-{n}.npy')[:,::-1].astype(np.float32)/255
    for i in range(12):
        v=a[i]; m=v[...,4]; c=v[...,:3]*m[...,None]      # r sky, g/b normal
        d=lambda x:x.reshape(S,3,S,3,-1).mean((1,3))
        c=d(c); al=d(m[...,None]); 
        # colours spread out under the clear parts, so that smaller copies don't fringe
        num,den=c.copy(),al.copy(); P=[(num,den)]
        while P[-1][0].shape[0]>1: x,y=P[-1]; h=x.shape[0]//2; P.append((x.reshape(h,2,h,2,3).mean((1,3)),y.reshape(h,2,h,2,1).mean((1,3))))
        col=P[-1][0]/np.maximum(P[-1][1],1e-6)
        for x,y in P[-2::-1]:
            up=col.repeat(2,0).repeat(2,1); w=np.minimum(1,y*4); col=x/np.maximum(y,1e-6)*w+up*(1-w)
        A[k*S:(k+1)*S,i*S:(i+1)*S,:3]=col; A[k*S:(k+1)*S,i*S:(i+1)*S,3]=al[...,0]
    q=A[k*S:(k+1)*S]; print(n,'cover',round(float(q[...,3].mean()),3),'sky',round(float((q[...,0]*q[...,3]).sum()/q[...,3].sum()),3))
im=Image.fromarray((np.clip(A,0,1)*255+.5).astype(np.uint8),'RGBA'); os.makedirs('/home/claude/game/public/data/trees',exist_ok=True)
im.save('/home/claude/game/public/data/trees/crowns.webp',quality=90,method=6,exact=True,alpha_quality=95); print(im.size,os.path.getsize('/home/claude/game/public/data/trees/crowns.webp'))
