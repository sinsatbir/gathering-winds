"""Level a converted bird: rotate about the x axis so the body (head to tail) is horizontal.
Fits y = a*z + b through the central body strip (|x| < 0.1 of half-span). Optional extra pitch (deg)."""
import json,base64,sys,numpy as np
p=sys.argv[1]; extra=float(sys.argv[2]) if len(sys.argv)>2 else 0.0
g=json.load(open(p)); buf=bytearray(base64.b64decode(g['buffers'][0]['uri'].split(',')[1])); bv=g['bufferViews']; n=g['accessors'][0]['count']
P=np.frombuffer(buf,np.float32,n*3,bv[0]['byteOffset']).reshape(-1,3).copy(); N=np.frombuffer(buf,np.float32,n*3,bv[1]['byteOffset']).reshape(-1,3).copy()
S=np.abs(P[:,0]).max(); b=np.abs(P[:,0])<0.1*S
a=np.polyfit(P[b,2],P[b,1],1)[0]; ang=np.arctan(a)+np.radians(extra)   # rotate by +ang about x (tan ang = slope)
c,s=np.cos(ang),np.sin(ang)
def rot(A): y=A[:,1]*c - A[:,2]*s; z=A[:,1]*s + A[:,2]*c; A[:,1]=y; A[:,2]=z; return A
P=rot(P); N=rot(N)
# recentre vertically on the shoulders (wing root)
w=(np.abs(P[:,0])>0.15*S)&(np.abs(P[:,0])<0.3*S); P[:,1]-=np.median(P[w,1])
buf[bv[0]['byteOffset']:bv[0]['byteOffset']+n*12]=P.astype(np.float32).tobytes(); buf[bv[1]['byteOffset']:bv[1]['byteOffset']+n*12]=N.astype(np.float32).tobytes()
g['accessors'][0]['min']=P.min(0).tolist(); g['accessors'][0]['max']=P.max(0).tolist()
g['buffers'][0]['uri']='data:application/octet-stream;base64,'+base64.b64encode(bytes(buf)).decode()
json.dump(g,open(p,'w')); print(p.split('/')[-1],'pitch corrected by',round(np.degrees(ang),1),'deg')
