# puts a map's species together: <map>-colour.webp (leaf and bark colour, coverage), <map>-form.webp (sky light, facing, leaf or bark), <map>-leaf.webp and <map>-near.bin (the close models)
import numpy as np,os,json,struct,sys;from PIL import Image
OUT='/home/claude/game/public/data/trees/'
MAPS=dict(alps=['spruce','fir','larch','stonepine','broadleaf'],crater=['ponderosa','lodgepole','fir','hemlock','whitebark'],normandy=['oak','elm','poplar','apple','willow','broadleaf'])
CELL=dict(alps=(160,256),crater=(160,256),normandy=(256,256))
TINT=dict(broadleaf=[.19,.27,.125],spruce=[.14,.23,.14],fir=[.15,.22,.14],larch=[.3,.42,.16],hemlock=[.165,.235,.15],ponderosa=[.2,.28,.12],lodgepole=[.18,.26,.13],whitebark=[.18,.27,.16],stonepine=[.13,.22,.13],oak=[.2,.28,.1],elm=[.23,.31,.11],poplar=[.25,.35,.13],apple=[.26,.33,.12],willow=[.3,.36,.22])
LW=np.array([.3,.59,.11],np.float32)
enc=lambda x:np.where(x<=.0031308,12.92*x,1.055*np.maximum(x,1e-8)**(1/2.4)-.055)
dec=lambda x:np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4)
def spread(num,den):                       # colours run on under the clear parts, so smaller copies don't fringe
    P=[(num,den)]
    while min(P[-1][0].shape[:2])>1 and P[-1][0].shape[0]%2==0 and P[-1][0].shape[1]%2==0:
        x,y=P[-1]; h,w=x.shape[0]//2,x.shape[1]//2; P.append((x.reshape(h,2,w,2,-1).mean((1,3)),y.reshape(h,2,w,2,1).mean((1,3))))
    m=P[-1][0].sum((0,1))/max(P[-1][1].sum(),1e-6); col=np.where(P[-1][1]>1e-4,P[-1][0]/np.maximum(P[-1][1],1e-6),m)
    for x,y in P[-2::-1]:
        up=col.repeat(2,0).repeat(2,1); w=np.minimum(1,y*4); col=x/np.maximum(y,1e-6)*w+up*(1-w)
    return col
def recolour(v,mean,tint,k):               # the library's leaf, brought to our species' average colour, keeping its own variety
    ch=v/mean; l=(v@LW)[...,None]/(mean@LW); mono=1.0 if k=='larch' else .45
    return tint*(ch*(1-mono)+l*mono)
def skylight(P,leaf):                      # how much sky reaches each spot of a close model
    n=28; lo,hi=P.min(0)-.01,P.max(0)+.01; q=np.minimum(n-1,((P-lo)/(hi-lo)*n).astype(int)); V=np.zeros((n,n,n),np.float32); np.add.at(V,tuple(q[leaf].T),1); V/=max(1e-6,np.percentile(V[V>0],80)); V=np.minimum(V,1.6)
    s=np.zeros(len(P)); W=0
    for i in range(18):
        u=(i+.5)/18; el=np.arcsin(.15+.85*u); az=i*2.39996; d=np.array([np.cos(az)*np.cos(el),np.sin(el),np.sin(az)*np.cos(el)]); t=np.zeros(len(P))
        for st in range(1,14):
            p=P+d*st*.045; c=((p-lo)/(hi-lo)*n).astype(int); ok=((c>=0)&(c<n)).all(1); t[ok]+=V[tuple(c[ok].T)]
        s+=np.exp(-t*.42)*(.6+.8*u); W+=.6+.8*u
    return s/W
for mp in (sys.argv[1].split(',') if len(sys.argv)>1 else MAPS):
    ks=MAPS[mp]; cw,ch=CELL[mp]; R=len(ks); col=np.zeros((R*ch,12*cw,4),np.float32); frm=np.zeros_like(col); LC=3; LR=(R+LC-1)//LC; leafA=np.zeros((LR*512,LC*512,4),np.float32); meta=dict(cell=[cw,ch],cols=12,rows=R,kinds={}); blob=b''
    for r,k in enumerate(ks):
        d=np.load(f'raw2-{k}.npz'); pic=d['pic']; tint=np.array(TINT[k],np.float32)**2.2
        W,H=pic.shape[2],pic.shape[1]; a=pic.astype(np.float32)/255; alb=a[...,4:7]**2; lf=(a[...,3]>.5)&(a[...,7]>.5); mean=alb[lf].mean(0)
        bark=(d['bark'].astype(np.float32)); 
        for i in range(12):
            v=a[i]; m=v[...,7:8]; al=alb[i]; L=(v[...,3:4]>.5); c=np.where(L,recolour(al,mean,tint,k),al*.8)
            # each picture is brought to the cell by averaging; species of the other cell shape are fitted
            pack=np.concatenate([c*m,v[...,:3]*m,v[...,3:4]*m,m],-1)
            sx,sy=W//cw,H//ch
            if W%cw==0 and H%ch==0: q=pack.reshape(ch,sy,cw,sx,8).mean((1,3))
            else:
                import cv2; q=np.concatenate([cv2.resize(pack[...,:4],(cw,ch),interpolation=cv2.INTER_AREA),cv2.resize(pack[...,4:],(cw,ch),interpolation=cv2.INTER_AREA)],-1)
            cov=q[...,7:8]; S=spread(q[...,:7],cov); y,x=r*ch,i*cw
            col[y:y+ch,x:x+cw,:3]=enc(np.clip(S[...,:3],0,1)); col[y:y+ch,x:x+cw,3]=cov[...,0]; frm[y:y+ch,x:x+cw]=S[...,3:7]
        sky=float((a[...,0]*lf).sum()/lf.sum())
        # the close model
        leaf=d['leaf'].astype(np.float32)/255; la=leaf[...,3:4]; lc=dec(leaf[...,:3]); lc=recolour(lc,mean,tint,k); lc=spread(lc*la,la); X,Y=(r%LC)*512,(r//LC)*512; leafA[Y:Y+512,X:X+512,:3]=enc(np.clip(lc,0,1)); leafA[Y:Y+512,X:X+512,3]=la[...,0]
        P=d['P'].reshape(-1,3); N=d['N'].reshape(-1,3); U=d['U'].reshape(-1,2); C=d['C'].reshape(-1,4); I=d['I']; isl=C[:,3]>.5
        sk=skylight(P,isl); g=P.mean(0); sk=np.clip(sk*sky/max(1e-6,sk[isl].mean()),0,1)
        cr=np.stack([P[:,0],(P[:,1]-.45)*.5+.12,P[:,2]],-1); cr/=np.linalg.norm(cr,axis=1)[:,None]+1e-6; N2=N+cr*np.where(isl,1.1,0)[:,None]; N2/=np.linalg.norm(N2,axis=1)[:,None]+1e-6
        uv=(np.clip(U,.004,.996)+[r%LC,r//LC])/[LC,LR]; Cc=np.where(isl[:,None],np.clip(C[:,:3]*.5,0,1),np.sqrt(np.clip(dec(bark)*C[:,:3]*.8,0,1)))
        parts=[(np.round(np.concatenate([P,np.zeros((len(P),1))],1)*16384)).astype('<i2'),np.round(np.concatenate([N2,sk[:,None]],1)*127).astype('i1'),np.round(uv*65535).astype('<u2'),np.round(np.concatenate([Cc,isl[:,None]],1)*255).astype('u1'),I.astype('<u2')]
        off=[]; 
        for p in parts: off.append(len(blob)); blob+=p.tobytes(); blob+=b'\0'*(-len(blob)%4)
        meta['kinds'][k]=dict(row=r,hw=float(d['hw']),nv=len(P),ni=len(I),off=off); print(mp,k,'sky',round(sky,2),'mean',mean.round(3),'tris',len(I)//3)
    q8=lambda A:Image.fromarray((np.clip(A,0,1)*255+.5).astype(np.uint8),'RGBA')
    q8(col).save(OUT+mp+'-colour.webp',quality=88,method=6,exact=True,alpha_quality=95); q8(frm).save(OUT+mp+'-form.webp',quality=86,method=6,exact=True,alpha_quality=80); q8(leafA).save(OUT+mp+'-leaf.webp',quality=86,method=6,exact=True,alpha_quality=92)
    h=json.dumps(meta).encode(); h+=b' '*(-(len(h)+4)%4); open(OUT+mp+'-near.bin','wb').write(struct.pack('<I',len(h))+h+blob)
    print(mp,col.shape,{f:os.path.getsize(OUT+f)//1024 for f in sorted(os.listdir(OUT)) if f.startswith(mp)})
