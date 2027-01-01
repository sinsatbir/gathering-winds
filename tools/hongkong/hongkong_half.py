# The photographs of the houses at half size (city/m/): quick to fetch while flying; the full ones (city/b/) follow close by
import sys,os
from multiprocessing import Pool
from PIL import Image
D=sys.argv[1]; os.makedirs(D+'/m',exist_ok=True)
def f(n):
    o=f'{D}/m/{n}'
    if os.path.exists(o): return 0
    im=Image.open(f'{D}/b/{n}').convert('RGB'); im=im.resize((max(4,im.width//2),max(4,im.height//2)),Image.BOX); im.save(o+'.t','WEBP',quality=80,method=4); os.rename(o+'.t',o); return 1
if __name__=='__main__':
    L=[n for n in sorted(os.listdir(D+'/b')) if n.endswith('.webp')]
    with Pool(2) as p: print(sum(p.imap_unordered(f,L,8)))
