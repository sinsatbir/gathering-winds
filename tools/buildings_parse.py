# CityGML -> one pickle: list of dict(id, type, use, h, ground, roof tris, wall tris) in map metres (x east, z south, y altitude)
import zipfile,glob,pickle,numpy as np
from lxml import etree
G='{http://www.opengis.net/gml}'; B='{http://www.opengis.net/citygml/building/2.0}'; X='{http://www.opengis.net/citygml/generics/2.0}'
out=[]; seen=set()
def polys(el):
    r=[]
    for p in el.iter(G+'Polygon'):
        q=[]
        for ring in p.iter(G+'posList'):
            a=np.fromstring(ring.text,sep=' ').reshape(-1,3); q.append(np.c_[a[:-1,0]-2619500,a[:-1,2],1159500-a[:-1,1]])
        r.append(q)
    return r
for f in sorted(glob.glob('z/*.zip')):
    z=zipfile.ZipFile(f); n=0
    for name in z.namelist():
        for ev,el in etree.iterparse(z.open(name),tag=B+'Building'):
            i=el.get(G+'id'); d=dict(id=i,roof=[],wall=[],ground=[],a={})
            for t,k in (('RoofSurface','roof'),('WallSurface','wall'),('GroundSurface','ground')):
                for s in el.iter(B+t):
                    d[k]+=polys(s)
                    for a in s.iter(X+'stringAttribute',X+'doubleAttribute',X+'intAttribute'):
                        v=a.find(X+'value'); 
                        if a.get('name') in('OBJEKTART','GELAENDEPUNKT','DACH_MAX','DACH_MIN','EGID','GEBAEUDE_NUTZUNG','NAME_KOMPLETT'): d['a'][a.get('name')]=v.text
            for a in el.iterfind(X+'stringAttribute'):
                if a.get('name') in('OBJEKTART','GEBAEUDE_NUTZUNG','NAME_KOMPLETT'): d['a'][a.get('name')]=a.find(X+'value').text
            el.clear()
            while el.getprevious() is not None: del el.getparent()[0]
            if not d['roof'] or i in seen: continue
            c=np.concatenate([q[0] for q in d['roof']]).mean(0)
            if abs(c[0])>5500 or abs(c[2])>12500: continue
            seen.add(i); out.append(d); n+=1
    print(f,n,flush=True)
pickle.dump(out,open('b.pkl','wb')); print(len(out))
