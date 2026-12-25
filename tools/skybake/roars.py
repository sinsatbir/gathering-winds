# The old flyers' voices, synthesised from nothing (no recordings): python3 roars.py <out dir>
# Each call stacks: a chest growl whose pulses stumble (period doubling), a scream torn by fast random
# pitch and a second, clashing voice, breath driven by the growl, a sub-bass swell; 30-150 Hz beating
# (the band the ear hears as alarm) on all of it; then overdrive and the canyon's echo.
import sys, os, subprocess, tempfile, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, stft, istft
from scipy.io import wavfile
SR = 44100; OUT = sys.argv[1]
def curve(pts, n): t, v = zip(*pts); x = np.linspace(0, t[-1], n); i = np.clip(np.searchsorted(t, x) - 1, 0, len(t) - 2); t, v = np.array(t), np.array(v); f = np.clip((x - t[i]) / (t[i + 1] - t[i]), 0, 1); f = f * f * (3 - 2 * f); return v[i] + (v[i + 1] - v[i]) * f
def lown(n, hz, r): k = max(4, int(n / SR * hz) + 4); return np.interp(np.linspace(0, k - 1, n), np.arange(k), r.standard_normal(k))
def band(x, lo, hi, o=2): return sosfilt(butter(o, [lo / (SR / 2), min(.98, hi / (SR / 2))], 'band', output='sos'), x)
def lowp(x, f, o=2): return sosfilt(butter(o, f / (SR / 2), 'low', output='sos'), x)
def voice(f, sharp, r, stumble=0.0, noise=.03):            # glottal pulses: a skewed bump per cycle, alternate ones weak
    ph = np.cumsum(f) / SR; c = np.floor(ph).astype(int); q = ph - c; g = r.standard_normal(c.max() + 2); a = 1 - stumble * ((c % 2) * .8 + (c % 3 == 0) * .3) + g[c] * noise * 3; return np.where(q < .6, np.sin(np.pi * q / .6) ** 2, 0) * a * 1.0 - np.exp(-((q - .58) / sharp) ** 2) * a * .9
def formants(x, F, floor=.05):                             # moving resonances: F = [(curve in Hz, width, gain)…]
    f, t, Z = stft(x, SR, nperseg=1024, noverlap=768); n = Z.shape[1]; G = np.full(Z.shape, floor)
    for c, bw, g in F: cc = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(c)), c)[None, :]; G = G + g / (1 + ((f[:, None] - cc) / (bw * .5)) ** 2)
    y = istft(Z * G, SR, nperseg=1024, noverlap=768)[1]; return np.pad(y, (0, max(0, len(x) - len(y))))[: len(x)]
nrm = lambda x: x / (np.sqrt(np.mean(x ** 2)) * 4 + 1e-9)
def canyon(x, r, wet=.5, size=1.0):
    n = int(2.9 * SR); t = np.arange(n) / SR; ir = r.standard_normal(n) * np.exp(-t / (.62 * size)) * (1 - np.exp(-t / .03)); ir = lowp(ir, 2600) * .6 + lowp(ir, 700) * np.exp(-t / 1.5) * .8; ir /= np.sqrt(np.sum(ir ** 2)); y = np.pad(x, (0, n)); w = fftconvolve(x, ir)[: len(y)]; w = np.pad(w, (0, len(y) - len(w)))
    for d, g, lp in ((.41, .34, 2400), (.93, .24, 1500), (1.62, .15, 950)): k = int(d * size * SR); e = lowp(x, lp) * g; y[k:k + len(x)][: len(y) - k] += e[: max(0, len(y) - k)]
    return y + w * wet
def roar(dur, r, env, growl, scream, gF, sF, mix, rough=(74, .5), clash=1.43, drive=2.6, chaos=.16, stumble=.55):
    n = int(dur * SR); E = curve(env, n); j = 1 + .035 * lown(n, 26, r) + .02 * lown(n, 90, r)
    A = voice(curve(growl, n) * j, .05, r, stumble, .06); A = nrm(formants(A, gF))
    f = curve(scream, n) * (1 + chaos * lown(n, 75, r) * curve([(0, .3), (.3, 1), (1, .8)], n) + .03 * lown(n, 9, r)); B = voice(f, .06, r, .25, .03) + .6 * voice(f * clash * (1 + .02 * lown(n, 30, r)), .05, r, .2, .03); B = nrm(formants(band(B, 220, 9500), sF, .03))
    nz = r.standard_normal(n); gate = .35 + .65 * np.clip(np.abs(lowp(A, 160)) * 5, 0, 1.4); C = nrm(formants(band(nz, 500, 9000), [(c * 1.12, b * 2, g) for c, b, g in sF], .12) * gate)
    ph = np.cumsum(curve(growl, n) * .5) / SR; D = np.sin(ph * 6.2832) + .4 * np.sin(ph * 12.566)
    am = 1 - rough[1] * (.5 + .5 * np.sin(np.cumsum(rough[0] * (1 + .22 * lown(n, 12, r))) / SR * 6.2832)); se = curve(mix[4], n)
    x = (mix[0] * A + mix[1] * B * se * am + mix[2] * C * am + mix[3] * D * .16) * E; x = np.tanh(x * drive) / np.tanh(drive); x = x * .75 + .25 * np.tanh(3 * band(x, 700, 3800)); return x * np.minimum(1, np.arange(n) / (SR * .012)) * np.minimum(1, (n - np.arange(n)) / (SR * .05))
K = lambda *v: np.array(v, float)
def save(name, x, lufs=-15):
    x = sosfilt(butter(2, 28 / (SR / 2), 'high', output='sos'), x); x = x / np.max(np.abs(x)); e = np.sqrt(np.convolve(x ** 2, np.ones(4000) / 4000, 'same')); x = x / max(np.percentile(e, 92) * 2.6, 1.0 / .97 * 0 + .35); x = np.tanh(x * 1.05); x *= .93 / np.max(np.abs(x)); os.makedirs(OUT, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix='.wav') as f: wavfile.write(f.name, SR, (x * 32767).astype(np.int16)); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f.name, '-ac', '1', '-b:a', '128k', f'{OUT}/{name}.mp3'], check=True)
    return x
# ---- pterodactyls: huge. a roar that opens into a scream and falls apart into a growl
gP = [(K(260, 560, 640, 420, 240), 170, 1.3), (K(700, 1150, 1240, 900, 640), 240, .8), (K(1900, 2500, 2600, 2300, 1900), 420, .35)]
sP = [(K(900, 1700, 2100, 1500, 900), 520, 1.0), (K(2300, 3100, 3500, 2900, 2200), 800, .7), (K(4200, 5200, 5600, 5000, 4300), 1500, .25)]
r = np.random.default_rng(1); x = roar(3.5, r, [(0, 0), (.16, .8), (.7, 1), (1.9, 1), (2.7, .55), (3.5, 0)], [(0, 46), (.6, 112), (1.6, 98), (2.6, 62), (3.5, 38)], [(0, 240), (.5, 760), (1.1, 1180), (1.9, 940), (2.6, 420), (3.5, 210)], gP, sP, (1.0, 1.05, .5, 1.1, [(0, 0), (.25, .5), (.8, 1), (2, 1), (2.8, .35), (3.5, 0)])); save('ptero1', canyon(x, r, .5, 1.15))
r = np.random.default_rng(2); x = roar(2.5, r, [(0, 0), (.05, 1), (.5, .85), (.62, .5), (.8, 1), (1.7, .9), (2.5, 0)], [(0, 88), (.5, 60), (.8, 124), (1.6, 84), (2.5, 40)], [(0, 1350), (.5, 620), (.8, 1480), (1.5, 1050), (2.5, 300)], gP, sP, (.9, 1.25, .55, .9, [(0, 1), (.55, .6), (.8, 1), (1.8, .9), (2.5, 0)]), (92, .6), 1.38, 3.0, .2); save('ptero2', canyon(x, r, .5, 1.1))
r = np.random.default_rng(3); x = roar(4.0, r, [(0, 0), (.5, .7), (1.5, .85), (2.2, 1), (3, .7), (4, 0)], [(0, 34), (1.2, 48), (2.2, 86), (3, 56), (4, 30)], [(0, 180), (1.2, 260), (2.2, 640), (3, 330), (4, 150)], gP, sP, (1.3, .55, .55, 1.5, [(0, 0), (1.2, .15), (2.1, 1), (2.9, .5), (4, 0)]), (38, .65), 1.5, 2.8, .14, .8); save('ptero3', canyon(x, r, .45, 1.2))
# ---- Archaeopteryx: big hunting bird. a rattling croak, then a rasping shriek; barks; a snarl
gA = [(K(480, 820, 900, 700, 460), 220, 1.2), (K(1200, 1700, 1800, 1500, 1200), 300, .9), (K(2700, 3300, 3400, 3100, 2700), 500, .4)]
sA = [(K(1400, 2500, 3000, 2400, 1500), 700, 1.0), (K(3400, 4300, 4700, 4000, 3300), 1000, .6), (K(6000, 6800, 7000, 6500, 6000), 1600, .2)]
r = np.random.default_rng(11); a = roar(1.15, r, [(0, 0), (.1, .7), (.8, .9), (1.15, .2)], [(0, 27), (.7, 33), (1.15, 62)], [(0, 300), (1.15, 500)], gA, sA, (1.5, .15, .5, .5, [(0, .2), (1.15, 1)]), (31, .4), 1.4, 3.2, .1, .3); b = roar(1.25, r, [(0, .3), (.06, 1), (.7, .9), (1.25, 0)], [(0, 90), (.3, 168), (1.25, 74)], [(0, 700), (.22, 1950), (.7, 1650), (1.25, 640)], gA, sA, (.75, 1.3, .6, .5, [(0, .6), (.15, 1), (.8, 1), (1.25, .2)]), (84, .62), 1.37, 3.0, .2); save('archaeo1', canyon(np.r_[a, b], r, .34, .8))
r = np.random.default_rng(12); q = [roar(d, r, [(0, 0), (.02, 1), (d * .5, .8), (d, 0)], [(0, 150 * k), (d * .3, 210 * k), (d, 82 * k)], [(0, 1100 * k), (d * .25, 2100 * k), (d, 700 * k)], gA, sA, (1.0, 1.1, .6, .5, [(0, 1), (d, .4)]), (70, .6), 1.44, 3.2, .18) for d, k in ((.3, 1), (.34, .92), (.72, .84))]; z = lambda s: np.zeros(int(s * SR)); save('archaeo2', canyon(np.r_[q[0], z(.12), q[1], z(.16), q[2]], r, .34, .8))
r = np.random.default_rng(13); x = roar(2.1, r, [(0, 0), (.3, .6), (1.2, 1), (1.7, .7), (2.1, 0)], [(0, 40), (.9, 58), (1.4, 120), (2.1, 46)], [(0, 500), (1.1, 900), (1.4, 1500), (2.1, 420)], gA, sA, (1.2, .6, 1.0, .7, [(0, .1), (1, .3), (1.4, 1), (2.1, 0)]), (46, .65), 1.4, 3.0, .2, .8); save('archaeo3', canyon(x, r, .32, .8))
# ---- a wingbeat you feel: air shoved aside, and the slap of skin
r = np.random.default_rng(21); n = int(1.25 * SR); t = np.arange(n) / SR; nz = r.standard_normal(n); e = np.exp(-((t - .34) / .17) ** 2); x = lowp(nz, 210, 3) * e * 9 + band(nz, 200, 900) * np.exp(-((t - .3) / .12) ** 2) * 1.3 + band(r.standard_normal(n), 900, 3600) * np.exp(-np.maximum(0, t - .44) / .035) * (t > .44) * .5 + np.sin(6.2832 * np.cumsum(62 - 30 * t) / SR) * e * .6; save('wingbeat', x)
# ---- Tyrannosaurus: not a scream but weight. a sub-bass bellow with a torn, wet upper voice, falling into a rattle
gR = [(K(150, 340, 420, 300, 150), 130, 1.5), (K(420, 760, 820, 620, 400), 200, .9), (K(1200, 1650, 1700, 1450, 1100), 380, .35)]
sR = [(K(520, 980, 1180, 860, 480), 420, 1.0), (K(1500, 2100, 2300, 1900, 1400), 700, .5), (K(3000, 3600, 3700, 3400, 3000), 1300, .16)]
if len(sys.argv) < 3 or 'rex' in sys.argv[2:]:
    r = np.random.default_rng(41); x = roar(3.9, r, [(0, 0), (.22, .75), (.8, 1), (2.2, 1), (3.0, .55), (3.9, 0)], [(0, 26), (.7, 58), (1.9, 52), (3, 34), (3.9, 21)], [(0, 130), (.6, 390), (1.2, 560), (2.1, 440), (3, 210), (3.9, 110)], gR, sR, (1.35, .75, .5, 2.0, [(0, 0), (.4, .5), (.9, 1), (2.2, .9), (3.1, .25), (3.9, 0)]), (41, .55), 1.41, 3.1, .15, .75); save('rex1', canyon(x, r, .5, 1.3))
    r = np.random.default_rng(42); x = roar(2.9, r, [(0, 0), (.06, .9), (.5, .8), (.75, .55), (1.0, 1), (2.0, .85), (2.9, 0)], [(0, 48), (.5, 34), (1.0, 72), (1.9, 46), (2.9, 24)], [(0, 520), (.5, 250), (1.0, 700), (1.8, 480), (2.9, 150)], gR, sR, (1.2, .95, .6, 1.6, [(0, .8), (.5, .4), (1.0, 1), (2.0, .8), (2.9, 0)]), (57, .6), 1.38, 3.2, .18, .7); save('rex2', canyon(x, r, .5, 1.25))
