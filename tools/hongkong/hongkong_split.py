# Hong Kong, very last step: geo.bin in pieces of 32 MB (geo/<k>.bin; no host takes files of 150 MB):  hongkong_split.py <city dir>
import sys, os, json
D = sys.argv[1]; B = 33554432; os.makedirs(D + '/geo', exist_ok=True); k = 0
with open(D + '/geo.bin', 'rb') as f:
    while (b := f.read(B)): open(f'{D}/geo/{k}.bin', 'wb').write(b); k += 1
J = json.load(open(D + '/city.json')); assert os.path.getsize(D + '/geo.bin') == J['verts'] * 16 + J['inds'] * 4; J['geo'] = k; json.dump(J, open(D + '/city.json', 'w'), separators=(',', ':')); print(k, 'pieces')
