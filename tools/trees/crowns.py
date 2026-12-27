# every tree crown of a map, found ahead of time with the game's own finder (src/trees.js, WORKER), one small file per 1 km tile:
# data/<map>/crowns/h/ from the sharp photos (computers), l/ from the plain ones (phones). Run with the game served on port 4199.
import asyncio,sys,os,json,gzip,base64,time,numpy as np
from playwright.async_api import async_playwright
JS="""async ([keys, low]) => { const T = __game.trees; if (!T.__cap) { T.__cap = new Map(); T._stream = () => {}; T.__hi = T.hiKeys; T._grow = (k, a) => T.__cap.set(k, a); }
  T.hiKeys = low ? new Set() : T.__hi; const out = []; for (const k of keys) { T.tiles.delete(k); T.__cap.delete(k); }
  await Promise.all(keys.map((k) => T._load(k))); const t0 = performance.now(); while (performance.now() - t0 < 120000 && keys.some((k) => !T.__cap.has(k) && T.tiles.get(k) && T.tiles.get(k).count !== 0)) await new Promise((o) => setTimeout(o, 60));
  for (const k of keys) { const a = T.__cap.get(k); const t = T.tiles.get(k); T.tiles.delete(k); T.__cap.delete(k); if (!t) { out.push([k, null]); continue; } if (!a) { out.push([k, '']); continue; } const b = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); out.push([k, btoa(s)]); } return out; }"""
async def main():
    m,sets=sys.argv[1],sys.argv[2]; d=f'public/data/{m}'; M=json.load(open(d+'/meta.json')); O=M.get('origin') or [int(x) for x in sys.argv[3].split(',')]
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        g=await b.new_page(viewport={'width':320,'height':180}); g.set_default_timeout(300000); await g.goto(f'http://localhost:4199/?chapter={m}&scale=0.2&nocomp=1'); await g.wait_for_function("window.__game && !document.documentElement.classList.contains('gw-loading')")
        await g.evaluate("window.requestAnimationFrame=()=>0"); ix=json.load(open(d+'/crowns/index.json')) if os.path.exists(d+'/crowns/index.json') else {}
        for S in sets:
            os.makedirs(f'{d}/crowns/{S}',exist_ok=True); keys=[f"{E}-{N}" for E in range(M['e0'],M['e0']+M['tilesX']) for N in range(M['n1']-M['tilesZ']+1,M['n1']+1)]; ix[S]=[]; tot=n=0; t0=time.time(); keys2=list(keys)
            while keys2:
                q=keys2[:4]; keys2=keys2[4:]
                for k,s in await g.evaluate(JS,[q,S=='l']):
                    if s is None: keys2.append(k); continue
                    if not s: continue
                    a=np.frombuffer(base64.b64decode(s),np.float32).reshape(-1,7); E,N=map(int,k.split('-')); x0=E*1000-O[0]; z0=O[1]-(N+1)*1000
                    if not len(a): continue
                    x=np.clip(np.round((a[:,0]-x0)*64),0,65535).astype('<u2'); z=np.clip(np.round((a[:,1]-z0)*64),0,65535).astype('<u2'); o=np.lexsort((x,z//256)); r=np.round(a[:,2]*24).clip(0,127).astype('u1')|(a[:,6]>.5).astype('u1')<<7; c=np.round(a[:,3:6]).clip(0,255).astype('u1')
                    x,z,r,c=x[o],z[o],r[o],c[o]; raw=b''.join([x.tobytes(),z.tobytes(),r.tobytes(),c[:,0].tobytes(),c[:,1].tobytes(),c[:,2].tobytes()]); gz=gzip.compress(raw,9,mtime=0); open(f'{d}/crowns/{S}/{k}.bin','wb').write(gz); ix[S].append(k); tot+=len(gz); n+=len(a)
            json.dump(ix,open(d+'/crowns/index.json','w'),separators=(',',':')); print(m,S,len(ix[S]),'tiles',n,'trees',round(tot/1e6,1),'MB',round(time.time()-t0),'s',flush=True)
        await b.close()
asyncio.run(main())
