"""Pixelização autoral (V1.8): transforma um desenho de referência em pixel art de verdade.

As pranchas da V1.8 são ilustrações "estilo pixel" (traço borrado, sem grade e
alfa com halo). Este módulo redesenha cada peça numa grade nativa pequena:

1. máscara binária (alfa da prancha, ou fundo do ladrilho removido por flood fill a partir da borda);
2. redução para a grade nativa (média por bloco, alfa por maioria);
3. paleta controlada (k-means, 10–16 cores por peça) com contraste reforçado;
4. limpeza (pixels soltos, buracos de 1 px);
5. contorno seletivo de 1 px (tom escuro da própria peça, não preto puro);
6. exportação em escala inteira (vizinho mais próximo).

Nada é interpolado na exportação e nenhum preto é removido globalmente.
"""
from __future__ import annotations

import numpy as np
from PIL import Image
from scipy import ndimage as nd


def object_mask_alpha(rgba: np.ndarray, thr: int = 110) -> np.ndarray:
    return rgba[..., 3] >= thr


def object_mask_tile(rgba: np.ndarray, tol: float = 34.0, inset: int = 0) -> np.ndarray:
    """Fundo do ladrilho: região conectada à borda, de cor próxima às cores da borda."""
    rgb = rgba[..., :3].astype(float)
    h, w = rgb.shape[:2]
    border = np.concatenate([rgb[inset, :], rgb[h - 1 - inset, :], rgb[:, inset], rgb[:, w - 1 - inset]])
    # algumas cores de referência da borda (o fundo tem vinheta)
    refs = border[np.linspace(0, len(border) - 1, 24).astype(int)]
    dist = np.min(np.linalg.norm(rgb[..., None, :] - refs[None, None], axis=-1), axis=-1)
    lum = rgb.mean(axis=2)
    bgish = (dist < tol) | (lum < 26)
    lab, _ = nd.label(bgish)
    edge_labels = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge_labels))
    obj = ~bg & (rgba[..., 3] > 100)
    return obj


def seg_tile(rgba: np.ndarray, tol: float = 25.0, dark: float = 0.9, open_r: int = 1, edge: int = 3) -> np.ndarray:
    """Símbolo sobre ladrilho com vinheta: o fundo cresce a partir da borda por cores parecidas
    com as da borda e para no contorno escuro do desenho (que vira barreira)."""
    rgb = rgba[..., :3].astype(float)
    h, w = rgb.shape[:2]
    lum = rgb @ np.array([0.3, 0.59, 0.11])
    ring = np.zeros((h, w), bool)
    ring[:edge] = ring[-edge:] = True
    ring[:, :edge] = ring[:, -edge:] = True
    bl = np.median(lum[ring])
    bp, bpl = rgb[ring], lum[ring]
    bp = bp[bpl <= np.quantile(bpl, 0.9)]  # ignora sobras da moldura dourada
    refs = bp[np.argsort(bp.sum(1))[np.linspace(0, len(bp) - 1, 16).astype(int)]]
    dist = np.min(np.linalg.norm(rgb[..., None, :] - refs[None, None], axis=-1), axis=-1)
    barrier = lum < max(18.0, bl * dark)
    lab, _ = nd.label((dist < tol) & ~barrier)
    edge_labels = set(np.unique(lab[ring])) - {0}
    obj = ~np.isin(lab, list(edge_labels))
    obj = nd.binary_fill_holes(obj)
    if open_r:
        obj = nd.binary_opening(obj, iterations=open_r)
    return drop_border_bits(largest_parts(obj, 0.05), edge)


def drop_border_bits(mask: np.ndarray, edge: int = 3) -> np.ndarray:
    """Descarta pedaços que encostam na borda do ladrilho (cantos da moldura, vinheta) e não são a peça principal."""
    lab, n = nd.label(mask)
    if n < 2:
        return mask
    sizes = nd.sum(mask, lab, range(1, n + 1))
    main = int(np.argmax(sizes)) + 1
    ring = np.zeros_like(mask)
    ring[:edge + 2] = ring[-edge - 2:] = True
    ring[:, :edge + 2] = ring[:, -edge - 2:] = True
    touch = set(np.unique(lab[ring & mask])) - {0, main}
    return mask & ~np.isin(lab, list(touch))


def drop_corner_marks(mask: np.ndarray, box=(0.6, 0.45), max_ratio: float = 0.18) -> np.ndarray:
    """Remove as setinhas de "aumento" que a prancha desenhou no canto inferior direito
    (indicador de interface, não faz parte do símbolo)."""
    lab, n = nd.label(mask)
    if n < 2:
        return mask
    h, w = mask.shape
    sizes = nd.sum(mask, lab, range(1, n + 1))
    out = mask.copy()
    for i, sl in enumerate(nd.find_objects(lab)):
        if sl[1].start >= w * box[0] and sl[0].start >= h * box[1] and sizes[i] <= sizes.max() * max_ratio:
            out[lab == i + 1] = False
    return out


def largest_parts(mask: np.ndarray, keep_ratio: float = 0.04) -> np.ndarray:
    lab, n = nd.label(mask)
    if n == 0:
        return mask
    sizes = nd.sum(mask, lab, range(1, n + 1))
    big = max(sizes)
    keep = [i + 1 for i, s in enumerate(sizes) if s >= big * keep_ratio]
    return np.isin(lab, keep)


def _kmeans(px: np.ndarray, k: int, seed: int = 7, iters: int = 18) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    k = min(k, len(px))
    # inicialização por luminância (estável e reprodutível)
    order = np.argsort(px.sum(axis=1))
    cent = px[order[np.linspace(0, len(px) - 1, k).astype(int)]].astype(float)
    for _ in range(iters):
        d = ((px[:, None, :] - cent[None]) ** 2).sum(-1)
        lab = d.argmin(1)
        for j in range(k):
            sel = px[lab == j]
            cent[j] = sel.mean(0) if len(sel) else px[rng.integers(len(px))]
    d = ((px[:, None, :] - cent[None]) ** 2).sum(-1)
    return cent, d.argmin(1)


def pixelize(rgba: np.ndarray, mask: np.ndarray, size: int, colors: int = 14, outline: bool = True,
             margin: int = 1, contrast: float = 1.12, saturation: float = 1.1, lift_below: float = 78.0) -> Image.Image:
    """Redesenha a peça (rgba + máscara) numa grade size×size."""
    ys, xs = np.nonzero(mask)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    crop = rgba[y0:y1, x0:x1].astype(float)
    m = mask[y0:y1, x0:x1].astype(float)
    h, w = m.shape
    inner = size - 2 * (margin + (1 if outline else 0))
    scale = inner / max(h, w)
    nw, nh = max(1, round(w * scale)), max(1, round(h * scale))
    # média por bloco ponderada pela máscara (premultiplicada) -> sem halo do fundo
    pre = np.dstack([crop[..., :3] * m[..., None], m])
    small = np.array(Image.fromarray(pre[..., :3].astype(np.uint8)).resize((nw, nh), Image.BOX)).astype(float)
    sm = np.array(Image.fromarray((m * 255).astype(np.uint8)).resize((nw, nh), Image.BOX)).astype(float) / 255
    alpha = sm >= 0.45
    rgb = np.zeros_like(small)
    nz = sm > 0.01
    rgb[nz] = small[nz] / sm[nz][:, None]
    rgb = np.clip(rgb, 0, 255)
    # contraste e saturação (pixel art lê melhor com valores separados)
    mean = rgb[alpha].mean(0) if alpha.any() else np.zeros(3)
    rgb = np.clip((rgb - mean) * contrast + mean, 0, 255)
    gray = rgb.mean(2, keepdims=True)
    rgb = np.clip((rgb - gray) * saturation + gray, 0, 255)
    # peças muito escuras viram lama em 32 px: levanta os médios sem estourar os brilhos
    if alpha.any():
        lum = (rgb[alpha] @ np.array([0.3, 0.59, 0.11])).mean()
        if lum < lift_below:
            g = 0.62 + 0.38 * lum / lift_below
            rgb = 255.0 * (rgb / 255.0) ** g
    # paleta controlada
    px = rgb[alpha]
    if len(px):
        cent, lab = _kmeans(px, colors)
        q = rgb.copy()
        q[alpha] = cent[lab]
        rgb = q
    # limpeza: pixel opaco sem vizinhos ortogonais e buraco isolado
    nb = nd.convolve(alpha.astype(int), np.array([[0, 1, 0], [1, 0, 1], [0, 1, 0]]), mode='constant')
    alpha = alpha & ~(nb == 0)
    holes = (~alpha) & (nb == 4)
    if holes.any():
        for y, x in zip(*np.nonzero(holes)):
            ns = [(y + dy, x + dx) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1))]
            rgb[y, x] = np.mean([rgb[p] for p in ns], axis=0)
        alpha = alpha | holes
    # tela final, centralizada
    out = np.zeros((size, size, 4), np.uint8)
    oy, ox = (size - nh) // 2, (size - nw) // 2
    out[oy:oy + nh, ox:ox + nw, :3] = rgb.astype(np.uint8)
    out[oy:oy + nh, ox:ox + nw, 3] = np.where(alpha, 255, 0)
    if outline:
        a = out[..., 3] > 0
        ring = nd.binary_dilation(a, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]])) & ~a
        if a.any():
            cols = out[..., :3][a].astype(float)
            dark = cols[cols.sum(1).argsort()[: max(1, len(cols) // 12)]].mean(0)
            oc = np.clip(dark * 0.45, 0, 255).astype(np.uint8)
            out[ring, :3] = oc
            out[ring, 3] = 255
    return Image.fromarray(out, 'RGBA')


def upscale(im: Image.Image, k: int) -> Image.Image:
    return im.resize((im.width * k, im.height * k), Image.NEAREST)
