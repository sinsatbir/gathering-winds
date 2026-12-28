#!/usr/bin/env python3
"""Second pass over the bird calls: tools/bird_sounds.py chose its calls by loudness alone, and for some birds that was wind, insects, a camera
or somebody else singing. Here the weak ones are taken again from calls picked by eye in the spectrogram, each kept to the band the bird itself
uses, with the steady background taken out; the good ones only lose their bad pieces.
    python3 tools/bird_calls_clean.py <folder with the recordings> [key ...]"""
import json, os, re, subprocess, sys, tempfile, numpy as np
from scipy import signal
SR = 32000; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'data', 'sounds'); SRC = sys.argv[1]; ONLY = sys.argv[2:]
J = json.load(open(OUT + '/sounds.json')); CAND = json.load(open(SRC + '/cand.json')) if os.path.exists(SRC + '/cand.json') else {}
def dec(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'quiet', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).copy()
def band(x, lo, hi): return signal.sosfiltfilt(signal.butter(4, [lo, min(hi, SR / 2 - 400)], 'bandpass', fs=SR, output='sos'), x)
def clean(x, hush, strength=2.2, floor=0.06):      # spectral gate: what a frequency always carries is background, what rises above it is the bird
    n, h = 1024, 256; f, t, Z = signal.stft(x, SR, nperseg=n, noverlap=n - h); P = np.abs(Z) ** 2; N = (np.median(P[:, [i for a, b in hush for i in np.where((t >= a) & (t <= b))[0]]], axis=1) if hush else np.percentile(P, 30, axis=1)) + 1e-14
    N = signal.medfilt(N, 1); S = signal.convolve2d(P, np.ones((3, 3)) / 9, 'same', 'symm'); g = np.clip(1 - strength * N[:, None] / S, 0, 1) ** 0.9; g = signal.convolve2d(g, np.outer([.25, .5, .25], [.2, .6, .2]), 'same', 'symm'); return signal.istft(Z * np.maximum(g, floor), SR, nperseg=n, noverlap=n - h)[1][:len(x)]
# key: [(recording, low Hz, high Hz, strength, [(from, to) ...])]
PICK = {
  'siberiancrane': [('xc933638', 600, 3500, 3.4, [(0.26, 0.96), (1.06, 1.56), (2.42, 2.98), (19.38, 19.78), (23.05, 23.5), (26.38, 26.96), (31.44, 31.95), (35.1, 35.66), (37.38, 37.9)])],
  'eagle': [('526707', 1100, 7000, 2.4, [(0.22, 0.66), (1.08, 1.5), (2.03, 2.5), (2.88, 3.32), (3.66, 4.16)]), ('1701963', 1900, 6000, 2.6, [(1.02, 1.36), (1.96, 2.3), (2.88, 3.2), (4.75, 5.05), (10.55, 10.85), (16.15, 16.5)]), ('2225350', 1500, 4200, 2.4, [(0.42, 1.5), (1.8, 2.8), (3.1, 4.7)])],
  'snowgoose': [('1659775', 650, 6500, 2.4, [(14.38, 14.8), (15.05, 15.4), (15.55, 15.85), (17.7, 18.05), (18.6, 19.45), (22.8, 23.1), (26.45, 27.25)]), ('355882', 600, 7500, 1.6, [(4.35, 4.65), (4.8, 5.15), (5.45, 5.9), (6.35, 6.65), (10.85, 11.55)])],
  'flamingo': [('1439477', 550, 6500, 2.2, [(23.9, 24.4), (24.5, 24.95), (25.3, 25.7), (26.0, 26.5), (26.85, 27.2), (33.0, 34.2), (34.6, 35.0)]), ('580739', 500, 5000, 2.0, [(1.5, 2.1), (2.8, 3.25), (3.6, 4.35)]), ('xc432217', 500, 6000, 2.2, [(6.2, 6.62)])],
  'vulture': [('xc917400', 850, 3700, 1.9, [(1.45, 3.15), (3.25, 4.15), (9.75, 10.45), (15.0, 16.5), (22.75, 23.3), (28.05, 28.5)])],
  'swallowkite': [('258924', 1900, 5350, 2.0, [(0.1, 0.95), (2.2, 3.25), (4.1, 5.3), (6.0, 7.0), (12.0, 13.6), (15.15, 16.15), (19.75, 21.35), (26.8, 28.0)])],
  'macaw': [('1281609', 450, 9000, 1.6, [(0.38, 1.25), (9.55, 10.4), (12.6, 13.5), (14.8, 15.75), (22.65, 23.5)]), ('868254', 500, 9500, 1.6, [(0.08, 0.62), (11.2, 11.95), (12.5, 13.15)]), ('915728', 500, 9000, 1.6, [(2.3, 3.15), (7.38, 7.95)]), ('999666', 500, 9000, 1.6, [(3.05, 4.3)])],
}
# the rest, from the file itself: the pieces to leave out, and the band
TRIM = {'amurfalcon': ([5, 6], 2600, 11000), 'quetzal': ([], 600, 3200), 'goose': ([3, 4, 6, 8], 420, 9000), 'beeeater': ([5, 6], 1200, 7000), 'redknot': ([5], 900, 9000), 'godwit': ([7], 900, 9000), 'pectoral': ([6, 7, 8, 9], 700, 9000), 'greatsnipe': ([], 2100, 9000), 'crane': ([7], 420, 9000),
        'peregrine': ([6], 700, 11000), 'tropicbird': ([10, 11], 600, 11500), 'dunlin': ([], 1500, 9500), 'swift': ([9, 10, 11], 3300, 12500), 'magpie': ([], 900, 9500), 'peacock': ([9], 500, 9500), 'pelican': ([0, 2, 3], 350, 7000), 'quelea': ([8, 9], 900, 11000), 'arctictern': ([], 700, 12000), 'toucan': ([7], 850, 12000)}
def tidy(s):
    a = int(0.012 * SR); b = int(0.045 * SR); s = s.copy(); s[:a] *= np.linspace(0, 1, a); s[-b:] *= np.linspace(1, 0, b); loud = np.sqrt(np.convolve(s ** 2, np.ones(1600) / 1600, 'same').max()); return s * min(0.2 / max(loud, 1e-6), 0.9 / max(np.abs(s).max(), 1e-6))
def info(rid, key):
    for c in CAND.get(key, []):
        if c['id'] == rid: return {'src': 'inat', 'id': rid, 'who': c['who'] or 'no rights reserved', 'lic': {'cc0': 'cc0', 'cc-by': 'by/4.0', 'cc-by-sa': 'by-sa/4.0'}[c['lic']], 'url': c['url']}
def store(key, segs, sources):
    parts = []; T = []; at = 0.0
    for s in segs: s = tidy(s); parts += [s, np.zeros(int(0.3 * SR))]; T.append([round(at, 3), round(len(s) / SR, 3)]); at += len(s) / SR + 0.3
    with tempfile.NamedTemporaryFile(suffix='.f32') as t:
        np.concatenate(parts).astype(np.float32).tofile(t.name); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', t.name, '-c:a', 'libmp3lame', '-b:a', '96k', f'{OUT}/{key}.mp3'], check=True)
    J[key].update(segs=T, gain=1.0); J[key]['sources'] = sources; print(key, len(T), 'calls', round(at, 1), 's')
for key, recs in PICK.items():
    if ONLY and key not in ONLY: continue
    segs, src = [], []
    for rid, lo, hi, k, T in recs:
        f = next(p for p in os.listdir(SRC) if re.match(rf'(xc|{key}_)?{re.escape(rid)}\.', p)); x = clean(band(dec(f'{SRC}/{f}'), lo, hi), None, k); segs += [x[int(a * SR):int(b * SR)] for a, b in T]
        src.append(info(rid, key) or next(s for s in J[key]['sources'] if (s.get('id') or s.get('xc')) == rid.replace('xc', '')))
    store(key, segs, src)
for key, (drop, lo, hi) in TRIM.items():
    if ONLY and key not in ONLY or J[key].get('clean'): continue
    x = dec(f'{OUT}/{key}.mp3'); keep = [s for i, s in enumerate(J[key]['segs']) if i not in drop]; segs = []
    for a, d in keep: s = band(x[int(a * SR):int((a + d) * SR)], lo, hi); segs.append(clean(s, None, 1.5, 0.12))
    store(key, segs, J[key]['sources']); J[key]['clean'] = 1
for k in ('albatross', 'greyalbatross', 'shorttailshearwater'): J[k]['inFlight'] = False      # silent at sea: these are voices of the breeding colony
json.dump(J, open(OUT + '/sounds.json', 'w'), indent=1, ensure_ascii=False)
