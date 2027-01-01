# Hong Kong: the small copies of all the photo sheets (a/) laid out on a few large sheets, one layer each: everything that is not close by is then drawn at one go.
#   hongkong_pack.py <city dir>   last of the steps -> p/<layer>.webp (2048 x 2048), in city.json: "sheets", and for each picture "r": [layer, x, y, w, h]
import sys, json, os, shutil, numpy as np, cv2
D = sys.argv[1]; J = json.load(open(D + '/city.json')); S = 2048; shutil.rmtree(D + '/p', ignore_errors=True); os.makedirs(D + '/p'); L = []; ground = {p['t'] for p in J['parts'] if p['k'] == 3}
for i in ground:      # (ground is seen from far and wide: twice as fine)
    b = cv2.imread(f'{D}/b/{i}.webp'); b = cv2.imread(f'{D}/a/{i}.webp') if b is None else b; cv2.imwrite(f'{D}/a/{i}.webp', cv2.resize(b, (1024, 820), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 84]); J['pics'][i]['a'] = [1024, 820]
order = sorted((i for i, p in enumerate(J['pics']) if 'a' in p), key=lambda i: (-J['pics'][i]['a'][1], -J['pics'][i]['a'][0])); up = lambda v: (v + 31) // 32 * 32
sheets = []; x = y = row = 0; cur = None
for i in order:
    w, h = J['pics'][i]['a']; W, H = up(w), up(h)
    if x + W > S: x = 0; y += row; row = 0
    if cur is None or y + H > S: cur = np.zeros((S, S, 3), np.uint8); sheets.append(cur); x = y = row = 0
    a = cv2.imread(f'{D}/a/{i}.webp')
    if a is None: a = np.full((h, w, 3), 128, np.uint8)
    a = a if a.shape[:2] == (h, w) else cv2.resize(a, (w, h)); cur[y:y + H, x:x + W] = cv2.copyMakeBorder(a, 0, H - h, 0, W - w, cv2.BORDER_REPLICATE); J['pics'][i]['r'] = [len(sheets) - 1, x, y, w, h]; x += W; row = max(row, H)
for k, s in enumerate(sheets): cv2.imwrite(f'{D}/p/{k}.webp', s, [cv2.IMWRITE_WEBP_QUALITY, 82])
J['sheets'] = len(sheets); json.dump(J, open(D + '/city.json', 'w'), separators=(',', ':')); print(len(sheets), 'sheets', sum(os.path.getsize(f'{D}/p/{k}.webp') for k in range(len(sheets))) / 1e6, 'MB')
