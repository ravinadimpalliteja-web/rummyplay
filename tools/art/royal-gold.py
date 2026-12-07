"""Bakes the gold Royal Marble pieces for the Chess game art (web/public/art/royal/{P,B,R,N}.webp).
Source: the Royal Marble piece set (web/public/chess/marble/royal/w*.webp). Each piece is recoloured to the art's
gold, cleaned (no pale fringe, no dark specks) and given a thin dark-gold outline like the drawn pieces.
Run after changing the source pieces:  python3 tools/art/royal-gold.py   (needs Pillow and numpy),
then  node tools/art/export-art.mjs  to refresh web/public/art/chess.svg. """
import os
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
SRC = os.path.join(ROOT, 'web/public/chess/marble/royal')
OUT = os.path.join(ROOT, 'web/public/art/royal')
STOPS = [(0, (58, 34, 2)), (0.25, (120, 76, 6)), (0.5, (190, 132, 20)), (0.72, (236, 186, 70)), (0.88, (255, 226, 140)), (1, (255, 250, 222))]


def gold(path):
    src = Image.open(path).convert('RGBA')
    src = src.resize((src.width * 3, src.height * 3), Image.LANCZOS)
    a = np.array(src).astype(float)
    lum = 0.3 * a[..., 0] + 0.59 * a[..., 1] + 0.11 * a[..., 2]
    # drop the small dark specks but keep the long veins: median, then a little blur blended in
    med = Image.fromarray(lum.clip(0, 255).astype('uint8'), 'L').filter(ImageFilter.MedianFilter(7))
    soft = med.filter(ImageFilter.GaussianBlur(2))
    L = (0.7 * np.array(med).astype(float) + 0.3 * np.array(soft).astype(float)) / 255
    L = np.clip((L - 0.28) / 0.7, 0, 1) ** 1.3
    rgb = np.zeros(a.shape[:2] + (3,))
    for c in range(3):
        rgb[..., c] = np.interp(L, [s[0] for s in STOPS], [s[1][c] for s in STOPS])
    # clean edge: hard mask, pulled in a little, softly feathered
    mask = Image.fromarray(((a[..., 3] > 110) * 255).astype('uint8'), 'L')
    mask = mask.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.6))
    body = ImageEnhance.Contrast(Image.fromarray(rgb.astype('uint8'), 'RGB')).enhance(1.08)
    body.putalpha(mask)
    ring = mask.point(lambda v: 255 if v > 20 else 0).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(1.4))
    out = Image.new('RGBA', body.size, (92, 58, 6, 0))
    out.putalpha(ring)
    out.alpha_composite(body)
    return out.crop(out.getbbox())


os.makedirs(OUT, exist_ok=True)
for p in 'PBRN':
    im = gold(os.path.join(SRC, f'w{p}.webp'))
    im.save(os.path.join(OUT, f'{p}.webp'), 'WEBP', quality=86, method=6)
    print(p, im.size, os.path.getsize(os.path.join(OUT, f'{p}.webp')), 'bytes')
