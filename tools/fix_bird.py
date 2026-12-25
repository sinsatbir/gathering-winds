"""Bake pose fixes into a converted bird (units: fractions of the half-span S).
  --tuck YB [KY KZ ZMIN ZMAX XW]  body points below y=-YB (|x|<0.12) fold up and back: y=-YB-d*KY, z+=d*KZ (feet tucked)
  --flatten F [X0]             swing each wing (|x|>X0) about its shoulder by -F*fitted dihedral (level drooping/raised wings)
  --lift-tail ZT ANG           points behind z=ZT near the centre line rotate up by ANG radians about the tail root"""
import json,base64,sys,numpy as np
a=sys.argv[1:]; p=a[0]
g=json.load(open(p)); buf=bytearray(base64.b64decode(g['buffers'][0]['uri'].split(',')[1])); bv=g['bufferViews']; n=g['accessors'][0]['count']
P=np.frombuffer(buf,np.float32,n*3,bv[0]['byteOffset']).reshape(-1,3).copy(); N=np.frombuffer(buf,np.float32,n*3,bv[1]['byteOffset']).reshape(-1,3).copy()
S=np.abs(P[:,0]).max()
def arg(k,cnt,defs):
    if k not in a: return None
    i=a.index(k); vals=[]
    for j in range(cnt):
        try: vals.append(float(a[i+1+j]))
        except (IndexError,ValueError): vals.append(defs[j])
    return vals
t=arg('--flatten',2,[1.0,0.1])
if t:
    F,X0=t[0],t[1]*S
    for side in (-1,1):
        w=(P[:,0]*side>X0)
        sl=np.polyfit(P[w,0]*side-X0,P[w,1],1)[0]; ang=-np.arctan(sl)*F
        root=w&(P[:,0]*side<X0+0.06*S); y0=np.median(P[root,1]) if root.any() else 0
        c,s=np.cos(ang),np.sin(ang); dx=P[w,0]*side-X0; dy=P[w,1]-y0
        P[w,0]=side*(X0+dx*c-dy*s); P[w,1]=y0+dx*s+dy*c
        nx=N[w,0]*side; ny=N[w,1]; N[w,0]=side*(nx*c-ny*s); N[w,1]=nx*s+ny*c
        print('flatten side',side,'dihedral was',round(np.degrees(np.arctan(sl)),1),'deg')
t=arg('--tuck',6,[0.12,0.3,1.0,-9,9,0.12])
if t:
    yb,ky,kz,zmn,zmx=-t[0]*S,t[1],t[2],t[3]*S,t[4]*S
    m=(np.abs(P[:,0])<t[5]*S)&(P[:,1]<yb)&(P[:,2]>zmn)&(P[:,2]<zmx)
    d=yb-P[m,1]; P[m,1]=yb-d*ky; P[m,2]+=d*kz; print('tucked',int(m.sum()),'points')
t=arg('--lift-tail',2,[0.1,0.3])
if t:
    zt,ang=t[0]*S,t[1]
    near=(np.abs(P[:,0])<0.15*S)&(np.abs(P[:,2]-zt)<0.04*S); yt=np.median(P[near,1]) if near.any() else 0
    m=(P[:,2]>zt)&(np.abs(P[:,0])<0.3*S)
    dz=P[m,2]-zt; k=np.minimum(1,dz/(0.08*S)); a2=ang*k; dy=P[m,1]-yt
    P[m,1]=yt+dy*np.cos(a2)+dz*np.sin(a2); P[m,2]=zt+dz*np.cos(a2)-dy*np.sin(a2); print('lifted tail',int(m.sum()),'points')
buf[bv[0]['byteOffset']:bv[0]['byteOffset']+n*12]=P.astype(np.float32).tobytes(); buf[bv[1]['byteOffset']:bv[1]['byteOffset']+n*12]=N.astype(np.float32).tobytes()
g['accessors'][0]['min']=P.min(0).tolist(); g['accessors'][0]['max']=P.max(0).tolist()
g['buffers'][0]['uri']='data:application/octet-stream;base64,'+base64.b64encode(bytes(buf)).decode()
json.dump(g,open(p,'w'))
