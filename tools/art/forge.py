"""Pixel art autoral para os arquétipos que as pranchas da V1.8 não trazem (escudo e maça).

Tudo é desenhado direto na grade nativa de 32 px, sem interpolação: formas
por polígono, sombreamento por luz de cima-esquerda (3–4 tons por material),
contorno de 1 px no tom escuro do material. Cada raridade muda a FORMA (não só
a cor), para a raridade nunca depender só de cor.
"""
from __future__ import annotations

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

S = 32

# materiais: (escuro, médio, claro, brilho)
WOOD = ['#2e1a0e', '#55361c', '#7a5230', '#a07444']
IRON = ['#25252b', '#4a4a54', '#77777f', '#b4b4bc']
STEEL = ['#262c36', '#4a5666', '#7a8898', '#c4d0dc']
BRONZE = ['#3e2a12', '#7a5424', '#a87a3a', '#e0b464']
GOLD = ['#4e3208', '#946414', '#d0a030', '#fae28a']
NAVY = ['#101836', '#1e3264', '#2e4e98', '#5a80d0']
VIOLET = ['#1e0e34', '#3a1c64', '#5a2e94', '#9058d4']
CRIMSON = ['#320a0e', '#621418', '#962222', '#cc4a3a']
ABYSS = ['#0c0612', '#1c1028', '#2e1c42', '#4e3270']
IVORY = ['#5e5446', '#9c9078', '#d0c4a6', '#f6eed6']
GEMS = {
    'green': ['#0c3a18', '#1e7a34', '#46c25a', '#b0ffb8'],
    'blue': ['#0a2050', '#1a4ab0', '#3a8cf0', '#c0e8ff'],
    'magenta': ['#3a0a3a', '#8a1a8a', '#d040d0', '#ffc0ff'],
    'red': ['#3a0608', '#8a1010', '#e02a2a', '#ffb0a0'],
    'violet': ['#2a0a4a', '#6a20b0', '#b050ff', '#f0c8ff'],
    'cyan': ['#06343e', '#0a7a90', '#30d0f0', '#d0faff'],
}


def _hex(c: str) -> tuple[int, int, int]:
    return int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16)


class Canvas:
    def __init__(self) -> None:
        self.rgb = np.zeros((S, S, 3), np.uint8)
        self.a = np.zeros((S, S), bool)

    @staticmethod
    def mask(draw_fn) -> np.ndarray:
        im = Image.new('1', (S, S), 0)
        draw_fn(ImageDraw.Draw(im))
        return np.array(im, bool)

    def fill(self, m: np.ndarray, pal: list[str], shade: bool = True) -> None:
        """Preenche a máscara com o material: médio no corpo, claro na borda iluminada (cima/esquerda),
        escuro na borda de sombra (baixo/direita), um brilho no canto de luz."""
        dark, mid, light, hi = (np.array(_hex(c)) for c in pal)
        out = np.zeros((S, S, 3))
        out[m] = mid
        if shade:
            up = np.roll(m, 1, 0)
            left = np.roll(m, 1, 1)
            down = np.roll(m, -1, 0)
            right = np.roll(m, -1, 1)
            lit = m & (~up | ~left)
            shadow = m & (~down | ~right)
            out[shadow] = dark
            out[lit] = light
            # brilho: pixels iluminados mais perto do canto de cima-esquerda
            ys, xs = np.nonzero(lit)
            if len(ys):
                k = np.argsort(ys + xs)[: max(1, len(ys) // 6)]
                out[ys[k], xs[k]] = hi
        self.rgb[m] = out[m].astype(np.uint8)
        self.a |= m

    def dot(self, pts, color: str) -> None:
        for x, y in pts:
            if 0 <= x < S and 0 <= y < S:
                self.rgb[y, x] = _hex(color)
                self.a[y, x] = True

    def image(self, outline: str | None = None) -> Image.Image:
        out = np.zeros((S, S, 4), np.uint8)
        out[..., :3] = self.rgb
        out[..., 3] = np.where(self.a, 255, 0)
        ring = nd.binary_dilation(self.a, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]])) & ~self.a
        if outline is None:
            cols = self.rgb[self.a].astype(float)
            dark = cols[cols.sum(1).argsort()[: max(1, len(cols) // 10)]].mean(0)
            oc = np.clip(dark * 0.45, 0, 255).astype(np.uint8)
        else:
            oc = np.array(_hex(outline), np.uint8)
        out[ring, :3] = oc
        out[ring, 3] = 255
        return Image.fromarray(out, 'RGBA')


def _shrink(m: np.ndarray, k: int = 2) -> np.ndarray:
    return nd.binary_erosion(m, iterations=k)


# ------------------------------------------------------------------ escudos
def shield(rarity: str) -> Image.Image:
    c = Canvas()
    if rarity == 'common':  # broquel redondo de madeira, aro e umbo de ferro
        body = c.mask(lambda d: d.ellipse((4, 4, 27, 27), fill=1))
        c.fill(body, IRON)
        face = _shrink(body, 2)
        c.fill(face, WOOD)
        # tábuas
        for x in (11, 16, 21):
            col = face[:, x]
            c.rgb[col, x] = _hex(WOOD[0])
        boss = c.mask(lambda d: d.ellipse((12, 12, 19, 19), fill=1))
        c.fill(boss, IRON)
        return c.image()
    if rarity == 'uncommon':  # escudo de aço heráldico com faixa de bronze
        body = c.mask(lambda d: d.polygon([(5, 4), (26, 4), (26, 15), (22, 23), (15, 28), (16, 28), (9, 23), (5, 15)], fill=1))
        c.fill(body, BRONZE)
        face = _shrink(body, 2)
        c.fill(face, STEEL)
        band = face & c.mask(lambda d: d.rectangle((14, 0, 17, 31), fill=1))
        c.fill(band, BRONZE)
        c.fill(face & c.mask(lambda d: d.rectangle((0, 11, 31, 13), fill=1)), BRONZE, shade=False)
        c.fill(c.mask(lambda d: d.rectangle((14, 11, 17, 13), fill=1)), GEMS['green'])
        return c.image()
    if rarity == 'rare':  # escudo azul com aro de aço e asas douradas em volta de uma gema
        body = c.mask(lambda d: d.polygon([(4, 3), (27, 3), (27, 14), (23, 23), (15, 29), (16, 29), (8, 23), (4, 14)], fill=1))
        c.fill(body, STEEL)
        face = _shrink(body, 2)
        c.fill(face, NAVY)
        wings = c.mask(lambda d: (d.polygon([(8, 10), (14, 12), (14, 16), (9, 15)], fill=1), d.polygon([(23, 10), (17, 12), (17, 16), (22, 15)], fill=1)))
        c.fill(wings & face, GOLD)
        gem = c.mask(lambda d: d.polygon([(15, 9), (17, 9), (19, 13), (16, 18), (15, 18), (12, 13)], fill=1))
        c.fill(gem, GEMS['blue'])
        return c.image()
    if rarity == 'epic':  # escudo-pipa violeta com runa magenta
        body = c.mask(lambda d: d.polygon([(15, 1), (16, 1), (26, 5), (26, 14), (16, 30), (15, 30), (5, 14), (5, 5)], fill=1))
        c.fill(body, IRON)
        face = _shrink(body, 2)
        c.fill(face, VIOLET)
        rune = c.mask(lambda d: (d.line([(15, 7), (15, 22)], fill=1, width=2), d.line([(11, 11), (20, 17)], fill=1), d.line([(20, 11), (11, 17)], fill=1)))
        c.fill(rune & face, GEMS['magenta'], shade=False)
        c.dot([(15, 7), (16, 7), (15, 22), (16, 22)], GEMS['magenta'][3])
        return c.image()
    if rarity == 'legendary':  # escudo carmesim com aro de ouro, cruz e coroa
        body = c.mask(lambda d: d.polygon([(3, 4), (9, 2), (15, 4), (16, 4), (22, 2), (28, 4), (28, 15), (23, 24), (16, 30), (15, 30), (8, 24), (3, 15)], fill=1))
        c.fill(body, GOLD)
        face = _shrink(body, 2)
        c.fill(face, CRIMSON)
        cross = c.mask(lambda d: (d.rectangle((14, 9, 17, 25), fill=1), d.rectangle((9, 13, 22, 16), fill=1)))
        c.fill(cross & face, GOLD)
        crown = c.mask(lambda d: d.polygon([(11, 6), (13, 8), (15, 5), (16, 5), (18, 8), (20, 6), (20, 9), (11, 9)], fill=1))
        c.fill(crown, GOLD)
        c.fill(c.mask(lambda d: d.rectangle((14, 13, 17, 16), fill=1)), GEMS['red'])
        return c.image()
    if rarity == 'mythic':  # escudo abissal com espinhos laterais e olho violeta
        spikes = c.mask(lambda d: (d.polygon([(4, 6), (0, 3), (5, 11)], fill=1), d.polygon([(27, 6), (31, 3), (26, 11)], fill=1),
                                   d.polygon([(6, 18), (1, 21), (8, 21)], fill=1), d.polygon([(25, 18), (30, 21), (23, 21)], fill=1)))
        c.fill(spikes, IRON)
        body = c.mask(lambda d: d.polygon([(4, 4), (15, 2), (16, 2), (27, 4), (26, 16), (16, 30), (15, 30), (5, 16)], fill=1))
        c.fill(body, IRON)
        face = _shrink(body, 2)
        c.fill(face, ABYSS)
        eye = c.mask(lambda d: d.ellipse((10, 11, 21, 18), fill=1))
        c.fill(eye & face, GEMS['violet'])
        c.dot([(15, 13), (16, 13), (15, 14), (16, 14), (15, 15), (16, 15)], '#120418')
        c.dot([(13, 12)], GEMS['violet'][3])
        return c.image()
    # ancestral: escudo de marfim e ouro com sol radiante e gema ciano
    body = c.mask(lambda d: d.polygon([(4, 5), (15, 1), (16, 1), (27, 5), (27, 16), (22, 25), (16, 30), (15, 30), (9, 25), (4, 16)], fill=1))
    c.fill(body, GOLD)
    face = _shrink(body, 2)
    c.fill(face, IVORY)
    rays = c.mask(lambda d: [d.line([(15.5, 14.5), (15.5 + 9 * np.cos(t), 14.5 + 9 * np.sin(t))], fill=1) for t in np.linspace(0, 2 * np.pi, 9)[:-1]])
    c.fill(rays & face, GOLD, shade=False)
    sun = c.mask(lambda d: d.ellipse((11, 10, 20, 19), fill=1))
    c.fill(sun, GOLD)
    gem = c.mask(lambda d: d.ellipse((13, 12, 18, 17), fill=1))
    c.fill(gem, GEMS['cyan'])
    return c.image()


# ------------------------------------------------------------------ maças
def _handle(c: Canvas, pal: list[str], grip: list[str], end=(5, 27), start=(17, 15)) -> None:
    h = c.mask(lambda d: d.line([end, start], fill=1, width=3))
    c.fill(h, pal)
    g = c.mask(lambda d: d.line([(end[0] + 2, end[1] - 2), (end[0] + 6, end[1] - 6)], fill=1, width=3))
    c.fill(g, grip)
    pommel = c.mask(lambda d: d.ellipse((end[0] - 2, end[1] - 2, end[0] + 2, end[1] + 2), fill=1))
    c.fill(pommel, pal)


def mace(rarity: str) -> Image.Image:
    c = Canvas()
    cx, cy = 21, 10
    if rarity == 'common':  # clava de madeira com aros de ferro
        _handle(c, WOOD, WOOD)
        head = c.mask(lambda d: d.polygon([(13, 15), (21, 3), (28, 6), (29, 11), (19, 19)], fill=1))
        c.fill(head, WOOD)
        for off in (0, 5):
            band = c.mask(lambda d, o=off: d.line([(16 + o, 17 - o), (23 + o, 5 - o + 3)], fill=1, width=2)) & head
            c.fill(band, IRON, shade=False)
        return c.image()
    if rarity == 'uncommon':  # maça de seis flanges de ferro, cabo com couro
        _handle(c, IRON, WOOD)
        fl = c.mask(lambda d: [d.polygon([(cx + 7.5 * np.cos(t), cy + 7.5 * np.sin(t)), (cx + 3 * np.cos(t + 0.5), cy + 3 * np.sin(t + 0.5)),
                                           (cx + 3 * np.cos(t - 0.5), cy + 3 * np.sin(t - 0.5))], fill=1) for t in np.linspace(0, 2 * np.pi, 7)[:-1]])
        c.fill(fl, IRON)
        core = c.mask(lambda d: d.ellipse((cx - 4, cy - 4, cx + 4, cy + 4), fill=1))
        c.fill(core, STEEL)
        c.dot([(cx, cy)], BRONZE[2])
        return c.image()
    if rarity == 'rare':  # bola cravejada de aço, punho dourado
        _handle(c, STEEL, GOLD)
        spikes = c.mask(lambda d: [d.line([(cx, cy), (cx + 8 * np.cos(t), cy + 8 * np.sin(t))], fill=1, width=1) for t in np.linspace(0, 2 * np.pi, 9)[:-1]])
        c.fill(spikes, STEEL, shade=False)
        ball = c.mask(lambda d: d.ellipse((cx - 5, cy - 5, cx + 5, cy + 5), fill=1))
        c.fill(ball, STEEL)
        c.fill(c.mask(lambda d: d.ellipse((cx - 1, cy - 1, cx + 1, cy + 1), fill=1)), GEMS['blue'])
        return c.image()
    if rarity == 'epic':  # cabeça de cristais violeta
        _handle(c, IRON, VIOLET)
        base = c.mask(lambda d: d.ellipse((cx - 4, cy - 3, cx + 4, cy + 5), fill=1))
        c.fill(base, IRON)
        for poly in ([(cx - 4, cy + 1), (cx - 7, cy - 6), (cx - 1, cy - 1)], [(cx - 1, cy), (cx + 1, cy - 10), (cx + 3, cy)],
                     [(cx + 2, cy + 1), (cx + 9, cy - 5), (cx + 4, cy + 3)], [(cx + 3, cy + 3), (cx + 9, cy + 5), (cx + 2, cy + 6)]):
            cr = c.mask(lambda d, p=poly: d.polygon(p, fill=1))
            c.fill(cr, GEMS['violet'])
        return c.image()
    if rarity == 'legendary':  # estrela-da-manhã maciça: bola de aço com cravos e cintas de ouro, cabo carmesim
        _handle(c, GOLD, CRIMSON)
        spikes = c.mask(lambda d: [d.polygon([(cx + 9.5 * np.cos(t), cy + 9.5 * np.sin(t)), (cx + 5 * np.cos(t + 0.3), cy + 5 * np.sin(t + 0.3)),
                                               (cx + 5 * np.cos(t - 0.3), cy + 5 * np.sin(t - 0.3))], fill=1) for t in np.linspace(0, 2 * np.pi, 11)[:-1]])
        c.fill(spikes, GOLD)
        ball = c.mask(lambda d: d.ellipse((cx - 6, cy - 6, cx + 6, cy + 6), fill=1))
        c.fill(ball, STEEL)
        bands = ball & c.mask(lambda d: (d.line([(cx - 6, cy), (cx + 6, cy)], fill=1, width=2), d.line([(cx, cy - 6), (cx, cy + 6)], fill=1, width=2)))
        c.fill(bands, GOLD, shade=False)
        return c.image()
    if rarity == 'mythic':  # maça abissal: garras de ferro negro em volta de um núcleo violeta
        _handle(c, ABYSS, IRON)
        claws = c.mask(lambda d: [d.polygon([(cx + 10 * np.cos(t), cy + 10 * np.sin(t)), (cx + 3 * np.cos(t + 0.7), cy + 3 * np.sin(t + 0.7)),
                                              (cx + 5 * np.cos(t - 0.2), cy + 5 * np.sin(t - 0.2))], fill=1) for t in np.linspace(0.3, 2 * np.pi + 0.3, 6)[:-1]])
        c.fill(claws, IRON)
        core = c.mask(lambda d: d.ellipse((cx - 4, cy - 4, cx + 4, cy + 4), fill=1))
        c.fill(core, ABYSS)
        c.fill(c.mask(lambda d: d.ellipse((cx - 2, cy - 2, cx + 2, cy + 2), fill=1)), GEMS['violet'])
        return c.image()
    # ancestral: martelo de marfim e ouro, cabeça larga atravessada ao cabo, gema ciano e ponta solar
    _handle(c, IVORY, GOLD)
    hx, hy = 20.0, 12.0
    u, v = np.array([0.707, 0.707]), np.array([0.707, -0.707])
    cc = np.array([hx, hy])
    quad = [tuple(cc + a * 8 * u + b * 4.5 * v) for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
    head = c.mask(lambda d: d.polygon(quad, fill=1))
    c.fill(head, IVORY)
    for a in (1, -1):
        cap = c.mask(lambda d, a=a: d.polygon([tuple(cc + a * 8 * u + b * 4.5 * v) for b in (1, -1)] +
                                             [tuple(cc + a * 5.5 * u + b * 4.5 * v) for b in (-1, 1)], fill=1))
        c.fill(cap, GOLD)
    tip = c.mask(lambda d: d.polygon([tuple(cc + 4.5 * v + 2 * u), tuple(cc + 8.5 * v), tuple(cc + 4.5 * v - 2 * u)], fill=1))
    c.fill(tip, GOLD)
    c.fill(c.mask(lambda d: d.ellipse((hx - 2, hy - 2, hx + 2, hy + 2), fill=1)), GEMS['cyan'])
    return c.image()


RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'ancestral']


# ------------------------------------------------------------------ molduras de raridade
FRAME = {  # (linha escura, linha, brilho)
    'common': ('#2a2622', '#8f8a82', '#c8c2b8'),
    'uncommon': ('#10300c', '#4aa83c', '#9cf08a'),
    'rare': ('#0c2048', '#3a7ee0', '#a8d0ff'),
    'epic': ('#260c40', '#9050e0', '#e0b8ff'),
    'legendary': ('#4a2c04', '#e0a028', '#fff0a0'),
    'mythic': ('#3a060c', '#d0303e', '#ffb0b0'),
    'ancestral': ('#06343a', '#30c8bc', '#d8fff8'),
}


def rarity_frame(rarity: str) -> Image.Image:
    """Moldura de raridade independente do ícone (centro transparente). A FORMA dos cantos muda por
    raridade — lisa, pontos, colchetes, losangos, coroa, espinhos, asas — para não depender só de cor."""
    dark, line, hi = (np.array(_hex(c)) for c in FRAME[rarity])
    px = np.zeros((S, S, 4), np.uint8)

    def put(pts, col):
        for x, y in pts:
            if 0 <= x < S and 0 <= y < S:
                px[y, x, :3] = col
                px[y, x, 3] = 255

    edge = [(x, 1) for x in range(1, 31)] + [(x, 30) for x in range(1, 31)] + [(1, y) for y in range(1, 31)] + [(30, y) for y in range(1, 31)]
    outer = [(x, 0) for x in range(32)] + [(x, 31) for x in range(32)] + [(0, y) for y in range(32)] + [(31, y) for y in range(32)]
    put(outer, dark)
    put(edge, line)
    put([(x, 1) for x in range(2, 12)] + [(1, y) for y in range(2, 12)], hi)  # luz de cima-esquerda
    corners = [(1, 1), (30, 1), (1, 30), (30, 30)]
    sx = [1, -1, 1, -1]
    sy = [1, 1, -1, -1]
    if rarity == 'uncommon':
        for (cx, cy), a, b in zip(corners, sx, sy):
            put([(cx + a, cy + b), (cx + 2 * a, cy + b), (cx + a, cy + 2 * b)], line)
    elif rarity == 'rare':
        for (cx, cy), a, b in zip(corners, sx, sy):
            put([(cx + a * i, cy + b) for i in range(1, 6)] + [(cx + a, cy + b * i) for i in range(1, 6)], hi)
    elif rarity == 'epic':
        for (cx, cy), a, b in zip(corners, sx, sy):
            put([(cx + 2 * a, cy + b), (cx + a, cy + 2 * b), (cx + 3 * a, cy + 2 * b), (cx + 2 * a, cy + 3 * b)], hi)
            put([(cx + 2 * a, cy + 2 * b)], line)
    elif rarity == 'legendary':
        put([(x, 2) for x in range(2, 30)] + [(2, y) for y in range(2, 30)] + [(x, 29) for x in range(2, 30)] + [(29, y) for y in range(2, 30)], dark)
        crown = [(13, 3), (15, 3), (16, 3), (18, 3), (13, 4), (14, 4), (15, 4), (16, 4), (17, 4), (18, 4), (13, 2), (15, 2), (16, 2), (18, 2)]
        put(crown, hi)
        for (cx, cy), a, b in zip(corners, sx, sy):
            put([(cx + a, cy + b), (cx + 2 * a, cy + b), (cx + a, cy + 2 * b), (cx + 2 * a, cy + 2 * b)], hi)
    elif rarity == 'mythic':
        for (cx, cy), a, b in zip(corners, sx, sy):
            put([(cx + a * i, cy + b * i) for i in range(1, 5)] + [(cx + a * (i + 1), cy + b * i) for i in range(1, 4)], hi)
        put([(15, 2), (16, 2), (15, 29), (16, 29), (2, 15), (2, 16), (29, 15), (29, 16)], hi)
    elif rarity == 'ancestral':
        gold = np.array(_hex('#f0c850'))
        wings = [(11, 2), (12, 2), (13, 3), (14, 3), (17, 3), (18, 3), (19, 2), (20, 2), (12, 3), (19, 3), (15, 2), (16, 2), (15, 3), (16, 3)]
        put(wings, gold)
        put([(15, 4), (16, 4)], hi)
        for (cx, cy), a, b in zip(corners, sx, sy):
            put([(cx + 2 * a, cy + b), (cx + a, cy + 2 * b), (cx + 2 * a, cy + 2 * b), (cx + 3 * a, cy + 2 * b), (cx + 2 * a, cy + 3 * b)], gold)
    return Image.fromarray(px, 'RGBA')


# ------------------------------------------------------------------ armas diagonais autorais
# Eixo da arma: do pomo (embaixo à esquerda) à ponta (em cima à direita), como as armas da prancha.
_DIR = np.array([0.7071, -0.7071])
_NRM = np.array([0.7071, 0.7071])


def _P(a: np.ndarray, u: float, v: float) -> tuple[float, float]:
    p = a + u * _DIR + v * _NRM
    return float(p[0]), float(p[1])


def _poly(c: Canvas, a: np.ndarray, pts, pal, shade=True) -> np.ndarray:
    m = c.mask(lambda d: d.polygon([_P(a, u, v) for u, v in pts], fill=1))
    c.fill(m, pal, shade)
    return m


OUT = '#0a0608'

BLADE = {  # lâmina, guarda, empunhadura, gema
    'common': (IRON, IRON, WOOD, None),
    'uncommon': (STEEL, BRONZE, WOOD, 'green'),
    'rare': (STEEL, GOLD, NAVY, 'blue'),
    'epic': (STEEL, VIOLET, IRON, 'magenta'),
    'legendary': (GOLD, CRIMSON, CRIMSON, 'red'),
    'mythic': (ABYSS, IRON, ABYSS, 'violet'),
    'ancestral': (IVORY, GOLD, NAVY, 'cyan'),
}


def greatsword(rarity: str) -> Image.Image:
    """Espadão de duas mãos: lâmina larga (6–7 px), guarda longa, empunhadura comprida; a forma da guarda
    e do gume muda por raridade (reta, curva, alada; gume reto, serrilhado, flamejante)."""
    c = Canvas()
    blade, guard, grip, gem = BLADE[rarity]
    a = np.array([4.5, 27.5])
    L = 33.0
    hw = 3.4
    # lâmina
    if rarity in ('legendary',):  # flamberge: gume ondulado
        edge = [(L * t, hw + (0.9 if i % 2 else -0.3)) for i, t in enumerate(np.linspace(0.36, 0.86, 7))]
        pts = [(L * 0.34, -hw)] + [(u, -v) for u, v in edge[1:]] + [(L, 0)] + edge[::-1][:-1] + [(L * 0.34, hw)]
    elif rarity == 'mythic':  # serrilhado
        teeth = [(L * t, hw + (1.2 if i % 2 else 0)) for i, t in enumerate(np.linspace(0.36, 0.86, 9))]
        pts = [(L * 0.34, -hw), (L * 0.88, -hw * 0.9), (L, 0)] + teeth[::-1] + [(L * 0.34, hw)]
    else:
        pts = [(L * 0.34, -hw), (L * 0.86, -hw), (L, 0), (L * 0.86, hw), (L * 0.34, hw)]
    _poly(c, a, pts, blade)
    # sulco central
    fuller = c.mask(lambda d: d.line([_P(a, L * 0.38, 0), _P(a, L * 0.8, 0)], fill=1))
    c.fill(fuller, [blade[0]] * 4, shade=False)
    if rarity in ('epic', 'mythic', 'ancestral'):
        g = GEMS[gem]
        for t in (0.48, 0.6, 0.72):
            c.dot([tuple(int(round(x)) for x in _P(a, L * t, 0))], g[2])
    # guarda
    gw = 7.5 if rarity not in ('common',) else 6.0
    if rarity in ('ancestral',):  # alada
        _poly(c, a, [(L * 0.3, -gw), (L * 0.36, -gw - 1.5), (L * 0.36, gw + 1.5), (L * 0.3, gw), (L * 0.27, 0)], guard)
    elif rarity in ('rare', 'legendary', 'mythic'):  # curva para a ponta
        _poly(c, a, [(L * 0.28, -gw), (L * 0.36, -gw - 0.5), (L * 0.33, 0), (L * 0.36, gw + 0.5), (L * 0.28, gw), (L * 0.31, 0)], guard)
    else:
        _poly(c, a, [(L * 0.29, -gw), (L * 0.34, -gw), (L * 0.34, gw), (L * 0.29, gw)], guard)
    # empunhadura longa (duas mãos) e pomo
    _poly(c, a, [(L * 0.08, -1.3), (L * 0.29, -1.3), (L * 0.29, 1.3), (L * 0.08, 1.3)], grip)
    for t in (0.13, 0.19, 0.25):
        c.dot([tuple(int(round(x)) for x in _P(a, L * t, 0))], grip[0])
    pm = c.mask(lambda d: d.ellipse([_P(a, L * 0.04, 0)[0] - 2, _P(a, L * 0.04, 0)[1] - 2, _P(a, L * 0.04, 0)[0] + 2, _P(a, L * 0.04, 0)[1] + 2], fill=1))
    c.fill(pm, guard)
    if gem:
        cx, cy = _P(a, L * 0.315, 0)
        c.fill(c.mask(lambda d: d.ellipse([cx - 1.2, cy - 1.2, cx + 1.2, cy + 1.2], fill=1)), GEMS[gem])
    return c.image(OUT)


TIP = {'common': ('#6e5a3e', WOOD, None), 'uncommon': (None, WOOD, 'green'), 'rare': (None, STEEL, 'blue'), 'epic': (None, VIOLET, 'magenta'),
       'legendary': (None, GOLD, 'red'), 'mythic': (None, ABYSS, 'violet'), 'ancestral': (None, IVORY, 'cyan')}


def wand(rarity: str) -> Image.Image:
    """Varinha: haste curta e grossa (3 px) com pegada de couro e ponteira de cristal grande; ocupa ~70% do quadro."""
    c = Canvas()
    _, shaft, gem = TIP[rarity]
    a = np.array([7.0, 25.0])
    L = 24.0
    _poly(c, a, [(0, -1.5), (L * 0.66, -1.2), (L * 0.66, 1.2), (0, 1.5)], shaft)
    _poly(c, a, [(L * 0.06, -1.8), (L * 0.3, -1.8), (L * 0.3, 1.8), (L * 0.06, 1.8)], WOOD if rarity != 'common' else IRON)
    collar = GOLD if rarity in ('rare', 'legendary', 'ancestral') else (IRON if rarity != 'epic' else VIOLET)
    _poly(c, a, [(L * 0.6, -2.6), (L * 0.68, -2.6), (L * 0.68, 2.6), (L * 0.6, 2.6)], collar)
    g = GEMS[gem] if gem else ['#3a3026', '#6e5a3e', '#9a8058', '#c8b088']
    if rarity in ('mythic',):  # cristal partido em duas pontas
        _poly(c, a, [(L * 0.66, -2.5), (L * 0.9, -3.5), (L * 0.8, 0), (L * 1.02, 1.5), (L * 0.66, 2.5)], g)
    elif rarity == 'ancestral':  # estrela de quatro pontas
        _poly(c, a, [(L * 0.66, -2), (L * 0.8, -5), (L * 0.86, -1.5), (L * 1.04, 0), (L * 0.86, 1.5), (L * 0.8, 5), (L * 0.66, 2)], g)
    else:
        w = 2.2 if rarity == 'common' else 3.0
        _poly(c, a, [(L * 0.66, -w), (L * 0.84, -w), (L * 1.0, 0), (L * 0.84, w), (L * 0.66, w)], g)
    return c.image(OUT)


def scepter(rarity: str) -> Image.Image:
    """Cetro: haste média (60% do cajado) com cabeça coroada — orbe engastado entre garras ou flanges."""
    c = Canvas()
    _, metal, gem = TIP[rarity]
    metal = {'common': IRON, 'uncommon': BRONZE, 'rare': STEEL, 'epic': VIOLET, 'legendary': GOLD, 'mythic': ABYSS, 'ancestral': IVORY}[rarity]
    trim = GOLD if rarity in ('rare', 'epic', 'legendary', 'ancestral') else IRON
    a = np.array([5.5, 26.5])
    L = 30.0
    _poly(c, a, [(0, -1.2), (L * 0.62, -1.2), (L * 0.62, 1.2), (0, 1.2)], metal)
    pm = _P(a, 0.5, 0)
    c.fill(c.mask(lambda d: d.ellipse([pm[0] - 2, pm[1] - 2, pm[0] + 2, pm[1] + 2], fill=1)), trim)
    _poly(c, a, [(L * 0.56, -3), (L * 0.64, -3), (L * 0.64, 3), (L * 0.56, 3)], trim)
    # garras da coroa
    prongs = 3 if rarity in ('common', 'uncommon') else 5
    for v in np.linspace(-4.5, 4.5, prongs):
        _poly(c, a, [(L * 0.62, v - 0.9), (L * 0.88, v * 1.25 - 0.4), (L * 0.88, v * 1.25 + 0.6), (L * 0.62, v + 0.9)], trim, shade=False)
    o = _P(a, L * 0.78, 0)
    r = 3.2 if rarity in ('common', 'uncommon') else 3.8
    g = GEMS[gem] if gem else ['#2a2a30', '#5a5a64', '#9a9aa4', '#e0e0e8']
    c.fill(c.mask(lambda d: d.ellipse([o[0] - r, o[1] - r, o[0] + r, o[1] + r], fill=1)), g)
    if rarity in ('legendary', 'ancestral'):
        t = _P(a, L * 0.98, 0)
        c.fill(c.mask(lambda d: d.polygon([(t[0] - 1.5, t[1] + 1.5), (t[0] + 1, t[1] - 1), (t[0] + 1.5, t[1] + 1.5)], fill=1)), trim)
    return c.image(OUT)


LIMB = {'common': WOOD, 'uncommon': WOOD, 'rare': NAVY, 'epic': VIOLET, 'legendary': CRIMSON, 'mythic': ABYSS, 'ancestral': IVORY}
STRING = {'common': '#c8b890', 'uncommon': '#d8d0b0', 'rare': '#c8dcff', 'epic': '#f0c8ff', 'legendary': '#ffe0a0', 'mythic': '#d090ff', 'ancestral': '#d8fff8'}


def _bow(c: Canvas, rarity: str, height: float, curl: bool) -> None:
    cx, cy = 13.0, 15.5
    top, bot = cy - height / 2, cy + height / 2
    depth = 8.5 if not curl else 10.0
    ys = np.linspace(top, bot, 40)
    t = (ys - cy) / (height / 2)
    xs = cx - 2 + depth * (1 - t ** 2)
    if curl:  # pontas viradas para a frente (recurvo): a curva inverte no último quarto do braço
        k = np.clip((np.abs(t) - 0.62) / 0.38, 0, None)
        xs = xs + 5.5 * k ** 1.6
    limb = c.mask(lambda d: d.line(list(zip(xs, ys)), fill=1, width=3))
    c.fill(limb, LIMB[rarity])
    # empunhadura e reforços
    grip = c.mask(lambda d: d.rectangle([xs[20] - 2, cy - 3, xs[20] + 1, cy + 3], fill=1))
    c.fill(grip, BRONZE if rarity in ('common', 'uncommon') else GOLD if rarity in ('legendary', 'ancestral') else IRON)
    for k in (0, -1):
        tip = (xs[k], ys[k])
        cap = c.mask(lambda d, p=tip: d.ellipse([p[0] - 1.5, p[1] - 1.5, p[0] + 1.5, p[1] + 1.5], fill=1))
        c.fill(cap, GOLD if rarity in ('rare', 'legendary', 'ancestral') else IRON)
    # corda clara de 1 px, sempre visível
    s = c.mask(lambda d: d.line([(xs[0] - 0.5, ys[0] + 1), (xs[-1] - 0.5, ys[-1] - 1)], fill=1, width=1))
    c.rgb[s & ~c.a] = _hex(STRING[rarity])
    c.a |= s
    if rarity in ('epic', 'mythic', 'ancestral'):
        g = GEMS[{'epic': 'magenta', 'mythic': 'violet', 'ancestral': 'cyan'}[rarity]]
        c.dot([(int(xs[20]) - 1, int(cy))], g[2])


def shortbow(rarity: str) -> Image.Image:
    """Arco curto: 3/4 da altura do longo, curvatura mais fechada, traço da mesma espessura e corda visível."""
    c = Canvas()
    _bow(c, rarity, 21.0, curl=False)
    return c.image(OUT)


def recurve(rarity: str) -> Image.Image:
    """Arco recurvo: altura cheia, pontas viradas para fora, punho reforçado e corda."""
    c = Canvas()
    _bow(c, rarity, 27.0, curl=True)
    return c.image(OUT)
