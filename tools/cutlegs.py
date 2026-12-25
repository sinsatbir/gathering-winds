# cutlegs.py file Z0 Z1 Y0 SLOPE XW [plot]  : drop tris with a vertex where |x|<XW, Z0<z<Z1, y < Y0 + SLOPE*(z-Z0)
import json,base64,sys,numpy as np
p=sys.argv[1]; z0,z1,y0,sl,xw=map(float,sys.argv[2:7]); dry=len(sys.argv)>7
g=json.load(open(p)); buf=bytearray(base64.b64decode(g['buffers'][0]['uri'].split(',')[1])); bv=g['bufferViews']; acc=g['accessors']; n=acc[0]['count']
P=np.frombuffer(buf,np.float32,n*3,bv[0]['byteOffset']).reshape(-1,3)
ia=acc[3]; dt=np.uint16 if ia['componentType']==5123 else np.uint32
I=np.frombuffer(buf,dt,ia['count'],bv[3]['byteOffset']).reshape(-1,3).copy()
used0=np.unique(I)
bad=(np.abs(P[:,0])<xw)&(P[:,2]>z0)&(P[:,2]<z1)&(P[:,1]<y0+sl*(P[:,2]-z0))
keep=~bad[I].any(1)
if dry:
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    f,ax=plt.subplots(1,2,figsize=(12,5)); u=used0
    for a,(i,j) in zip(ax,[(2,1),(0,1)]):
        a.scatter(P[u,i],P[u,j],s=1,c=np.where(bad[u],'r','k')); a.set_aspect('equal')
    plt.savefig('/tmp/cut.png',dpi=70); print('would drop',(~keep).sum()); sys.exit()
I=I[keep]; raw=I.astype(dt).tobytes(); o=bv[3]['byteOffset']; buf[o:o+len(raw)]=raw; bv[3]['byteLength']=len(raw); ia['count']=int(I.size)
used=np.unique(I); Q=P[used]; acc[0]['min']=Q.min(0).tolist(); acc[0]['max']=Q.max(0).tolist()
P2=P.copy(); un=np.setdiff1d(np.arange(n),used); P2[un]=np.median(Q,0); buf[bv[0]['byteOffset']:bv[0]['byteOffset']+n*12]=P2.astype(np.float32).tobytes()
g['buffers'][0]['uri']='data:application/octet-stream;base64,'+base64.b64encode(bytes(buf)).decode(); json.dump(g,open(p,'w')); print('kept',keep.sum(),'of',len(keep))
