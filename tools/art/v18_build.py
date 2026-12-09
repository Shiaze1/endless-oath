"""V1.8 — gera os assets RPG em pixel art a partir das 4 pranchas (art-source/rpg-v1.8/).

As pranchas são referência (ilustrações "estilo pixel", sem grade). Nada delas é
servido inteiro: cada peça é redesenhada numa grade nativa pequena por
tools/art/pixelize.py (32 px para itens, runas e talentos; 48 px para baús) e
exportada em escala inteira. Escudo e maça, que as pranchas não trazem, são
desenhados por tools/art/forge.py; o espadão deriva das espadas da prancha
(lâmina alargada antes de pixelizar).

    python3 -I tools/art/v18_build.py            # escreve public/assets/rpg e tools/specs/ui_v18.json
    python3 -I tools/art/v18_build.py --sheet X  # também uma folha de revisão em X.png

Tudo sai como "candidate" no manifesto até a revisão visual aprovar.
"""
from __future__ import annotations

import json
import pathlib
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from forge import mace, rarity_frame, shield  # noqa: E402
from pixelize import drop_border_bits, drop_corner_marks, largest_parts, object_mask_alpha, pixelize, seg_tile, upscale  # noqa: E402

ROOT = HERE.parents[1]
SRC = ROOT / 'art-source/rpg-v1.8'
OUT = ROOT / 'public/assets/rpg'
SPEC = ROOT / 'tools/specs/ui_v18.json'

EQUIP = 'equipamentos_do_juramento_eterno_em_pixel_art.png'
CHESTS = 'baús_das_sete_raridades_do_juramento.png'
RUNES = 'atlas_de_runas_da_conta.png'
TALENTS = 'atlas_de_talentos_em_pixel_art.png'

ICON = 32  # grade nativa dos ícones
ICON_K = 2  # exportação 64 px
CHEST = 48
CHEST_K = 4  # exportação 192 px

RAR = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'ancestral']
# grade de cima da prancha de equipamentos: 8 linhas (slot) × 10 colunas (família)
TOP_ROWS = [('helmet', 120, 223), ('armor', 233, 324), ('gloves', 326, 396), ('boots', 401, 470),
            ('ring', 480, 543), ('amulet', 549, 631), ('bracelet', 638, 690), ('earring', 697, 759)]
TOP_COLS = [68, 217, 359, 504, 642, 790, 934, 1082, 1225, 1372]
TOP_RARITY = ['common', 'uncommon', 'rare', 'rare', 'legendary', 'mythic', 'epic', 'mythic', 'epic', 'ancestral']
TOP_FAMILY = ['errante', 'ferro_juramento', 'vigilia_ruinas', 'guardiao_raizes', 'ordem_carmesim',
              'reliquias_abissais', 'cristal_veu', 'abismo_profundo', 'cristal_gelido', 'legado_infinito']
# grade de baixo: 5 linhas × 18 peças (conjuntos de 9, da mais simples à mais ornamentada)
BOTTOM_Y = [810, 882, 942, 999, 1050]
SET9 = ['common', 'uncommon', 'rare', 'rare', 'legendary', 'mythic', 'epic', 'epic', 'ancestral']
BOW_RARITY = {10: 'common', 11: 'uncommon', 12: 'epic', 13: 'mythic', 14: 'rare', 15: 'epic', 16: 'legendary', 17: 'ancestral', 18: 'legendary'}
RECURVE = [12, 13, 17, 18]  # pontas enroladas
LONGBOW = [10, 11, 14, 15, 16]

CHEST_BOXES = {  # (y0, y1, x0, x1) fechado / aberto
    'common': ((240, 401), (402, 572), 95, 330),
    'uncommon': ((236, 400), (400, 573), 428, 676),
    'rare': ((234, 397), (397, 575), 766, 1024),
    'epic': ((228, 394), (394, 575), 1102, 1370),
    'legendary': ((650, 840), (842, 1080), 124, 451),
    'mythic': ((652, 844), (844, 1080), 534, 895),
    'ancestral': ((650, 836), (836, 1080), 971, 1336),
}

RUNE_X = [(101, 242), (263, 402), (423, 560), (580, 716), (735, 874), (893, 1031), (1052, 1189), (1211, 1350)]
RUNE_Y = [(185, 305), (330, 450), (475, 595), (615, 735), (750, 870), (885, 1005)]
RUNE_NAMES = [
    ['bussola', 'mapa', 'montanha', 'placa', 'luneta', 'portal_marco', 'camadas', 'portal'],
    ['bau_gema', 'bau_aberto', 'bau_mais', 'bolsa', 'espadas_louro', 'caveira_coroada', 'estrela_louro', 'demonio'],
    ['moedas', 'moeda', None, None, 'coroa', 'infinito', 'ampulheta', 'acampamento'],  # os dois "EXP" têm texto pintado: rejeitados
    ['espada', 'mira', 'impacto', 'impacto_duplo', 'espada_fogo', 'flecha_arcana', 'grimorio', 'triade'],
    ['cruz_vida', 'coracao', 'escudo_cruz', 'divisa', 'cupula', 'torre', 'cura', 'escudo_orbita'],
    ['mochila', 'lingotes', 'bigorna', 'cubo', 'engrenagens', 'pedra_runica', 'constelacao', 'cristal'],
]
# setinhas amarelas de "aumento" pintadas no canto do ladrilho (indicador de interface, não símbolo):
# retângulo apagado antes da segmentação, em frações do ladrilho (x0, y0, x1, y1)
ARROW_BOX = (0.66, 0.5, 1.0, 1.0)
RUNE_ARROWS = {'moedas': ARROW_BOX, 'moeda': ARROW_BOX, 'espada': ARROW_BOX, 'mira': ARROW_BOX, 'impacto': ARROW_BOX,
               'impacto_duplo': ARROW_BOX, 'torre': ARROW_BOX, 'ampulheta': ARROW_BOX, 'lingotes': (0.7, 0.1, 1.0, 0.6)}
RUNE_TUNE = {'bussola': dict(tol=18, dark=0.7), 'portal': dict(tol=18, dark=0.7)}

TAL_Y = [(140, 240), (255, 355), (378, 470), (488, 580), (605, 700), (715, 810), (835, 925), (940, 1035)]
TAL_X0, TAL_STEP, TAL_W = 245, 148, 130
TAL_ROWS = [
    ('darion', ['corte_juramento', 'escudo_sagrado', 'investida', 'muralha', 'machado', 'prece', 'estandarte', 'elmo_aureo']),
    ('darion', ['contra_ataque', 'parede_escudos', 'couraca_viva', 'ira_justa', 'martelo', 'portao_fortaleza', 'cruz_sagrada', 'tropa']),
    ('selene', ['raio_arcano', 'vortice_agua', 'cupula_veu', 'relogio', 'meteoros', 'eclipse', 'atomo', 'tomo_aberto']),
    ('selene', ['pentagrama', 'cristais', 'passo_fantasma', 'ampulheta', 'estrela_orbital', 'galaxia', 'mente_estelar', 'mao_chama']),
    ('nyra', ['flecha_sombria', 'olho_alvo', 'corrida', 'marca_cervo', 'tres_flechas', 'explosao_sombria', 'capuz', 'corvo_lunar']),
    ('nyra', ['armadilha', 'passo_sombrio', 'caveira', 'chuva_flechas', 'duplo_sombrio', 'nevoa', 'arvore_olho', 'mira']),
    ('shared', ['pocao_vida', 'pocao_mana', 'carne', 'bota_alada', 'mochila', 'moedas', 'bigorna', 'pergaminho']),
    ('shared', ['braco', 'coracao', 'trevo', 'alvo', 'setas', 'grupo', 'fogueira', 'lanterna']),
]


def load(name: str) -> np.ndarray:
    return np.array(Image.open(SRC / name).convert('RGBA'))


class Out:
    def __init__(self) -> None:
        self.items: list[dict] = []
        self.sheet: list[tuple[str, Image.Image]] = []

    def save(self, rel: str, im: Image.Image, k: int, meta: dict) -> None:
        p = OUT / f'{rel}.png'
        p.parent.mkdir(parents=True, exist_ok=True)
        upscale(im, k).save(p, optimize=True)
        self.items.append({'id': f'rpg/{rel}', 'status': 'candidate', **meta})
        self.sheet.append((rel, im))


def components(rgba: np.ndarray):
    m = object_mask_alpha(rgba)
    lab, _ = nd.label(nd.binary_dilation(m, iterations=2))
    lab = lab * m
    out = []
    for i, sl in enumerate(nd.find_objects(lab)):
        if sl is None:
            continue
        area = int((lab[sl] == i + 1).sum())
        if area < 150:
            continue
        out.append({'id': i + 1, 'cy': (sl[0].start + sl[0].stop) / 2, 'cx': (sl[1].start + sl[1].stop) / 2,
                    'box': [int(sl[1].start), int(sl[0].start), int(sl[1].stop), int(sl[0].stop)]})
    return lab, out


def union_box(cs) -> list[int]:
    return [min(c['box'][0] for c in cs), min(c['box'][1] for c in cs), max(c['box'][2] for c in cs), max(c['box'][3] for c in cs)]


def widen_blade(rgba: np.ndarray, mask: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Espadão: gira a espada (diagonal) para a vertical, alarga a lâmina e devolve à diagonal."""
    pre = np.dstack([rgba[..., :3], np.where(mask, 255, 0).astype(np.uint8)])
    im = Image.fromarray(pre, 'RGBA').rotate(-45, resample=Image.BICUBIC, expand=True)
    w, h = im.size
    im = im.resize((int(w * 1.7), int(h * 1.12)), Image.BICUBIC).rotate(45, resample=Image.BICUBIC, expand=True)
    a = np.array(im)
    return a, a[..., 3] > 128


def build_equipment(o: Out) -> None:
    a = load(EQUIP)
    lab, comps = components(a)
    for slot, y0, y1 in TOP_ROWS:
        row = [c for c in comps if y0 - 6 <= c['cy'] <= y1 + 6]
        for col in range(10):
            cell = [c for c in row if int(np.argmin([abs(c['cx'] - x) for x in TOP_COLS])) == col]
            if not cell:
                raise SystemExit(f'{slot} coluna {col + 1}: nenhuma peça')
            m = np.isin(lab, [c['id'] for c in cell])
            o.save(f'equipment/{slot}/{slot}_{col + 1:02d}', pixelize(a, m, ICON, colors=14), ICON_K, {
                'category': 'equipment', 'rarity': TOP_RARITY[col], 'family': TOP_FAMILY[col],
                'src': EQUIP, 'box': union_box(cell)})
    bottom = [c for c in comps if c['cy'] >= 770]
    rows = [sorted([c for c in bottom if int(np.argmin([abs(c['cy'] - y) for y in BOTTOM_Y])) == r], key=lambda c: c['cx']) for r in range(5)]
    for r, row in enumerate(rows):
        if len(row) != 18:
            raise SystemExit(f'linha {r + 1} de armas: {len(row)} peças (esperado 18)')

    def put(kind: str, idx: int, c: dict, rarity: str, n: int, **kw) -> None:
        m = lab == c['id']
        variant = kw.pop('variant', None)
        if kind == 'greatsword':
            src, m = widen_blade(a, m)
        else:
            src = a
        meta = {'category': 'weapon', 'rarity': rarity, 'src': EQUIP, 'box': c['box']}
        if variant:
            meta['variant'] = variant
        o.save(f'weapons/{kind}/{kind}_{n:02d}', pixelize(src, m, ICON, colors=14, **kw), ICON_K, meta)

    for i in range(9):
        put('sword', i, rows[0][i], SET9[i], i + 1)
        put('greatsword', i, rows[0][i], SET9[i], i + 1, variant='lâmina alargada da espada da prancha')
        put('staff', i, rows[2][i], SET9[i], i + 1)
        put('wand', i, rows[2][9 + i], SET9[i], i + 1, margin=5, variant='haste curta')
        put('scepter', i, rows[4][i], SET9[i], i + 1)
        put('orb', i, rows[4][9 + i], SET9[i], i + 1, margin=3)
    for i in range(18):
        put('quiver', i, rows[1][i], SET9[i % 9], i + 1)
        put('grimoire', i, rows[3][i], SET9[i % 9], i + 1)
    for n, col in enumerate(LONGBOW):
        put('longbow', 0, rows[0][col - 1], BOW_RARITY[col], n + 1)
    for n, col in enumerate(RECURVE):
        put('recurve', 0, rows[0][col - 1], BOW_RARITY[col], n + 1)
    for n, col in enumerate(range(10, 19)):
        put('shortbow', 0, rows[0][col - 1], BOW_RARITY[col], n + 1, margin=5, variant='arco reduzido')
    for i, r in enumerate(RAR):
        meta = {'category': 'weapon', 'rarity': r, 'src': 'tools/art/forge.py', 'variant': 'autoral (fora das pranchas)'}
        o.save(f'weapons/shield/shield_{i + 1:02d}', shield(r), ICON_K, dict(meta))
        o.save(f'weapons/mace/mace_{i + 1:02d}', mace(r), ICON_K, dict(meta))


def build_frames(o: Out) -> None:
    for r in RAR:
        o.save(f'frames/rarity_{r}', rarity_frame(r), ICON_K, {
            'category': 'ui', 'rarity': r, 'src': 'tools/art/forge.py', 'variant': 'moldura de raridade (componente independente)'})


def build_chests(o: Out) -> None:
    a = load(CHESTS)
    for rarity, (closed, opened, x0, x1) in CHEST_BOXES.items():
        for state, (y0, y1) in (('closed', closed), ('open', opened)):
            crop = a[y0:y1, x0:x1]
            m = object_mask_alpha(crop)
            lab, n = nd.label(nd.binary_dilation(m, iterations=2))
            if n > 1:  # fica com as peças grandes (o mítico fechado vem em duas partes: asas + corpo)
                sizes = nd.sum(m, lab, range(1, n + 1))
                m = m & np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= sizes.max() * 0.08])
            o.save(f'chests/{rarity}/{state}', pixelize(crop, m, CHEST, colors=18, contrast=1.08), CHEST_K, {
                'category': 'chest', 'rarity': rarity, 'variant': 'fechado' if state == 'closed' else 'aberto',
                'src': CHESTS, 'box': [x0, y0, x1, y1]})


def build_runes(o: Out) -> None:
    a = load(RUNES)
    for r, names in enumerate(RUNE_NAMES):
        for c, name in enumerate(names):
            if not name:
                continue
            (x0, x1), (y0, y1) = RUNE_X[c], RUNE_Y[r]
            t = a[y0 + 9:y1 - 9, x0 + 9:x1 - 9]
            m = seg_tile(t, **RUNE_TUNE.get(name, {}))
            if name in RUNE_ARROWS:
                h, w = m.shape
                bx = RUNE_ARROWS[name]
                m[int(h * bx[1]):int(h * bx[3]), int(w * bx[0]):int(w * bx[2])] = False
                m = drop_border_bits(largest_parts(m, 0.05))
            m = drop_corner_marks(m)
            o.save(f'runes/account/{name}', pixelize(t, m, ICON, colors=12), ICON_K, {
                'category': 'rune', 'src': RUNES, 'box': [x0, y0, x1, y1]})


def build_talents(o: Out) -> None:
    a = load(TALENTS)
    for r, (hero, names) in enumerate(TAL_ROWS):
        y0, y1 = TAL_Y[r]
        for c, name in enumerate(names):
            x0 = TAL_X0 + c * TAL_STEP
            # quadrado central do ladrilho (o fundo com brilho faz parte do ícone de talento)
            side = (y1 - y0) - 16
            cx = x0 + TAL_W // 2
            t = a[y0 + 8:y0 + 8 + side, cx - side // 2:cx - side // 2 + side]
            m = np.ones(t.shape[:2], bool)
            meta = {'category': 'talent', 'src': TALENTS, 'box': [cx - side // 2, y0 + 8, cx - side // 2 + side, y0 + 8 + side]}
            if hero == 'shared':
                meta['variant'] = 'símbolo comum (mesmo desenho para os três heróis)'
            o.save(f'talents/{hero}/{name}', pixelize(t, m, ICON, colors=16, outline=False, margin=0, contrast=1.15), ICON_K, meta)


def review_sheet(o: Out, path: str) -> None:
    cols = 16
    cell = 72
    rows = (len(o.sheet) + cols - 1) // cols
    W = Image.new('RGBA', (cols * cell, rows * cell), (54, 48, 60, 255))
    for i, (_, im) in enumerate(o.sheet):
        k = 2 if im.width <= 32 else 1
        big = upscale(im, k)
        W.alpha_composite(big, ((i % cols) * cell + (cell - big.width) // 2, (i // cols) * cell + (cell - big.height) // 2))
    W.save(path)


def main() -> int:
    for f in (EQUIP, CHESTS, RUNES, TALENTS):
        if not (SRC / f).exists():
            raise SystemExit(f'prancha ausente: {SRC / f}')
    o = Out()
    build_equipment(o)
    build_frames(o)
    build_chests(o)
    build_runes(o)
    build_talents(o)
    SPEC.write_text(json.dumps({
        'about': 'V1.8: assets RPG redesenhados em pixel art a partir das pranchas (tools/art/v18_build.py). Gerado; não edite à mão.',
        'items': o.items}, ensure_ascii=False, indent=1) + '\n')
    print(f'{len(o.items)} assets -> {OUT.relative_to(ROOT)}; spec {SPEC.relative_to(ROOT)}')
    if '--sheet' in sys.argv:
        review_sheet(o, sys.argv[sys.argv.index('--sheet') + 1])
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
