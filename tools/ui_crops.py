#!/usr/bin/env python3
"""
V1.7 — recorta elementos individuais das artes conceituais (artes/*.png).

    python3 -I tools/ui_crops.py <pasta_das_artes> tools/specs/ui_v17.json public/assets/ui/v17 [--review out.png]

Nunca exporta uma tela inteira: cada item do spec é um elemento (ícone, baú,
ornamento, ilustração de um componente). Modos:
  keep    recorte como está (ilustrações com fundo próprio)
  keyout  remove o fundo do quadradinho por crescimento de região a partir das
          bordas (cores parecidas, sem atravessar o contorno escuro do pixel art)
  dark    torna transparente o que é mais escuro que `minLum` (ornamentos sobre fundo preto)
Saída: PNG RGBA, opcionalmente escalado (`scale`).
"""
from __future__ import annotations

import json
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image


def keyout(rgb: np.ndarray, tol: float, outline: float, ring: int) -> np.ndarray:
    h, w, _ = rgb.shape
    lum = rgb.mean(axis=2)
    bg = np.zeros((h, w), bool)
    q: deque[tuple[int, int]] = deque()
    for y in range(h):
        for x in range(w):
            if y < ring or x < ring or y >= h - ring or x >= w - ring:
                if lum[y, x] > outline * 0.6:
                    bg[y, x] = True
                    q.append((y, x))
    while q:
        y, x = q.popleft()
        c = rgb[y, x]
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx]:
                n = rgb[ny, nx]
                if lum[ny, nx] > outline and np.abs(n - c).max() < tol:
                    bg[ny, nx] = True
                    q.append((ny, nx))
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    # Dark outline pixels left touching only background are kept (they are the sprite outline).
    return alpha


def run(art_dir: Path, spec_path: Path, out_dir: Path, review: Path | None) -> None:
    spec = json.loads(spec_path.read_text())
    out_dir.mkdir(parents=True, exist_ok=True)
    cache: dict[str, Image.Image] = {}
    made: list[tuple[str, Image.Image]] = []
    for item in expand(spec["items"]):
        src = cache.setdefault(item["src"], Image.open(art_dir / item["src"]).convert("RGB"))
        box = tuple(item["box"])
        crop = src.crop(box)
        mode = item.get("mode", "keep")
        rgba = crop.convert("RGBA")
        if mode == "keyout":
            arr = np.asarray(crop).astype(float)
            a = keyout(arr, item.get("tol", 26), item.get("outline", 24), item.get("ring", 2))
            rgba.putalpha(Image.fromarray(a))
        elif mode == "dark":
            arr = np.asarray(crop).astype(float)
            lum = arr.max(axis=2)
            lo, hi = item.get("minLum", 30), item.get("maxLum", 70)
            a = np.clip((lum - lo) / max(1, hi - lo) * 255, 0, 255).astype(np.uint8)
            rgba.putalpha(Image.fromarray(a))
        if "scale" in item:
            s = item["scale"]
            rgba = rgba.resize((round(rgba.width * s), round(rgba.height * s)), Image.LANCZOS)
        # Opaque illustrations go out as WebP (much smaller); cut-outs stay PNG.
        ext = "webp" if mode == "keep" else "png"
        dest = out_dir / f"{item['id']}.{ext}"
        dest.parent.mkdir(parents=True, exist_ok=True)
        if ext == "webp":
            rgba.convert("RGB").save(dest, quality=88, method=6)
        else:
            rgba.save(dest, optimize=True)
        made.append((item["id"], rgba))
    print(f"{len(made)} recortes em {out_dir}")
    if review:
        cols = 10
        cell = 120
        rows = (len(made) + cols - 1) // cols
        sheet = Image.new("RGBA", (cols * cell, rows * (cell + 14)), (40, 40, 48, 255))
        checker = Image.new("RGBA", (cell, cell), (90, 90, 100, 255))
        for i in range(0, cell, 10):
            for j in range(0, cell, 10):
                if (i // 10 + j // 10) % 2:
                    checker.paste((60, 60, 70, 255), (i, j, i + 10, j + 10))
        from PIL import ImageDraw

        d = ImageDraw.Draw(sheet)
        for k, (name, im) in enumerate(made):
            x, y = (k % cols) * cell, (k // cols) * (cell + 14)
            sheet.paste(checker, (x, y))
            t = im.copy()
            t.thumbnail((cell - 4, cell - 4))
            sheet.alpha_composite(t, (x + (cell - t.width) // 2, y + (cell - t.height) // 2))
            d.text((x + 2, y + cell), name.split("/")[-1][:18], fill=(230, 230, 230, 255))
        sheet.save(review)


def expand(items: list[dict]) -> list[dict]:
    """`grid` entries: one box per (col,row) from gap lists, with ids from `names`."""
    out: list[dict] = []
    for it in items:
        if "grid" not in it:
            out.append(it)
            continue
        g = it["grid"]
        xs, ys, inset = g["xs"], g["ys"], g.get("inset", 6)
        names = it["names"]
        k = 0
        for r in range(len(ys) - 1):
            for c in range(len(xs) - 1):
                if k >= len(names):
                    break
                name = names[k]
                k += 1
                if not name:
                    continue
                base = {key: v for key, v in it.items() if key not in ("grid", "names", "prefix")}
                base["id"] = it.get("prefix", "") + name
                base["box"] = [round(xs[c] + inset), round(ys[r] + inset), round(xs[c + 1] - inset), round(ys[r + 1] - inset)]
                out.append(base)
    return out


if __name__ == "__main__":
    args = sys.argv[1:]
    rev = None
    if "--review" in args:
        i = args.index("--review")
        rev = Path(args[i + 1])
        del args[i : i + 2]
    run(Path(args[0]), Path(args[1]), Path(args[2]), rev)
