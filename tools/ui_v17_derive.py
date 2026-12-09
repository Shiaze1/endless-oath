#!/usr/bin/env python3
"""
V1.7 — peças derivadas dos recortes (sem texto embutido), para que a interface
escreva o texto ao vivo:
  frame/plaque_clean.webp  placa do título sem as letras (corpo carmesim reaplicado)

    python3 -I tools/ui_v17_derive.py public/assets/ui/v17
"""
import sys
from pathlib import Path
from PIL import Image

root = Path(sys.argv[1])
im = Image.open(root / 'frame/plaque.webp').convert('RGBA')
out = im.copy()
strip = im.crop((40, 22, 70, 71))
x = 70
while x < 566:
    w = min(30, 566 - x)
    out.paste(strip.crop((0, 0, w, 49)), (x, 22))
    x += 30
out.save(root / 'frame/plaque_clean.webp', quality=90)
print('ok')

# Root medallion: circular soft mask so the painted links around it disappear
# (the tree draws its own links).
import numpy as np
r = Image.open(root / 'runes/root.webp').convert('RGBA')
w, hgt = r.size
yy, xx = np.mgrid[0:hgt, 0:w]
d = np.sqrt((xx - w / 2 + 0.5) ** 2 + (yy - hgt / 2 + 0.5) ** 2)
mask = np.clip((w * 0.47 - d) / 6, 0, 1)
a = np.asarray(r).copy()
a[..., 3] = (a[..., 3] * mask).astype('uint8')
Image.fromarray(a, 'RGBA').save(root / 'runes/root.webp', quality=90)
print('root ok')

# Backdrop pieces: soft edges so they melt into the CSS background.
def fade(path, l=0, r=0, t=0, b=0):
    im = Image.open(path).convert('RGBA')
    w, hh = im.size
    a = np.asarray(im).astype('float32')
    xx = np.arange(w)[None, :].repeat(hh, 0)
    yy = np.arange(hh)[:, None].repeat(w, 1)
    m = np.ones((hh, w), 'float32')
    if l: m *= np.clip(xx / l, 0, 1)
    if r: m *= np.clip((w - 1 - xx) / r, 0, 1)
    if t: m *= np.clip(yy / t, 0, 1)
    if b: m *= np.clip((hh - 1 - yy) / b, 0, 1)
    a[..., 3] *= m
    Image.fromarray(a.astype('uint8'), 'RGBA').save(path, quality=88)
fade(root / 'runes/castle.webp', l=50, r=50, t=40, b=20)
fade(root / 'runes/statue_l.webp', r=40, t=30, b=30)
print('backdrop ok')
