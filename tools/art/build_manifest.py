"""Gera o manifesto central de assets visuais do RPG (src/rpg/visual/manifest.generated.ts).

Fontes:
- os arquivos em public/assets/ui/v17 (V1.7) e public/assets/rpg (V1.8);
- os specs de recorte em tools/specs/*.json, que dizem de qual prancha e de qual retângulo cada asset saiu,
  e podem marcar "status": "candidate" | "approved" | "rejected" e metadados (characterId, rarity, variant).

Uso: python3 -I tools/art/build_manifest.py
"""
import json
import pathlib
import re
import sys

from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from ui_crops import expand as expand_grids  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
PUBLIC = ROOT / 'public'
BASES = [('assets/ui/v17', 'legacy'), ('assets/rpg', 'candidate')]
OUT = ROOT / 'src/rpg/visual/manifest.generated.ts'
EXTS = {'.png', '.webp', '.svg', '.jpg'}
RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'ancestral']
HEROES = {'darion': 'warrior', 'selene': 'mage', 'nyra': 'archer', 'warrior': 'warrior', 'mage': 'mage', 'archer': 'archer'}
WEAPON_WORDS = ('sword', 'spear', 'mace', 'staff', 'wand', 'bow', 'scepter', 'greatsword', 'weapons/')


def specs():
    out = {}
    for f in sorted((ROOT / 'tools/specs').glob('ui_*.json')):
        data = json.loads(f.read_text())
        for it in expand_grids(data.get('items', [])):
            out[it['id']] = {**it, '_spec': f.name}
    return out


def size(p: pathlib.Path):
    if p.suffix == '.svg':
        m = re.search(r'viewBox="[\d.\-]+ [\d.\-]+ ([\d.]+) ([\d.]+)"', p.read_text(errors='ignore'))
        return (round(float(m.group(1))), round(float(m.group(2)))) if m else (0, 0)
    with Image.open(p) as im:
        return im.size


def category(rel: str) -> str:
    top = rel.split('/')[0]
    name = rel.split('/')[-1]
    if top in ('chests',):
        return 'chest'
    if top == 'skills':  # V1.9: atlas de VFX e ícone de cada habilidade
        return 'vfx' if name == 'vfx' else 'skill'
    if top == 'heroes':
        return 'hero'
    if top == 'runes':
        return 'ui' if name.startswith('emblem_') or name in ('castle', 'statue_l') else 'rune'
    if top == 'talents':
        return 'ui' if name.startswith('arch_') else 'talent'
    if top in ('items', 'equipment'):
        if name.startswith('arch_') or name in ('emblem_tree', 'chalice', 'hourglass'):
            return 'ui'
        return 'weapon' if any(w in rel for w in WEAPON_WORDS) else 'equipment'
    if top == 'materials':
        return 'material'
    return 'ui'


def main() -> int:
    sp = specs()
    rows = []
    for base, default_status in BASES:
        d = PUBLIC / base
        if not d.exists():
            continue
        for p in sorted(d.rglob('*')):
            if p.suffix not in EXTS or not p.is_file() or 'manifests' in p.parts or 'source' in p.parts:
                continue
            rel = p.relative_to(d).with_suffix('').as_posix()
            # V1.7 ids stay as they are ("runes/cmb_swords"); V1.8 ids get the "rpg/" prefix
            aid = rel if base.endswith('v17') else f'rpg/{rel}'
            s = sp.get(aid) or sp.get(rel) or {}
            w, h = size(p)
            row = {
                'id': aid,
                'path': f'/{base}/{p.relative_to(d).as_posix()}',
                'category': s.get('category') or category(rel),
                'width': w,
                'height': h,
                'source': f"{s['src']} {s['box']}" if 'src' in s and 'box' in s else (s.get('src') or 'derivado / sem recorte'),
                'status': s.get('status', default_status),
            }
            for k in ('characterId', 'rarity', 'variant', 'family'):
                if s.get(k):
                    row[k] = s[k]
            if 'rarity' not in row:
                r = next((r for r in RARITIES if re.search(rf'(^|[/_]){r}($|[/_])', rel)), None)
                if r and row['category'] in ('chest', 'equipment', 'weapon', 'ui'):
                    row['rarity'] = r
            if 'characterId' not in row:
                hero = next((v for k, v in HEROES.items() if re.search(rf'(^|[/_]){k}($|[/_])', rel)), None)
                if hero:
                    row['characterId'] = hero
            rows.append(row)
    ids = [r['id'] for r in rows]
    dup = sorted({i for i in ids if ids.count(i) > 1})
    if dup:
        print('IDs duplicados:', dup, file=sys.stderr)
        return 1
    body = ',\n'.join('  ' + json.dumps(r, ensure_ascii=False) for r in rows)
    OUT.write_text(
        '// Gerado por tools/art/build_manifest.py — não edite à mão.\n'
        "import type { RPGVisualAsset } from './assets';\n\n"
        f'export const MANIFEST: readonly RPGVisualAsset[] = [\n{body},\n];\n'
    )
    print(f'{len(rows)} assets -> {OUT.relative_to(ROOT)}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
