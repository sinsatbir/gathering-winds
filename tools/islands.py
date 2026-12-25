import json,base64,sys,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
def load(p):
    g=json.load(open(p)); buf=base64.b64decode(g['buffers'][0]['uri'].split(',')[1]); bv=g['bufferViews']; acc=g['accessors']; n=acc[0]['count']
    P=np.frombuffer(buf,np.float32,n*3,bv[0]['byteOffset']).reshape(-1,3)
    ia=acc[3]; I=np.frombuffer(buf,np.uint16 if ia['componentType']==5123 else np.uint32,ia['count'],bv[3]['byteOffset']).reshape(-1,3)
    return P,I
def islands(P,I):
    q=np.round(P/2e-3).astype(np.int64); _,inv=np.unique(q,axis=0,return_inverse=True); inv=inv.ravel()
    J=inv[I]; m=J.max()+1
    r=np.concatenate([J[:,0],J[:,1],J[:,2]]); c=np.concatenate([J[:,1],J[:,2],J[:,0]])
    n,lab=connected_components(coo_matrix((np.ones(len(r)),(r,c)),shape=(m,m)),directed=False)
    tl=lab[J[:,0]]; return tl
if __name__=='__main__':
  for k in sys.argv[1:]:
    P,I=load(f'public/data/birds/{k}.gltf.json'); S=np.abs(P[np.unique(I)][:,0]).max()
    tl=islands(P,I); ids,cnt=np.unique(tl,return_counts=True); o=np.argsort(-cnt)
    out=[]
    for j in o[1:8]:
        c=P[I[tl==ids[j]].ravel()]/S; out.append(f"{cnt[j]}t@({c[:,0].mean():+.2f},{c[:,1].mean():+.2f},{c[:,2].mean():+.2f})ext{np.ptp(c,0).max():.2f}")
    print(f"{k:20s} main={cnt[o[0]]}/{len(I)} n={len(ids)}  "+' '.join(out))
