import sys,json,base64,numpy as np; sys.path.insert(0,__import__('os').path.dirname(__file__)); from islands import islands
p=sys.argv[1]; mx=int(sys.argv[2]) if len(sys.argv)>2 else 30
g=json.load(open(p)); buf=bytearray(base64.b64decode(g['buffers'][0]['uri'].split(',')[1])); bv=g['bufferViews']; acc=g['accessors']; n=acc[0]['count']
P=np.frombuffer(buf,np.float32,n*3,bv[0]['byteOffset']).reshape(-1,3); ia=acc[3]; dt=np.uint16 if ia['componentType']==5123 else np.uint32
I=np.frombuffer(buf,dt,ia['count'],bv[3]['byteOffset']).reshape(-1,3).copy()
tl=islands(P,I); ids,cnt=np.unique(tl,return_counts=True); small=ids[cnt<mx]; keep=~np.isin(tl,small); I=I[keep]
raw=I.astype(dt).tobytes(); o=bv[3]['byteOffset']; buf[o:o+len(raw)]=raw; bv[3]['byteLength']=len(raw); ia['count']=int(I.size)
used=np.unique(I); P2=P.copy(); un=np.setdiff1d(np.arange(n),used); P2[un]=np.median(P[used],0); buf[bv[0]['byteOffset']:bv[0]['byteOffset']+n*12]=P2.astype(np.float32).tobytes()
acc[0]['min']=P[used].min(0).tolist(); acc[0]['max']=P[used].max(0).tolist()
g['buffers'][0]['uri']='data:application/octet-stream;base64,'+base64.b64encode(bytes(buf)).decode(); json.dump(g,open(p,'w')); print(p.split('/')[-1],'removed',(~keep).sum(),'tris in',len(small),'crumbs')
