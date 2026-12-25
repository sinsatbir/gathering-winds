#!/usr/bin/env python3
"""Measures a piece of music for tools/score_build.py: its beat, where the bars and the phrases begin, its keys and where
the ending starts.      python3 tools/score_measure.py piece.wav [bpm it was written at, 90/3 for three beats to the bar] ...

The beat is the steady pulse that gathers the onsets of the whole piece best. The first beat of the bar is where the
harmony changes and the low notes start; phrases are then laid over the bars so that they begin where the sound changes
most, mostly four (or eight) bars long, with an odd bar allowed here and there. Prints one line ready for score_build.py."""
import sys, os, warnings, subprocess, tempfile, json
import numpy as np, librosa
warnings.filterwarnings('ignore')
N = 'C C# D D# E F F# G G# A A# B'.split()
MAJ = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]); MIN = np.array([6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])

def key(c):
    b = [(np.corrcoef(np.roll(p, i), c)[0, 1], N[i] + s) for i in range(12) for p, s in ((MAJ, ''), (MIN, 'm'))]; b.sort(reverse=True); return b[0][1], round(float(b[0][0]), 2), b[1][1]

def measure(path, bpm=None, say=print, B=4):
    f = tempfile.mktemp(suffix='.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-vn', '-ac', '1', '-ar', '22050', f], check=True); y, sr = librosa.load(f, sr=22050); os.remove(f)
    H = 128; dur = len(y) / sr; L = librosa.power_to_db(librosa.feature.melspectrogram(y=y, sr=sr, hop_length=H, n_mels=64)); d = np.maximum(0, np.diff(L, axis=1)); on = np.r_[0, d.mean(0)]; lo = np.r_[0, d[:9].mean(0)]; t = np.arange(len(on)) * H / sr
    o = on - on.mean(); body = t < dur - 20
    def pull(b): return np.sum(o[body] * np.exp(-2j * np.pi * t[body] / b))
    # the pulse: a fine search round the asked tempo and its near relations
    cand = []
    for m in ((1, 2, 4) if bpm else (1,)):
        for b in (np.linspace(60 / bpm / m * 0.965, 60 / bpm / m * 1.035, 2401) if bpm else np.linspace(0.32, 1.1, 9001)): cand.append((abs(pull(b)), b, m))
    z, b, m = max(cand); beat = b * m
    # refine over the whole length
    fine = max((abs(pull(q)), q) for q in np.linspace(b * 0.9985, b * 1.0015, 1201)); b = fine[1]; beat = b * m; ph = (-np.angle(pull(b)) / (2 * np.pi) * b) % b
    ch = librosa.feature.chroma_cqt(y=librosa.effects.harmonic(y, margin=2), sr=sr, hop_length=512); mf = librosa.feature.mfcc(y=y, sr=sr, hop_length=512, n_mfcc=13); rm = librosa.feature.rms(y=y, hop_length=512)[0]
    mean = lambda X, a, c: X[..., max(0, int(a * sr / 512)):max(1, int(c * sr / 512) + 1)].mean(-1)
    # first beat of the bar: of all the places it could start, where harmony turns over and basses enter
    best = None
    for k in range(B * m):
        s0 = ph + k * b; n = int((dur - 18 - s0) / (beat * B))
        nov = [1 - float(np.dot(p, q) / (np.linalg.norm(p) * np.linalg.norm(q) + 1e-9)) for i in range(1, n) for p, q in [(mean(ch, s0 + i * beat * B - beat * 1.8, s0 + i * beat * B - beat * .1), mean(ch, s0 + i * beat * B + beat * .1, s0 + i * beat * B + beat * 1.8))]]
        low = [lo[max(0, int((s0 + i * beat * B - .05) * sr / H)):int((s0 + i * beat * B + .12) * sr / H)].max() for i in range(1, n)]; best = max(best or (-1,), (np.mean(nov) + 0.035 * np.mean(low), k, np.mean(nov), np.mean(low)))
    bar = beat * B; at = ph + best[1] * b; at -= bar * round(at / bar)              # the first bar line, at or just before the start
    n = int((dur - at) / bar + 0.02); bars = at + np.arange(n + 1) * bar; lev = np.array([20 * np.log10(mean(rm, bars[i], bars[i + 1]) + 1e-6) for i in range(n)])
    # the ending: the last big step down
    top = np.percentile(lev, 80); end = n
    for i in range(n - 1, n // 2, -1):
        if lev[i] > top - 7: end = i + 1; break
    P = 4 if bar * 4 >= 10.5 else 8; F = np.array([np.r_[mean(mf, bars[i], bars[i + 1])[1:] / 12, 3.5 * mean(ch, bars[i], bars[i + 1]) / (np.linalg.norm(mean(ch, bars[i], bars[i + 1])) + 1e-9), lev[i] / 5] for i in range(n)])
    new = np.r_[0, np.linalg.norm(F[1:] - F[:-1], axis=1)]; new = (new - np.median(new)) / (new.std() + 1e-9); new = np.clip(new, -1, 3); new[0] = 2
    # phrases: the best way to lay lengths of P bars (now and then one more or less) over the bars up to the ending
    INF = -1e9; best_ = np.full(end + 1, INF); prev = np.zeros(end + 1, int); best_[0] = 0
    for j in range(1, end + 1):
        for ln in range(max(3, P - 2), P + 4):
            i = j - ln
            if i < 0 or best_[i] <= INF / 2: continue
            c = best_[i] + (0 if ln == P else -2.6 - 0.5 * abs(ln - P)) + (new[j] if j < end else 0.5)
            if c > best_[j]: best_[j] = c; prev[j] = i
    st = [end]
    while st[-1] > 0: st.append(int(prev[st[-1]]))
    first = st[::-1][:-1]
    kk = lambda a, c: key(mean(ch, a, c))[0]; name = os.path.basename(path)
    say(f"{name}: {dur:.1f} s, {60 / beat:.2f} bpm (pulse {fine[0] / on[body].sum():.2f}), bar {bar:.4f} s from {at:.3f}, downbeat {best[2]:.3f}/{best[3]:.2f}, ends at bar {end} ({bars[min(end, n)]:.1f} s)")
    say('   phrases', first, 'lengths', sorted(set(np.diff(first + [end]).tolist()))); say('   levels', [int(round(lev[a:c].mean())) for a, c in zip(first, first[1:] + [end])], 'ending', [int(round(x)) for x in lev[end:end + 6]])
    say('   keys', ' '.join(kk(bars[a], bars[c]) for a, c in zip(first, first[1:] + [end])), '| all', key(ch.mean(1)), '| first bar', kk(max(0, bars[0]), bars[1]), 'last', kk(bars[end - 1], bars[end]), 'ending', kk(bars[min(end, n - 1)], dur - 4))
    # the drift of the pulse, in ms, every 30 s: near zero means it can be cut on the grid
    dr = [int((((-np.angle(np.sum(o[s] * np.exp(-2j * np.pi * t[s] / b))) / (2 * np.pi) * b - ph + b / 2) % b) - b / 2) * 1000) for a in range(0, int(dur - 25), 30) for s in [(t >= a) & (t < a + 30)]]
    say('   drift ms', dr)
    return dict(bar=round(float(bar), 5), at=round(float(at), 3), first=first, end=int(end))

if __name__ == '__main__':
    a = sys.argv[1:]; i = 0
    while i < len(a):
        q = a[i + 1].split('/') if i + 1 < len(a) and a[i + 1].replace('.', '').replace('/', '').isdigit() else [None]; bpm = q[0] and float(q[0]); print('  ', json.dumps(measure(a[i], bpm, B=int(q[1]) if len(q) > 1 else 4))); i += 2 if bpm else 1
