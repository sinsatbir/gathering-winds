# Hong Kong: the large sheets (p/) and the fronts ready packed for a computer's graphics chip:  hongkong_bc1.py <city dir>  -> p/<k>.bc1, fronts/<k>.bc1 (deflated)
import sys, os, json, glob, zlib, ctypes, subprocess, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
D = sys.argv[1]; so = f'/tmp/bc1-{os.getpid()}.so'; subprocess.check_call(['gcc', '-O3', '-ffast-math', '-shared', '-fPIC', '-o', so, os.path.dirname(os.path.abspath(__file__)) + '/hongkong_bc1.c', '-lm']); C = ctypes.CDLL(so); T = [0, 0]
def one(a):
    im, p = a; im = cv2.imread(im) if isinstance(im, str) else im; im = np.ascontiguousarray(im[..., ::-1]); h, w = im.shape[:2]; o = np.zeros(w * h, np.uint8); n = C.bc1(im.ctypes.data_as(ctypes.c_void_p), w, h, o.ctypes.data_as(ctypes.c_void_p)); z = zlib.compressobj(6, zlib.DEFLATED, -15); d = z.compress(o[:n].tobytes()) + z.flush(); open(p, 'wb').write(d); T[0] += len(d); T[1] += n
J = json.load(open(D + '/city.json')); F = cv2.imread(D + '/fronts.webp'); nf = len(json.load(open(D + '/fronts.json'))); os.makedirs(D + '/fronts', exist_ok=True)
with ThreadPoolExecutor(4) as ex: list(ex.map(one, [(f'{D}/p/{k}.webp', f'{D}/p/{k}.bc1') for k in range(J['sheets'])] + [(F[(k >> 3) * 1024:(k >> 3) * 1024 + 1024, (k % 8) * 512:(k % 8) * 512 + 512], f'{D}/fronts/{k}.bc1') for k in range(nf)]))
os.remove(so); J['bc1'] = 1; json.dump(J, open(D + '/city.json', 'w'), separators=(',', ':')); print('packed', T[0] / 1e6, 'MB of', T[1] / 1e6)
