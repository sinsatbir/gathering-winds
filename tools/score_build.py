#!/usr/bin/env python3
"""Cuts a map's music into phrases the game can put in order as the birds fly (played by src/score.js).

    python3 tools/score_build.py <folder with the WAV masters> <map: lapland, kander, crater, wonders, normandy>

For every piece: gently evens out the very quiet and very loud passages, cuts it on its bar lines into four-bar phrases,
and works out how well each phrase can follow every other one (chords, tone colour, loudness), so the game may skip ahead
for a fast flock or stay a while for a slow one. Every phrase is a short Opus file (WebM) with a little of the music before
and after it, for the crossfade, so a slow connection never has to wait for a whole piece. score.json says what is where.
Needs ffmpeg (libopus, soxr), numpy, librosa, soundfile."""
import sys, os, json, subprocess, tempfile
import numpy as np, librosa, soundfile as sf

SR, PRE, POST = 48000, 0.10, 1.00
KBPS = int(os.environ.get('KBPS', 128))
SEMI = 2 ** (1 / 12)
F5, C5, G5 = [523.25, 587.33, 698.46, 783.99, 880.00, 1046.5], [523.25, 587.33, 659.25, 783.99, 880.00, 1046.5], [587.33, 659.25, 783.99, 880.00, 987.77, 1174.66]
D5 = [587.33, 698.46, 783.99, 880.00, 1046.5, 1174.66]; OPEN = [587.33, 783.99, 880.00, 1046.5, 1174.66]
run = lambda a, b, n: list(range(a, b, n))
# Per map: leave = how far along the way (0 to 1) each piece but the last hands over to the next; then its pieces and the joining pieces.
# Pieces (numbers from tools/score_measure.py): file, bar length (s), start of the first bar, first bar of each phrase, bar where
# the ending begins; enter: how long the ending plays before the joining piece comes in; peak: the phrase the last piece jumps to at the
# goal; scale and chord: notes for the little chimes, in tune with it; slow: played slower by this ratio, which also lowers it (Home came
# in E flat; one semitone down it is in D, where Northern Lights ends).
# Joining pieces: begin = where its sound begins, out = where the next piece comes in, cut = faded out by then (all in seconds of the file)
MAPS = dict(
    lapland=dict(leave=[0.18, 0.485, 0.735], pieces=[
        dict(id='alone', wav='Lapland E - Alone.wav', bar=3.528, at=0.043, first=[0, 4, 8, 12, 16, 21, 25, 29, 33, 37, 41, 45, 49, 53, 57], end=61, enter=1.764, begin=1, beats={4: 4}, scale=C5),
        dict(id='wings', wav='Lapland D - Wings.wav', bar=2.00008, at=-0.037, first=run(0, 112, 8), end=112, enter=2.0, scale=F5),
        dict(id='northern', wav='Northern Lights.wav', bar=2.0002, at=-0.032, first=run(0, 112, 8), end=112, enter=1.0, scale=C5),
        dict(id='home', wav='Home.wav', bar=3.2, at=0.040, first=run(0, 68, 4), end=68, enter=0, slow=SEMI, peak=14, scale=[587.33, 659.25, 739.99, 880.00, 987.77, 1174.66]),
    ], bridges=[
        dict(id='alone-wings', wav='Alone to Wings.wav', out=44.0),
        dict(id='wings-northern', wav='Wings to Northern Lights.wav', out=36.5),
        dict(id='northern-home', wav='Northern Lights to Home.wav', out=42.0),
    ]),
    # the lake and the village; the gorge; the green valley; the way out to Lake Thun
    kander=dict(leave=[0.20, 0.46, 0.73], pieces=[
        dict(id='light', wav='First Light.wav', bar=3.63627, at=0.942, first=run(0, 48, 4) + [50, 54, 58], end=62, enter=2.0, scale=G5, chord=[293.66, 392.00, 493.88, 587.33]),
        dict(id='falling', wav='Falling Water.wav', bar=1.99998, at=0.873, first=[0, 8, 16, 24, 32, 40, 48, 56, 64, 72, 81, 89, 97, 105], end=113, enter=1.0, scale=G5, chord=[293.66, 392.00, 493.88, 587.33]),
        dict(id='valley', wav='Green Valley.wav', bar=1.99996, at=-0.004, first=[2] + run(8, 104, 8), end=107, enter=8.0, scale=F5, chord=[261.63, 349.23, 440.00, 523.25]),       # three beats to the bar
        dict(id='wide', wav='Wide Water.wav', bar=3.20046, at=0.610, first=run(0, 44, 4) + run(45, 72, 4), end=73, enter=0, peak=13, scale=OPEN, chord=[392.00, 493.88, 587.33, 783.99]),
    ], bridges=[
        dict(id='light-falling', wav='Join K1 - First Light to Falling Water.wav', begin=1.0, out=38.3),
        dict(id='falling-valley', wav='Join K2 - Falling Water to Green Valley.wav', begin=0.9, out=38.5),
        dict(id='valley-wide', wav='Join K3 - Green Valley to Wide Water.wav', begin=0.9, out=36.8, cut=38.2),
    ]),
    # the forest below the rim; over the rim, along the lake; Wizard Island and Llao Rock; up to Mount Scott
    crater=dict(leave=[0.25, 0.50, 0.76], pieces=[
        dict(id='still', wav='Crater 1 - Still Blue.wav', bar=4.00005, at=-0.022, first=run(0, 56, 4), end=56, enter=0.5, scale=[440.00, 587.33, 880.00, 1174.66], chord=[220.00, 293.66, 440.00, 587.33]),
        dict(id='wind', wav='Rim Wind.wav', bar=1.99986, at=0.021, first=[0, 8, 16, 24, 32, 40, 46, 54, 62, 70, 78, 86, 94, 102, 110], end=118, enter=0.05, scale=D5, chord=[293.66, 349.23, 440.00, 587.33]),
        dict(id='fire', wav='Old Fire.wav', bar=3.00012, at=0.096, first=run(0, 76, 4), end=76, enter=1.0, scale=D5, chord=[293.66, 440.00, 587.33, 880.00]),
        dict(id='summit', wav='Crater 4 - Summit.wav', bar=3.42843, at=0.018, first=run(0, 36, 4) + run(38, 60, 4), end=62, enter=0, peak=11, scale=OPEN, chord=[293.66, 440.00, 587.33, 880.00]),
    ], bridges=[
        dict(id='still-wind', wav='Join C1 - Still Blue to Rim Wind.wav', begin=0.7, out=38.5),
        dict(id='wind-fire', wav='Join C2 - Rim Wind to Old Fire.wav', begin=3.1, out=40.0),
        dict(id='fire-summit', wav='Join C3 - Old Fire to Summit.wav', begin=1.9, out=38.8),
    ]),
    # over the red rock; the river and the giant forest; the gorge and the floating mountains; the Grand Canyon and the gate
    wonders=dict(leave=[0.20, 0.47, 0.75], pieces=[
        dict(id='stone', wav='Red Stone.wav', bar=3.6925, at=0.026, first=run(0, 60, 4), end=60, enter=1.85, scale=[523.25, 587.33, 783.99, 880.00, 1046.5], chord=[261.63, 329.63, 440.00, 523.25]),
        dict(id='river', wav='River Below.wav', bar=2.18192, at=-0.094, first=run(0, 80, 8) + [82, 90, 98], end=106, enter=0.5, scale=C5, chord=[261.63, 329.63, 392.00, 523.25]),
        dict(id='moons', wav='Two Moons.wav', bar=2.00005, at=0.078, first=run(0, 112, 8), end=115, enter=0.5, scale=[466.16, 523.25, 587.33, 698.46, 783.99, 932.33], chord=[293.66, 392.00, 466.16, 587.33]),
        dict(id='gate', wav='Gate of Light.wav', bar=2.99981, at=0.227, first=run(0, 76, 4), end=76, enter=0, peak=15, scale=C5, chord=[392.00, 523.25, 659.25, 783.99]),
    ], bridges=[
        dict(id='stone-river', wav='Join W1 - Red Stone to River Below.wav', begin=0.2, out=39.8),
        dict(id='river-moons', wav='Join W2 - River Below to Two Moons.wav', begin=0.4, out=36.0, cut=37.2),
        dict(id='moons-gate', wav='Join W3 - Two Moons to Gate of Light.wav', begin=0.9, out=39.3),
    ]),
    # the sea and the beach; inland in the dark; the causeway and Carentan
    normandy=dict(leave=[0.29, 0.66], pieces=[
        dict(id='dark', wav='Dark Water.wav', bar=3.99995, at=-0.020, first=run(1, 57, 4), end=57, enter=1.0, scale=F5, chord=[293.66, 349.23, 440.00, 587.33]),
        dict(id='dawn', wav='Before Dawn.wav', bar=2.40001, at=-0.018, first=run(0, 96, 8), end=96, enter=1.5, scale=F5, chord=[293.66, 349.23, 440.00, 587.33]),
        dict(id='road', wav='The Road Inland.wav', bar=3.63607, at=-0.004, first=[0, 4] + run(7, 62, 4), end=63, enter=0, peak=12, scale=F5, chord=[349.23, 440.00, 523.25, 698.46]),
    ], bridges=[
        dict(id='dark-dawn', wav='Join N1 - Dark Water to Before Dawn.wav', begin=0.9, out=39.4),
        dict(id='dawn-road', wav='Join N2 - Before Dawn to The Road Inland.wav', begin=1.0, out=37.3),
    ]),
    # Kowloon waking up at night; over the harbour into the streets of Central; the carnival; Wan Chai and the way to the goal
    hongkong=dict(leave=[0.22, 0.48, 0.74], pieces=[
        dict(id='windows', wav='Ten Thousand Windows.wav', bar=4.00004, at=-0.018, first=[0, 4, 8, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53], end=57, enter=2.0, scale=D5, chord=[293.66, 349.23, 440.00, 587.33]),
        dict(id='canyon', wav='Canyon of Light.wav', bar=1.99997, at=0.130, first=[0, 8, 17, 25, 33, 41, 49, 57, 65, 73, 81, 89, 97, 106], end=114, enter=0.5, scale=D5, chord=[293.66, 349.23, 440.00, 587.33]),
        dict(id='lanterns', wav='Lanterns on the Water.wav', bar=3.00003, at=1.041, first=[0, 4, 7, 11, 15, 19, 23, 26, 30, 34, 38, 42, 46, 50, 54, 58, 62, 66, 70, 74], end=78, enter=0.7, scale=F5, chord=[261.63, 349.23, 440.00, 523.25]),
        dict(id='harbour', wav='Above the Harbour.wav', bar=3.42853, at=1.7215, first=[0] + run(3, 64, 4), end=67, enter=0, peak=11, scale=[587.33, 659.25, 880.00, 1174.66, 1318.51], chord=[293.66, 440.00, 587.33, 880.00]),
    ], bridges=[
        dict(id='windows-canyon', wav='Windows to Canyon.wav', begin=0.0, out=40.0, cut=42.0),
        dict(id='canyon-lanterns', wav='Canyon to Lanterns.wav', begin=0.0, out=41.85, cut=43.4),
        dict(id='lanterns-harbour', wav='Lanterns to Harbour.wav', begin=0.3, out=41.0, cut=42.4),
    ]),
    # the end titles, after Lapland (played straight through by src/ending.js)
    credits=dict(leave=[], bridges=[], pieces=[dict(id='homeward', wav='Homeward - End Credits.wav', bar=2.8235, at=0.021, first=run(0, 40, 4) + run(41, 73, 4), end=73, enter=0, scale=OPEN)]),
)


def read(path, slow=1.0):
    f = tempfile.mktemp(suffix='.wav')
    af = [f'asetrate={48000 / slow:.4f}'] if slow != 1 else []
    af.append(f'aresample={SR}:resampler=soxr:precision=28')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-vn', '-map_metadata', '-1', '-af', ','.join(af), '-c:a', 'pcm_f32le', f], check=True)
    y, sr = sf.read(f, dtype='float32'); os.remove(f)
    return level(y)


def level(y):
    """A hand on the fader: quiet passages come up, the loudest go down a little (8 s wide), so it is never lost under the wind."""
    h = SR // 10; p = (y ** 2).mean(1); n = len(p) // h
    e = p[:n * h].reshape(n, h).mean(1); w = np.hanning(81); w /= w.sum()
    pad = np.pad(e, 40, mode='edge'); L = 10 * np.log10(np.convolve(pad, w, 'valid') + 1e-9)
    g = np.clip((-16 - L) * 0.5, -2.5, 8.0)
    # do not lift the last seconds of an ending as it dies away
    k = max(0, n - 180); g[k:] = np.minimum(g[k:], g[k])
    g = np.interp(np.arange(len(y)), (np.arange(n) + 0.5) * h, g)
    y = y * (10 ** (g / 20))[:, None].astype('float32')
    top = np.abs(y).max()
    return y * min(1, 0.92 / top)


def opus(y, a, b, fade_in=0.004, fade_out=0.004):
    a, b = int(round(a * SR)), int(round(b * SR)); out = np.zeros((b - a, 2), 'float32')
    s, t = max(0, a), min(len(y), b); out[s - a:t - a] = y[s:t]
    i, o = int(fade_in * SR), int(fade_out * SR)
    out[:i] *= np.linspace(0, 1, i)[:, None]; out[-o:] *= np.linspace(1, 0, o)[:, None]
    f = tempfile.mktemp(suffix='.webm')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libopus', '-b:a', f'{KBPS}k', '-vbr', 'on',
                    '-application', 'audio', '-frame_duration', '20', f], input=out.tobytes(), check=True)
    d = open(f, 'rb').read(); os.remove(f)
    return d


def joins(y, starts, bar):
    """cost[i][j]: how much it would be heard if phrase j came after phrase i (0 = as written)."""
    m = librosa.resample(y.mean(1), orig_sr=SR, target_sr=22050); sr, H = 22050, 512
    C = librosa.feature.chroma_cqt(y=librosa.effects.harmonic(m, margin=2), sr=sr, hop_length=H)
    M = librosa.feature.mfcc(y=m, sr=sr, hop_length=H, n_mfcc=13)[1:]; R = librosa.feature.rms(y=m, hop_length=H)[0]
    def at(t, d):
        t = max(0, t); s = slice(int(t * sr / H), int((t + d) * sr / H) + 1); c = C[:, s].mean(1)
        return c / (np.linalg.norm(c) + 1e-9), M[:, s].mean(1), 20 * np.log10(R[s].mean() + 1e-6)
    d = bar if bar > 3 else bar * 2
    head = [at(t, d) for t in starts]; tail = [at(t - d, d) for t in starts]
    dist = lambda a, b: 2.2 * (1 - float(a[0] @ b[0])) + np.linalg.norm(a[1] - b[1]) / 90 + abs(a[2] - b[2]) / 9
    n = len(starts) - 1                      # the last entry is where the ending begins
    return [[0 if j == i + 1 else round(float(dist(head[i + 1], head[j]) + (0.6 * dist(tail[i + 1], tail[j]) if j else 0.5)), 2) for j in range(n)] for i in range(n)], [round(float(h[2]), 1) for h in head]


def main(src, name):
    M, dst = MAPS[name], os.path.join(os.path.dirname(__file__), '../public/data/music', name)
    os.makedirs(dst, exist_ok=True); out = dict(pre=PRE, post=POST, leave=M['leave'], parts=[], bridges=[])
    for P in M['pieces']:
        k = P.get('slow', 1.0); y = read(os.path.join(src, P['wav']), k); bar, at = P['bar'] * k, P['at'] * k
        st = [at + b * bar for b in P['first']] + [at + P['end'] * bar]
        cost, lev = joins(y, st, bar); ph = []; put = lambda n, d: (open(os.path.join(dst, n), 'wb').write(d), size.append(len(d)), n)[2]; size = []
        for i, (a, b) in enumerate(zip(st, st[1:])):
            cut = i in P.get('beats', {}); b = a + P['beats'][i] * bar if cut else b           # (a phrase with a silent bar at its end stops before it)
            d = opus(y, a - PRE, b + POST); ph.append([put(f"{P['id']}-{i:02d}.webm", d), round(b - a, 5)] + ([1] if cut else []))
        d = opus(y, st[-1] - PRE, len(y) / SR); tail = [put(P['id'] + '-end.webm', d), round(len(y) / SR - st[-1], 5)]
        out['parts'].append(dict(id=P['id'], bar=round(bar, 5), phrases=ph, tail=tail, enter=P['enter'], cost=cost, level=lev, scale=P['scale'], **{k: P[k] for k in ('peak', 'begin', 'chord') if k in P}))
        print(P['id'], len(ph), 'phrases', round(sum(size) / 1e6, 2), 'MB', 'levels', lev)
    for B in M['bridges']:
        y = read(os.path.join(src, B['wav'])); a, z = B.get('begin', 0), B.get('cut', len(y) / SR); d = opus(y, a, z, 0.02, 1.2 if 'cut' in B else 0.05); open(os.path.join(dst, B['id'] + '.webm'), 'wb').write(d)
        out['bridges'].append(dict(id=B['id'], url=B['id'] + '.webm', out=round(B['out'] - a, 3), len=round(z - a, 3))); size = len(d); print(B['id'], round(size / 1e6, 2), 'MB')
    json.dump(out, open(os.path.join(dst, 'score.json'), 'w'), separators=(',', ':'))


if __name__ == '__main__':
    main(*sys.argv[1:3])
