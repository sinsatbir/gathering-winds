# The online copy of Hong Kong: shapes packed, without the big ready-made texture files (the page makes those itself from the small pictures)
import os, sys, gzip, json, shutil
S, M, D = '/home/claude/w/data/hongkong/', '/home/claude/gathering-winds/public/data/music/hongkong/', sys.argv[1]; n = b = 0
def put(src, rel, gz=False):
    global n, b
    p = os.path.join(D, rel); os.makedirs(os.path.dirname(p), exist_ok=True)
    if gz: p += '.gz'; open(p, 'wb').write(gzip.compress(open(src, 'rb').read(), 9, mtime=0))
    else: shutil.copyfile(src, p)
    n += 1; b += os.path.getsize(p)
for r, _, F in os.walk(S):
    for f in F:
        q = os.path.relpath(os.path.join(r, f), S)
        if f.endswith('.bc1') or f == 'atlasB.webp' or f == 'city.json' or f.startswith('.'): continue
        put(os.path.join(r, f), 'data/hongkong/' + q, gz=q.startswith(('city/geo/', 'city/ph/geo/')))
c = json.load(open(S + 'city/city.json')); c.pop('bc1', None); c['gz'] = 1; json.dump(c, open(D + '/data/hongkong/city/city.json', 'w'), separators=(',', ':'), ensure_ascii=False)
for f in os.listdir(M): put(M + f, 'data/music/hongkong/' + f)
print(n, 'files', round(b / 1e6, 1), 'MB')
c = json.load(open(S + 'city/ph/city.json')); c['gz'] = 1; json.dump(c, open(D + '/data/hongkong/city/ph/city.json', 'w'), separators=(',', ':'), ensure_ascii=False)
