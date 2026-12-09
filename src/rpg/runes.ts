import { itemBudget, recommendedLevel } from './balance';

/**
 * Account rune tree (spec §6): permanent, shared by every hero, separate from
 * the talents. 7 branches × 7 nodes + root. Entry 1 rank (1 pt), minor 3 ranks
 * (1 pt/rank), major 2 ranks (2 pts/rank), notable 1 rank (3 pts).
 * Points (decision 7): 1 per 7 floor records (up to 600) + 3 per first biome
 * milestone. Prestígio and Ambiente stay locked until their systems exist, so
 * no node is purely visual. There is no seasonal reset.
 */
export type RuneBonus = 'xpPct' | 'goldPct' | 'attackPct' | 'hpPct' | 'defPct' | 'chestPct' | 'essencePct' | 'sellPct' | 'synthGoldPct' | 'bossDmgPct' | 'bossDrPct';

export const RUNE_BONUS_LABELS: Record<RuneBonus, string> = {
  xpPct: 'Experiência', goldPct: 'Ouro', attackPct: 'Ataque', hpPct: 'Vida', defPct: 'Defesa', chestPct: 'Chance de baú (relativa)',
  essencePct: 'Essência da desmontagem', sellPct: 'Valor de venda', synthGoldPct: 'Desconto de ouro na síntese', bossDmgPct: 'Dano contra chefes',
  bossDrPct: 'Redução de dano de chefes',
};

export type RuneKind = 'entry' | 'minor' | 'major' | 'notable';
export const RUNE_KIND_INFO: Record<RuneKind, { ranks: number; cost: number; perRank: number; label: string }> = {
  entry: { ranks: 1, cost: 1, perRank: 0.02, label: 'Entrada' },
  minor: { ranks: 3, cost: 1, perRank: 0.02, label: 'Menor' },
  major: { ranks: 2, cost: 2, perRank: 0.03, label: 'Maior' },
  notable: { ranks: 1, cost: 3, perRank: 0.05, label: 'Notável' },
};

export interface RuneBranch {
  id: string;
  name: string;
  theme: string;
  color: string;
  locked: string | null;
  emblem: string;
}

export interface RuneNode {
  id: string;
  branch: string;
  kind: RuneKind;
  name: string;
  description: string;
  bonuses: RuneBonus[];
  requires: string[];
  icon: string;
  /** Node centre in the reference art (1672×941); see RUNE_CANVAS. */
  x: number;
  y: number;
}

export const RUNE_BRANCHES: readonly RuneBranch[] = [
  { id: 'exploracao', name: 'Exploração', theme: 'Experiência', color: '#35b7f0', locked: null, emblem: 'runes/emblem_exploracao' },
  { id: 'combate', name: 'Combate', theme: 'Ataque, vida e defesa', color: '#f04a2a', locked: null, emblem: 'runes/emblem_combate' },
  { id: 'saque', name: 'Saque', theme: 'Ouro e baús', color: '#f2b233', locked: null, emblem: 'runes/emblem_saque' },
  { id: 'essencia', name: 'Essência', theme: 'Desmontagem e síntese', color: '#c050f0', locked: null, emblem: 'runes/emblem_essencia' },
  { id: 'chefes', name: 'Chefes', theme: 'Dano e resistência contra chefes', color: '#e8323a', locked: null, emblem: 'runes/emblem_chefes' },
  { id: 'prestigio', name: 'Prestígio', theme: 'Bônus de ciclo', color: '#d08af0', locked: 'Abre com o sistema de prestígio (após o andar 600).', emblem: 'runes/emblem_prestigio' },
  { id: 'ambiente', name: 'Ambiente', theme: 'Descobertas decorativas', color: '#8ad84a', locked: 'Abre com o sistema de descobertas do cenário.', emblem: 'runes/emblem_ambiente' },
];

type N = [kind: RuneKind, name: string, bonuses: RuneBonus[], icon: string, x: number, y: number];
/**
 * Per branch: entry, minor ×3, major ×2, notable. `x`/`y` are the node centres
 * in the reference art's coordinates (1672×941); the tree canvas maps the box
 * RUNE_CANVAS onto the screen, so the layout follows the approved composition.
 */
export const RUNE_CANVAS = { x: 110, y: 130, w: 1130, h: 640, rootX: 710, rootY: 480 } as const;
const DATA: Record<string, N[]> = {
  exploracao: [
    ['entry', 'Trilha do Andarilho', ['xpPct'], 'exp_signpost', 469, 344],
    ['minor', 'Acampamento', ['xpPct'], 'exp_tent', 468, 275],
    ['minor', 'Lanterna Guia', ['xpPct'], 'exp_lantern', 397, 300],
    ['minor', 'Luneta', ['xpPct'], 'exp_spyglass', 397, 232],
    ['major', 'Cume Conquistado', ['xpPct'], 'exp_mountain', 313, 302],
    ['major', 'Passos Firmes', ['xpPct'], 'exp_boots', 312, 230],
    ['notable', 'Mapas Antigos', ['xpPct'], 'exp_book', 232, 250],
  ],
  combate: [
    ['entry', 'Lâminas Gêmeas', ['attackPct'], 'cmb_blades', 663, 320],
    ['minor', 'Força Bruta', ['hpPct'], 'cmb_arm', 788, 325],
    ['minor', 'Coração Valente', ['hpPct'], 'cmb_heart', 728, 276],
    ['minor', 'Escudo Rúnico', ['defPct'], 'cmb_shield', 832, 262],
    ['major', 'Poder de Ataque', ['attackPct'], 'cmb_burst', 638, 256],
    ['major', 'Mira do Carrasco', ['defPct'], 'cmb_target', 777, 214],
    ['notable', 'Manopla do Juramento', ['attackPct', 'hpPct', 'defPct'], 'cmb_gauntlet', 687, 214],
  ],
  saque: [
    ['entry', 'Tesouro Escondido', ['goldPct'], 'loot_treasure', 918, 345],
    ['minor', 'Coroa de Gemas', ['chestPct'], 'loot_gemcrown', 918, 290],
    ['minor', 'Chave Mestra', ['goldPct'], 'loot_key', 1004, 302],
    ['minor', 'Moedas Antigas', ['goldPct'], 'loot_coins', 964, 240],
    ['major', 'Gemas Raras', ['chestPct'], 'loot_gems', 1082, 301],
    ['major', 'Baú do Conquistador', ['goldPct'], 'loot_chest', 1053, 236],
    ['notable', 'Bolsa Farta', ['chestPct'], 'loot_bag', 1144, 247],
  ],
  essencia: [
    ['entry', 'Cálice Arcano', ['essencePct'], 'ess_chalice', 515, 456],
    ['minor', 'Lótus Celeste', ['essencePct'], 'ess_lotus_blue', 444, 498],
    ['minor', 'Cristal Puro', ['sellPct'], 'ess_crystal', 405, 426],
    ['minor', 'Lótus Sombria', ['synthGoldPct'], 'ess_lotus', 354, 489],
    ['major', 'Poção Destilada', ['essencePct'], 'ess_potion', 290, 440],
    ['major', 'Ampulheta', ['synthGoldPct'], 'ess_hourglass', 253, 500],
    ['notable', 'Vórtice Arcano', ['essencePct'], 'ess_vortex', 186, 457],
  ],
  chefes: [
    ['entry', 'Bufão Sangrento', ['bossDmgPct'], 'boss_jester', 894, 456],
    ['minor', 'Máscara Demoníaca', ['bossDmgPct'], 'boss_demon', 970, 426],
    ['minor', 'Caveira Partida', ['bossDrPct'], 'boss_skull', 957, 509],
    ['minor', 'Fúria Infernal', ['bossDmgPct'], 'boss_demon2', 1033, 490],
    ['major', 'Coroa do Regicida', ['bossDmgPct'], 'boss_crown', 1094, 442],
    ['major', 'Sangue do Tirano', ['bossDrPct'], 'boss_blood', 1118, 511],
    ['notable', 'Clava do Juízo', ['bossDmgPct', 'bossDrPct'], 'boss_spike', 1185, 456],
  ],
  prestigio: [
    ['entry', 'Taça da Vitória', ['xpPct'], 'pre_trophy', 565, 635],
    ['minor', 'Estrela do Ciclo', ['xpPct'], 'pre_star', 457, 612],
    ['minor', 'Selo Real', ['xpPct'], 'pre_emblem', 488, 682],
    ['minor', 'Estandarte', ['xpPct'], 'pre_banner', 342, 624],
    ['major', 'Crônicas', ['xpPct'], 'pre_book', 399, 681],
    ['major', 'Coroa Antiga', ['xpPct'], 'pre_crown', 238, 635],
    ['notable', 'Louros Eternos', ['xpPct'], 'pre_laurel', 307, 682],
  ],
  ambiente: [
    ['entry', 'Broto', ['xpPct'], 'env_leaf', 856, 635],
    ['minor', 'Cogumelo', ['xpPct'], 'env_mushroom', 926, 612],
    ['minor', 'Ventania', ['xpPct'], 'env_wind', 899, 698],
    ['minor', 'Cascata', ['xpPct'], 'env_waterfall', 1025, 634],
    ['major', 'Sol Nascente', ['xpPct'], 'env_sun', 967, 682],
    ['major', 'Cristais da Terra', ['xpPct'], 'env_crystals', 1104, 621],
    ['notable', 'Floco Eterno', ['xpPct'], 'env_snow', 1054, 698],
  ],
};

/** Branch emblem positions (reference art) for the labels. */
export const RUNE_EMBLEM_POS: Record<string, [number, number]> = {
  exploracao: [235, 182], combate: [636, 162], saque: [992, 182], essencia: [197, 392], chefes: [1031, 391], prestigio: [256, 574], ambiente: [988, 573],
};

/** entry ← root; minor1, minor2 ← entry; minor3 ← minor1; major1 ← minor2; major2 ← minor3; notable ← both majors. */
const REQ = [['root'], [0], [0], [1], [2], [3], [4, 5]] as const;

export const RUNE_ROOT = 'rune.root';
export const RUNE_NODES: RuneNode[] = [];
for (const b of RUNE_BRANCHES) {
  const list = DATA[b.id]!;
  list.forEach(([kind, name, bonuses, icon, x, y], i) => {
    const id = `rune.${b.id}.${i}`;
    const req = REQ[i]!.map((r) => (r === 'root' ? RUNE_ROOT : `rune.${b.id}.${r}`));
    const info = RUNE_KIND_INFO[kind];
    const pct = info.perRank * 100;
    const description = b.locked
      ? b.locked
      : `+${pct}% de ${bonuses.map((k) => RUNE_BONUS_LABELS[k]).join(', ')} por nível para toda a conta.`;
    RUNE_NODES.push({ id, branch: b.id, kind, name, description, bonuses, requires: req, icon: `runes/${icon}`, x, y });
  });
}
const BY_ID = new Map(RUNE_NODES.map((n) => [n.id, n]));
export const runeNode = (id: string): RuneNode | undefined => BY_ID.get(id);
export const runeBranch = (id: string): RuneBranch | undefined => RUNE_BRANCHES.find((b) => b.id === id);

/** Regions' last floors: first clear of each is a biome milestone (+3 points). */
export const BIOME_MILESTONES = [50, 120, 200, 300, 450, 600] as const;
export const RUNE_POINTS_PER_RECORDS = 7;

/** `completed` = highest floor ever completed in Normal (records do not repeat after prestige). */
export function runePointsEarned(completed: number): number {
  const c = Math.max(0, Math.floor(completed));
  return Math.floor(Math.min(600, c) / RUNE_POINTS_PER_RECORDS) + 3 * BIOME_MILESTONES.filter((m) => c >= m).length;
}

export type RuneRanks = Record<string, number>;

export function runeCost(id: string, rank = 1): number {
  const n = runeNode(id);
  return n ? RUNE_KIND_INFO[n.kind].cost * rank : 0;
}

export function runePointsSpent(ranks: RuneRanks): number {
  let sum = 0;
  for (const [id, r] of Object.entries(ranks)) sum += runeCost(id, r);
  return sum;
}

export function canRuneUp(ranks: RuneRanks, id: string, completed: number): { ok: true } | { ok: false; reason: string } {
  const n = runeNode(id);
  if (!n) return { ok: false, reason: 'Runa inexistente.' };
  const b = runeBranch(n.branch)!;
  if (b.locked) return { ok: false, reason: b.locked };
  const cur = ranks[id] ?? 0;
  if (cur >= RUNE_KIND_INFO[n.kind].ranks) return { ok: false, reason: 'Nível máximo.' };
  const missing = n.requires.filter((r) => r !== RUNE_ROOT && (ranks[r] ?? 0) <= 0);
  if (missing.length) return { ok: false, reason: `Requer ${missing.map((m) => runeNode(m)!.name).join(' e ')}.` };
  if (runePointsSpent(ranks) + RUNE_KIND_INFO[n.kind].cost > runePointsEarned(completed)) return { ok: false, reason: 'Pontos de runa insuficientes.' };
  return { ok: true };
}

/** Totals per bonus. Loot is capped at +25% relative chest chance (spec §6). */
export function runeBonuses(ranks: RuneRanks): Record<RuneBonus, number> {
  const out = Object.fromEntries(Object.keys(RUNE_BONUS_LABELS).map((k) => [k, 0])) as Record<RuneBonus, number>;
  for (const [id, r] of Object.entries(ranks)) {
    const n = runeNode(id);
    if (!n || !r || runeBranch(n.branch)!.locked) continue;
    for (const k of n.bonuses) out[k] += RUNE_KIND_INFO[n.kind].perRank * r;
  }
  out.chestPct = Math.min(0.25, out.chestPct);
  out.synthGoldPct = Math.min(0.3, out.synthGoldPct);
  return out;
}

/** Respec: free until the record reaches floor 25, then 100·B(R(record)) gold. */
export function runeRespecCost(record: number): number {
  return record < 25 ? 0 : Math.round(100 * itemBudget(recommendedLevel(record)));
}

export const RUNE_TOTAL_COST = RUNE_NODES.reduce((s, n) => s + RUNE_KIND_INFO[n.kind].cost * RUNE_KIND_INFO[n.kind].ranks, 0);
