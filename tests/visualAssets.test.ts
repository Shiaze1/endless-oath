import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RARITY_IDS, TEMPLATES } from '../src/rpg/items';
import { RUNE_NODES } from '../src/rpg/runes';
import { SKILLS } from '../src/rpg/skills';
import { NODES } from '../src/rpg/talents';
import { visualAsset, visualAssets, type VisualCategory } from '../src/rpg/visual/assets';
import { RUNE_ART, SKILL_ART, TALENT_ART } from '../src/rpg/visual/nodeArt';
import { SKILL_VISUALS } from '../src/rpg/visual/skillVisuals';
import { CUBE_MODES } from '../src/ui/v17/screens/cube';

/**
 * V1.8 — validação do manifesto central de assets: IDs únicos, arquivos
 * presentes, dimensões reais, categoria coerente e nenhuma referência
 * quebrada vinda das regras (itens, talentos, habilidades, runas, baús) ou das
 * telas.
 */
const PUBLIC = join(__dirname, '..', 'public');

function dims(file: string): [number, number] | null {
  const b = readFileSync(file);
  if (b.subarray(1, 4).toString() === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') {
    const kind = b.subarray(12, 16).toString();
    if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (kind === 'VP8L') {
      const v = b.readUInt32LE(21);
      return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1];
    }
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  }
  return null;
}

const need = (id: string, cat?: VisualCategory | VisualCategory[]): string | null => {
  const a = visualAsset(id);
  if (!a) return `${id}: fora do manifesto`;
  if (cat && !(Array.isArray(cat) ? cat : [cat]).includes(a.category)) return `${id}: categoria ${a.category}, esperado ${String(cat)}`;
  if (a.status === 'rejected') return `${id}: asset rejeitado em uso`;
  return null;
};

describe('Manifesto de assets visuais (V1.8)', () => {
  const list = visualAssets();

  it('tem IDs únicos e caminhos únicos', () => {
    expect(new Set(list.map((a) => a.id)).size).toBe(list.length);
    expect(new Set(list.map((a) => a.path)).size).toBe(list.length);
  });

  it('aponta para arquivos que existem, com as dimensões registradas', () => {
    const bad: string[] = [];
    for (const a of list) {
      const f = join(PUBLIC, a.path);
      if (!existsSync(f)) {
        bad.push(`${a.id}: arquivo ausente`);
        continue;
      }
      if (a.path.endsWith('.svg')) continue;
      const d = dims(f);
      if (!d || d[0] !== a.width || d[1] !== a.height) bad.push(`${a.id}: ${a.width}×${a.height} no manifesto, ${d?.join('×') ?? '?'} no arquivo`);
      if (a.width <= 0 || a.height <= 0) bad.push(`${a.id}: dimensão inválida`);
    }
    expect(bad).toEqual([]);
  });

  it('cobre todos os arquivos de arte servidos (nenhum asset fora do registro)', () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
    const paths = new Set(list.map((a) => a.path));
    const roots = ['assets/ui/v17', 'assets/rpg'].map((r) => join(PUBLIC, r)).filter(existsSync);
    const missing = roots
      .flatMap(walk)
      .filter((f) => /\.(png|webp|svg|jpg)$/.test(f) && !/[\\/](manifests|source)[\\/]/.test(f))
      .map((f) => f.slice(PUBLIC.length).replace(/\\/g, '/'))
      .filter((p) => !paths.has(p));
    expect(missing).toEqual([]);
  });

  it('resolve todas as referências das regras: equipamentos, talentos, habilidades, runas e baús', () => {
    const bad = [
      ...TEMPLATES.flatMap((t) => t.icons.map((i) => need(`items/${i}`, t.category === 'mainhand' ? ['weapon', 'equipment'] : ['equipment', 'weapon']))),
      ...Object.values(NODES).flatMap((nodes) => nodes.map((n) => need(n.icon, ['talent', 'rune', 'ui']))),
      ...SKILLS.map((s) => need(s.icon, ['talent', 'rune'])),
      ...RUNE_NODES.map((n) => need(n.icon, 'rune')),
      ...RARITY_IDS.map((r) => need(`chests/${r}`, 'chest')),
    ].filter((x) => x !== null);
    expect(bad).toEqual([]);
  });

  it('resolve os caminhos de arte citados nas telas', () => {
    const dir = join(__dirname, '..', 'src', 'ui', 'v17');
    const files = [dir, join(dir, 'screens')].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.ts')).map((f) => join(d, f)));
    const re = /['`]((?:items|runes|talents|chests|icons|frame|scenes|heroes)\/[a-z0-9_]+(?:\.(?:png|webp|svg))?)['`]/g;
    const bad: string[] = [];
    for (const f of files) {
      for (const m of readFileSync(f, 'utf8').matchAll(re)) if (!visualAsset(m[1]!)) bad.push(`${f.split(/[\\/]/).pop()}: ${m[1]}`);
    }
    expect(bad).toEqual([]);
  });

  it('registra a origem e o estado de cada asset', () => {
    for (const a of list) {
      expect(a.source.length).toBeGreaterThan(0);
      expect(['legacy', 'candidate', 'approved', 'rejected']).toContain(a.status);
    }
  });
});

describe('Cubo Arcano sem Corrosão (V1.8)', () => {
  it('não oferece o modo Corrosão', () => {
    expect(CUBE_MODES.some((m) => m.id === 'corrosao' || /corros/i.test(m.name))).toBe(false);
    expect(CUBE_MODES[0]!.id).toBe('sintese');
  });
});

describe('V1.8 — ícones de talentos, habilidades e runas', () => {
  const va = visualAsset;
  const ALL_SKILLS = SKILLS;
  it('every mapping points to a V1.8 asset of the right category', () => {
    for (const [id, art] of Object.entries(TALENT_ART)) expect(va(art)?.category, id).toBe('talent');
    for (const [id, art] of Object.entries(SKILL_ART)) expect(va(art)?.category, id).toBe('skill');
    for (const [id, art] of Object.entries(RUNE_ART)) expect(va(art)?.category, id).toBe('rune');
  });
  it('the 15 main skills all have their own V1.8 art, never shared between heroes', () => {
    expect(ALL_SKILLS).toHaveLength(15);
    for (const s of ALL_SKILLS) {
      const art = SKILL_ART[s.id];
      expect(art, s.id).toBeDefined();
      expect(art, s.id).not.toContain('/shared/');
      expect(art, s.id).toContain({ warrior: '/darion/', mage: '/selene/', archer: '/nyra/' }[s.hero]);
      expect(va(SKILL_VISUALS[s.id]!.vfx)?.category, s.id).toBe('vfx');
      expect(va(SKILL_VISUALS[s.id]!.vfx)?.width, s.id).toBe(3072);
    }
  });
  it('no rune icon is used twice (no silent duplicates)', () => {
    const arts = Object.values(RUNE_ART);
    expect(new Set(arts).size).toBe(arts.length);
  });
});
