import asyncio,sys,base64,numpy as np,time,json
from playwright.async_api import async_playwright
# our kind: species there, seed, crown width / height, height grown at, share of the triangles kept for the close model, picture cell (w,h)
N=(160,256); B=(256,256)
K=dict(broadleaf=('European Beech',3,.80,24,.004,B),spruce=('Norway Spruce',2,.42,30,.01,N),fir=('European Silver Fir',5,.36,34,.01,N),larch=('European Larch',4,.44,28,.01,N),hemlock=('Western Hemlock',2,.44,30,.01,N),ponderosa=('Ponderosa Pine',3,.42,34,.01,N),lodgepole=('Lodgepole Pine',6,.30,26,.01,N),whitebark=('Whitebark Pine',4,.80,12,.01,N),stonepine=('Swiss Stone Pine',3,.46,18,.01,N),oak=('English Oak',9,.98,20,.004,B),elm=('Field Elm',3,.72,26,.004,B),poplar=('White Poplar',2,.26,26,.004,B),apple=('Apple Tree',4,.95,7,.004,B),willow=('Crack Willow',3,.85,14,.004,B))
def arr(s,t): return np.frombuffer(base64.b64decode(s),t)
async def main():
    only=len(sys.argv)>2; names=sys.argv[1].split(',') if len(sys.argv)>1 and sys.argv[1]!='all' else list(K)
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        for k in names:
            s,seed,w,h,lod,c=K[k]; W,H=c[0]*3,c[1]*3
            g=await b.new_page(viewport={'width':400,'height':400}); g.on('console',lambda x:print('C',x.text[:700]) if x.type=='error' and '404' not in x.text else None); g.on('pageerror',lambda e:print('ERR',str(e)[:500]))
            t=time.time(); await g.goto('http://localhost:4300/bake.html'); await g.wait_for_function('window.ok',timeout=60000); g.set_default_timeout(900000)
            hw=max(.2,w*.6)
            d=await g.evaluate("o=>bake(o)",dict(species=s,seed=seed,w=w,height=h,hw=hw,W=W,H=H,lod=lod,only=only))
            D={x:arr(d[x],np.float32) for x in 'PNUC'}; D['I']=arr(d['I'],np.uint32); D['leaf']=arr(d['leaf'],np.uint8).reshape(d['lh'],d['lw'],4); D['bark']=np.array(d['bark']); D['hw']=hw
            if not only: D['pic']=arr(d['pic'],np.uint8).reshape(12,H,W,8)[:,::-1]
            np.savez(f'm-{k}.npz' if only else f'raw2-{k}.npz',**D); print(k,round(time.time()-t,1),'tris',d['tris'],'verts',d['verts'],'squash',d['squash'],'uv',[round(x,2) for x in d['uv']],d['bcs'],d['lcs'],flush=True); await g.close()
        await b.close()
asyncio.run(main())
