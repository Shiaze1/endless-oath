import { createRng } from '../core/Random';
import { itemBudget } from './balance';
import { CATEGORY_NAMES, generateItem, RARITIES, rarityAt, type Category, type HeroId, type Item } from './items';

/**
 * Cubo Arcano — synthesis (spec §5). Nine unique items of the same rarity
 * (below ancestral), level spread ≤ 10, none equipped or locked → one item of
 * the next tier at floor(average level). The output category is one present
 * among the inputs, and the hero one compatible with an input of that
 * category. Every other cube tab stays disabled until specified.
 */
export const SYNTHESIS_INPUTS = 9;
export const SYNTHESIS_UNLOCK_FLOOR = 26;
export const SYNTHESIS_MAX_SPREAD = 10;

export type SynthesisCheck =
  | { ok: true; tier: number; itemLevel: number; gold: number; essence: number; categories: Category[] }
  | { ok: false; reason: string };

export function synthesisCost(tier: number, itemLevel: number, goldDiscount = 0): { gold: number; essence: number } {
  return {
    gold: Math.round(20 * itemBudget(itemLevel) * Math.pow(2, tier) * (1 - Math.min(0.3, Math.max(0, goldDiscount)))),
    essence: Math.round(3 * Math.pow(2, tier)),
  };
}

export interface SynthesisEnv {
  frontier: number;
  equippedIds: ReadonlySet<string>;
  gold: number;
  essence: number;
  goldDiscount?: number;
}

export function checkSynthesis(items: readonly Item[], env: SynthesisEnv): SynthesisCheck {
  if (env.frontier < SYNTHESIS_UNLOCK_FLOOR) return { ok: false, reason: `O Cubo Arcano abre no andar ${SYNTHESIS_UNLOCK_FLOOR}.` };
  if (items.length !== SYNTHESIS_INPUTS) return { ok: false, reason: `Coloque ${SYNTHESIS_INPUTS} equipamentos (${items.length}/9).` };
  const ids = new Set(items.map((i) => i.id));
  if (ids.size !== items.length) return { ok: false, reason: 'Cada equipamento só pode ocupar um espaço.' };
  const rarity = items[0]!.rarity;
  if (items.some((i) => i.rarity !== rarity)) return { ok: false, reason: 'Todos devem ter a mesma raridade.' };
  const tier = RARITIES[rarity].index;
  if (tier >= 6) return { ok: false, reason: 'Ancestral é a raridade máxima.' };
  if (items.some((i) => env.equippedIds.has(i.id))) return { ok: false, reason: 'Retire os itens equipados.' };
  if (items.some((i) => i.locked)) return { ok: false, reason: 'Itens protegidos não podem ser sintetizados.' };
  const levels = items.map((i) => i.itemLevel);
  if (Math.max(...levels) - Math.min(...levels) > SYNTHESIS_MAX_SPREAD) return { ok: false, reason: 'A diferença de nível entre os itens deve ser no máximo 10.' };
  const itemLevel = Math.floor(levels.reduce((a, b) => a + b, 0) / levels.length);
  const { gold, essence } = synthesisCost(tier, itemLevel, env.goldDiscount);
  if (env.gold < gold) return { ok: false, reason: 'Ouro insuficiente.' };
  if (env.essence < essence) return { ok: false, reason: 'Essência Arcana insuficiente.' };
  const categories = [...new Set(items.map((i) => i.category))];
  return { ok: true, tier, itemLevel, gold, essence, categories };
}

/** Readable preview (no seed or exact stats, so it cannot be used to re-roll). */
export function synthesisPreview(items: readonly Item[]): { rarityName: string; categories: string[] } | null {
  if (!items.length) return null;
  const tier = RARITIES[items[0]!.rarity].index;
  return { rarityName: RARITIES[rarityAt(tier + 1)].name, categories: [...new Set(items.map((i) => CATEGORY_NAMES[i.category]))] };
}

/**
 * Performs the synthesis with a seed drawn from the loot stream. Pure: returns
 * the new item, the consumed ids and costs; the caller applies them atomically.
 */
export function synthesize(items: readonly Item[], env: SynthesisEnv, seed: number, fallbackHero: HeroId): { item: Item; consumed: string[]; gold: number; essence: number } | { error: string } {
  const check = checkSynthesis(items, env);
  if (!check.ok) return { error: check.reason };
  const rng = createRng(seed);
  const source = items[Math.floor(rng.next() * items.length) % items.length]!;
  const sameCat = items.filter((i) => i.category === source.category);
  const heroes = [...new Set(sameCat.map((i) => i.hero).filter((h): h is HeroId => !!h))];
  const hero = heroes.length ? heroes[Math.floor(rng.next() * heroes.length) % heroes.length]! : fallbackHero;
  const item = generateItem({
    seed: Math.floor(rng.next() * 0xffffffff) >>> 0,
    itemLevel: check.itemLevel,
    rarity: rarityAt(check.tier + 1),
    hero,
    category: source.category,
  });
  item.id = `syn-${seed.toString(36)}`;
  return { item, consumed: items.map((i) => i.id), gold: check.gold, essence: check.essence };
}
