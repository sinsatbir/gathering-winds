"""Bend the front of a bird about a pivot in the side plane (units: half-span S, head toward -z).
  bend_neck.py file.gltf.json ZP YP DEG [RAMP]  -- points forward of z=ZP rotate about (ZP,YP) by DEG (positive = nose up),
  blending in over RAMP behind the pivot so the mesh stays joined. Repeat calls to straighten a neck, then level the head."""
import json,base64,sys,numpy as np
p=sys.argv[1]; zp,yp,deg=map(float,sys.argv[2:5]); ramp=float(sys.argv[5]) if len(sys.argv)>5 else 0.05
g=json.load(open(p)); buf=bytearray(base64.b64decode(g['buffers'][0]['uri'].split(',')[1])); bv=g['bufferViews']; n=g['accessors'][0]['count']
P=np.frombuffer(buf,np.float32,n*3,bv[0]['byteOffset']).reshape(-1,3).copy(); N=np.frombuffer(buf,np.float32,n*3,bv[1]['byteOffset']).reshape(-1,3).copy()
S=np.abs(P[:,0]).max(); zp*=S; yp*=S; ramp*=S
m=(P[:,2]<zp)&(np.abs(P[:,0])<0.2*S)
w=np.clip((zp-P[m,2])/ramp,0,1); a=np.radians(deg)*w; c,s=np.cos(a),np.sin(a)
u=zp-P[m,2]; v=P[m,1]-yp
P[m,2]=zp-(u*c-v*s); P[m,1]=yp+u*s+v*c
nu=-N[m,2]; nv=N[m,1]; N[m,2]=-(nu*c-nv*s); N[m,1]=nu*s+nv*c
print('bent',int(m.sum()),'points')
buf[bv[0]['byteOffset']:bv[0]['byteOffset']+n*12]=P.astype(np.float32).tobytes(); buf[bv[1]['byteOffset']:bv[1]['byteOffset']+n*12]=N.astype(np.float32).tobytes()
g['accessors'][0]['min']=P.min(0).tolist(); g['accessors'][0]['max']=P.max(0).tolist()
g['buffers'][0]['uri']='data:application/octet-stream;base64,'+base64.b64encode(bytes(buf)).decode()
json.dump(g,open(p,'w'))
