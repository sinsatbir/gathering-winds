"""the measured trees into the game: h as they are, l (phones) thinned to the tall ones about seven metres apart"""
import gzip,glob,os,json,numpy as np,shutil
from scipy.spatial import cKDTree
D='/home/claude/game/public/data/kander/crowns/'; ix={'h':[],'l':[],'w':9}; n=m=0
for s in 'hl':
    for f in glob.glob(D+s+'/*.bin'): os.remove(f)
for f in sorted(glob.glob('out/h_*.bin')):
    k=os.path.basename(f)[2:-4]; b=np.frombuffer(gzip.open(f).read(),np.uint8); c=len(b)//9; shutil.copy(f,f'{D}h/{k}.bin'); ix['h'].append(k); n+=c
    X=b[:2*c].view('<u2'); Z=b[2*c:4*c].view('<u2'); R=b[4*c:].reshape(5,c); h=R[4]/4; x,z=X/64,Z/64; keep=np.zeros(c,bool); dead=h<6; T=cKDTree(np.c_[x,z])
    for i in np.argsort(-h.astype(float),kind='stable'):
        if dead[i]: continue
        keep[i]=True; dead[T.query_ball_point((x[i],z[i]),7.4)]=True
    if keep.any(): open(f'{D}l/{k}.bin','wb').write(gzip.compress(X[keep].tobytes()+Z[keep].tobytes()+R[:,keep].tobytes(),9,mtime=0)); ix['l'].append(k); m+=keep.sum()
json.dump(ix,open(D+'index.json','w'),separators=(',',':')); print(n,m,len(ix['h']),len(ix['l']))
