import { LEVEL_CAP } from './balance';
import type { HeroId } from './items';
import { skillDef } from './skills';

/**
 * Individual talent trees (spec §7). Three branches per hero, ten nodes per
 * branch: root skill (5 ranks), 3 passives (3), 3 enhancements (3), 2
 * synergies (2), apex (1) → 28 ranks per branch, 84 per hero.
 * Points (decision 8): 1 every 2 levels (50 at 101) + 2 at levels 20/40/60/80/100 (10) = 60.
 */
export type TalentStat =
  | 'attackPct' | 'magicPct' | 'hpPct' | 'defPct' | 'critPp' | 'critMultPp' | 'aspdPct' | 'dodgePp'
  | 'lifestealPp' | 'cdrPp' | 'manaRegenPct' | 'skillPowerPct' | 'bossDmgPct';

export const TALENT_STAT_LABELS: Record<TalentStat, string> = {
  attackPct: 'Ataque', magicPct: 'Poder mágico', hpPct: 'Vida', defPct: 'Defesa', critPp: 'Chance de crítico', critMultPp: 'Dano crítico',
  aspdPct: 'Velocidade de ataque', dodgePp: 'Esquiva', lifestealPp: 'Roubo de vida', cdrPp: 'Redução de recarga',
  manaRegenPct: 'Regeneração de mana', skillPowerPct: 'Poder de habilidades', bossDmgPct: 'Dano contra chefes',
};
/** pp stats are absolute percentage points; the rest are relative percents. */
export const TALENT_STAT_PP = new Set<TalentStat>(['critPp', 'critMultPp', 'dodgePp', 'lifestealPp', 'cdrPp']);

export type TalentEffect =
  | { type: 'skill'; skill: string }
  | { type: 'stat'; stat: TalentStat; perRank: number }
  | { type: 'skillCoef'; skill: string; perRank: number };

export type NodeKind = 'root' | 'passive' | 'enhancement' | 'synergy' | 'apex';
export interface TalentNode {
  id: string;
  hero: HeroId;
  branch: number;
  key: 'root' | 'p1' | 'p2' | 'p3' | 'e1' | 'e2' | 'e3' | 's1' | 's2' | 'apex';
  kind: NodeKind;
  name: string;
  ranks: number;
  row: number;
  col: number;
  requires: string[];
  /** One of these is enough (apex). */
  requiresAny?: boolean;
  effect: TalentEffect;
  icon: string;
}

export interface TalentBranch {
  hero: HeroId;
  index: number;
  id: string;
  name: string;
  tagline: string;
  color: string;
  art: string | null;
  emblem: string;
}

const ROW_LEVEL = [1, 10, 25, 50, 75];
export const levelForRow = (row: number): number => ROW_LEVEL[row] ?? 1;

type Spec = [name: string, effect: TalentEffect, icon: string];
interface BranchSpec {
  id: string;
  name: string;
  tagline: string;
  color: string;
  art: string | null;
  emblem: string;
  nodes: Record<TalentNode['key'], Spec>;
}

const st = (stat: TalentStat, perRank: number): TalentEffect => ({ type: 'stat', stat, perRank });
const sk = (skill: string): TalentEffect => ({ type: 'skill', skill });
const sc = (skill: string, perRank: number): TalentEffect => ({ type: 'skillCoef', skill, perRank });

const TREES: Record<HeroId, BranchSpec[]> = {
  warrior: [
    {
      id: 'juramento', name: 'Juramento', tagline: 'Golpes sagrados e dano constante em nome da Oath.', color: '#e8b04a', art: null, emblem: 'runes/emblem_combate',
      nodes: {
        root: ['Corte do Juramento', sk('darion_oath_cut'), 'runes/cmb_swords'],
        p1: ['Lâmina Consagrada', st('attackPct', 0.03), 'runes/cmb_blades'],
        p2: ['Fervor', st('aspdPct', 0.02), 'runes/cmb_burst'],
        p3: ['Golpe Certeiro', st('critPp', 0.01), 'runes/cmb_target'],
        e1: ['Corte Profundo', sc('darion_oath_cut', 0.1), 'runes/cmb_slash'],
        e2: ['Investida do Guardião', sk('darion_guardian_charge'), 'runes/cmb_gauntlet'],
        e3: ['Ira Justa', st('critMultPp', 0.05), 'runes/cmb_arm'],
        s1: ['Juramento Inabalável', st('skillPowerPct', 0.04), 'runes/pre_star'],
        s2: ['Caçador de Tiranos', st('bossDmgPct', 0.05), 'runes/boss_crown'],
        apex: ['Avatar da Oath', st('attackPct', 0.08), 'runes/pre_emblem'],
      },
    },
    {
      id: 'bastiao', name: 'Bastião', tagline: 'Defesa, vida e barreiras que não cedem.', color: '#7fb2e8', art: null, emblem: 'runes/emblem_prestigio',
      nodes: {
        root: ['Bastião de Ferro', sk('darion_iron_bastion'), 'runes/cmb_shield'],
        p1: ['Couraça Viva', st('hpPct', 0.03), 'runes/cmb_heart'],
        p2: ['Postura Firme', st('defPct', 0.04), 'runes/exp_mountain'],
        p3: ['Fôlego de Guerra', st('manaRegenPct', 0.05), 'runes/ess_potion'],
        e1: ['Muralha', sc('darion_iron_bastion', 0.1), 'runes/loot_gemcrown'],
        e2: ['Último Juramento', sk('darion_last_oath'), 'runes/pre_trophy'],
        e3: ['Sangue Antigo', st('lifestealPp', 0.005), 'runes/boss_blood'],
        s1: ['Vigília Eterna', st('hpPct', 0.04), 'runes/exp_lantern'],
        s2: ['Disciplina', st('cdrPp', 0.02), 'runes/ess_hourglass'],
        apex: ['Fortaleza Viva', st('defPct', 0.1), 'runes/pre_laurel'],
      },
    },
    {
      id: 'retaliacao', name: 'Retaliação', tagline: 'Pune quem ousa atacar: bloqueio e contra-golpe.', color: '#e0564a', art: null, emblem: 'runes/emblem_chefes',
      nodes: {
        root: ['Retaliação', sk('darion_retaliation'), 'runes/boss_spike'],
        p1: ['Espinhos', st('defPct', 0.03), 'runes/boss_jester'],
        p2: ['Fúria Contida', st('attackPct', 0.02), 'runes/boss_demon'],
        p3: ['Reflexos', st('dodgePp', 0.01), 'runes/exp_boots'],
        e1: ['Contra-ataque', sc('darion_retaliation', 0.15), 'runes/boss_demon2'],
        e2: ['Sede de Batalha', st('lifestealPp', 0.005), 'runes/boss_skull'],
        e3: ['Golpe Brutal', st('critMultPp', 0.06), 'runes/cmb_burst'],
        s1: ['Vingança', st('skillPowerPct', 0.05), 'runes/boss_blood'],
        s2: ['Matador de Chefes', st('bossDmgPct', 0.06), 'runes/boss_crown'],
        apex: ['Juiz Implacável', st('critPp', 0.05), 'runes/emblem_chefes'],
      },
    },
  ],
  mage: [
    {
      id: 'arcano', name: 'Arcano', tagline: 'Poder bruto dos fragmentos estelares.', color: '#b07af5', art: null, emblem: 'runes/emblem_essencia',
      nodes: {
        root: ['Fragmento Arcano', sk('selene_arcane_shard'), 'runes/ess_crystal'],
        p1: ['Mente Afiada', st('magicPct', 0.03), 'runes/ess_potion'],
        p2: ['Canalização', st('manaRegenPct', 0.06), 'runes/ess_vortex'],
        p3: ['Foco Estelar', st('critPp', 0.01), 'runes/pre_star'],
        e1: ['Estilhaços', sc('selene_arcane_shard', 0.1), 'runes/ess_lotus'],
        e2: ['Colapso Astral', sk('selene_astral_collapse'), 'runes/ess_lotus_blue'],
        e3: ['Sobrecarga', st('critMultPp', 0.05), 'runes/cmb_burst'],
        s1: ['Ressonância', st('skillPowerPct', 0.05), 'runes/ess_chalice'],
        s2: ['Ruína dos Reis', st('bossDmgPct', 0.05), 'runes/boss_crown'],
        apex: ['Singularidade', st('magicPct', 0.08), 'runes/emblem_essencia'],
      },
    },
    {
      id: 'tempo', name: 'Tempo', tagline: 'Dobra o tempo: recargas curtas e inimigos lentos.', color: '#6fd3e8', art: null, emblem: 'runes/emblem_exploracao',
      nodes: {
        root: ['Prisão Temporal', sk('selene_time_prison'), 'runes/ess_hourglass'],
        p1: ['Areia Veloz', st('cdrPp', 0.01), 'runes/env_wind'],
        p2: ['Pulso Rápido', st('aspdPct', 0.02), 'runes/exp_spyglass'],
        p3: ['Eco Arcano', st('manaRegenPct', 0.05), 'runes/env_snow'],
        e1: ['Grilhões', sc('selene_time_prison', 0.1), 'runes/loot_key'],
        e2: ['Rasgo da Realidade', sk('selene_reality_rift'), 'runes/ess_lotus'],
        e3: ['Paradoxo', st('skillPowerPct', 0.03), 'runes/env_crystals'],
        s1: ['Fluxo Contínuo', st('cdrPp', 0.02), 'runes/env_waterfall'],
        s2: ['Instante Eterno', st('critPp', 0.02), 'runes/env_sun'],
        apex: ['Senhora do Tempo', st('aspdPct', 0.08), 'runes/emblem_exploracao'],
      },
    },
    {
      id: 'veu', name: 'Véu', tagline: 'Barreiras e proteção entre os mundos.', color: '#9f8cf0', art: null, emblem: 'runes/emblem_saque',
      nodes: {
        root: ['Barreira do Véu', sk('selene_veil_barrier'), 'runes/ess_vortex'],
        p1: ['Pele Etérea', st('hpPct', 0.03), 'runes/cmb_heart'],
        p2: ['Manto Arcano', st('defPct', 0.04), 'runes/exp_tent'],
        p3: ['Passo Fantasma', st('dodgePp', 0.01), 'runes/env_wind'],
        e1: ['Véu Espesso', sc('selene_veil_barrier', 0.12), 'runes/loot_gems'],
        e2: ['Dreno Astral', st('lifestealPp', 0.005), 'runes/ess_chalice'],
        e3: ['Égide', st('hpPct', 0.04), 'runes/cmb_shield'],
        s1: ['Santuário', st('defPct', 0.05), 'runes/pre_banner'],
        s2: ['Vontade Inquebrável', st('manaRegenPct', 0.08), 'runes/ess_potion'],
        apex: ['Guardiã do Véu', st('hpPct', 0.08), 'runes/emblem_saque'],
      },
    },
  ],
  archer: [
    {
      id: 'precisao', name: 'Precisão', tagline: 'Aperfeiçoa a mira, o dano consistente e a técnica.', color: '#e8b33a', art: 'talents/arch_precisao', emblem: 'talents/nyra_b_r1b',
      nodes: {
        root: ['Flecha Sombria', sk('nyra_shadow_arrow'), 'talents/nyra_b_root'],
        p1: ['Mira Firme', st('attackPct', 0.03), 'talents/nyra_b_r1a'],
        p2: ['Olho de Falcão', st('critPp', 0.01), 'talents/nyra_b_r1b'],
        p3: ['Corda Tensa', st('aspdPct', 0.02), 'talents/nyra_b_r1c'],
        e1: ['Ponta Serrilhada', sc('nyra_shadow_arrow', 0.1), 'talents/nyra_b_r2a'],
        e2: ['Chuva de Sombras', sk('nyra_shadow_rain'), 'talents/nyra_b_r3b'],
        e3: ['Disparo Letal', st('critMultPp', 0.05), 'talents/nyra_b_r2c'],
        s1: ['Vento a Favor', st('aspdPct', 0.03), 'talents/nyra_b_r3a'],
        s2: ['Alvo Marcado', st('bossDmgPct', 0.05), 'talents/nyra_b_r3c'],
        apex: ['Flecha Final', st('critPp', 0.05), 'talents/nyra_b_apex'],
      },
    },
    {
      id: 'sombras', name: 'Sombras', tagline: 'Furtividade, controle e letalidade nas trevas.', color: '#b04ee8', art: 'talents/arch_sombras', emblem: 'talents/nyra_a_root',
      nodes: {
        root: ['Passo Sombrio', sk('nyra_shadow_step'), 'talents/nyra_a_r1b'],
        p1: ['Névoa', st('dodgePp', 0.01), 'talents/nyra_a_r1a'],
        p2: ['Capuz das Trevas', st('hpPct', 0.03), 'talents/nyra_a_root'],
        p3: ['Vórtice', st('cdrPp', 0.01), 'talents/nyra_a_r1c'],
        e1: ['Presságio', st('critMultPp', 0.05), 'talents/nyra_a_r2a'],
        e2: ['Explosão Abissal', sk('nyra_abyssal_burst'), 'talents/nyra_a_r2b'],
        e3: ['Visão Umbral', st('critPp', 0.01), 'talents/nyra_a_r2c'],
        s1: ['Areia Negra', st('skillPowerPct', 0.05), 'talents/nyra_a_r3a'],
        s2: ['Duplo Sombrio', st('lifestealPp', 0.005), 'talents/nyra_a_r3c'],
        apex: ['Ceifadora', st('attackPct', 0.08), 'talents/nyra_a_apex'],
      },
    },
    {
      id: 'caca', name: 'Caça', tagline: 'Marca a presa, persegue e não erra o golpe final.', color: '#e04a5a', art: 'talents/arch_caca', emblem: 'talents/nyra_c_root',
      nodes: {
        root: ['Marca do Caçador', sk('nyra_hunter_mark'), 'talents/nyra_c_r1b'],
        p1: ['Rastreio', st('attackPct', 0.02), 'talents/nyra_c_r1a'],
        p2: ['Passos Leves', st('dodgePp', 0.01), 'talents/nyra_c_root'],
        p3: ['Garras', st('critMultPp', 0.04), 'talents/nyra_c_r1c'],
        e1: ['Laço', st('aspdPct', 0.02), 'talents/nyra_c_r2a'],
        e2: ['Pluma Rubra', sc('nyra_hunter_mark', 0.15), 'talents/nyra_c_r2b'],
        e3: ['Redemoinho', st('skillPowerPct', 0.03), 'talents/nyra_c_r2c'],
        s1: ['Corrida Selvagem', st('aspdPct', 0.03), 'talents/nyra_c_r3a'],
        s2: ['Instinto', st('dodgePp', 0.02), 'talents/nyra_c_r3c'],
        apex: ['Predadora', st('bossDmgPct', 0.1), 'talents/nyra_c_apex'],
      },
    },
  ],
};

const LAYOUT: Record<TalentNode['key'], { kind: NodeKind; ranks: number; row: number; col: number; requires: TalentNode['key'][]; any?: boolean }> = {
  root: { kind: 'root', ranks: 5, row: 0, col: 1, requires: [] },
  p1: { kind: 'passive', ranks: 3, row: 1, col: 0, requires: ['root'] },
  p2: { kind: 'passive', ranks: 3, row: 1, col: 1, requires: ['root'] },
  p3: { kind: 'passive', ranks: 3, row: 1, col: 2, requires: ['root'] },
  e1: { kind: 'enhancement', ranks: 3, row: 2, col: 0, requires: ['p1'] },
  e2: { kind: 'enhancement', ranks: 3, row: 2, col: 1, requires: ['p2'] },
  e3: { kind: 'enhancement', ranks: 3, row: 2, col: 2, requires: ['p3'] },
  s1: { kind: 'synergy', ranks: 2, row: 3, col: 0, requires: ['e1'] },
  s2: { kind: 'synergy', ranks: 2, row: 3, col: 2, requires: ['e3'] },
  apex: { kind: 'apex', ranks: 1, row: 4, col: 1, requires: ['s1', 's2'], any: true },
};

export const BRANCHES: Record<HeroId, TalentBranch[]> = {} as Record<HeroId, TalentBranch[]>;
export const NODES: Record<HeroId, TalentNode[]> = {} as Record<HeroId, TalentNode[]>;
for (const hero of Object.keys(TREES) as HeroId[]) {
  BRANCHES[hero] = [];
  NODES[hero] = [];
  TREES[hero].forEach((b, index) => {
    BRANCHES[hero].push({ hero, index, id: b.id, name: b.name, tagline: b.tagline, color: b.color, art: b.art, emblem: b.emblem });
    for (const key of Object.keys(LAYOUT) as TalentNode['key'][]) {
      const l = LAYOUT[key];
      const [name, effect, icon] = b.nodes[key];
      const node: TalentNode = {
        id: `${hero}.${b.id}.${key}`, hero, branch: index, key, kind: l.kind, name,
        ranks: effect.type === 'skill' && l.kind !== 'root' ? 3 : l.ranks,
        row: l.row, col: l.col, requires: l.requires.map((r) => `${hero}.${b.id}.${r}`), effect, icon,
      };
      if (l.any) node.requiresAny = true;
      NODES[hero].push(node);
    }
  });
}
const NODE_BY_ID = new Map(Object.values(NODES).flat().map((n) => [n.id, n]));
export const talentNode = (id: string): TalentNode | undefined => NODE_BY_ID.get(id);

/** The first branch's root skill comes free at rank 1. */
export const startingSkillNode = (hero: HeroId): string => NODES[hero][0]!.id;

export function talentPointsForLevel(level: number): number {
  const l = Math.max(1, Math.min(LEVEL_CAP, Math.floor(level)));
  const milestones = [20, 40, 60, 80, 100].filter((m) => l >= m).length * 2;
  return Math.floor((l - 1) / 2) + milestones;
}

export type TalentRanks = Record<string, number>;

/** Points spent (the free starting rank does not count). */
export function talentPointsSpent(hero: HeroId, ranks: TalentRanks): number {
  let sum = 0;
  for (const n of NODES[hero]) sum += ranks[n.id] ?? 0;
  return Math.max(0, sum - 1);
}

export function canRankUp(hero: HeroId, ranks: TalentRanks, nodeId: string, heroLevel: number): { ok: true } | { ok: false; reason: string } {
  const node = talentNode(nodeId);
  if (!node || node.hero !== hero) return { ok: false, reason: 'Talento inexistente.' };
  const cur = ranks[nodeId] ?? 0;
  if (cur >= node.ranks) return { ok: false, reason: 'Nível máximo.' };
  if (heroLevel < levelForRow(node.row)) return { ok: false, reason: `Requer nível ${levelForRow(node.row)} do herói.` };
  const met = node.requires.map((r) => (ranks[r] ?? 0) > 0);
  if (node.requires.length && !(node.requiresAny ? met.some(Boolean) : met.every(Boolean))) {
    return { ok: false, reason: `Requer ${node.requires.map((r) => talentNode(r)!.name).join(node.requiresAny ? ' ou ' : ' e ')}.` };
  }
  if (talentPointsSpent(hero, ranks) >= talentPointsForLevel(heroLevel)) return { ok: false, reason: 'Sem pontos de talento livres.' };
  return { ok: true };
}

/** Stat totals and skill info granted by the ranks. */
export function talentBonuses(hero: HeroId, ranks: TalentRanks): { stats: Partial<Record<TalentStat, number>>; skills: { id: string; rank: number; coefBonus: number }[] } {
  const stats: Partial<Record<TalentStat, number>> = {};
  const skills = new Map<string, { id: string; rank: number; coefBonus: number }>();
  for (const n of NODES[hero]) {
    const r = ranks[n.id] ?? 0;
    if (!r) continue;
    const e = n.effect;
    if (e.type === 'stat') stats[e.stat] = (stats[e.stat] ?? 0) + e.perRank * r;
    else if (e.type === 'skill') {
      const s = skills.get(e.skill) ?? { id: e.skill, rank: 0, coefBonus: 0 };
      s.rank = r;
      skills.set(e.skill, s);
    }
  }
  for (const n of NODES[hero]) {
    const r = ranks[n.id] ?? 0;
    if (r && n.effect.type === 'skillCoef') {
      const s = skills.get(n.effect.skill);
      if (s) s.coefBonus += n.effect.perRank * r;
    }
  }
  return { stats, skills: [...skills.values()].filter((s) => skillDef(s.id)) };
}

export function describeEffect(e: TalentEffect, rank: number): string {
  if (e.type === 'skill') return `Habilidade ativa: ${skillDef(e.skill)?.name ?? e.skill}${rank > 1 ? ` (+${(rank - 1) * 8}% de coeficiente, −${(rank - 1) * 2}% de recarga)` : ''}`;
  if (e.type === 'skillCoef') return `+${Math.round(e.perRank * rank * 100)}% de potência em ${skillDef(e.skill)?.name ?? e.skill}`;
  const v = e.perRank * rank * 100;
  const txt = Number.isInteger(v) ? v.toString() : v.toFixed(1).replace('.', ',');
  return `+${txt}${TALENT_STAT_PP.has(e.stat) ? ' p.p.' : '%'} de ${TALENT_STAT_LABELS[e.stat]}`;
}
