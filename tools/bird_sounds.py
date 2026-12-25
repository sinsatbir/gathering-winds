#!/usr/bin/env python3
"""Gathering Winds: build each species' call file from recordings whose licence allows editing
(CC0, CC BY, CC BY-SA; never NC or ND), and write data/sounds/sounds.json.

    python3 tools/bird_sounds.py <source dir> <choices.json>

<source dir> holds xc/<id>.mp3 (xeno-canto) and inat/<id>.<ext> (iNaturalist).
<choices.json>: { key: { "hp": high-pass Hz, "sources": [ {src, id, who, lic, url, species?}, ... ] } }

Per species: decode, high-pass, find the calls (frames well above the recording's own noise floor,
merged across short gaps, 0.15-3.5 s long), keep the cleanest ones (best signal-to-noise, at most
5 per recording, up to 12 in all), even out their loudness, and join them with short silences into
one mono mp3; sounds.json lists each call as [start, duration] plus every recording used and its
licence, for the in-game credits.
"""
import json, os, subprocess, sys, tempfile
import numpy as np
from scipy import signal

SR = 32000
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'data', 'sounds')


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def events(x, hp, on_db=10):
    sos = signal.butter(4, [hp, min(11000, SR / 2 - 500)], 'bandpass', fs=SR, output='sos')
    y = signal.sosfiltfilt(sos, x)
    hop = int(0.01 * SR)
    fr = np.lib.stride_tricks.sliding_window_view(y, hop * 4)[::hop]
    e = 10 * np.log10(np.mean(fr ** 2, axis=1) + 1e-12)
    floor = np.percentile(e, 20)
    on = e > floor + on_db
    ev, i = [], 0
    while i < len(on):
        if on[i]:
            j = i
            while j < len(on) and (on[j] or (j + 25 < len(on) and on[j:j + 25].any())): j += 1
            ev.append((i, j)); i = j
        else: i += 1
    out = []
    for a, b in ev:
        d = (b - a) * hop / SR
        if 0.15 <= d <= 3.5:
            snr = float(np.percentile(e[a:b], 90) - floor)
            # calls are tonal or harmonic; wind, rain and handling noise are flat across frequencies
            seg = y[a * hop:b * hop + hop * 3]
            f, t, S = signal.spectrogram(seg, SR, nperseg=512, noverlap=256)
            band = (f >= hp) & (f <= 11000)
            P = S[band] + 1e-14
            flat = float(np.median(np.exp(np.mean(np.log(P), axis=0)) / np.mean(P, axis=0)))
            if flat > 0.3: continue
            out.append((snr - 20 * flat, a * hop, b * hop + hop * 3))
    return y, out


def build(key, cfg, srcdir):
    segs_audio, used = [], {}
    for s in cfg['sources']:
        p = os.path.join(srcdir, s['src'], s['file'])
        try: x = decode(p)
        except Exception as ex: print('  decode failed', p, ex); continue
        y, ev = events(x, cfg.get('hp', 300), cfg.get('on', 10))
        ev.sort(reverse=True)
        for snr, a, b in ev[:cfg.get('each', 5)]:
            if snr < cfg.get('snr', 14) or (b - a) / SR > cfg.get('longest', 9) or (b - a) / SR < cfg.get('shortest', 0): continue
            segs_audio.append((snr, y[max(0, a - 800):b + 800], s['id']))
    segs_audio.sort(key=lambda t: -t[0])
    segs_audio = segs_audio[:12]
    if not segs_audio: print(f'{key}: no clean calls found'); return None
    gap = np.zeros(int(0.3 * SR), np.float32)
    pieces, segs, t = [], [], 0.0
    for snr, a, sid in segs_audio:
        a = a.astype(np.float64)
        rms = np.sqrt(np.mean(a ** 2)) + 1e-9
        a = a * (0.12 / rms)
        pk = np.max(np.abs(a))
        if pk > 0.89: a *= 0.89 / pk
        f = int(0.015 * SR); w = np.ones(len(a)); w[:f] = np.linspace(0, 1, f); w[-f:] = np.linspace(1, 0, f)
        a = (a * w).astype(np.float32)
        segs.append([round(t, 3), round(len(a) / SR, 3)])
        pieces += [a, gap]; t += (len(a) + len(gap)) / SR
        used[sid] = True
    audio = np.concatenate(pieces)
    with tempfile.NamedTemporaryFile(suffix='.f32') as tf:
        audio.tofile(tf.name)
        subprocess.run(['ffmpeg', '-v', 'quiet', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', tf.name, '-b:a', '80k', os.path.join(OUT, key + '.mp3')], check=True)
    srcs = [{k: v for k, v in s.items() if k not in ('file',)} for s in cfg['sources'] if s['id'] in used]
    print([(q[2], round(len(q[1]) / SR, 2)) for q in segs_audio] if cfg.get('list') else '', f'{key}: {len(segs)} calls, {t:.1f} s, from {len(srcs)} recordings')
    return {'file': key + '.mp3', 'gain': 1.0, 'segs': segs, 'sources': srcs}


if __name__ == '__main__':
    srcdir, choices = sys.argv[1], json.load(open(sys.argv[2]))
    man_p = os.path.join(OUT, 'sounds.json')
    man = json.load(open(man_p))
    for key, cfg in choices.items():
        r = build(key, cfg, srcdir)
        if r: man[key] = r
    json.dump(man, open(man_p, 'w'), indent=1)
    bad = [(k, s.get('lic')) for k, v in man.items() for s in v.get('sources', []) if any(t in s.get('lic', '').lower() for t in ('nc', 'nd'))]
    print('still NC/ND:', bad)
