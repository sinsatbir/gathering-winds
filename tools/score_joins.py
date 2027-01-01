# Where the music player (src/player.js, Tape) goes over from one phrase file to the next. Both files hold the same music for about a second
# around a join, but a decoder that is handed the next file in mid-stream needs a moment to settle: heard at some places, lost at others.
# This tries every packet in that second as the browser would play it, and keeps the one that comes out nearest to the music.
#   python3 tools/score_joins.py   (needs av, numpy)  ->  public/data/music/joins.json: { piece: [seconds from each join, ...] }
import json, os, av, numpy as np
M = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public/data/music/'); SR = 48000; F = 960

def packets(f):
    c = av.open(f); s = c.streams.audio[0]; P = [(bytes(p), p.pts * float(p.time_base)) for p in c.demux(s) if p.size]; return P, bytes(s.codec_context.extradata)
def decode(P, ex, extra=None):
    d = av.CodecContext.create('libopus', 'r'); d.extradata = ex; out = []
    for b in P:
        for f in d.decode(av.Packet(b)): a = f.to_ndarray(); out.append(a.astype('f4') / (1 if a.dtype.kind == 'f' else 32768) if a.shape[0] == 2 else (a.reshape(-1, 2).T.astype('f4') / (1 if a.dtype.kind == 'f' else 32768)))
    return out
db = lambda x: 10 * np.log10(x + 1e-12)
res = {}; was = []; now = []
for m in 'kander crater normandy wonders lapland hongkong credits'.split():
    S = json.load(open(M + m + '/score.json')); pre = S['pre']
    for p in S['parts']:
        L = [(q[3] if len(q) > 3 else q[0], q[1]) for q in p['phrases']] + [tuple(p['tail'])]; out = []
        for (fa, la), (fb, lb) in zip(L, L[1:]):
            A, ea = packets(f'{M}{m}/{fa}'); B, eb = packets(f'{M}{m}/{fb}'); b0 = B[0][1]; clean = decode([x[0] for x in B[:70]], eb); n0 = len(clean[0][0]); skip = F - n0      # (the first frame comes out shorter: the encoder's lead-in)
            cross = '05x' in fb; best = None; cand = range(2, 5) if cross else range(2, 48)
            for k in cand:
                t = B[k][1] - pre                       # when packet k begins, from the join
                i = max(j for j, x in enumerate(A) if x[1] < la + pre + t - 1e-4)      # the old file's packet still sounding then
                got = decode([x[0] for x in A[max(0, i - 12):i + 1]] + [B[k - 1][0]] + [x[0] for x in B[k:k + 5]], ea)[-5:]; G = np.concatenate(got, 1); C = np.concatenate(clean[k:k + 5], 1)
                e = ((G - C) ** 2).mean(0).reshape(-1, 240).mean(1); lv = (C ** 2).mean(0).reshape(-1, 240).mean(1); q = float(np.max(db(e) - db(lv + 1e-7)) + 0.35 * np.max(db(e)))      # against the music there, and in itself
                r = (q, t, float(np.max(db(e) - db(lv + 1e-7))), float(np.max(db(e))))
                if k == (3 if not cross else 2): was.append(r[2:])
                if best is None or r[0] < best[0]: best = r
            out.append(round(best[1], 4)); now.append(best[2:])
        res[p['id']] = out; print(p['id'], out, 'worst', round(max(x[0] for x in now[-len(out):]), 1), 'dB')
json.dump(res, open(M + 'joins.json', 'w'), separators=(',', ':'))
for n, x in (('early, as before', was), ('chosen', now)): x = np.array(x); print(n, 'below the music: median %.1f, worst %.1f dB; in itself: median %.1f, worst %.1f dBFS' % (np.median(x[:, 0]), x[:, 0].max(), np.median(x[:, 1]), x[:, 1].max()))
