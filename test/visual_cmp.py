import sys, os
from PIL import Image, ImageChops
refs, cur = sys.argv[1], sys.argv[2]
bad = 0; n = 0
for f in sorted(os.listdir(refs)):
    if not f.endswith('.png'): continue
    p = os.path.join(cur, f)
    if not os.path.exists(p): print('MISSING', f); bad += 1; continue
    a = Image.open(os.path.join(refs, f)).convert('RGB'); b = Image.open(p).convert('RGB')
    if a.size != b.size: print('FAIL size', f, a.size, b.size); bad += 1; continue
    d = ImageChops.difference(a, b).convert('L')
    h = d.histogram(); tot = sum(h)
    mean = sum(i * c for i, c in enumerate(h)) / tot
    over = sum(h[40:]) / tot          # share of pixels that changed a lot
    n += 1
    if mean > 2.0 or over > 0.01:
        bad += 1; print(f'FAIL {f[:-4]:16} mean {mean:.2f} · {over*100:.1f}% px changed'); d.point(lambda v: min(255, v * 4)).save(os.path.join(cur, f[:-4] + '.diff.png'))
print(f'{n} compared · {bad} differ' + (' · FAIL' if bad else ' · ok'))
