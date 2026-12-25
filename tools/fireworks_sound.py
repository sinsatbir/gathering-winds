#!/usr/bin/env python3
"""Makes the firework sounds of the Lapland map from nothing but noise and physics (played by src/bangs.js).

    python3 tools/fireworks_sound.py public/data/music/lapland

A shell is a thud from the mortar and a hiss as it climbs; the burst is a pressure wave (a sharp crack, then a chest-deep
thump), the ground's reflection a moment later, and the sound coming back off the fells for two or three seconds; the
gold ones crackle, each star popping on its own. Near and far parts are kept apart: 'crack' is what air and distance take
away first, 'boom' is what still rolls in from a kilometre off. All packed in bangs.webm (Opus), listed in bangs.json."""
import sys, os, json, subprocess, tempfile
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 48000; R = np.random.default_rng(24)
T = lambda s: np.arange(int(s * SR)) / SR
def bp(x, lo, hi, n=2):
    if lo: x = sosfilt(butter(n, lo, 'high', fs=SR, output='sos'), x)
    if hi: x = sosfilt(butter(n, hi, 'low', fs=SR, output='sos'), x)
    return x
noise = lambda n: R.standard_normal(n)
def put(o, x, t, g=1.0):
    i = int(t * SR); k = min(len(x), len(o) - i)
    if k > 0: o[i:i + k] += g * x[:k]

def blast(size):
    """The pressure wave of one burst: an N-shaped pulse with a rough, torn edge."""
    d = 0.0055 * size; n = int(d * SR); w = np.linspace(1, -0.85, n); x = np.zeros(int(0.9 * SR)); x[:n] += w * 1.0
    t = T(0.9)
    x += 0.55 * bp(noise(len(t)), 700, 9000) * np.exp(-t / 0.016)          # the crack
    x += 2.6 * bp(noise(len(t)), 130, 1100) * np.exp(-t / (0.075 * size))    # the body, where small speakers can still hear it
    f = (74 / size) * (1 + 1.3 * np.exp(-t / 0.035)); x += 0.50 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (0.16 * size)) * (1 - np.exp(-t / 0.002))
    return x

def valley(seconds, spread, seed):
    """What the valley gives back: a few clear returns off the fells, each blurred, over a long dark tail."""
    q = np.random.default_rng(seed); t = T(seconds); n = len(t); L = []
    for ch in range(2):
        h = np.zeros(n)
        for k in range(7):
            at = 0.22 + spread * (k + q.random()) * 0.34; w = 0.02 + 0.05 * at; m = int(w * SR * 3)
            e = q.standard_normal(m) * np.hanning(m); e = bp(e, 120, 3000 / (1 + 1.1 * at)); e /= np.sqrt((e ** 2).sum()) + 1e-9; put(h, e, at + 0.012 * ch * q.random(), 0.34 * np.exp(-at / 1.0) * (0.6 + 0.8 * q.random()))
        tail = bp(q.standard_normal(n), 110, 1000) * np.exp(-t / 0.75) * (1 - np.exp(-t / 0.12)); tail /= np.sqrt((tail ** 2).sum()); h += 0.42 * tail; L.append(h)
    return L

def burst(k, size):
    b = blast(size); n = int(4.2 * SR); dry = np.zeros(n); put(dry, b, 0.004); put(dry, bp(b, 0, 2500), 0.004 + 0.016 + 0.02 * R.random(), 0.45)     # and the snow's reflection
    H = valley(3.4, 0.8 + 0.4 * R.random(), 50 + k); boom = [bp(dry, 38, 1900) * 0.9 + fftconvolve(dry, h)[:n] for h in H]
    crack = [bp(dry, 900, 0) + 0.10 * bp(fftconvolve(dry, h)[:n], 900, 0) for h in H]
    return np.array(crack), np.array(boom)

def crackle(k, seconds=2.6):
    """Gold willows: hundreds of small stars, each going off by itself, thinning out."""
    n = int((seconds + 0.6) * SR); o = np.zeros((2, n)); m = 330
    for a in np.sort(0.10 + seconds * R.beta(1.5, 2.6, m)):
        w = int((0.0009 + 0.0022 * R.random()) * SR) + 8; p = np.zeros(int(0.012 * SR)); p[:w] = np.linspace(1, -0.8, w); p += 0.35 * bp(noise(len(p)), 2500, 0) * np.exp(-T(0.012) / 0.0016); g = 0.10 + 0.5 * R.random() ** 3; q = R.random()
        put(o[0], p, a, g * np.sqrt(1 - q)); put(o[1], p, a + 0.0004 * (q - 0.5) + 0.0004, g * np.sqrt(q))
    H = valley(0.9, 0.3, 90 + k); return np.array([bp(o[i], 700, 0) + 0.12 * fftconvolve(o[i], H[i])[:n] for i in (0, 1)])

def lift(k, whistle):
    n = int(2.6 * SR); t = T(2.6); x = 0.55 * np.sin(2 * np.pi * np.cumsum(62 + 90 * np.exp(-t / 0.02)) / SR) * np.exp(-t / 0.085) + 1.5 * bp(noise(n), 150, 1200) * np.exp(-t / 0.05)
    e = np.clip(t / 0.15, 0, 1) * np.exp(-t / 1.0); x += 0.10 * bp(noise(n), 1200, 5200) * e * (1 + 0.3 * np.sin(2 * np.pi * 17 * t))
    if whistle: f = 2050 + 900 * (1 - np.exp(-t / 0.5)) - 420 * t + 22 * np.sin(2 * np.pi * 31 * t); ph = 2 * np.pi * np.cumsum(f) / SR; x += 0.13 * (np.sin(ph) + 0.35 * np.sin(2 * ph)) * np.clip((t - 0.12) / 0.2, 0, 1) * np.clip((1.75 - t) / 0.5, 0, 1)
    H = valley(1.6, 0.5, 70 + k); return np.array([x + 0.35 * fftconvolve(x, h)[:n] for h in H])

def pack(y, kbps):
    y = np.asarray(y, 'float32'); f = int(0.12 * SR); y[:, -f:] *= np.linspace(1, 0, f); p = tempfile.mktemp(suffix='.webm')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libopus', '-b:a', f'{kbps}k', p], input=y.T.astype('float32').tobytes(), check=True)
    d = open(p, 'rb').read(); os.remove(p); return d

def main(dst):
    S = []
    for k, size in enumerate((0.85, 1.0, 1.1, 1.25, 1.45)):
        c, b = burst(k, size); m = max(np.abs(c).max(), np.abs(b).max()); S += [('crack', np.tanh(c / m * 1.3) * 0.8), ('boom', np.tanh(b / np.abs(b).max() * 1.6) * 0.9)]
    for k in range(3): c = crackle(k); S.append(('crackle', c / np.abs(c).max() * 0.85))
    for k in range(4): c = lift(k, k % 2 == 1); S.append(('lift', c / np.abs(c).max() * 0.85))
    blob = b''; L = []
    for n, y in S: d = pack(y, 80); L.append([n, len(blob), len(d)]); blob += d
    open(os.path.join(dst, 'bangs.webm'), 'wb').write(blob); json.dump(dict(url='bangs.webm', clips=L), open(os.path.join(dst, 'bangs.json'), 'w'), separators=(',', ':')); print(len(S), 'clips', len(blob) // 1024, 'KB')
    return S

if __name__ == '__main__': main(sys.argv[1])
