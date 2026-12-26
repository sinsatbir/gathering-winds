import asyncio,sys,base64,numpy as np,time
from playwright.async_api import async_playwright
# our kind: species there, seed, crown width / height, height grown at, half width of the picture
K=[('broadleaf','European Beech',3,.80,24),('spruce','Norway Spruce',2,.34,30),('fir','European Silver Fir',5,.30,34),('larch','European Larch',4,.36,28),('hemlock','Western Hemlock',2,.36,30),('ponderosa','Ponderosa Pine',3,.38,34),('lodgepole','Lodgepole Pine',6,.24,26),('whitebark','Whitebark Pine',4,.85,12),('stonepine','Swiss Stone Pine',3,.46,18),('oak','English Oak',9,1.0,20),('elm','Field Elm',3,.70,26),('poplar','White Poplar',2,.24,26),('apple','Apple Tree',4,.95,7),('willow','Crack Willow',3,.85,14)]
only=sys.argv[1].split(',') if len(sys.argv)>1 else None
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        for k,s,seed,w,h in K:
            if only and k not in only: continue
            g=await b.new_page(viewport={'width':400,'height':400}); g.on('console',lambda x:print('C',x.text[:700]) if x.type=='error' and '404' not in x.text else None); g.on('pageerror',lambda e:print('ERR',str(e)[:500]))
            t=time.time(); await g.goto('http://localhost:4300/bake.html'); await g.wait_for_function('window.ok',timeout=60000)
            d=await g.evaluate("([a,b,c,d,e])=>bake(a,b,c,d,e)",[s,seed,w,h,max(.2,w*.62)]); np.save(f'raw-{k}.npy',np.frombuffer(base64.b64decode(d),np.uint8).reshape(12,384,384,5)); print(k,round(time.time()-t,1),flush=True); await g.close()
        await b.close()
asyncio.run(main())
