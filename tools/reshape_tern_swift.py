"""Two birds whose generated shapes were off, put right in their files.
Arctic tern: its tail hung down like two flaps; unfolded into the flat, deeply forked tail it has in life.
Common swift: the body was a box twice too wide, hollow and open below; now a slim torpedo with a closed belly.
  python3 tools/reshape_tern_swift.py public/data/birds"""
import json,base64,sys,numpy as np
D=sys.argv[1]
def load(k):
    j=json.load(open(f'{D}/{k}.gltf.json')); b=base64.b64decode(j['buffers'][0]['uri'].split(',')[1]); p=j['meshes'][0]['primitives'][0]
    def v(i,n):
        a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; t=np.uint32 if a['componentType']==5125 else np.uint16 if a['componentType']==5123 else np.float32
        return np.frombuffer(b,t,a['count']*n,bv.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n).copy()
    A=p['attributes']; return j,v(A['POSITION'],3),v(A['NORMAL'],3),v(A['TEXCOORD_0'],2),v(p['indices'],1).reshape(-1,3).astype(np.int64),v(A['_AO'],1)
def normals(P,I):
    _,w=np.unique(np.round(P,5),axis=0,return_inverse=True); w=w.ravel(); f=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); n=np.zeros((w.max()+1,3))
    for c in range(3): np.add.at(n,w[I[:,c]],f)
    n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12; return n[w]
def save(k,j,P,N,T,I,A):
    parts=[P.astype(np.float32),N.astype(np.float32),T.astype(np.float32),I.astype(np.uint16 if len(P)<65536 else np.uint32).ravel(),A.astype(np.float32)]; b=b''; bv=[]
    for a in parts: d=a.tobytes(); d+=b'\0'*(-len(d)%4); bv.append(dict(buffer=0,byteOffset=len(b),byteLength=len(d))); b+=d
    j['bufferViews']=bv; n=len(P); p=j['meshes'][0]['primitives'][0]; p['attributes']={'POSITION':0,'NORMAL':1,'TEXCOORD_0':2,'_AO':4}; p['indices']=3
    F=5126; j['accessors']=[dict(bufferView=0,componentType=F,count=n,type='VEC3',min=[float(x) for x in P.min(0)],max=[float(x) for x in P.max(0)]),dict(bufferView=1,componentType=F,count=n,type='VEC3'),dict(bufferView=2,componentType=F,count=n,type='VEC2'),dict(bufferView=3,componentType=5123 if n<65536 else 5125,count=I.size,type='SCALAR'),dict(bufferView=4,componentType=F,count=n,type='SCALAR')]
    j['buffers']=[dict(byteLength=len(b),uri='data:application/octet-stream;base64,'+base64.b64encode(b).decode())]; json.dump(j,open(f'{D}/{k}.gltf.json','w'),separators=(',',':'))
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def blend(N0,N1,m): n=N0*(1-m[:,None])+N1*m[:,None]; return n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-12)

# --- Arctic tern
j,P,N,T,I,A=load('arctictern')
if not j['asset'].get('extras',{}).get('reshaped'):
    x,y,z=P.T; ax=np.abs(x); sd=np.sign(x); top=np.interp(z,[.05,.14,.2,.25,.31,.37,.6],[-.09,-.112,-.115,-.118,-.10,-.085,-.075]); dy=np.maximum(top-y,0); m=ss(.075,.14,z)*(ax<.2)
    from collections import defaultdict
    mid=np.zeros(len(P)); t=np.where(m>0)[0]
    for i in t: q=t[(np.abs(z[t]-z[i])<.02)&(np.abs(dy[t]-dy[i])<.012)]; mid[i]=(ax[q].min()+ax[q].max())/2
    k=ss(0,.03,dy); nx=ax*np.interp(z,[.1,.2,.3],[1,.85,1])+np.interp(z,[.1,.2,.3,.42,.6],[.05,.1,.22,.3,.5])*dy; ny=top-.16*dy+.55*(ax-mid)*k+(1-k)*(y-top); P2=P.copy(); P2[:,0]=np.where(m>0,sd*(ax+(nx-ax)*m),x); P2[:,1]=np.where(m>0,y+(ny-y)*m,y)
    n=normals(P2,I); s=np.sign((n*normals(P,I)).sum(1)); N=blend(N,n,np.clip(m*3,0,1)); A=np.where(m[:,None]>0,A+(1-A)*.6*m[:,None],A); j['asset'].setdefault('extras',{})['reshaped']=1; save('arctictern',j,P2,N,T,I,A)

# --- Common swift
j,P,N,T,I,A=load('swift')
if not j['asset'].get('extras',{}).get('reshaped'):
    x,y,z=P.T; c=P[I].mean(1); ridge=(np.abs(c[:,0])<.12)&(c[:,1]<.105)&(c[:,2]>-.62)&(c[:,2]<.2); I=I[~ridge]
    ZT=[-.92,-.86,-.78,-.69,-.58,-.47,-.36,-.25,-.15,-.04,.07,.18,.29,.45]; W0=np.interp(np.abs(z)*np.sign(z),ZT,[.05,.15,.22,.285,.29,.28,.275,.27,.27,.24,.19,.12,.09,.07]); W1=np.interp(z,ZT,[.012,.05,.098,.135,.155,.165,.168,.165,.155,.14,.12,.095,.075,.07])
    ax=np.abs(x); sd=np.sign(x); r=ax/W0; nx=np.where(r<=1,ax*W1/W0,ax-(W0-W1)); m=1-ss(.3,.45,z); P2=P.copy(); P2[:,0]=sd*(ax+(nx-ax)*m)
    f=1-ss(.05,.2,np.abs(P2[:,0])); P2[:,1]=np.where((z<.2)&(y>.2),y-.05*f*m,y)      # the back a little flatter to match
    # a closed belly between the open edges, from under the chin to where the body closes again
    zs=np.linspace(-.64,.2,30); n=17; G=[]; u=(z>-.5)&(z<-.1)&(np.abs(P2[:,0])<.06)&(y>.3); uv=T[u][:1]
    for q in zs:
        w=np.interp(q,ZT,[.012,.05,.098,.135,.155,.165,.168,.165,.155,.14,.12,.095,.075,.07])*1.0; ye=np.interp(q,[-.64,-.5,-.2,.07,.2],[.24,.2,.17,.17,.13]); h=np.interp(q,[-.64,-.5,-.35,-.15,.07,.2],[.085,.12,.135,.13,.11,.10])
        for a in np.linspace(0,np.pi,n): G.append([w*np.cos(a),ye-h*np.sin(a),q])
    G=np.array(G); o=len(P2); Q=[]
    for i in range(len(zs)-1):
        for a in range(n-1): p=o+i*n+a; Q+=[[p,p+1,p+n],[p+1,p+n+1,p+n]]
    Q=np.array(Q); g=np.cross(np.r_[P2,G][Q[:,1]]-np.r_[P2,G][Q[:,0]],np.r_[P2,G][Q[:,2]]-np.r_[P2,G][Q[:,0]]); Q=Q if g[:,1].mean()<0 else Q[:,[0,2,1]]
    # its plumage: the back's own picture, mirrored below
    B=np.where((np.abs(P2[:,0])<.17)&(y>.2)&(z>-.7)&(z<.25)&(N[:,1]>.2))[0]; ty=[]
    for g_ in G: d=(P2[B,0]-g_[0])**2+(z[B]-g_[2])**2; ty.append(T[B[d.argmin()]])
    P3=np.r_[P2,G]; I3=np.r_[I,Q]; n1=normals(P3,I3); mm=np.r_[np.clip(m*3,0,1)*(np.abs(P2[:,0])<.4),np.ones(len(G))]; N3=blend(np.r_[N,n1[o:]],n1,mm); A3=np.r_[A,np.full((len(G),1),.75)]; j['asset'].setdefault('extras',{})['reshaped']=1; save('swift',j,P3,N3,np.r_[T,ty],I3,A3)
