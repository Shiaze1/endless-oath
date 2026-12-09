import { BALANCE_VERSION } from './balance';
import {
  canEquip,
  disassembleEssence,
  HERO_IDS,
  RARITIES,
  sellValue,
  SLOT_CATEGORY,
  SLOT_IDS,
  slotsFor,
  type HeroId,
  type Item,
  type SlotId,
} from './items';
import { createLootState, type LootState } from './loot';
import type { PortalMode } from './portals';
import type { AttributeState } from '../progression/Attributes';
import type { RuneRanks } from './runes';
import { startingSkillNode, type TalentRanks } from './talents';

/**
 * Persistent V1.7 state (GameState.rpg). Equipped items live on their hero,
 * the shared inventory holds the rest; an item is never in two places. Every
 * operation here is pure: it returns a new state or an error, so the caller
 * can save before/after one transaction.
 */
export const INVENTORY_SIZE = 60;
export const STASH_SIZE = 200;
export const ACTIVE_SKILL_SLOTS = 5;
export const RPG_STATE_VERSION = 1;

export interface HeroRpgState {
  unlocked: boolean;
  /** Level/XP of heroes other than the active combat hero (the warrior's live in GameState.hero). */
  level: number;
  xp: number;
  equipment: Partial<Record<SlotId, Item>>;
  talents: TalentRanks;
  /** Skill ids in priority order (max 5). */
  skillSlots: string[];
  /** V1.8: attribute points of a hero while another one is in the field (the active one's live in GameState.hero). */
  attributes?: AttributeState;
  /** V1.8: the hero has already been played at least once (first entry catches up to the party level). */
  joined?: boolean;
}

/** V1.8: heroes with combat art and rules. Selene stays locked until her sheet exists. */
export const PLAYABLE_HEROES: readonly HeroId[] = ['warrior', 'archer'];
export const isPlayable = (h: HeroId): boolean => PLAYABLE_HEROES.includes(h);

/** Unlocks every playable hero (idempotent; also run on old saves). */
export function unlockPlayable(s: RpgState): void {
  for (const h of PLAYABLE_HEROES) s.heroes[h].unlocked = true;
  s.heroes[s.activeHero].joined = true;
}

export interface PortalState {
  mode: PortalMode;
  difficulty: string;
  /** Frontier per difficulty ("P0" → highest floor reached). */
  frontiers: Record<string, number>;
}

export interface RpgState {
  version: number;
  balanceVersion: number;
  inventory: Item[];
  stash: Item[];
  essence: number;
  activeHero: HeroId;
  heroes: Record<HeroId, HeroRpgState>;
  runes: RuneRanks;
  loot: LootState;
  portal: PortalState;
  prestige: number;
  /** XP past the level cap (historical counter). */
  overflowXp: number;
  /** Normal-mode record of completed floors (never lowered by portals or prestige). */
  record: number;
  updatedAt: number;
}

export function createHeroRpg(hero: HeroId, unlocked: boolean): HeroRpgState {
  const start = startingSkillNode(hero);
  return { unlocked, level: 1, xp: 0, equipment: {}, talents: { [start]: 1 }, skillSlots: [] };
}

export function createRpgState(seed: number, completed = 0): RpgState {
  const heroes = Object.fromEntries(HERO_IDS.map((h) => [h, createHeroRpg(h, isPlayable(h))])) as Record<HeroId, HeroRpgState>;
  return {
    version: RPG_STATE_VERSION,
    balanceVersion: BALANCE_VERSION,
    inventory: [],
    stash: [],
    essence: 0,
    activeHero: 'warrior',
    heroes,
    runes: {},
    loot: createLootState(seed ^ 0x5bd1e995),
    portal: { mode: 'advance', difficulty: 'P0', frontiers: { P0: completed + 1 } },
    prestige: 0,
    overflowXp: 0,
    record: completed,
    updatedAt: 0,
  };
}

export type Result<T> = { ok: true; state: T } | { ok: false; reason: string };
const fail = <T>(reason: string): Result<T> => ({ ok: false, reason });

export const freeSlots = (s: RpgState): number => INVENTORY_SIZE - s.inventory.length;
export const unlockedHeroes = (s: RpgState): HeroId[] => HERO_IDS.filter((h) => s.heroes[h].unlocked);

export function equippedIds(s: RpgState): Set<string> {
  const out = new Set<string>();
  for (const h of HERO_IDS) for (const it of Object.values(s.heroes[h].equipment)) if (it) out.add(it.id);
  return out;
}

function cloneHero(s: RpgState, hero: HeroId): RpgState {
  return { ...s, heroes: { ...s.heroes, [hero]: { ...s.heroes[hero], equipment: { ...s.heroes[hero].equipment } } } };
}

/** Slot an item goes to: the given one, else an empty slot of its category, else the first. */
export function targetSlot(s: RpgState, hero: HeroId, item: Item, slot?: SlotId): SlotId | null {
  const options = slotsFor(item.category);
  if (slot) return options.includes(slot) ? slot : null;
  const eq = s.heroes[hero].equipment;
  return options.find((o) => !eq[o]) ?? options[0] ?? null;
}

/**
 * Equips from the inventory. A two-handed weapon also frees the offhand; an
 * offhand cannot go next to a two-handed weapon. Displaced items return to
 * the inventory (which must have room).
 */
export function equip(s: RpgState, hero: HeroId, heroLevel: number, itemId: string, slot?: SlotId): Result<RpgState> {
  const item = s.inventory.find((i) => i.id === itemId);
  if (!item) return fail('Item não está no inventário.');
  const can = canEquip(item, hero, heroLevel);
  if (!can.ok) return fail(can.reason);
  const to = targetSlot(s, hero, item, slot);
  if (!to) return fail('Espaço de equipamento inválido para este item.');
  const eq = s.heroes[hero].equipment;
  if (to === 'offhand' && eq.mainhand?.twoHanded) return fail('A arma de duas mãos ocupa a mão secundária.');
  const displaced: Item[] = [];
  if (eq[to]) displaced.push(eq[to]!);
  if (to === 'mainhand' && item.twoHanded && eq.offhand) displaced.push(eq.offhand);
  if (s.inventory.length - 1 + displaced.length > INVENTORY_SIZE) return fail('Inventário cheio.');
  const next = cloneHero(s, hero);
  const nEq = next.heroes[hero].equipment;
  nEq[to] = { ...item, bound: true };
  if (to === 'mainhand' && item.twoHanded) delete nEq.offhand;
  next.inventory = [...s.inventory.filter((i) => i.id !== itemId), ...displaced];
  return { ok: true, state: next };
}

export function unequip(s: RpgState, hero: HeroId, slot: SlotId): Result<RpgState> {
  const item = s.heroes[hero].equipment[slot];
  if (!item) return fail('Espaço vazio.');
  if (freeSlots(s) <= 0) return fail('Inventário cheio.');
  const next = cloneHero(s, hero);
  delete next.heroes[hero].equipment[slot];
  next.inventory = [...s.inventory, item];
  return { ok: true, state: next };
}

function mapItem(s: RpgState, id: string, fn: (i: Item) => Item): Result<RpgState> {
  if (s.inventory.some((i) => i.id === id)) return { ok: true, state: { ...s, inventory: s.inventory.map((i) => (i.id === id ? fn(i) : i)) } };
  for (const h of HERO_IDS) {
    const slot = SLOT_IDS.find((sl) => s.heroes[h].equipment[sl]?.id === id);
    if (slot) {
      const next = cloneHero(s, h);
      next.heroes[h].equipment[slot] = fn(next.heroes[h].equipment[slot]!);
      return { ok: true, state: next };
    }
  }
  return fail('Item não encontrado.');
}

export const toggleLock = (s: RpgState, id: string): Result<RpgState> => mapItem(s, id, (i) => ({ ...i, locked: !i.locked }));
export const toggleFavorite = (s: RpgState, id: string): Result<RpgState> => mapItem(s, id, (i) => ({ ...i, favorite: !i.favorite }));

/** Items that can leave the inventory (not locked); equipped items are never in it. */
function removable(s: RpgState, ids: readonly string[]): Item[] | string {
  const set = new Set(ids);
  const items = s.inventory.filter((i) => set.has(i.id));
  if (items.length !== set.size) return 'Alguns itens não estão no inventário.';
  if (items.some((i) => i.locked)) return 'Itens protegidos não podem ser vendidos nem desmontados.';
  return items;
}

/** Rare+ items need explicit confirmation from the UI (spec §3). */
export const needsConfirmation = (items: readonly Item[]): boolean => items.some((i) => RARITIES[i.rarity].index >= 2);

export function sellItems(s: RpgState, ids: readonly string[], sellBonus = 0): Result<RpgState> & { gold?: number } {
  const items = removable(s, ids);
  if (typeof items === 'string') return fail(items);
  const gold = items.reduce((sum, i) => sum + Math.round(sellValue(i) * (1 + sellBonus)), 0);
  const set = new Set(ids);
  return { ok: true, state: { ...s, inventory: s.inventory.filter((i) => !set.has(i.id)) }, gold };
}

export function disassembleItems(s: RpgState, ids: readonly string[], essenceBonus = 0): Result<RpgState> & { essence?: number } {
  const items = removable(s, ids);
  if (typeof items === 'string') return fail(items);
  const essence = items.reduce((sum, i) => sum + Math.floor(disassembleEssence(i) * (1 + essenceBonus)), 0);
  const set = new Set(ids);
  return { ok: true, state: { ...s, inventory: s.inventory.filter((i) => !set.has(i.id)), essence: s.essence + essence }, essence };
}

/** Moves between inventory and stash. */
export function transfer(s: RpgState, id: string, to: 'stash' | 'inventory'): Result<RpgState> {
  const from = to === 'stash' ? s.inventory : s.stash;
  const item = from.find((i) => i.id === id);
  if (!item) return fail('Item não encontrado.');
  if (to === 'stash' && s.stash.length >= STASH_SIZE) return fail('Depósito cheio.');
  if (to === 'inventory' && s.inventory.length >= INVENTORY_SIZE) return fail('Inventário cheio.');
  return to === 'stash'
    ? { ok: true, state: { ...s, inventory: s.inventory.filter((i) => i.id !== id), stash: [...s.stash, item] } }
    : { ok: true, state: { ...s, stash: s.stash.filter((i) => i.id !== id), inventory: [...s.inventory, item] } };
}

/** Adds items (from chests or synthesis); refuses atomically when they do not fit. */
export function addItems(s: RpgState, items: readonly Item[]): Result<RpgState> {
  if (s.inventory.length + items.length > INVENTORY_SIZE) return fail('Inventário cheio.');
  const ids = new Set([...s.inventory, ...s.stash].map((i) => i.id));
  for (const h of HERO_IDS) for (const it of Object.values(s.heroes[h].equipment)) if (it) ids.add(it.id);
  if (items.some((i) => ids.has(i.id))) return fail('Item já recebido.');
  return { ok: true, state: { ...s, inventory: [...s.inventory, ...items] } };
}

export type SortKey = 'rarity' | 'level' | 'power' | 'slot' | 'recent';
export const SLOT_ORDER = new Map(SLOT_IDS.map((sl, i) => [SLOT_CATEGORY[sl], i]));
