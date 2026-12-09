#!/usr/bin/env python3
"""
Builds a standard character board (prancha padrão, 192x192 frames, 8x11)
from poses picked by hand on a concept sheet or a loose sprite grid.

The poses are listed in a JSON spec (see tools/specs/). Nothing is guessed
from the layout: each frame is a box drawn by a person on the source image.
For each box the tool:
  1. removes the background (`dark-flood`: flat dark backdrop with smoke,
     cut at the sprite's dark outline; `key`: solid chroma colour such as
     magenta, with despill);
  2. keeps the main body plus detached pieces (effects, arrows) that do not
     touch the box sides (those belong to the neighbouring pose);
  3. scales every frame by the same factor, so the reference animation
     (`scaleFrom`, usually idle) stands `bodyHeight` px tall;
  4. puts the feet on the board pivot (96, 184) and the hips on x = 96,
     plus an optional per-frame [dx, dy] nudge from the spec.

Usage:
  python3 tools/concept_to_sheet.py SPEC.json SOURCE.png OUT.png [--review REVIEW.png]

Requires Pillow, numpy and scipy (tooling only; not part of the game build).
"""
import argparse
import json
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ANIMATIONS = ['idle', 'walk', 'run', 'attack', 'shoot', 'cast', 'skill', 'block', 'dodge', 'hurt', 'death']
FRAME, COLS = 192, 8
PIVOT = (96, 184)


def background_mask(rgb: np.ndarray, bg: dict) -> np.ndarray:
    """True where the pixel is background."""
    mode = bg['mode']
    if mode == 'key':
        key = np.array(bg['color'], float)
        dist = np.abs(rgb - key).sum(axis=2)
        return dist <= bg.get('tolerance', 90)
    if mode == 'dark-flood':
        lum = rgb.mean(axis=2)
        sat = rgb.max(axis=2) - rgb.min(axis=2)
        grad = np.zeros(lum.shape)
        for ax in (0, 1):
            d = np.abs(np.diff(rgb, axis=ax)).sum(axis=2)
            if ax == 0:
                grad[1:, :] = np.maximum(grad[1:, :], d)
                grad[:-1, :] = np.maximum(grad[:-1, :], d)
            else:
                grad[:, 1:] = np.maximum(grad[:, 1:], d)
                grad[:, :-1] = np.maximum(grad[:, :-1], d)
        min_lum = np.full(lum.shape, float(bg['minLum']))
        for zone in bg.get('zones', []):  # darker corners of the backdrop
            x0, y0, x1, y1 = zone['rect']
            min_lum[y0:y1, x0:x1] = zone['minLum']
        flat = (lum >= min_lum) & (lum < bg.get('maxLum', 75)) & (grad < bg['maxGrad']) & (sat < bg.get('maxSat', 40))
        lab, n = nd.label(flat)
        sizes = nd.sum(np.ones_like(lum), lab, range(1, n + 1))
        keep = np.zeros(n + 1, bool)
        keep[1:] = sizes > bg.get('minRegion', 4000)
        mask = nd.binary_closing(keep[lab], iterations=1)
        for x0, y0, x1, y1 in bg.get('erase', []):  # hand-checked leftovers of the backdrop
            mask[y0:y1, x0:x1] = True
        return mask
    raise SystemExit(f'fundo desconhecido: {mode}')


def despill(rgba: np.ndarray, bg: dict) -> np.ndarray:
    """Pulls chroma-key colour out of edge pixels (magenta fringe)."""
    if bg['mode'] != 'key':
        return rgba
    out = rgba.astype(float)
    r, g, b = out[..., 0], out[..., 1], out[..., 2]
    # magenta spill: red and blue both above green
    spill = np.minimum(r, b) - g
    m = spill > 0
    out[..., 0] = np.where(m, r - spill * 0.6, r)
    out[..., 2] = np.where(m, b - spill * 0.6, b)
    return np.clip(out, 0, 255).astype(np.uint8)


def cut_frame(rgb: np.ndarray, bgmask: np.ndarray, box, min_piece: int):
    x0, y0, x1, y1 = box
    fg = ~bgmask[y0:y1, x0:x1]
    lab, n = nd.label(fg, structure=np.ones((3, 3)))
    if n == 0:
        raise SystemExit(f'quadro vazio em {box}')
    sizes = nd.sum(fg, lab, range(1, n + 1))
    main = int(np.argmax(sizes)) + 1
    keep = lab == main
    h, w = fg.shape
    crop = rgb[y0:y1, x0:x1]
    body_rows = np.nonzero((lab == main).any(axis=1))[0]
    feet_band = body_rows.max() - 0.06 * (body_rows.max() - body_rows.min())
    for i, s in enumerate(nd.find_objects(lab), start=1):
        if i == main or sizes[i - 1] < min_piece:
            continue
        touches = s[1].start == 0 or s[1].stop == w or s[0].start == 0 or s[0].stop == h
        piece = lab == i
        # dark crumbs at foot level are the painted ground shadow, not the character
        shadow = s[0].start >= feet_band and crop[piece].mean() < 45
        if not touches and not shadow:
            keep |= piece
    alpha = keep.astype(np.uint8) * 255
    rgba = np.dstack([rgb[y0:y1, x0:x1].astype(np.uint8), alpha])
    body = lab == main
    ys, xs = np.nonzero(body)
    top, bottom = ys.min(), ys.max()
    height = bottom - top + 1
    band = (ys >= top + 0.55 * height) & (ys <= top + 0.70 * height)
    hip_x = xs[band].mean() if band.any() else xs.mean()
    return rgba, {'top': int(top), 'bottom': int(bottom), 'height': int(height), 'hipX': float(hip_x)}


def save_indexed(sheet: Image.Image, path: str) -> None:
    """Saves as an indexed PNG: 255 colours for the art + one fully transparent
    entry, so alpha stays strictly 0/255 and the file is ~4x smaller."""
    arr = np.asarray(sheet)
    opaque = arr[..., 3] > 0
    rgb = Image.fromarray(arr[..., :3].copy(), 'RGB')
    pal = rgb.quantize(colors=255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    idx = np.asarray(pal).copy()
    idx[~opaque] = 255
    out = Image.fromarray(idx.astype(np.uint8), 'P')
    palette = pal.getpalette()[: 255 * 3] + [0, 0, 0]
    out.putpalette(palette)
    out.info['transparency'] = 255
    out.save(path, optimize=True, transparency=255)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('spec')
    ap.add_argument('source')
    ap.add_argument('out')
    ap.add_argument('--review')
    args = ap.parse_args()

    spec = json.load(open(args.spec, encoding='utf-8'))
    rgb = np.asarray(Image.open(args.source).convert('RGB')).astype(float)
    bgmask = background_mask(rgb, spec['background'])
    min_piece = spec.get('minPiece', 20)
    body_h = spec.get('bodyHeight', 144)

    cuts = {}
    for anim, frames in spec['animations'].items():
        if anim not in ANIMATIONS:
            raise SystemExit(f'animação desconhecida: {anim}')
        if len(frames) > COLS:
            raise SystemExit(f'{anim}: {len(frames)} quadros (máx. {COLS})')
        cuts[anim] = [(cut_frame(rgb, bgmask, f['box'], min_piece), f) for f in frames]

    ref = spec.get('scaleFrom', 'idle')
    ref_h = float(np.median([m['height'] for (_, m), _ in cuts[ref]]))
    scale = body_h / ref_h
    resample = Image.NEAREST if spec.get('resample') == 'nearest' else Image.LANCZOS

    sheet = Image.new('RGBA', (FRAME * COLS, FRAME * len(ANIMATIONS)), (0, 0, 0, 0))
    report = {'scale': round(scale, 4), 'referenceHeight': ref_h, 'clipped': []}
    for anim, items in cuts.items():
        row = ANIMATIONS.index(anim)
        for col, ((rgba, m), f) in enumerate(items):
            rgba = despill(rgba, spec['background'])
            img = Image.fromarray(rgba, 'RGBA')
            # premultiply so resampling does not drag background colour into edges
            pm = np.asarray(img).astype(float)
            pm[..., :3] *= pm[..., 3:4] / 255
            w, h = img.size
            nw, nh = max(1, round(w * scale)), max(1, round(h * scale))
            chans = [Image.fromarray(pm[..., i].astype(np.uint8)).resize((nw, nh), resample) for i in range(4)]
            arr = np.dstack([np.asarray(c).astype(float) for c in chans])
            a = arr[..., 3]
            with np.errstate(invalid='ignore', divide='ignore'):
                arr[..., :3] = np.where(a[..., None] > 0, arr[..., :3] * 255 / a[..., None], 0)
            arr[..., 3] = np.where(a >= 128, 255, 0)
            frame_img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')
            dx, dy = f.get('nudge', [0, 0])
            ox = round(PIVOT[0] - m['hipX'] * scale) + dx
            oy = round(PIVOT[1] - (m['bottom'] + 1) * scale) + dy
            cell = Image.new('RGBA', (FRAME, FRAME), (0, 0, 0, 0))
            cell.paste(frame_img, (ox, oy), frame_img)
            inside = np.asarray(cell)[..., 3].astype(bool).sum()
            total = (np.asarray(frame_img)[..., 3] > 0).sum()
            if inside < total:
                report['clipped'].append(f'{anim}[{col}]: {total - inside} px fora do quadro')
            sheet.alpha_composite(cell, (col * FRAME, row * FRAME))

    save_indexed(sheet, args.out)
    if args.review:
        rev = Image.new('RGBA', sheet.size, (24, 20, 30, 255))
        rev.alpha_composite(sheet)
        d = ImageDraw.Draw(rev)
        for r in range(len(ANIMATIONS)):
            for c in range(COLS):
                x, y = c * FRAME, r * FRAME
                d.rectangle([x, y, x + FRAME - 1, y + FRAME - 1], outline=(80, 70, 90, 255))
                d.line([x, y + PIVOT[1], x + FRAME, y + PIVOT[1]], fill=(200, 60, 60, 255))
                d.line([x + PIVOT[0], y, x + PIVOT[0], y + FRAME], fill=(60, 160, 200, 120))
                d.line([x, y + PIVOT[1] - body_h, x + FRAME, y + PIVOT[1] - body_h], fill=(200, 200, 60, 255))
        rev.convert('RGB').save(args.review)
    json.dump(report, sys.stdout, ensure_ascii=False, indent=1)
    print()
    return 0


if __name__ == '__main__':
    sys.exit(main())
