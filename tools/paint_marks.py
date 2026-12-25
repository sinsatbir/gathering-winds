"""Paint field marks seen in flight onto a bird's photo texture (wing bars, rump patches, tail
patterns). Every texel is placed back on the bird (through its triangle) to decide what it is.
  paint_marks.py <species> [tailZ]   (edits public/data/birds/<species>.gltf.json in place)"""
import json,base64,io,sys,numpy as np
from PIL import Image
key=sys.argv[1]; p=f'public/data/birds/{key}.gltf.json'
g=json.load(open(p)); buf=base64.b64decode(g['buffers'][0]['uri'].split(',')[1]); bv=g['bufferViews']; acc=g['accessors']
def A(i,n): a=acc[i]; v=bv[a['bufferView']]; return np.frombuffer(buf,np.float32,a['count']*n,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n)
P=A(0,3); N=A(1,3); UV=A(2,2)
ia=acc[3]; I=np.frombuffer(buf,np.uint16 if ia['componentType']==5123 else np.uint32,ia['count'],bv[ia['bufferView']].get('byteOffset',0)).reshape(-1,3)
S=np.abs(P[np.unique(I)][:,0]).max(); Q=P/S
tz={'peregrine':0.12,'wheatear':0.28,'dunlin':0.32,'redknot':0.32,'pectoral':0.32,'godwit':0.32,'amurfalcon':0.12}
zT=float(sys.argv[2]) if len(sys.argv)>2 else tz.get(key,0.3)
zmax=Q[:,2][np.abs(Q[:,0])<0.15].max(); zmin=Q[:,2][np.abs(Q[:,0])<0.1].min()
# wing chord limits per span strip (from the vertices)
bins=np.arange(0.16,1.04,0.04); lo=np.zeros(len(bins)); hi=np.ones(len(bins))
for k,b0 in enumerate(bins):
    m=(np.abs(Q[:,0])>=b0)&(np.abs(Q[:,0])<b0+0.04)&(Q[:,2]<zT+0.05)
    if m.sum()>3: lo[k],hi[k]=np.percentile(Q[m,2],1),np.percentile(Q[m,2],99)
def chord(ax,z): l=np.interp(ax,bins+0.02,lo); h=np.interp(ax,bins+0.02,hi); return (z-l)/np.maximum(1e-6,h-l)
def ss(e0,e1,v): t=np.clip((v-e0)/(e1-e0),0,1); return t*t*(3-2*t)
def band(v,a,b,w): return ss(a-w,a+w,v)*(1-ss(b-w,b+w,v))     # soft-edged a..b
def rules(x,y,z,ny):
    ax=np.abs(x); up=ss(0.0,0.25,ny); dn=ss(0.0,0.25,-ny); f=chord(ax,z)
    wing=ss(0.14,0.2,ax)*(1-ss(zT,zT+0.08,z)); tail=ss(zT-0.02,zT+0.03,z)*(1-ss(0.3,0.4,ax))
    n=np.random.default_rng(1).random(len(x))*0.0
    R=[]
    if key=='wheatear':
        R.append((up*band(z,zT-0.13,zT+0.03,0.03)*(1-ss(0.09,0.15,ax)),(0.96,0.96,0.94),0.9))
        t=(z-zT)/max(1e-6,zmax-zT); blk=np.maximum(ss(0.55,0.68,t),1-ss(0.025,0.05,ax))
        R.append((tail*blk,(0.05,0.05,0.05),0.9)); R.append((tail*(1-blk),(0.96,0.96,0.94),0.85))
    if key in ('dunlin','redknot','pectoral'):
        a,(f0,f1)={'dunlin':(0.85,(0.48,0.6)),'redknot':(0.7,(0.5,0.58)),'pectoral':(0.45,(0.52,0.58))}[key]
        R.append((up*wing*band(ax,0.3,0.84,0.05)*band(f,f0,f1,0.025),(0.95,0.95,0.93),a))
        rump=up*band(z,zT-0.1,zT+0.08,0.03)
        if key=='redknot': R.append((rump*(1-ss(0.08,0.13,ax)),(0.85,0.85,0.82),0.6))
        else: R.append((rump*(1-ss(0.03,0.05,ax)),(0.13,0.11,0.1),0.7)); R.append((rump*ss(0.03,0.05,ax)*(1-ss(0.09,0.13,ax)),(0.96,0.96,0.94),0.8))
    if key=='godwit':
        R.append((up*band(z,zT-0.2,zT+0.03,0.03)*(1-ss(0.07,0.12,ax/np.clip((z-(zT-0.22))/0.24,0.05,1))),(0.96,0.96,0.94),0.85))
        bar=0.5+0.5*np.cos(np.pi*2*(z-zT)/0.04); R.append((up*tail*ss(0.55,0.85,bar),(0.3,0.22,0.15),0.4)); R.append((up*tail*(1-ss(0.3,0.6,bar)),(0.9,0.88,0.84),0.35))
    if key=='peregrine':
        R.append((up,(0.31,0.35,0.43),0.82))                                         # blue-grey back and upperwings
        R.append((up*wing*ss(0.55,0.75,ax),(0.17,0.19,0.23),0.5))                     # darker primaries
        bars=0.5+0.5*np.cos(np.pi*2*z/0.028)
        R.append((dn,(0.93,0.91,0.87),0.78))                                         # pale underparts
        R.append((dn*ss(0.55,0.85,bars)*(1-ss(zmin+0.12,zmin+0.18,-z+2*zmin+0.3)*0),(0.22,0.22,0.25),0.42))   # fine barring
        hood=1-ss(zmin+0.1,zmin+0.15,z)
        R.append((hood*up,(0.07,0.07,0.09),0.88))                                    # black helmet
        R.append((hood*dn*band(ax,0.025,0.06,0.01),(0.07,0.07,0.09),0.85))          # moustache
    if key=='amurfalcon':
        R.append((np.ones(len(x)),(0.37,0.39,0.43),0.7))
        R.append((dn*wing*(1-ss(0.55,0.66,ax))*(1-ss(0.55,0.68,f)),(0.95,0.95,0.94),0.85))
        R.append((dn*(1-ss(0.07,0.11,ax))*band(z,zT-0.16,zT+0.02,0.03),(0.72,0.36,0.17),0.85))
        R.append((dn*wing*ss(0.58,0.68,ax),(0.12,0.12,0.13),0.5))
    return R
img=Image.open(io.BytesIO(base64.b64decode(g['images'][0]['uri'].split(',')[1]))).convert('RGB'); W,H=img.size
px=np.asarray(img).astype(float)/255; lum=px.mean(2); mlum=lum.mean()
acc_m=np.zeros((H,W)); acc_c=np.zeros((H,W,3)); done=np.zeros((H,W),bool)
for tri in I:
    uv=UV[tri]*[W,H]; x0,y0=np.floor(uv.min(0)).astype(int); x1,y1=np.ceil(uv.max(0)).astype(int)
    x0,y0=max(x0,0),max(y0,0); x1,y1=min(x1,W-1),min(y1,H-1)
    if x1<x0 or y1<y0: continue
    gx,gy=np.meshgrid(np.arange(x0,x1+1)+0.5,np.arange(y0,y1+1)+0.5)
    (ax_,ay_),(bx,by),(cx,cy)=uv; den=(by-cy)*(ax_-cx)+(cx-bx)*(ay_-cy)
    if abs(den)<1e-9: continue
    l1=((by-cy)*(gx-cx)+(cx-bx)*(gy-cy))/den; l2=((cy-ay_)*(gx-cx)+(ax_-cx)*(gy-cy))/den; l3=1-l1-l2
    ins=(l1>=-0.02)&(l2>=-0.02)&(l3>=-0.02)
    if not ins.any(): continue
    L=np.stack([l1[ins],l2[ins],l3[ins]],1); pos=L@Q[tri]; nrm=L@N[tri]
    yy,xx=(gy[ins]-0.5).astype(int),(gx[ins]-0.5).astype(int)
    m_all=np.zeros(len(pos)); c_all=np.zeros((len(pos),3))
    for m,rgb,a in rules(pos[:,0],pos[:,1],pos[:,2],nrm[:,1]):
        w=m*a; c_all=c_all*(1-w[:,None])+np.array(rgb)[None,:]*w[:,None]; m_all=np.maximum(m_all,w)
    acc_m[yy,xx]=m_all; acc_c[yy,xx]=c_all/np.maximum(m_all[:,None],1e-6)
kl=0.25 if key=='peregrine' else 0.5
tint=acc_c*np.clip(1-kl/2+kl*(lum[...,None]-mlum),0.5,1.25)
px=px*(1-acc_m[...,None])+np.clip(tint,0,1)*acc_m[...,None]
out=io.BytesIO(); Image.fromarray((np.clip(px,0,1)*255).astype(np.uint8)).save(out,'JPEG',quality=90)
g['images'][0]['uri']='data:image/jpeg;base64,'+base64.b64encode(out.getvalue()).decode(); json.dump(g,open(p,'w'))
print(key,'painted',round(float((acc_m>0.01).mean())*100,1),'% of texture; zT',zT)
