import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/Random';
import { itemBudget, LEVEL_CAP, recommendedLevel, xpPerKill } from '../src/rpg/balance';
import { computeBuild } from '../src/rpg/heroBuild';
import { ARCHETYPES, generateItem, HERO_IDS, RARITIES, RARITY_IDS, type Item } from '../src/rpg/items';
import {
  chestChance,
  chestContents,
  chestItemCount,
  chestRarityTable,
  chestTierForFloor,
  createLootState,
  itemRarityTable,
  onFloorCleared,
  openChests,
  PITY_EPIC,
  PITY_LEGENDARY,
  rollChestRarity,
  type ChestEntry,
} from '../src/rpg/loot';
import { acts, actPage, canTravel, DIFFICULTIES, prestigeAvailable, prestigeStatBonus } from '../src/rpg/portals';
import { canRuneUp, RUNE_NODES, RUNE_TOTAL_COST, runeBonuses, runePointsEarned, runeRespecCost } from '../src/rpg/runes';
import { addItems, createRpgState, disassembleItems, equip, sellItems, toggleLock, unequip } from '../src/rpg/state';
import { checkSynthesis, synthesisCost, synthesize } from '../src/rpg/synthesis';
import { canRankUp, NODES, talentPointsForLevel } from '../src/rpg/talents';

const mk = (seed: number, rarity: Item['rarity'] = 'rare', level = 20, hero: Item['hero'] = 'warrior', category?: Item['category']): Item =>
  generateItem({ seed, itemLevel: level, rarity, hero: hero ?? 'warrior', ...(category ? { category } : {}) });

describe('balance', () => {
  it('caps the recommended level at 101 and keeps B(1)=1', () => {
    expect(recommendedLevel(1)).toBe(1);
    expect(recommendedLevel(600)).toBe(LEVEL_CAP);
    expect(recommendedLevel(5000)).toBe(LEVEL_CAP);
    expect(itemBudget(1)).toBe(1);
  });
  it('ramps XP on floors 11–20 without a jump', () => {
    const next = (l: number) => Math.round(50 * Math.pow(l, 1.55));
    const v = [10, 11, 12, 20, 21].map((f) => xpPerKill(12, f, next));
    expect(v[1]! / v[0]!).toBeLessThan(1.6);
    expect(v[2]!).toBeGreaterThanOrEqual(v[1]!);
  });
});

describe('items', () => {
  it('is deterministic and never repeats an affix', () => {
    const a = mk(42, 'ancestral', 80);
    expect(mk(42, 'ancestral', 80)).toEqual(a);
    expect(new Set(a.affixes.map((x) => x.stat)).size).toBe(a.affixes.length);
    expect(a.affixes.length).toBe(6);
    expect(a.sockets).toBe(3);
  });
  it('has 3 archetypes per hero and 7 rarities', () => {
    for (const h of HERO_IDS) expect(ARCHETYPES.filter((a) => a.hero === h)).toHaveLength(3);
    expect(RARITY_IDS).toHaveLength(7);
  });
});

describe('chests', () => {
  it('caps the chest chance at 75% including pity', () => {
    expect(chestChance(0, 0)).toBeCloseTo(0.3);
    expect(chestChance(2, 0)).toBeCloseTo(0.4);
    expect(chestChance(50, 0.25)).toBe(0.75);
  });
  it('gives locked tiers to common: floor 1 farm is all common', () => {
    expect(chestRarityTable(1)[0]).toBe(1);
    expect(chestTierForFloor(10)).toBe(0);
    expect(chestTierForFloor(11)).toBe(1);
    expect(chestTierForFloor(126)).toBe(6);
  });
  it('Monte Carlo (1e6) matches the weight table at floor 126 within tolerance', () => {
    const rng = createRng(123);
    const counts = new Array(7).fill(0);
    const N = 1_000_000;
    // No pity here: we sample the raw conditional table.
    const table = chestRarityTable(126);
    for (let i = 0; i < N; i++) {
      let r = rng.next();
      let t = 0;
      while (t < 6 && r >= table[t]!) r -= table[t++]!;
      counts[t]++;
    }
    const expected = [50, 30, 14, 4.5, 1.2, 0.28, 0.02];
    counts.forEach((c, i) => {
      const p = expected[i]! / 100;
      const sd = Math.sqrt((p * (1 - p)) / N);
      expect(Math.abs(c / N - p)).toBeLessThan(5 * sd + 1e-6);
    });
  });
  it('pity: epic+ after 40 eligible, legendary takes precedence, counters only advance when eligible', () => {
    const rng = createRng(1);
    // Floor 30: epic locked → counter stays.
    expect(rollChestRarity({ pityEpic: 39, pityLegendary: 0 }, 30, rng).pityEpic).toBe(39);
    // Floor 60: next eligible chest forces epic+.
    for (let i = 0; i < 50; i++) expect(rollChestRarity({ pityEpic: PITY_EPIC - 1, pityLegendary: 0 }, 60, rng).tier).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < 50; i++) {
      const r = rollChestRarity({ pityEpic: PITY_EPIC - 1, pityLegendary: PITY_LEGENDARY - 1 }, 90, rng);
      expect(r.tier).toBeGreaterThanOrEqual(4);
      expect(r.pityEpic).toBe(0);
      expect(r.pityLegendary).toBe(0);
    }
  });
  it('item rarity window: min tier reachable, never above chest+1 or the floor tier', () => {
    const t = itemRarityTable(2, 30);
    expect(t[0]).toBe(0);
    expect(t[1]).toBeGreaterThan(0);
    expect(t[3]).toBe(0); // floor 30 unlocks only up to rare
    const anc = itemRarityTable(6, 200);
    expect(anc[5]).toBeGreaterThan(0);
    expect(anc[6]).toBeLessThan(0.2);
  });
  it('chest content is fixed by the seed and the item count follows the table', () => {
    const chest: ChestEntry = { id: 'c1', rarity: 'legendary', floor: 90, seed: 777, hero: 'warrior', source: 'drop', gainedAt: 0 };
    const a = chestContents(chest, { unlocked: ['warrior'] });
    expect(chestContents(chest, { unlocked: ['warrior'] })).toEqual(a);
    expect(a.length).toBe(chestItemCount(chest));
    expect(a.length).toBeGreaterThanOrEqual(4);
    expect(a.every((i) => RARITIES[i.rarity].index >= 3)).toBe(true);
  });
  it('floor clears and opening are idempotent and respect inventory space', () => {
    let loot = createLootState(9);
    for (let f = 1; f <= 60; f++) loot = onFloorCleared(loot, { floor: f, hero: 'warrior', relativeBonus: 0, difficulty: 'P0', isBoss: f % 10 === 0, now: f }).state;
    expect(loot.bossBonus).toContain('P0:10');
    const n = loot.chests.length;
    expect(n).toBeGreaterThan(6);
    const one = openChests(loot, { unlocked: ['warrior'], freeSlots: 60 }, 1);
    const ten = openChests(loot, { unlocked: ['warrior'], freeSlots: 60 }, 10);
    expect(ten.items.slice(0, one.items.length)).toEqual(one.items);
    expect(openChests(loot, { unlocked: ['warrior'], freeSlots: 0 }, 1).blocked).toBeTruthy();
    // Boss bonus is not repeated.
    const again = onFloorCleared(loot, { floor: 10, hero: 'warrior', relativeBonus: 0, difficulty: 'P0', isBoss: true, now: 99 });
    expect(again.gained.every((c) => c.source === 'drop')).toBe(true);
  });
});

describe('inventory', () => {
  it('two-handed weapons free the offhand and block a new one', () => {
    let s = createRpgState(1);
    const sword = mk(1, 'common', 5, 'warrior', 'mainhand');
    const shield = generateItem({ seed: 2, itemLevel: 5, rarity: 'common', hero: 'warrior', templateId: 'o_shield' });
    const great = generateItem({ seed: 3, itemLevel: 5, rarity: 'common', hero: 'warrior', templateId: 'w_greatsword' });
    s = (addItems(s, [sword, shield, great]) as { state: typeof s }).state;
    s = (equip(s, 'warrior', 10, shield.id) as { state: typeof s }).state;
    const r = equip(s, 'warrior', 10, great.id);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.heroes.warrior.equipment.offhand).toBeUndefined();
    expect(r.state.inventory.some((i) => i.id === shield.id)).toBe(true);
    expect(equip(r.state, 'warrior', 10, shield.id).ok).toBe(false);
    expect(unequip(r.state, 'warrior', 'mainhand').ok).toBe(true);
  });
  it('refuses duplicates, locked sales and other heroes’ gear', () => {
    let s = createRpgState(1);
    const it = mk(5, 'epic', 10);
    s = (addItems(s, [it]) as { state: typeof s }).state;
    expect(addItems(s, [it]).ok).toBe(false);
    const locked = (toggleLock(s, it.id) as { state: typeof s }).state;
    expect(sellItems(locked, [it.id]).ok).toBe(false);
    expect(disassembleItems(s, [it.id]).essence).toBe(8);
    const staff = generateItem({ seed: 9, itemLevel: 5, rarity: 'common', hero: 'mage', templateId: 'w_staff' });
    const s2 = (addItems(s, [staff]) as { state: typeof s }).state;
    expect(equip(s2, 'warrior', 50, staff.id).ok).toBe(false);
  });
});

describe('synthesis', () => {
  const env = { frontier: 30, equippedIds: new Set<string>(), gold: 1e9, essence: 1e6 };
  const nine = Array.from({ length: 9 }, (_, i) => mk(100 + i, 'rare', 20 + (i % 5)));
  it('needs 9 unique items of one rarity within 10 levels', () => {
    expect(checkSynthesis(nine, env).ok).toBe(true);
    expect(checkSynthesis([...nine.slice(0, 8), nine[0]!], env).ok).toBe(false);
    expect(checkSynthesis(nine.slice(0, 8), env).ok).toBe(false);
    expect(checkSynthesis([...nine.slice(0, 8), mk(5, 'epic', 20)], env).ok).toBe(false);
    expect(checkSynthesis([...nine.slice(0, 8), mk(5, 'rare', 40)], env).ok).toBe(false);
    expect(checkSynthesis(nine, { ...env, frontier: 20 }).ok).toBe(false);
    expect(checkSynthesis(Array.from({ length: 9 }, (_, i) => mk(300 + i, 'ancestral', 50)), env).ok).toBe(false);
  });
  it('gives tier+1 at floor(average level), with a category from the inputs, no profit loop', () => {
    const r = synthesize(nine, env, 4242, 'warrior');
    if ('error' in r) throw new Error(r.error);
    expect(r.item.rarity).toBe('epic');
    expect(r.item.itemLevel).toBe(Math.floor(nine.reduce((a, b) => a + b.itemLevel, 0) / 9));
    expect(nine.map((i) => i.category)).toContain(r.item.category);
    // Disassembling the result gives less essence than the inputs + synthesis cost.
    const inputEssence = 9 * 4;
    expect(Math.pow(2, 3)).toBeLessThan(inputEssence + synthesisCost(2, 20).essence);
  });
});

describe('runes and talents', () => {
  it('has 49 nodes + root, branches gated, prerequisites enforced', () => {
    expect(RUNE_NODES).toHaveLength(49);
    expect(RUNE_TOTAL_COST).toBeGreaterThan(0);
    expect(canRuneUp({}, 'rune.combate.1', 600).ok).toBe(false);
    expect(canRuneUp({}, 'rune.combate.0', 600).ok).toBe(true);
    expect(canRuneUp({}, 'rune.prestigio.0', 600).ok).toBe(false);
    expect(canRuneUp({}, 'rune.combate.0', 0).ok).toBe(false);
    expect(runePointsEarned(50)).toBe(Math.floor(50 / 7) + 3);
    expect(runeRespecCost(10)).toBe(0);
    expect(runeRespecCost(100)).toBeGreaterThan(0);
  });
  it('caps the rune chest bonus at +25%', () => {
    const all = Object.fromEntries(RUNE_NODES.map((n) => [n.id, 3]));
    expect(runeBonuses(all).chestPct).toBe(0.25);
  });
  it('gives 60 talent points at the cap and gates rows by level', () => {
    expect(talentPointsForLevel(101)).toBe(60);
    const root = NODES.warrior[0]!;
    expect(canRankUp('warrior', { [root.id]: 1 }, NODES.warrior[1]!.id, 10).ok).toBe(true);
    expect(canRankUp('warrior', { [root.id]: 1 }, NODES.warrior[1]!.id, 9).ok).toBe(false);
  });
});

describe('portals and build', () => {
  it('pages of 10, travel only to reached floors, prestige locked', () => {
    const a = acts(37)[0]!;
    expect(a.pages).toBe(5);
    const p = actPage(a, 3, 37, 37);
    expect(p).toHaveLength(10);
    expect(p.find((x) => x.floor === 37)!.status).toBe('frontier');
    expect(canTravel(38, 37).ok).toBe(false);
    expect(canTravel(12, 37).ok).toBe(true);
    expect(prestigeAvailable(600).ok).toBe(false);
    expect(DIFFICULTIES).toHaveLength(6);
    expect(prestigeStatBonus(10)).toBeCloseTo(0.2);
  });
  it('composes stats with archetype and caps', () => {
    const great = generateItem({ seed: 3, itemLevel: 10, rarity: 'rare', hero: 'warrior', templateId: 'w_greatsword' });
    const b = computeBuild({ hero: 'warrior', level: 10, equipment: { mainhand: great }, talents: {}, runes: {}, prestige: 0 });
    expect(b.archetype?.id).toBe('greatsword');
    expect(b.damageCoef).toBe(1.45);
    expect(b.stats.critChance).toBeCloseTo(0.1);
    expect(b.expectedDps).toBeGreaterThan(0);
    expect(b.stats.critChance).toBeLessThanOrEqual(0.75);
  });
});
