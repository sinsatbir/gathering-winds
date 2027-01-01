# Hong Kong: where every lane is at every moment, for hongkong_traffic.c; then a check of its timetable, and the parked cars that stand in a lane go.
#   hongkong_traffic.py <street dir> lanes | check
import sys, json, numpy as np
D = sys.argv[1] + '/'; J = json.load(open(D + 'street.json')); O = np.fromfile(D + 'street.bin', np.float32); DT = 0.2; DB = 0.4
def lane(s, n, f):      # exactly as streets.js lays it out
    q = O[s * 4:(s + n) * 4].reshape(-1, 4).astype(float); d = np.hypot(np.diff(q[:, 0]), np.diff(q[:, 2])); t = np.r_[0, np.cumsum(d * 2 / (q[1:, 3] + q[:-1, 3]))]; m = max(2, int(np.ceil(t[-1] / DB))); g = np.arange(m) * t[-1] / (m - 1); return np.stack([np.interp(g, t, q[:, k]) for k in range(3)], 1), t[-1], m
def where(Q, T, m, r):
    l = r / T * (m - 1); p = np.minimum(m - 2, np.floor(l).astype(int)); u = (l - p)[:, None]; P = Q[p] + (Q[p + 1] - Q[p]) * u; d = Q[np.minimum(m - 1, p + 2)] - Q[np.maximum(0, p - 1)]; return P, np.arctan2(d[:, 0], d[:, 2])
L = [lane(*r) for r in J['routes']]
if sys.argv[2] == 'lanes':
    RT = np.array(json.load(open(D + '../../meta.json'))['line'])[:, :2]
    with open(D + 'lanes.bin', 'wb') as f:
        f.write(np.int32(len(L)).tobytes())
        for (Q, T, m), x in zip(L, J['routes']):
            n = int(T / DT) + 1; W, h = where(Q, T, m, np.minimum(np.arange(n) * DT, T)); near = np.min(np.linalg.norm(W[::20, None, [0, 2]] - RT[None], axis=2), 1); f.write(np.int32([n, x[2], int(100 * np.mean(near < 130))]).tobytes()); f.write(np.float64(T).tobytes())
            for a in (W[:, 0], W[:, 1], W[:, 2], h): f.write(a.astype(np.float32).tobytes())
else:
    X = json.load(open(D + 'traffic.json')); C = X['c']; LEN = np.array([5.0, 9.1, 12, 9.1]); WID = np.array([1.9, 2.4, 2.5, 2.2]); from scipy.spatial import cKDTree; rng = np.random.default_rng(1); bad = tot = 0; worst = {}
    PL = {}; way = lambda z: np.r_[0, np.cumsum([v for ch in z for v in [.8 if ch >= 'a' else .4 if ch >= 'A' else 0] * (ord(ch) - (96 if ch >= 'a' else 64 if ch >= 'A' else 47))])]
    for t in rng.uniform(0, 5000, 60):
        A = []
        for i, R in enumerate(X['l']):
            Q, T, m = L[i]; 
            for q in range(0, len(R), 4):
                t0, c, sd = R[q:q + 3]; W = PL.setdefault(sd, way(R[q + 3])); w0 = (t - t0) % C
                while w0 < (len(W) - 1) * .8:
                    st = w0 / .8; k = min(len(W) - 2, int(st)); f = st - k; v0 = W[k + 1] - W[k]; vb = W[k] - W[k - 1] if k else v0; vn = W[k + 2] - W[k + 1] if k < len(W) - 2 else v0; ga = (vb + v0) / 2; gb = (v0 + vn) / 2; r = W[k] + ga * f + (gb - ga) * f * f / 2 + (v0 - (ga + gb) / 2) * f * f * (3 - 2 * f)
                    if r < T: P, h = where(Q, T, m, np.array([r])); A.append((*P[0], h[0], c, sd, i, round((t - t0 - w0) / C)))
                    w0 += C
        A = np.array(A); tot += len(A)
        for a, b in cKDTree(A[:, [0, 2]]).query_pairs(13):
            u, v = A[a], A[b]
            if abs(u[1] - v[1]) > 3.5 or (u[5] == v[5] and u[7] == v[7]): continue
            k = [int(u[4]), int(v[4])]; ax = [np.array([np.sin(q[3]), np.cos(q[3])]) for q in (u, v)]; d = v[[0, 2]] - u[[0, 2]]; c = abs(ax[0] @ ax[1]); s = abs(ax[0][0] * ax[1][1] - ax[0][1] * ax[1][0]); l = LEN[k] / 2; w = WID[k] / 2; hit = True
            for e in range(2): o = 1 - e; al = abs(d @ ax[e]); ac = abs(d[0] * ax[e][1] - d[1] * ax[e][0]); hit &= al < l[e] + l[o] * c + w[o] * s and ac < w[e] + l[o] * s + w[o] * c
            if hit: bad += 1; worst[(int(u[6]), int(v[6]))] = worst.get((int(u[6]), int(v[6])), 0) + 1
    print('vehicles at a time', tot / 60, 'pairs in one another per moment', bad / 60, sorted(worst.items(), key=lambda q: -q[1])[:8])
    # parked cars that stand in a lane are left out ("s" in traffic.json)
    n, c = J['cars']; S = O[n:n + c * 9].reshape(-1, 9); al = np.concatenate([l[0] for l in L]); hd = np.concatenate([where(Q, T, m, np.arange(m) * T / (m - 1))[1] for Q, T, m in L]); K = cKDTree(al[:, [0, 2]]); X['s'] = []
    for i, q in enumerate(S):
        for j in K.query_ball_point(q[[0, 2]], 6):
            d = al[j] - q[:3]; a = hd[j] - q[3]
            if abs(d[1]) < 2.5 and abs(d[0] * np.cos(q[3]) - d[2] * np.sin(q[3])) < .95 + .95 * abs(np.cos(a)) + 2.3 * abs(np.sin(a)) and abs(d[0] * np.sin(q[3]) + d[2] * np.cos(q[3])) < 2.3 + 2.3 * abs(np.cos(a)) + .95 * abs(np.sin(a)): X['s'].append(i); break
    json.dump(X, open(D + 'traffic.json', 'w'), separators=(',', ':')); print('parked cars left out', len(X['s']), 'of', c)
