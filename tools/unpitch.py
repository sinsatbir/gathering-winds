# unpitch.py file DEG X0 X1 : rotate wing vertices about the x axis (pivot = shoulder line) by DEG*w, w=smoothstep(X0*S,X1*S,|x|)
import json,base64,sys,numpy as np
p=sys.argv[1]; deg,x0,x1=map(float,sys.argv[2:5])
g=json.load(open(p)); buf=bytearray(base64.b64decode(g['buffers'][0]['uri'].split(',')[1])); bv=g['bufferViews']; acc=g['accessors']; n=acc[0]['count']
P=np.frombuffer(buf,np.float32,n*3,bv[0]['byteOffset']).reshape(-1,3).copy(); N=np.frombuffer(buf,np.float32,n*3,bv[1]['byteOffset']).reshape(-1,3).copy()
ia=acc[3]; I=np.frombuffer(buf,np.uint16 if ia['componentType']==5123 else np.uint32,ia['count'],bv[3]['byteOffset'])
U=np.unique(I); S=np.abs(P[U,0]).max()
sh=U[(np.abs(P[U,0])>x0*S)&(np.abs(P[U,0])<x1*S)]; yp,zp=np.median(P[sh,1]),np.median(P[sh,2])
t=np.clip((np.abs(P[:,0])-x0*S)/((x1-x0)*S),0,1); w=t*t*(3-2*t); a=np.radians(deg)*w; c,s=np.cos(a),np.sin(a)
y=P[:,1]-yp; z=P[:,2]-zp; P[:,1]=yp+y*c-z*s; P[:,2]=zp+y*s+z*c
ny=N[:,1]*c-N[:,2]*s; nz=N[:,1]*s+N[:,2]*c; N[:,1]=ny; N[:,2]=nz
buf[bv[0]['byteOffset']:bv[0]['byteOffset']+n*12]=P.astype(np.float32).tobytes(); buf[bv[1]['byteOffset']:bv[1]['byteOffset']+n*12]=N.astype(np.float32).tobytes()
Q=P[U]; acc[0]['min']=Q.min(0).tolist(); acc[0]['max']=Q.max(0).tolist()
g['buffers'][0]['uri']='data:application/octet-stream;base64,'+base64.b64encode(bytes(buf)).decode(); json.dump(g,open(p,'w')); print('pivot',round(yp,3),round(zp,3))
