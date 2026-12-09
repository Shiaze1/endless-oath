import { createRng, type Rng } from '../core/Random';
import { itemBudget, LEVEL_CAP } from './balance';

/**
 * Equipment model and deterministic generator (spec §3). An item is fully
 * defined by its persisted fields; `seed` is kept for provenance only, it is
 * never re-rolled.
 */
export const RARITY_IDS = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'ancestral'] as const;
export type Rarity = (typeof RARITY_IDS)[number];

export interface RarityInfo {
  id: Rarity;
  index: number;
  name: string;
  /** Plural/feminine forms used by chest labels ("Baú Raro"). */
  chestName: string;
  color: string;
  budget: number;
  affixes: number;
  sockets: number;
}

export const RARITIES: Record<Rarity, RarityInfo> = {
  common: { id: 'common', index: 0, name: 'Comum', chestName: 'Comum', color: '#a9a39a', budget: 1, affixes: 0, sockets: 0 },
  uncommon: { id: 'uncommon', index: 1, name: 'Incomum', chestName: 'Incomum', color: '#58c94a', budget: 1.08, affixes: 1, sockets: 0 },
  rare: { id: 'rare', index: 2, name: 'Raro', chestName: 'Raro', color: '#3f8ef0', budget: 1.18, affixes: 2, sockets: 0 },
  epic: { id: 'epic', index: 3, name: 'Épico', chestName: 'Épico', color: '#a35cf0', budget: 1.32, affixes: 3, sockets: 1 },
  legendary: { id: 'legendary', index: 4, name: 'Lendário', chestName: 'Lendário', color: '#f2b233', budget: 1.48, affixes: 4, sockets: 1 },
  mythic: { id: 'mythic', index: 5, name: 'Mítico', chestName: 'Mítico', color: '#e2384d', budget: 1.68, affixes: 5, sockets: 2 },
  ancestral: { id: 'ancestral', index: 6, name: 'Ancestral', chestName: 'Ancestral', color: '#35d6c8', budget: 1.9, affixes: 6, sockets: 3 },
};
export const rarityAt = (index: number): Rarity => RARITY_IDS[Math.max(0, Math.min(6, index))]!;

/** The 13 equipment slots. Earrings, bracelets and rings come in pairs. */
export const SLOT_IDS = [
  'helmet', 'armor', 'gloves', 'boots', 'amulet', 'earring1', 'earring2', 'bracelet1', 'bracelet2', 'ring1', 'ring2', 'mainhand', 'offhand',
] as const;
export type SlotId = (typeof SLOT_IDS)[number];

export const CATEGORY_IDS = ['mainhand', 'offhand', 'armor', 'helmet', 'gloves', 'boots', 'amulet', 'earring', 'bracelet', 'ring'] as const;
export type Category = (typeof CATEGORY_IDS)[number];

/** Drop weights per category (sum 100). */
export const CATEGORY_WEIGHTS: Record<Category, number> = {
  mainhand: 14, offhand: 10, armor: 12, helmet: 8, gloves: 8, boots: 8, amulet: 10, earring: 10, bracelet: 10, ring: 10,
};

export const CATEGORY_NAMES: Record<Category, string> = {
  mainhand: 'Arma principal', offhand: 'Arma secundária', armor: 'Armadura', helmet: 'Elmo', gloves: 'Luvas', boots: 'Botas',
  amulet: 'Amuleto', earring: 'Brinco', bracelet: 'Bracelete', ring: 'Anel',
};

export const SLOT_CATEGORY: Record<SlotId, Category> = {
  helmet: 'helmet', armor: 'armor', gloves: 'gloves', boots: 'boots', amulet: 'amulet', earring1: 'earring', earring2: 'earring',
  bracelet1: 'bracelet', bracelet2: 'bracelet', ring1: 'ring', ring2: 'ring', mainhand: 'mainhand', offhand: 'offhand',
};

export const SLOT_NAMES: Record<SlotId, string> = {
  helmet: 'Elmo', armor: 'Armadura', gloves: 'Luvas', boots: 'Botas', amulet: 'Amuleto', earring1: 'Brinco (E)', earring2: 'Brinco (D)',
  bracelet1: 'Bracelete (E)', bracelet2: 'Bracelete (D)', ring1: 'Anel (E)', ring2: 'Anel (D)', mainhand: 'Arma principal', offhand: 'Arma secundária',
};

/** The three heroes of V1.7 (ids kept from the class catalog; aliases are display names). */
export const HERO_IDS = ['warrior', 'mage', 'archer'] as const;
export type HeroId = (typeof HERO_IDS)[number];
export const HERO_NAMES: Record<HeroId, string> = { warrior: 'Dárion', mage: 'Selene', archer: 'Nyra' };
export const HERO_TITLES: Record<HeroId, string> = { warrior: 'Guardião da Oath', mage: 'Arquimaga do Véu', archer: 'Ceifadora das Sombras' };
export const HERO_CLASS_NAMES: Record<HeroId, string> = { warrior: 'Guerreiro', mage: 'Maga', archer: 'Arqueira' };
export const isHeroId = (id: string): id is HeroId => (HERO_IDS as readonly string[]).includes(id);

// ------------------------------------------------------------------ weapon archetypes (spec §3 table)
export type WeaponKind = 'sword' | 'greatsword' | 'mace' | 'staff' | 'wand' | 'scepter' | 'longbow' | 'shortbow' | 'recurve';
export type OffhandKind = 'shield' | 'grimoire' | 'orb' | 'quiver';

export interface Archetype {
  id: string;
  hero: HeroId;
  name: string;
  weapon: WeaponKind;
  offhand: OffhandKind | null;
  twoHanded: boolean;
  damageCoef: number;
  speedCoef: number;
  effect: string;
  /** Machine-readable effect. */
  bonus: { defensePct?: number; critPp?: number; dodgePp?: number; skillPowerPct?: number; manaRegenPct?: number; barrierPct?: number; skillDamagePct?: number };
}

export const ARCHETYPES: readonly Archetype[] = [
  { id: 'sword_shield', hero: 'warrior', name: 'Espada e escudo', weapon: 'sword', offhand: 'shield', twoHanded: false, damageCoef: 1, speedCoef: 1, effect: 'Escudo: +10% de defesa', bonus: { defensePct: 0.1 } },
  { id: 'greatsword', hero: 'warrior', name: 'Espadão', weapon: 'greatsword', offhand: null, twoHanded: true, damageCoef: 1.45, speedCoef: 0.75, effect: 'Duas mãos: +5 p.p. de crítico', bonus: { critPp: 0.05 } },
  { id: 'mace_shield', hero: 'warrior', name: 'Maça e escudo', weapon: 'mace', offhand: 'shield', twoHanded: false, damageCoef: 0.9, speedCoef: 1.05, effect: 'Escudo: +20% de defesa', bonus: { defensePct: 0.2 } },
  { id: 'staff', hero: 'mage', name: 'Cajado', weapon: 'staff', offhand: null, twoHanded: true, damageCoef: 1.4, speedCoef: 0.75, effect: '+8% de poder de habilidades', bonus: { skillPowerPct: 0.08 } },
  { id: 'wand_grimoire', hero: 'mage', name: 'Varinha e grimório', weapon: 'wand', offhand: 'grimoire', twoHanded: false, damageCoef: 0.8, speedCoef: 1.25, effect: '+10% de regeneração de mana', bonus: { manaRegenPct: 0.1 } },
  { id: 'scepter_orb', hero: 'mage', name: 'Cetro e orbe', weapon: 'scepter', offhand: 'orb', twoHanded: false, damageCoef: 1, speedCoef: 1, effect: '+10% de barreira', bonus: { barrierPct: 0.1 } },
  { id: 'longbow', hero: 'archer', name: 'Arco longo e aljava', weapon: 'longbow', offhand: 'quiver', twoHanded: false, damageCoef: 1.25, speedCoef: 0.85, effect: '+5 p.p. de crítico', bonus: { critPp: 0.05 } },
  { id: 'shortbow', hero: 'archer', name: 'Arco curto e aljava', weapon: 'shortbow', offhand: 'quiver', twoHanded: false, damageCoef: 0.8, speedCoef: 1.3, effect: '+5 p.p. de esquiva', bonus: { dodgePp: 0.05 } },
  { id: 'recurve', hero: 'archer', name: 'Arco recurvo e aljava', weapon: 'recurve', offhand: 'quiver', twoHanded: false, damageCoef: 1, speedCoef: 1.05, effect: '+10% de dano de habilidades', bonus: { skillDamagePct: 0.1 } },
];
export const archetypesOf = (hero: HeroId): Archetype[] => ARCHETYPES.filter((a) => a.hero === hero);
export const archetypeForWeapon = (weapon: WeaponKind): Archetype => ARCHETYPES.find((a) => a.weapon === weapon)!;

const WEAPONS_BY_HERO: Record<HeroId, WeaponKind[]> = {
  warrior: ['sword', 'greatsword', 'mace'],
  mage: ['staff', 'wand', 'scepter'],
  archer: ['longbow', 'shortbow', 'recurve'],
};
const OFFHAND_BY_HERO: Record<HeroId, OffhandKind[]> = { warrior: ['shield'], mage: ['grimoire', 'orb'], archer: ['quiver'] };

// ------------------------------------------------------------------ stats on items
/** Stats an item can carry. Every key has a real effect in combat or rewards. */
export type ItemStat =
  | 'attack' | 'magicPower' | 'maxHp' | 'defense' | 'magicDefense' | 'maxMana'
  | 'attackSpeedPct' | 'critChance' | 'critMultiplier' | 'dodgeChance' | 'lifesteal' | 'cdr' | 'manaRegenPct' | 'bossDamagePct';

export const ITEM_STAT_LABELS: Record<ItemStat, string> = {
  attack: 'Ataque', magicPower: 'Poder mágico', maxHp: 'Vida', defense: 'Defesa', magicDefense: 'Defesa mágica', maxMana: 'Mana',
  attackSpeedPct: 'Velocidade de ataque', critChance: 'Chance de crítico', critMultiplier: 'Dano crítico', dodgeChance: 'Esquiva',
  lifesteal: 'Roubo de vida', cdr: 'Redução de recarga', manaRegenPct: 'Regeneração de mana', bossDamagePct: 'Dano contra chefes',
};
/** 'pp' = percentage points (absolute), 'pct' = relative percent, 'flat' = plain number. */
export const ITEM_STAT_UNIT: Record<ItemStat, 'flat' | 'pct' | 'pp'> = {
  attack: 'flat', magicPower: 'flat', maxHp: 'flat', defense: 'flat', magicDefense: 'flat', maxMana: 'flat',
  attackSpeedPct: 'pct', critChance: 'pp', critMultiplier: 'pp', dodgeChance: 'pp', lifesteal: 'pp', cdr: 'pp', manaRegenPct: 'pct', bossDamagePct: 'pct',
};

export interface ItemAffix {
  stat: ItemStat;
  value: number;
}

export interface Item {
  id: string;
  templateId: string;
  name: string;
  category: Category;
  /** Hero that can equip it; null = universal. */
  hero: HeroId | null;
  weapon?: WeaponKind;
  offhand?: OffhandKind;
  twoHanded?: boolean;
  itemLevel: number;
  rarity: Rarity;
  quality: number;
  seed: number;
  icon: string;
  base: Partial<Record<ItemStat, number>>;
  affixes: ItemAffix[];
  sockets: number;
  locked: boolean;
  favorite: boolean;
  bound: boolean;
  version: 1;
}

export const requiredLevel = (item: Pick<Item, 'itemLevel'>): number => Math.max(1, item.itemLevel - 3);

/** Attribute-point exchange rate (1 ATK = 0.6 DEF = 6 HP = 3 mana), the game's only conversion. */
const EQUIV: Partial<Record<ItemStat, number>> = { attack: 1, magicPower: 1, maxHp: 6, defense: 0.6, magicDefense: 0.6, maxMana: 3 };

/** Affix pool. Percent values are ranges at budget 1 (common level 1); flats scale with B(I). */
const AFFIXES: ReadonlyArray<{ stat: ItemStat; min: number; max: number; scales: boolean; heroes?: HeroId[] }> = [
  { stat: 'attack', min: 0.6, max: 1.2, scales: true, heroes: ['warrior', 'archer'] },
  { stat: 'magicPower', min: 0.6, max: 1.2, scales: true, heroes: ['mage'] },
  { stat: 'maxHp', min: 4, max: 8, scales: true },
  { stat: 'defense', min: 0.4, max: 0.8, scales: true },
  { stat: 'magicDefense', min: 0.4, max: 0.8, scales: true },
  { stat: 'maxMana', min: 2, max: 4, scales: true },
  { stat: 'attackSpeedPct', min: 0.02, max: 0.05, scales: false },
  { stat: 'critChance', min: 0.01, max: 0.03, scales: false },
  { stat: 'critMultiplier', min: 0.03, max: 0.08, scales: false },
  { stat: 'dodgeChance', min: 0.01, max: 0.02, scales: false },
  { stat: 'lifesteal', min: 0.005, max: 0.015, scales: false },
  { stat: 'cdr', min: 0.01, max: 0.03, scales: false },
  { stat: 'manaRegenPct', min: 0.03, max: 0.08, scales: false },
  { stat: 'bossDamagePct', min: 0.02, max: 0.05, scales: false },
];

// ------------------------------------------------------------------ templates
interface Template {
  id: string;
  category: Category;
  hero: HeroId | null;
  weapon?: WeaponKind;
  offhand?: OffhandKind;
  names: string[];
  icons: string[];
}

const T = (id: string, category: Category, hero: HeroId | null, names: string[], icons: string[], extra: Partial<Template> = {}): Template => ({
  id, category, hero, names, icons, ...extra,
});

export const TEMPLATES: readonly Template[] = [
  T('w_sword', 'mainhand', 'warrior', ['Lâmina', 'Espada Longa', 'Gládio'], ['sword_fire'], { weapon: 'sword' }),
  T('w_greatsword', 'mainhand', 'warrior', ['Espadão', 'Montante', 'Lâmina Larga'], ['spear_blood'], { weapon: 'greatsword' }),
  T('w_mace', 'mainhand', 'warrior', ['Maça', 'Maça Estrelada', 'Martelo'], ['mace_spiked'], { weapon: 'mace' }),
  T('w_staff', 'mainhand', 'mage', ['Cajado', 'Bordão Arcano'], ['staff_fire', 'staff_moon'], { weapon: 'staff' }),
  T('w_wand', 'mainhand', 'mage', ['Varinha', 'Vara Rúnica'], ['wand_ice'], { weapon: 'wand' }),
  T('w_scepter', 'mainhand', 'mage', ['Cetro', 'Cetro Lunar'], ['staff_moon'], { weapon: 'scepter' }),
  T('w_longbow', 'mainhand', 'archer', ['Arco Longo', 'Arco de Teixo'], ['bow_long'], { weapon: 'longbow' }),
  T('w_shortbow', 'mainhand', 'archer', ['Arco Curto', 'Arco Ligeiro'], ['bow_long'], { weapon: 'shortbow' }),
  T('w_recurve', 'mainhand', 'archer', ['Arco Recurvo', 'Arco Sombrio'], ['bow_long'], { weapon: 'recurve' }),
  T('o_shield', 'offhand', 'warrior', ['Escudo', 'Broquel', 'Pavês'], ['shield_lion'], { offhand: 'shield' }),
  T('o_grimoire', 'offhand', 'mage', ['Grimório', 'Tomo Proibido'], ['grimoire'], { offhand: 'grimoire' }),
  T('o_orb', 'offhand', 'mage', ['Orbe', 'Foco Arcano'], ['lantern'], { offhand: 'orb' }),
  T('o_quiver', 'offhand', 'archer', ['Aljava', 'Carcás'], ['quiver'], { offhand: 'quiver' }),
  T('armor', 'armor', null, ['Armadura', 'Couraça', 'Cota de Malha', 'Brigantina'], ['armor_gold', 'armor_steel', 'armor_light', 'armor_crimson']),
  T('helmet', 'helmet', null, ['Elmo', 'Capuz', 'Coroa', 'Elmo Alado'], ['helm_knight', 'hood_grey', 'crown_gold', 'helm_winged', 'hood_red']),
  T('gloves', 'gloves', null, ['Luvas', 'Manoplas'], ['gloves_steel', 'gloves_gold']),
  T('boots', 'boots', null, ['Botas', 'Grevas', 'Botas de Couro'], ['boots_leather', 'boots_bronze', 'boots_crimson']),
  T('amulet', 'amulet', null, ['Amuleto', 'Pingente', 'Medalhão'], ['amulet_ruby', 'amulet_star', 'amulet_amethyst', 'amulet_sun']),
  T('earring', 'earring', null, ['Brincos', 'Pendentes'], ['earring_ruby', 'earring_sapphire', 'earring_emerald']),
  T('bracelet', 'bracelet', null, ['Bracelete', 'Bracelete Rúnico'], ['bracelet_gold', 'bracelet_ruby']),
  T('ring', 'ring', null, ['Anel', 'Selo', 'Aliança'], ['ring_ruby', 'ring_sapphire', 'ring_amethyst', 'ring_garnet']),
];
const TEMPLATE_BY_ID = new Map(TEMPLATES.map((t) => [t.id, t]));
export const templateOf = (id: string): Template | undefined => TEMPLATE_BY_ID.get(id);

const SUFFIX: Record<Rarity, string[]> = {
  common: ['de Ferro', 'do Recruta', 'Gasto'],
  uncommon: ['do Vigia', 'da Patrulha', 'do Desbravador'],
  rare: ['do Juramento', 'da Vigília', 'do Guardião'],
  epic: ['da Lua Carmesim', 'do Voto Férreo', 'da Tormenta'],
  legendary: ['da Oath Eterna', 'do Rei Caído', 'do Sol Negro'],
  mythic: ['do Abismo', 'da Coroa Partida', 'do Eclipse'],
  ancestral: ['dos Antigos', 'do Primeiro Juramento', 'da Eternidade'],
};

// ------------------------------------------------------------------ generation
export interface GenerateOptions {
  seed: number;
  itemLevel: number;
  rarity: Rarity;
  /** Hero the drop is rolled for (70/30 rule is applied by the caller). */
  hero: HeroId;
  category?: Category;
  /** Restrict a weapon roll to this archetype's weapon/offhand. */
  templateId?: string;
}

function pick<T>(list: readonly T[], rng: Rng): T {
  return list[Math.floor(rng.next() * list.length) % list.length]!;
}

export function rollCategory(rng: Rng): Category {
  let r = rng.next() * 100;
  for (const c of CATEGORY_IDS) {
    r -= CATEGORY_WEIGHTS[c];
    if (r < 0) return c;
  }
  return 'ring';
}

function templateFor(category: Category, hero: HeroId, rng: Rng): Template {
  if (category === 'mainhand') {
    const weapon = pick(WEAPONS_BY_HERO[hero], rng);
    return TEMPLATES.find((t) => t.weapon === weapon)!;
  }
  if (category === 'offhand') {
    const off = pick(OFFHAND_BY_HERO[hero], rng);
    return TEMPLATES.find((t) => t.offhand === off)!;
  }
  return TEMPLATES.find((t) => t.category === category)!;
}

const offensive = (hero: HeroId): ItemStat => (hero === 'mage' ? 'magicPower' : 'attack');

/** Base stats from the budget (spec §3). Two-handed weapons take the offhand budget too (11·B). */
function baseStats(t: Template, hero: HeroId, b: number): Partial<Record<ItemStat, number>> {
  const off = offensive(hero);
  switch (t.category) {
    case 'mainhand':
      return { [off]: (t.weapon && isTwoHanded(t.weapon) ? 11 : 8) * b };
    case 'offhand':
      if (t.offhand === 'shield') return { defense: 3 * b * EQUIV.defense! };
      if (t.offhand === 'grimoire') return { maxMana: 3 * b * EQUIV.maxMana! };
      if (t.offhand === 'orb') return { magicPower: 1.5 * b, magicDefense: 1.5 * b * EQUIV.magicDefense! };
      return { attack: 3 * b };
    case 'armor':
      return { maxHp: 20 * b, defense: 2 * b };
    case 'helmet':
      return { maxHp: 10 * b, defense: 1 * b };
    case 'gloves':
      return { maxHp: 6 * b, defense: 1 * b };
    case 'boots':
      return { maxHp: 8 * b, defense: 1 * b };
    case 'amulet':
    case 'ring':
      return { [off]: 1.25 * b };
    case 'earring':
      return { maxHp: 1.25 * b * EQUIV.maxHp! };
    case 'bracelet':
      return { defense: 1.25 * b * EQUIV.defense!, magicDefense: 0.5 * b * EQUIV.magicDefense! };
  }
}

export const isTwoHanded = (w: WeaponKind): boolean => w === 'greatsword' || w === 'staff';

function round(stat: ItemStat, v: number): number {
  return ITEM_STAT_UNIT[stat] === 'flat' ? Math.max(1, Math.round(v)) : Math.round(v * 10000) / 10000;
}

/** Deterministic: the same options always give the same item. */
export function generateItem(opts: GenerateOptions): Item {
  const rng = createRng(opts.seed);
  const level = Math.max(1, Math.min(LEVEL_CAP, Math.floor(opts.itemLevel)));
  const info = RARITIES[opts.rarity];
  const t = opts.templateId ? templateOf(opts.templateId)! : templateFor(opts.category ?? rollCategory(rng), opts.hero, rng);
  const quality = 0.9 + rng.next() * 0.2;
  const b = itemBudget(level) * info.budget * quality;
  const base: Partial<Record<ItemStat, number>> = {};
  for (const [k, v] of Object.entries(baseStats(t, opts.hero, b)) as [ItemStat, number][]) base[k] = round(k, v);
  // Affixes: no duplicates, at most +10% of the base budget each (spec §3).
  const pool = AFFIXES.filter((a) => !a.heroes || a.heroes.includes(opts.hero));
  const affixes: ItemAffix[] = [];
  const used = new Set<ItemStat>();
  const tierScale = 1 + info.index * 0.12;
  for (let i = 0; i < info.affixes && used.size < pool.length; i++) {
    let a = pick(pool, rng);
    while (used.has(a.stat)) a = pick(pool, rng);
    used.add(a.stat);
    const roll = a.min + (a.max - a.min) * rng.next();
    const value = a.scales ? roll * itemBudget(level) * quality : Math.min(a.max * 1.6, roll * tierScale);
    affixes.push({ stat: a.stat, value: round(a.stat, value) });
  }
  const name = `${pick(t.names, rng)} ${pick(SUFFIX[opts.rarity], rng)}`;
  const item: Item = {
    id: `it-${(opts.seed >>> 0).toString(36)}-${level.toString(36)}`,
    templateId: t.id,
    name,
    category: t.category,
    hero: t.hero,
    itemLevel: level,
    rarity: opts.rarity,
    quality: Math.round(quality * 1000) / 1000,
    seed: opts.seed >>> 0,
    icon: pick(t.icons, rng),
    base,
    affixes,
    sockets: info.sockets,
    locked: false,
    favorite: false,
    bound: false,
    version: 1,
  };
  if (t.weapon) {
    item.weapon = t.weapon;
    item.twoHanded = isTwoHanded(t.weapon);
  }
  if (t.offhand) item.offhand = t.offhand;
  return item;
}

/** Sum of base + affix stats of an item. */
export function itemStats(item: Item): Partial<Record<ItemStat, number>> {
  const out: Partial<Record<ItemStat, number>> = { ...item.base };
  for (const a of item.affixes) out[a.stat] = (out[a.stat] ?? 0) + a.value;
  return out;
}

/** Power score: stat budget in attack-equivalents (percent stats valued against B(I)). */
export function itemPower(item: Item): number {
  const b = itemBudget(item.itemLevel);
  let p = 0;
  for (const [k, v] of Object.entries(itemStats(item)) as [ItemStat, number][]) {
    const eq = EQUIV[k];
    p += eq ? v / eq : v * 100 * b * 0.5;
  }
  return Math.round(p * 10);
}

/** Gold paid by a merchant. */
export function sellValue(item: Item): number {
  return Math.round(5 * itemBudget(item.itemLevel) * RARITIES[item.rarity].budget * (1 + item.affixes.length * 0.25) * Math.pow(2, RARITIES[item.rarity].index));
}

/** Essence from disassembly: 1/2/4/8/16/32/64 by tier (decision 4: one currency, "Essência Arcana"). */
export function disassembleEssence(item: Item): number {
  return Math.pow(2, RARITIES[item.rarity].index);
}

export function canEquip(item: Item, hero: HeroId, heroLevel: number): { ok: true } | { ok: false; reason: string } {
  if (item.hero && item.hero !== hero) return { ok: false, reason: `Só ${HERO_NAMES[item.hero]} pode usar.` };
  if (heroLevel < requiredLevel(item)) return { ok: false, reason: `Requer nível ${requiredLevel(item)}.` };
  return { ok: true };
}

export function slotsFor(category: Category): SlotId[] {
  return SLOT_IDS.filter((s) => SLOT_CATEGORY[s] === category);
}
