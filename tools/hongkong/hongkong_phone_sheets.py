# Hong Kong for phones: the photo sheets at half width.   hongkong_phone_sheets.py <city dir>   p/N.webp -> ph/p/N.webp (1024 x 1024)
import sys, os, json, cv2
D = sys.argv[1]; n = json.load(open(D + '/city.json'))['sheets']; os.makedirs(D + '/ph/p', exist_ok=True); t = 0
for i in range(n):
    a = cv2.imread(f'{D}/p/{i}.webp'); b = cv2.resize(a, (1024, 1024), interpolation=cv2.INTER_AREA); cv2.imwrite(f'{D}/ph/p/{i}.webp', b, [cv2.IMWRITE_WEBP_QUALITY, 82]); t += os.path.getsize(f'{D}/ph/p/{i}.webp')
print(n, 'sheets', t / 1e6, 'MB')
