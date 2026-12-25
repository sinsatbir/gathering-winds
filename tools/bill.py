"""Lengthen or shorten a bird's bill: bill.py file.gltf.json ZBASE K [DROOP]
Points in front of z=ZBASE (half-span units, head toward -z) move to ZBASE+(z-ZBASE)*K;
DROOP bends the tip down (negative = up) by that much per unit of bill length squared."""
import json,base64,sys,numpy as np
p=sys.argv[1]; zb=float(sys.argv[2]); k=float(sys.argv[3]); droop=float(sys.argv[4]) if len(sys.argv)>4 else 0
g=json.load(open(p)); buf=bytearray(base64.b64decode(g['buffers'][0]['uri'].split(',')[1])); bv=g['bufferViews']; n=g['accessors'][0]['count']
P=np.frombuffer(buf,np.float32,n*3,bv[0]['byteOffset']).reshape(-1,3).copy()
S=np.abs(P[:,0]).max(); zb*=S
m=(P[:,2]<zb)&(np.abs(P[:,0])<0.05*S)
d=(zb-P[m,2]); P[m,2]=zb-d*k; P[m,1]-=droop*((d*k)/S)**2*S
buf[bv[0]['byteOffset']:bv[0]['byteOffset']+n*12]=P.astype(np.float32).tobytes()
g['accessors'][0]['min']=P.min(0).tolist(); g['accessors'][0]['max']=P.max(0).tolist()
g['buffers'][0]['uri']='data:application/octet-stream;base64,'+base64.b64encode(bytes(buf)).decode(); json.dump(g,open(p,'w')); print(p.split('/')[-1],'bill points',m.sum())
