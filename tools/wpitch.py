import sys,numpy as np; sys.path.insert(0,__import__('os').path.dirname(__file__)); from islands import load
for k in sys.argv[1:]:
    P,I=load(f'public/data/birds/{k}.gltf.json'); Q=P[np.unique(I)]; S=np.abs(Q[:,0]).max()
    r=[]
    for lo,hi in [(0.12,0.25),(0.25,0.45),(0.45,0.7)]:
        m=(np.abs(Q[:,0])>lo*S)&(np.abs(Q[:,0])<hi*S)
        # robust: PCA in (z,y)
        Z=Q[m][:,[2,1]]; Z=Z-Z.mean(0); u,s,vt=np.linalg.svd(Z,full_matrices=False); d=vt[0]; ang=np.degrees(np.arctan2(d[1],d[0]));
        ang=(ang+90)%180-90; r.append(-ang)  # + = leading edge (−z) up
    print(f"{k:20s} chord tilt (inner, mid, outer) deg: "+'  '.join(f'{a:+5.1f}' for a in r))
