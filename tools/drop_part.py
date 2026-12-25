"""Delete triangles touching a box region (e.g. an extra wing pair Meshy invented).
  drop_part.py file.gltf.json XMIN YMAX  -- drops triangles with any vertex where |x|>XMIN and y<YMAX (or y>YMAX with a 4th arg "above")"""
import json,base64,sys,numpy as np
p=sys.argv[1]; xm,ym=float(sys.argv[2]),float(sys.argv[3])
g=json.load(open(p)); buf=bytearray(base64.b64decode(g['buffers'][0]['uri'].split(',')[1])); bv=g['bufferViews']; acc=g['accessors']; n=acc[0]['count']
P=np.frombuffer(buf,np.float32,n*3,bv[0]['byteOffset']).reshape(-1,3)
ia=acc[3]; I=np.frombuffer(buf,np.uint16 if ia['componentType']==5123 else np.uint32,ia['count'],bv[3]['byteOffset']).reshape(-1,3).copy()
above=len(sys.argv)>4 and sys.argv[4]=='above'
bad=(np.abs(P[:,0])>xm)&((P[:,1]>ym) if above else (P[:,1]<ym)); keep=~bad[I].any(1); I=I[keep]
raw=I.astype(np.uint16 if ia['componentType']==5123 else np.uint32).tobytes()
o=bv[3]['byteOffset']; buf[o:o+len(raw)]=raw; bv[3]['byteLength']=len(raw); ia['count']=int(I.size)
used=np.unique(I); Q=P[used]; acc[0]['min']=Q.min(0).tolist(); acc[0]['max']=Q.max(0).tolist()
# park unused vertices at the body centre so bounds/span measures ignore them
P2=P.copy(); un=np.setdiff1d(np.arange(n),used); P2[un]=np.median(Q,0); buf[bv[0]['byteOffset']:bv[0]['byteOffset']+n*12]=P2.astype(np.float32).tobytes()
g['buffers'][0]['uri']='data:application/octet-stream;base64,'+base64.b64encode(bytes(buf)).decode(); json.dump(g,open(p,'w'))
print('kept',keep.sum(),'of',len(keep),'tris')
