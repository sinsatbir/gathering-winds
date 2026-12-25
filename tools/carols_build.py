#!/usr/bin/env python3
"""The music at the homes on the Lapland map: seven old carols (all long out of copyright), written out here note by note and
played by small bands of sampled instruments, and ten jingles of our own. Each is a WebM (Opus) file, listed in tunes.json.

    python3 tools/carols_build.py <folder with the jingles' WAV files> public/data/music/lapland

Needs fluidsynth with FluidR3_GM.sf2 (Frank Wen, MIT licence), ffmpeg, numpy, scipy, soundfile."""
import sys, os, json, struct, subprocess, tempfile, re
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve
SF2 = os.environ.get('SF2', '/usr/share/sounds/sf2/FluidR3_GM.sf2'); SR = 48000; TPQ = 480
R = np.random.default_rng(1224)
PC = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)

def tune(s):
    """'E4:1 F#4:.5 r:1 | ...' -> [(midi or None, beats)]"""
    o = []
    for w in s.replace('|', ' ').split():
        n, b = w.split(':'); m = re.match(r'([A-G])([#b]?)(\d)$', n); o.append((None if n == 'r' else PC[m[1]] + (m[2] == '#') - (m[2] == 'b') + 12 * (int(m[3]) + 1), float(b)))
    return o
def chords(s):
    o = []
    for w in s.replace('|', ' ').split():
        n, b = w.split(':'); m = re.match(r'([A-G])([#b]?)(m?)(7?)$', n); r = PC[m[1]] + (m[2] == '#') - (m[2] == 'b'); o.append((r % 12, [0, 3 if m[3] else 4, 7] + ([10] if m[4] else []), float(b)))
    return o

J1 = 'E4:1 E4:1 E4:2 | E4:1 E4:1 E4:2 | E4:1 G4:1 C4:1.5 D4:.5 | E4:4 | F4:1 F4:1 F4:1.5 F4:.5 | F4:1 E4:1 E4:1 E4:.5 E4:.5 |'
JV = 'G3:1 E4:1 D4:1 C4:1 |'
DK = 'G4:1.5 F4:.5 E4:1 D4:1 | C4:1 D4:1 E4:1 C4:1 | D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 | C4:1 B3:1 C4:2 |'
NO = 'C4:1.5 D4:.5 E4:.5 F4:.5 | G4:2 A4:.5 B4:.5 | C5:1 B4:1 A4:1 | G4:2 A4:.5 B4:.5 | C5:1 B4:1 A4:1 | G4:1 A4:1 B4:1 | C5:1 G4:1 F4:1 | E4:2 E4:.5 D4:.5 |'
GR = 'D4:1 A4:1 A4:1 G4:1 | F4:1 E4:1 D4:1 C4:1 | D4:1 E4:1 F4:1 G4:1 |'
WC = 'C4:1 C4:1 C4:1 D4:1 | C4:1 C4:1 G3:2 | A3:1 G3:1 A3:1 B3:1 | C4:2 C4:2 |'
CAROLS = [
    dict(id='jingle-bells', title='Jingle Bells (J. L. Pierpont, 1857)', bpm=196, meter=4, pick=0, lead=(21, 12), alto=(110, 0), bass=58, strum=25, sleigh=1, gain=1,
         mel=J1 + 'E4:1 D4:1 D4:1 E4:1 | D4:2 G4:2 |' + J1 + 'G4:1 G4:1 F4:1 D4:1 | C4:4 |' + JV + 'G3:3 G3:.5 G3:.5 |' + JV + 'A3:4 | A3:1 F4:1 E4:1 D4:1 | B3:4 | G4:1 G4:1 F4:1 D4:1 | E4:4 |' + JV + 'G3:4 |' + JV + 'A3:3 A3:1 | A3:1 F4:1 E4:1 D4:1 | G4:1 G4:1 G4:1 G4:1 | A4:1 G4:1 F4:1 D4:1 | C4:2 G4:2 |',
         ch='C:4 C:4 C:4 C:4 F:4 C:4 D7:4 G:4 C:4 C:4 C:4 C:4 F:4 C:4 G7:4 C:4 C:4 C:4 C:4 F:4 F:4 G:4 G7:4 C:4 C:4 C:4 C:4 F:4 F:4 C:4 G7:4 C:2 G7:2'),
    dict(id='deck-the-halls', title='Deck the Halls (Welsh, 16th century)', bpm=152, meter=4, pick=0, lead=(9, 12), alto=(14, 0), bass=45, strum=46, bells=1, gain=1,
         mel=DK + DK + 'D4:1.5 E4:.5 F4:1 D4:1 | E4:1.5 F4:.5 G4:1 D4:1 | E4:.5 F#4:.5 G4:1 A4:.5 B4:.5 C5:1 | B4:1 A4:1 G4:2 | G4:1.5 F4:.5 E4:1 D4:1 | C4:1 D4:1 E4:1 C4:1 | A4:.5 A4:.5 A4:.5 A4:.5 G4:1.5 F4:.5 | E4:1 D4:1 C4:2 |',
         ch='C:4 C:4 G7:2 C:2 G7:2 C:2 C:4 C:4 G7:2 C:2 G7:2 C:2 G7:4 C:2 G:2 C:2 Am:2 D7:2 G:2 C:4 C:4 F:2 C:2 G7:2 C:2', times=2),
    dict(id='we-wish-you', title='We Wish You a Merry Christmas (English, traditional)', bpm=172, meter=3, pick=1, lead=(56, 12), alto=(60, 0), bass=58, strum=57, brass=1, gain=1,
         mel='G3:1 | C4:1 C4:.5 D4:.5 C4:.5 B3:.5 | A3:1 A3:1 A3:1 | D4:1 D4:.5 E4:.5 D4:.5 C4:.5 | B3:1 G3:1 G3:1 | E4:1 E4:.5 F4:.5 E4:.5 D4:.5 | C4:1 A3:1 G3:.5 G3:.5 | A3:1 D4:1 B3:1 | C4:2 G3:1 | C4:1 C4:1 C4:1 | B3:2 B3:1 | C4:1 B3:1 A3:1 | G3:2 D4:1 | E4:1 D4:1 C4:1 | G4:1 G3:1 G3:.5 G3:.5 | A3:1 D4:1 B3:1 | C4:2 |',
         ch='C:3 F:3 D7:3 G:3 E7:3 Am:3 F:1 G7:2 C:3 C:3 G:3 D7:3 G:3 C:3 C:3 F:1 G7:2 C:3', times=2),
    dict(id='joy-to-the-world', title='Joy to the World (arr. L. Mason, 1839)', bpm=104, meter=2, pick=0, lead=(73, 12), alto=(46, 0), bass=43, strum=46, gain=1,
         mel='C5:1 B4:.75 A4:.25 | G4:1.5 F4:.5 | E4:1 D4:1 | C4:1.5 G4:.5 | A4:1.5 A4:.5 | B4:1.5 B4:.5 | C5:1.5 C5:.5 | C5:.5 B4:.5 A4:.5 G4:.5 | G4:.75 F4:.25 E4:.5 C5:.5 | C5:.5 B4:.5 A4:.5 G4:.5 | G4:.75 F4:.25 E4:.5 E4:.5 | E4:.5 E4:.5 E4:.5 E4:.25 F4:.25 | G4:1.5 F4:.25 E4:.25 | D4:.5 D4:.5 D4:.5 D4:.25 E4:.25 | F4:1.5 E4:.25 D4:.25 | C4:.5 C5:1 A4:.5 | G4:.75 F4:.25 E4:.5 F4:.5 | E4:1 D4:1 | C4:2 |',
         ch='C:2 C:2 C:1 G7:1 C:2 F:2 G:2 C:2 C:2 C:2 C:2 C:2 C:2 C:2 G7:2 G7:2 C:1 F:1 C:2 C:1 G7:1 C:2', times=2),
    dict(id='god-rest-ye', title='God Rest Ye Merry, Gentlemen (English, 18th century)', bpm=158, meter=4, pick=1, key=2, minor=1, lead=(110, 0), alto=(15, 12), bass=32, strum=15, drum=1, gain=1,
         mel='D4:1 |' + GR + 'A4:3 D4:1 |' + GR + 'A4:3 A4:1 | Bb4:1 G4:1 A4:1 Bb4:1 | C5:1 D5:1 A4:1 G4:1 | F4:1 D4:1 E4:1 F4:1 | G4:2 F4:1 G4:1 | A4:2 Bb4:1 A4:1 | A4:1 G4:1 F4:1 E4:1 | D4:2 F4:.5 E4:.5 D4:1 | G4:2 F4:1 G4:1 | A4:1 Bb4:1 C5:1 D5:1 | A4:1 G4:1 F4:1 E4:1 | D4:3 |',
         ch='Dm:4 F:2 C:2 Bb:2 C:2 Dm:4 Dm:4 F:2 C:2 Bb:2 C:2 Dm:4 Gm:4 F:2 C:2 Dm:4 C:4 F:4 F:2 A7:2 Dm:4 C:4 F:2 Bb:2 Dm:2 A7:2 Dm:4', times=2),
    dict(id='good-king-wenceslas', title='Good King Wenceslas (tune from Piae Cantiones, 1582)', bpm=150, meter=4, pick=0, lead=(74, 24), alto=(22, 12), bass=32, strum=24, tamb=1, gain=1,
         mel=WC + WC + 'G4:1 F4:1 E4:1 D4:1 | E4:1 D4:1 C4:2 | A3:1 G3:1 A3:1 B3:1 | C4:2 C4:2 | G3:1 G3:1 A3:1 B3:1 | C4:1 C4:1 D4:2 | G4:1 F4:1 E4:1 D4:1 | C4:2 F4:2 | C4:4 |',
         ch='C:4 C:2 G:2 F:2 G7:2 C:4 C:4 C:2 G:2 F:2 G7:2 C:4 C:2 G:2 C:4 F:2 G7:2 C:4 G:4 C:2 G:2 C:2 G:2 C:2 F:2 C:4', times=2),
    dict(id='the-first-noel', title='The First Noel (English, traditional)', bpm=112, meter=3, pick=1, lead=(52, 0), alto=(52, 0), bass=43, strum=46, choir=1, gain=1,
         mel='E4:.5 D4:.5 |' + NO + NO + 'C4:1.5 D4:.5 E4:.5 F4:.5 | G4:2 C5:.5 B4:.5 | A4:2 A4:1 | G4:3 | C5:1 B4:1 A4:1 | G4:1 A4:1 B4:1 | C5:1 G4:1 F4:1 | E4:3 |',
         ch='C:3 C:3 F:3 C:3 F:3 G:3 C:2 G7:1 C:3 C:3 C:3 F:3 C:3 F:3 G:3 C:2 G7:1 C:3 C:3 C:3 F:3 C:3 F:3 G:3 C:2 G7:1 C:3'),
]
# our own (made with Google Flow Music): file, name, key note, and whether it is in the minor
JINGLES = [('Home 1.wav', 'fireside-reel', 0), ('Snowball Polka.wav', 'snowball-polka', 10), ('Deck the Halls.wav', 'silver-handbells', 0), ('Lantern Waltz.wav', 'lantern-waltz', 0), ('Home 3.wav', 'lodge-brass', 0),
           ('Reindeer Trot.wav', 'reindeer-trot', 0), ('Home 4.wav', 'harmonica-by-the-fire', 0), ('Tin Star.wav', 'tin-star', 0), ('Home 5 - God Rest Ye Merry Gentlemen.wav', 'frost-fiddle', 2), ('Frosty Windows.wav', 'frosty-windows', 0)]

def vlq(n):
    b = [n & 127]; n >>= 7
    while n: b.append(128 | (n & 127)); n >>= 7
    return bytes(reversed(b))
def midi(path, notes, progs, bpm):
    ev = []
    for ch, (p, pan, vol) in progs.items():
        if ch != 9: ev.append((0, 0, bytes([0xC0 | ch, p])))
        ev += [(0, 0, bytes([0xB0 | ch, 10, pan])), (0, 0, bytes([0xB0 | ch, 7, vol]))]
    for t, d, ch, n, v in notes:
        a = max(0, int((t + 0.02) * TPQ)); ev += [(a, 2, bytes([0x90 | ch, int(n), int(np.clip(v, 8, 120))])), (max(a + 20, int((t + 0.02 + d) * TPQ)), 1, bytes([0x80 | ch, int(n), 0]))]
    ev.sort(key=lambda e: (e[0], e[1])); us = int(60e6 / bpm); d = b'\x00\xff\x51\x03' + us.to_bytes(3, 'big'); last = 0
    for t, _, m in ev: d += vlq(t - last) + m; last = t
    d += vlq(TPQ * 2) + b'\xff\x2f\x00'; open(path, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, TPQ) + b'MTrk' + struct.pack('>I', len(d)) + d)

def arrange(S):
    mel, ch, m, N = tune(S['mel']), chords(S['ch']), S['meter'], []; hum = lambda: R.normal(0, 0.012) * S['bpm'] / 60
    total = sum(b for _, b in mel) - 0; body = sum(b for *_, b in ch); L, A = S['lead'], S['alto']; times = S.get('times', 1)
    where = lambda t: next((c for c, a, b in spans if a - 1e-6 <= t < b - 1e-6), (ch[-1][0], ch[-1][1])); spans = []; q = 0
    for r, iv, b in ch: spans.append(((r, iv), q, q + b)); q += b
    step = body                                                # each time round is as long as the chords
    for k in range(times):
        t = k * step - S['pick']; second = k > 0 or times == 1
        for n, b in mel:
            if n is not None:
                acc = 10 if (t % m) < 0.01 else 0; v = 84 + acc + R.normal(0, 4); d = b * (0.93 if S.get('choir') else 0.86); N.append((t + S['pick'] + hum(), d, 0, n + L[1], v))
                if S.get('bells') and b >= 1: N.append((t + S['pick'] + hum(), 1.5, 1, n + A[1] + 12, v - 26))
                r, iv = where(max(0, t)); tones = [x for x in range(n - 10, n - 2) if (x - r) % 12 in iv]
                if tones and (second or times == 1) and not S.get('bells') and b >= 0.5: N.append((t + S['pick'] + hum(), d, 1, max(tones) + A[1], v - 18))
                if S.get('choir') and tones: N.append((t + S['pick'] + hum(), d, 1, min(tones), v - 22))
            t += b
        for (r, iv), a, b in spans:
            a0 = a; x = a
            while x < a0 + b - 1e-6:
                T = k * step + S['pick'] + x; beat = (x % m); lo = 36 + (r - 0) % 12; lo += 12 if lo < 40 else 0; mid = [48 + (r + i) % 12 for i in iv]
                if m == 3 or m == 2:
                    if beat < 0.01: N.append((T + hum(), 0.8, 2, lo, 80))
                    else: N += [(T + 0.012 * j + hum(), 0.45, 3, y + 12 * (y < 53), 52 + R.normal(0, 3)) for j, y in enumerate(mid)]
                    if m == 2: N += [(T + 0.5 + 0.015 * j, 0.4, 3, y + 12, 44) for j, y in enumerate(mid)]
                else:
                    if beat % 2 < 0.01: N.append((T + hum(), 0.9, 2, lo if beat < 0.01 else lo + (7 if lo + 7 < 53 else -5), 82 if beat < 0.01 else 72))
                    else: N += [(T + 0.012 * j + hum(), 0.4, 3, y + 12 * (y < 53), 56 + R.normal(0, 3)) for j, y in enumerate(mid)]
                if S.get('sleigh'): N += [(T + z, 0.2, 9, 83, 74 if z == 0 else 50) for z in (0, 0.5)]
                if S.get('tamb') and beat % 2 > 0.9: N.append((T, 0.2, 9, 54, 48))
                if S.get('drum'): N += [(T, 0.3, 9, 64 if beat % 2 < 0.01 else 63, 66 if beat < 0.01 else 46)] + ([(T + 0.5, 0.2, 9, 63, 34)] if beat % 2 > 0.9 else [])
                x += 1
    return N, dict([(0, (L[0], 58, 112)), (1, (A[0], 78, 92)), (2, (S['bass'], 64, 100)), (3, (S['strum'], 46, 84)), (9, (0, 70, 90))])

def outdoors(y):
    """Out in the snow: hardly any echo, just the house wall and the trees; no deep rumble."""
    y = sosfilt(butter(2, 110, 'high', fs=SR, output='sos'), y, axis=0); n = int(0.28 * SR); t = np.arange(n) / SR; o = y.copy()
    for c in (0, 1):
        h = np.random.default_rng(5 + c).standard_normal(n) * np.exp(-t / 0.05) * (t > 0.012); h = sosfilt(butter(2, 3500, fs=SR, output='sos'), h); h /= np.sqrt((h ** 2).sum()); o[:, c] += 0.20 * fftconvolve(y[:, c], h)[:len(y)]
    return o
def even(y, db=-18):
    p = (y ** 2).mean(1); w = int(0.4 * SR); e = p[:len(p) // w * w].reshape(-1, w).mean(1); lev = 10 * np.log10(np.mean(e[e > e.max() * 0.02])); y = y * 10 ** ((db - lev) / 20); k = np.abs(y); g = 0.8
    return np.where(k > g, np.sign(y) * (g + 0.18 * np.tanh((k - g) / 0.18)), y)
def opus(y, kbps=80):
    f = tempfile.mktemp(suffix='.webm'); y = np.array(y[:52 * SR], 'float32');      # nobody hears more of it than this in passing
    n = int(0.9 * SR); y[-n:] *= np.linspace(1, 0, n)[:, None]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libopus', '-b:a', f'{kbps}k', f], input=y.tobytes(), check=True); d = open(f, 'rb').read(); os.remove(f); return d
def trim(y):
    k = np.abs(y).max(1); on = np.flatnonzero(k > 0.02 * k.max()); return y[max(0, on[0] - 240):min(len(y), on[-1] + SR // 2)]

def main(src, dst, wavs=None):
    L = []; os.makedirs(dst, exist_ok=True)
    def add(name, y, key, minor, title=None):
        y = even(trim(y))[:52 * SR]; d = opus(y); open(os.path.join(dst, 'home-' + name + '.webm'), 'wb').write(d); L.append(dict(id=name, url='home-' + name + '.webm', s=round(len(y) / SR, 2), key=key, minor=minor, **({'title': title} if title else {}))); print(name, round(len(y) / SR, 1), 's', len(d) // 1024, 'KB')
        if wavs: sf.write(os.path.join(wavs, name + '.wav'), y, SR)
    for S in CAROLS:
        N, P = arrange(S); m = tempfile.mktemp(suffix='.mid'); w = tempfile.mktemp(suffix='.wav'); midi(m, N, P, S['bpm'])
        subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.6', '-r', str(SR), '-O', 'float', '-F', w, SF2, m], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        y, _ = sf.read(w, dtype='float32'); os.remove(w); os.remove(m); add(S['id'], outdoors(y), S.get('key', 0), S.get('minor', 0), S['title'])
    for f, name, key in JINGLES:
        w = tempfile.mktemp(suffix='.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(src, f), '-vn', '-ar', str(SR), '-ac', '2', '-c:a', 'pcm_f32le', w], check=True); y, _ = sf.read(w, dtype='float32'); os.remove(w); add(name, y, key, int(key == 2))
    json.dump(dict(tunes=L), open(os.path.join(dst, 'tunes.json'), 'w'), separators=(',', ':')); print(len(L), 'tunes')

if __name__ == '__main__': main(*sys.argv[1:4])
