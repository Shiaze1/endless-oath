"""Folha de revisão de arte para a direção de arte (V1.8).

Gera, para um conjunto de assets (PNG/WebP), uma folha de contato e um relatório
com métricas objetivas que ajudam a barrar arte "simples demais" ou "genérica":

- recorte: o objeto encosta na borda da área (possível corte) ou sobra margem demais;
- transparência: fundo opaco, halo de fundo preto ou cor-chave residual;
- riqueza: número de cores distintas e área ocupada (ícone minimalista = poucas cores);
- pixel art: proporção de pixels "intermediários" (suavização/interpolação);
- recolor: assets com a mesma silhueta (máscara alfa) e só a cor trocada.

Uso:
  python3 -I tools/art/review_sheet.py <saida_dir> <arquivo_ou_pasta>... [--scale 4] [--label nome]

Saídas: <saida_dir>/<label>_sheet.png (fundo xadrez, escala inteira, sem suavização),
<saida_dir>/<label>_dark.png (sobre o fundo dos painéis do jogo) e <saida_dir>/<label>_report.json.
"""
import json
import pathlib
import sys

import numpy as np
from PIL import Image, ImageDraw

PANEL_BG = (22, 17, 18, 255)  # fundo dos painéis do jogo (#161112)


def load(p: pathlib.Path) -> Image.Image:
    return Image.open(p).convert('RGBA')


def mask_hash(im: Image.Image, n: int = 16) -> np.ndarray:
    a = np.array(im.split()[3])
    ys, xs = np.nonzero(a > 40)
    if len(xs) == 0:
        return np.zeros((n, n), bool)
    crop = Image.fromarray(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]).resize((n, n), Image.NEAREST)
    return np.array(crop) > 40


def metrics(im: Image.Image) -> dict:
    arr = np.array(im)
    a = arr[..., 3]
    h, w = a.shape
    solid = a > 40
    cov = float(solid.mean())
    out: dict = {'size': [w, h], 'coverage': round(cov, 3)}
    if not solid.any():
        out['issues'] = ['vazio']
        return out
    ys, xs = np.nonzero(solid)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    out['bbox'] = [int(x0), int(y0), int(x1), int(y1)]
    issues = []
    if x0 == 0 or y0 == 0 or x1 == w - 1 or y1 == h - 1:
        issues.append('encosta na borda (possível corte)')
    fill = ((x1 - x0 + 1) * (y1 - y0 + 1)) / (w * h)
    if fill < 0.35:
        issues.append(f'objeto pequeno na área ({fill:.0%})')
    if (a == 255).all():
        issues.append('sem transparência (fundo opaco)')
    rgb = arr[..., :3][solid]
    colors = len({tuple(c) for c in rgb[:, :3] // 8})
    out['colors'] = colors
    if colors < 12:
        issues.append(f'poucas cores ({colors}): risco de ícone minimalista')
    semi = ((a > 10) & (a < 245)).sum() / max(1, solid.sum())
    out['semi_alpha'] = round(float(semi), 3)
    if semi > 0.25:
        issues.append(f'muita borda semitransparente ({semi:.0%}): suavização/halo')
    # halo escuro: anel externo quase preto e fino em volta do objeto
    edge = solid & ~np.pad(solid, 1)[2:, 1:-1] | solid & ~np.pad(solid, 1)[:-2, 1:-1]
    if edge.any():
        lum = arr[..., :3][edge].mean(axis=1)
        out['edge_dark'] = round(float((lum < 12).mean()), 3)
    # pixels "intermediários": vizinhos horizontais com diferença pequena porém não nula (gradiente suave)
    g = arr[..., :3].astype(int).sum(axis=2)
    d = np.abs(np.diff(g, axis=1))[solid[:, 1:] & solid[:, :-1]]
    if d.size:
        soft = float(((d > 0) & (d < 18)).mean())
        out['soft_gradient'] = round(soft, 3)
        if soft > 0.55:
            issues.append(f'gradiente suave demais ({soft:.0%}): pode ser render/interpolação, não pixel art')
    out['issues'] = issues
    return out


def checker(w: int, h: int, s: int = 8) -> Image.Image:
    im = Image.new('RGBA', (w, h), (60, 60, 64, 255))
    d = ImageDraw.Draw(im)
    for y in range(0, h, s):
        for x in range((y // s % 2) * s, w, 2 * s):
            d.rectangle([x, y, x + s - 1, y + s - 1], fill=(88, 88, 94, 255))
    return im


def sheet(items: list[tuple[str, Image.Image]], scale: int, bg: str) -> Image.Image:
    cell = max(max(im.size) for _, im in items) * scale + 12
    cols = max(1, min(8, 1600 // cell))
    rows = (len(items) + cols - 1) // cols
    W, H = cols * cell, rows * (cell + 16)
    out = checker(W, H) if bg == 'checker' else Image.new('RGBA', (W, H), PANEL_BG)
    d = ImageDraw.Draw(out)
    for i, (name, im) in enumerate(items):
        x, y = (i % cols) * cell, (i // cols) * (cell + 16)
        big = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
        out.alpha_composite(big, (x + (cell - big.width) // 2, y + (cell - big.height) // 2))
        d.text((x + 3, y + cell), name[-24:], fill=(235, 225, 200, 255))
    return out


def main(argv: list[str]) -> int:
    if len(argv) < 2:
        print(__doc__)
        return 2
    scale, label, paths = 4, 'review', []
    it = iter(argv[1:])
    for a in it:
        if a == '--scale':
            scale = int(next(it))
        elif a == '--label':
            label = next(it)
        else:
            p = pathlib.Path(a)
            paths += sorted(q for q in p.rglob('*') if q.suffix in ('.png', '.webp')) if p.is_dir() else [p]
    out_dir = pathlib.Path(argv[0])
    out_dir.mkdir(parents=True, exist_ok=True)
    items = [(p.stem if p.parent.name in ('', '.') else f'{p.parent.name}/{p.stem}', load(p)) for p in paths]
    report = {name: metrics(im) for name, im in items}
    # recolor: mesma máscara (≥ 92% igual) com nomes diferentes
    hashes = {name: mask_hash(im) for name, im in items}
    names = list(hashes)
    pairs = []
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            sim = float((hashes[a] == hashes[b]).mean())
            if sim >= 0.92:
                pairs.append([a, b, round(sim, 3)])
                report[a].setdefault('issues', []).append(f'mesma silhueta que {b} ({sim:.0%}): possível recolor')
                report[b].setdefault('issues', []).append(f'mesma silhueta que {a} ({sim:.0%}): possível recolor')
    sheet(items, scale, 'checker').save(out_dir / f'{label}_sheet.png')
    sheet(items, scale, 'dark').save(out_dir / f'{label}_dark.png')
    flagged = {k: v['issues'] for k, v in report.items() if v.get('issues')}
    (out_dir / f'{label}_report.json').write_text(json.dumps({'assets': report, 'recolor_pairs': pairs, 'flagged': flagged}, ensure_ascii=False, indent=1))
    print(f'{len(items)} assets, {len(flagged)} com alertas, {len(pairs)} pares de mesma silhueta -> {out_dir}/{label}_*')
    return 0


if __name__ == '__main__':
    raise SystemExit(main(sys.argv[1:]))
