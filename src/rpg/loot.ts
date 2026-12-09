import { createRng, type Rng } from '../core/Random';
import { CAPS, LEVEL_CAP, recommendedLevel } from './balance';
import { generateItem, RARITIES, RARITY_IDS, rarityAt, type HeroId, type Item, type Rarity } from './items';

/**
 * Câmara do Saque (spec §4). Pure rules: every function takes the loot state
 * and a seed/RNG and returns new data, so the engine can apply them inside a
 * single transaction. A chest's content is fixed by its seed at the moment it
 * is gained; opening 1 or 10, with or without the animation, gives the same
 * items.
 */

/** Base chest chance per valid floor clear, pity step and cap. */
export const CHEST_BASE_CHANCE = 0.3;
export const CHEST_PITY_STEP = 0.05;
/** Chest storage limit: past it new chests are not lost, the counter just stops (decision: keep the chance, no overflow). */
export const CHEST_STORAGE = 200;

export interface ChestTierInfo {
  rarity: Rarity;
  unlockFloor: number;
  weight: number;
  items: readonly [number, number];
  minItemTier: number;
}

export const CHEST_TIERS: readonly ChestTierInfo[] = [
  { rarity: 'common', unlockFloor: 1, weight: 50, items: [1, 1], minItemTier: 0 },
  { rarity: 'uncommon', unlockFloor: 11, weight: 30, items: [1, 2], minItemTier: 0 },
  { rarity: 'rare', unlockFloor: 26, weight: 14, items: [2, 3], minItemTier: 1 },
  { rarity: 'epic', unlockFloor: 51, weight: 4.5, items: [3, 4], minItemTier: 2 },
  { rarity: 'legendary', unlockFloor: 76, weight: 1.2, items: [4, 5], minItemTier: 3 },
  { rarity: 'mythic', unlockFloor: 101, weight: 0.28, items: [5, 6], minItemTier: 4 },
  { rarity: 'ancestral', unlockFloor: 126, weight: 0.02, items: [6, 8], minItemTier: 5 },
];

/** Item rarity base weights, normalised over the allowed window. */
export const ITEM_RARITY_WEIGHTS = [65, 22, 9, 3, 0.8, 0.18, 0.02] as const;

/** Rarity pity (decision 6): guaranteed epic+ after 40 eligible chests, legendary+ after 150. */
export const PITY_EPIC = 40;
export const PITY_LEGENDARY = 150;

export interface ChestEntry {
  id: string;
  rarity: Rarity;
  /** Floor actually completed (not the record). */
  floor: number;
  seed: number;
  /** Hero active when the chest was gained (70/30 rule). */
  hero: HeroId;
  /** 'drop' | 'boss' (first-victory bonus). */
  source: 'drop' | 'boss';
  gainedAt: number;
}

export interface LootState {
  /** Floor clears without a chest (pity +5 p.p. each). */
  chestMisses: number;
  /** Eligible chests since the last epic+ / legendary+. */
  pityEpic: number;
  pityLegendary: number;
  chests: ChestEntry[];
  /** Monotonic counter for chest ids (idempotent saves). */
  nextChestId: number;
  /** RNG state of the loot stream, separate from combat and scenery. */
  rngState: number;
  /** Boss floors whose first-victory bonus was given, keyed by difficulty: "P0:10". */
  bossBonus: string[];
  /** Totals for the statistics panel. */
  opened: Record<Rarity, number>;
}

export function createLootState(seed: number): LootState {
  return {
    chestMisses: 0,
    pityEpic: 0,
    pityLegendary: 0,
    chests: [],
    nextChestId: 1,
    rngState: seed >>> 0,
    bossBonus: [],
    opened: Object.fromEntries(RARITY_IDS.map((r) => [r, 0])) as Record<Rarity, number>,
  };
}

/** Highest chest tier unlocked by the floor actually completed. */
export function chestTierForFloor(floor: number): number {
  let t = 0;
  CHEST_TIERS.forEach((c, i) => {
    if (floor >= c.unlockFloor) t = i;
  });
  return t;
}

/** Effective chest chance: (30% + 5 p.p. × misses) × (1 + relative bonus), capped at 75%. */
export function chestChance(misses: number, relativeBonus: number): number {
  const base = CHEST_BASE_CHANCE + CHEST_PITY_STEP * Math.max(0, misses);
  return Math.min(CAPS.chestChance, base * (1 + Math.max(0, relativeBonus)));
}

/**
 * Conditional rarity table for a floor: locked tiers give their weight to
 * common. Returns probabilities (sum 1) indexed by tier.
 */
export function chestRarityTable(floor: number): number[] {
  const top = chestTierForFloor(floor);
  const w = CHEST_TIERS.map((c, i) => (i <= top ? c.weight : 0));
  w[0]! += CHEST_TIERS.reduce((s, c, i) => s + (i > top ? c.weight : 0), 0);
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / sum);
}

function rollIndex(probs: readonly number[], rng: Rng): number {
  let r = rng.next() * probs.reduce((a, b) => a + b, 0);
  for (let i = 0; i < probs.length; i++) {
    r -= probs[i]!;
    if (r < 0) return i;
  }
  for (let i = probs.length - 1; i >= 0; i--) if (probs[i]! > 0) return i;
  return 0;
}

export interface RarityRoll {
  tier: number;
  /** Which pity forced the result, if any. */
  pity: 'epic' | 'legendary' | null;
}

/**
 * Rolls a chest rarity with pity. Counters only advance when the tier they
 * guarantee is unlocked by the floor ("eligible"); the legendary guarantee
 * takes precedence; a natural higher roll is never lowered.
 */
export function rollChestRarity(state: Pick<LootState, 'pityEpic' | 'pityLegendary'>, floor: number, rng: Rng): RarityRoll & { pityEpic: number; pityLegendary: number } {
  const top = chestTierForFloor(floor);
  const table = chestRarityTable(floor);
  let tier = rollIndex(table, rng);
  let pity: RarityRoll['pity'] = null;
  const epicEligible = top >= 3;
  const legEligible = top >= 4;
  let pe = state.pityEpic;
  let pl = state.pityLegendary;
  if (legEligible && pl + 1 >= PITY_LEGENDARY && tier < 4) {
    tier = 4 + rollIndex(table.slice(4), rng);
    pity = 'legendary';
  } else if (epicEligible && pe + 1 >= PITY_EPIC && tier < 3) {
    tier = 3 + rollIndex(table.slice(3), rng);
    pity = 'epic';
  }
  if (epicEligible) pe = tier >= 3 ? 0 : pe + 1;
  if (legEligible) pl = tier >= 4 ? 0 : pl + 1;
  return { tier, pity, pityEpic: pe, pityLegendary: pl };
}

/** Item rarity probabilities for a chest: window [min tier, min(chest+1, floor tier)]. */
export function itemRarityTable(chestTier: number, floor: number): number[] {
  const lo = CHEST_TIERS[chestTier]!.minItemTier;
  const hi = Math.max(lo, Math.min(6, chestTier + 1, chestTierForFloor(floor)));
  const w = ITEM_RARITY_WEIGHTS.map((x: number, i): number => (i >= lo && i <= hi ? x : 0));
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / sum);
}

/** I = clamp(R(f) + randint(−2..2), 1, 101). */
export function rollItemLevel(floor: number, rng: Rng): number {
  const d = Math.floor(rng.next() * 5) - 2;
  return Math.max(1, Math.min(LEVEL_CAP, recommendedLevel(floor) + d));
}

export interface ChestContext {
  /** Heroes unlocked when the chest is opened (for the 30% share). */
  unlocked: readonly HeroId[];
}

/** Number of items the chest will give (deterministic from the seed). */
export function chestItemCount(chest: Pick<ChestEntry, 'rarity' | 'seed'>): number {
  const info = CHEST_TIERS[RARITIES[chest.rarity].index]!;
  const rng = createRng(chest.seed ^ 0x9e3779b9);
  return info.items[0] + Math.floor(rng.next() * (info.items[1] - info.items[0] + 1));
}

/**
 * Chest content: fixed by seed, floor and the hero recorded at gain time.
 * 70% of items for that hero, 30% spread over the other unlocked heroes
 * (100% when there is none).
 */
export function chestContents(chest: ChestEntry, ctx: ChestContext): Item[] {
  const tier = RARITIES[chest.rarity].index;
  const count = chestItemCount(chest);
  const rng = createRng(chest.seed);
  const others = ctx.unlocked.filter((h) => h !== chest.hero);
  const table = itemRarityTable(tier, chest.floor);
  const items: Item[] = [];
  for (let i = 0; i < count; i++) {
    const hero = others.length && rng.next() >= 0.7 ? others[Math.floor(rng.next() * others.length) % others.length]! : chest.hero;
    const rarity = rarityAt(rollIndex(table, rng));
    const itemLevel = rollItemLevel(chest.floor, rng);
    const seed = Math.floor(rng.next() * 0xffffffff) >>> 0;
    const item = generateItem({ seed, itemLevel, rarity, hero });
    item.id = `${chest.id}-${i}`;
    items.push(item);
  }
  return items;
}

export interface FloorClearInput {
  floor: number;
  hero: HeroId;
  /** Runes + difficulty relative chest bonus (rune part already capped at 25%). */
  relativeBonus: number;
  /** Difficulty key of the run ("P0"…); for the boss first-victory bonus. */
  difficulty: string;
  isBoss: boolean;
  now: number;
}

export interface FloorClearResult {
  state: LootState;
  gained: ChestEntry[];
  chance: number;
}

function newChest(state: LootState, rng: Rng, input: FloorClearInput, source: ChestEntry['source'], forcedTier?: number): ChestEntry {
  let tier: number;
  if (forcedTier === undefined) {
    const roll = rollChestRarity(state, input.floor, rng);
    state.pityEpic = roll.pityEpic;
    state.pityLegendary = roll.pityLegendary;
    tier = roll.tier;
  } else tier = forcedTier;
  const chest: ChestEntry = {
    id: `c${state.nextChestId}`,
    rarity: rarityAt(tier),
    floor: input.floor,
    seed: Math.floor(rng.next() * 0xffffffff) >>> 0,
    hero: input.hero,
    source,
    gainedAt: input.now,
  };
  state.nextChestId += 1;
  return chest;
}

/**
 * One valid floor clear. Returns a new state (input untouched). The boss
 * first-victory bonus per difficulty is a chest of the floor's minimum tier
 * of the milestone (never a guaranteed legendary).
 */
export function onFloorCleared(prev: LootState, input: FloorClearInput): FloorClearResult {
  const state: LootState = { ...prev, chests: [...prev.chests], bossBonus: [...prev.bossBonus], opened: { ...prev.opened } };
  const rng = createRng(state.rngState);
  const chance = chestChance(state.chestMisses, input.relativeBonus);
  const gained: ChestEntry[] = [];
  const room = (): boolean => state.chests.length < CHEST_STORAGE;
  if (rng.next() < chance) {
    state.chestMisses = 0;
    const c = newChest(state, rng, input, 'drop');
    if (room()) {
      state.chests.push(c);
      gained.push(c);
    }
  } else state.chestMisses += 1;
  const key = `${input.difficulty}:${input.floor}`;
  if (input.isBoss && !state.bossBonus.includes(key)) {
    state.bossBonus.push(key);
    const c = newChest(state, rng, input, 'boss', bossBonusTier(input.floor));
    if (room()) {
      state.chests.push(c);
      gained.push(c);
    }
  }
  state.rngState = rng.getState();
  return { state, gained, chance };
}

/** First-victory boss chest: the tier unlocked at the previous milestone, at most rare. */
export function bossBonusTier(floor: number): number {
  return Math.min(2, chestTierForFloor(floor));
}

export interface OpenResult {
  state: LootState;
  opened: ChestEntry[];
  items: Item[];
  /** Reason when nothing could be opened. */
  blocked?: string;
}

/**
 * Opens up to `count` chests (oldest first, or the given ids) if the
 * inventory has room for all their items; chests that do not fit stay closed.
 */
export function openChests(prev: LootState, ctx: ChestContext & { freeSlots: number }, count: number, ids?: readonly string[]): OpenResult {
  const state: LootState = { ...prev, chests: [...prev.chests], opened: { ...prev.opened } };
  const queue = ids ? state.chests.filter((c) => ids.includes(c.id)) : state.chests.slice(0, Math.max(0, count));
  const opened: ChestEntry[] = [];
  const items: Item[] = [];
  let free = ctx.freeSlots;
  for (const c of queue) {
    const n = chestItemCount(c);
    if (n > free) break;
    const content = chestContents(c, ctx);
    free -= content.length;
    items.push(...content);
    opened.push(c);
    state.opened[c.rarity] += 1;
  }
  const gone = new Set(opened.map((c) => c.id));
  state.chests = state.chests.filter((c) => !gone.has(c.id));
  const blocked = queue.length && !opened.length ? 'Inventário sem espaço para o conteúdo do baú.' : undefined;
  return blocked ? { state: prev, opened, items, blocked } : { state, opened, items };
}

/** Chest counts by rarity, for the chamber shelves. */
export function chestCounts(state: Pick<LootState, 'chests'>): Record<Rarity, number> {
  const out = Object.fromEntries(RARITY_IDS.map((r) => [r, 0])) as Record<Rarity, number>;
  for (const c of state.chests) out[c.rarity] += 1;
  return out;
}
