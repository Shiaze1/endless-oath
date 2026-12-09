import { describe, expect, it } from 'vitest';
import { createInitialState, GameEngine } from '../src/core/GameEngine';
import type { GameState } from '../src/core/GameState';
import { MAX_SAVE_BYTES } from '../src/online/protocol';
import { LEVEL_CAP } from '../src/rpg/balance';
import { RpgController } from '../src/rpg/controller';
import { generateItem, type Item } from '../src/rpg/items';
import { createLootState, type ChestEntry } from '../src/rpg/loot';
import { INVENTORY_SIZE, STASH_SIZE } from '../src/rpg/state';
import { migrateState } from '../src/save/migrations';
import { validateGameState } from '../src/save/validateState';

function engineAt(floor: number, level = 30, seed = 3): GameEngine {
  const s = createInitialState(seed);
  s.dungeon.floor = floor;
  s.dungeon.highestFloor = floor;
  s.rpg.record = floor - 1;
  s.hero.level = level;
  return new GameEngine(s);
}

describe('engine integration', () => {
  it('a new game is valid v3 with the free starting skill', () => {
    const e = new GameEngine(createInitialState(1));
    expect(validateGameState(e.state)).toEqual([]);
    expect(e.build.skills.map((s) => s.def.id)).toEqual(['darion_oath_cut']);
  });

  it('migrates a v2 save to v3 once, keeping gold/XP/level and the record', () => {
    const e = new GameEngine(createInitialState(5));
    e.simulate(900);
    const v2 = structuredClone(e.state) as unknown as Record<string, unknown>;
    v2['version'] = 2;
    delete v2['rpg'];
    const m = migrateState(v2);
    expect(m.steps).toBe(1);
    const s = m.state as GameState;
    expect(validateGameState(s)).toEqual([]);
    expect(s.wallet.gold).toBe(e.state.wallet.gold);
    expect(s.hero.level).toBe(e.state.hero.level);
    expect(s.rpg.record).toBe(e.state.dungeon.highestFloor - 1);
    expect(migrateState(s).steps).toBe(0);
  });

  it('spawns the boss as the 5th enemy of floor 10 and gives the first-victory chest once', () => {
    const e = engineAt(10, 40);
    e.state.dungeon.killsOnFloor = 4;
    let boss = false;
    e.events.on('enemy:spawned', (p) => (boss ||= p.boss === true));
    e.simulate(60);
    expect(boss).toBe(true);
    expect(e.state.rpg.loot.bossBonus).toContain('P0:10');
  });

  it('drops chests at about the expected rate and never lowers the record', () => {
    const e = engineAt(1, 60, 11);
    e.simulate(3600);
    const clears = e.state.dungeon.highestFloor - 1;
    expect(clears).toBeGreaterThan(20);
    expect(e.state.rpg.loot.chests.length).toBeGreaterThan(0);
    expect(e.state.rpg.record).toBe(clears);
    expect(validateGameState(e.state)).toEqual([]);
  });

  it('repeat mode stays on the floor; portal travels only to reached floors', () => {
    const e = engineAt(8, 40);
    const c = new RpgController(e);
    c.setMode('repeat');
    e.simulate(300);
    expect(e.state.dungeon.floor).toBe(8);
    expect(e.state.dungeon.highestFloor).toBe(9);
    expect(c.travel(20).ok).toBe(false);
    expect(c.travel(3).ok).toBe(true);
    expect(e.state.dungeon.floor).toBe(3);
    expect(e.state.dungeon.highestFloor).toBe(9);
  });

  it('stops at level 101 and keeps the extra XP in a counter', () => {
    const e = engineAt(5, LEVEL_CAP);
    e.simulate(120);
    expect(e.state.hero.level).toBe(LEVEL_CAP);
    expect(e.state.hero.xp).toBe(0);
    expect(e.state.rpg.overflowXp).toBeGreaterThan(0);
  });

  it('equipping changes stats; chests open into the inventory; synthesis consumes 9', () => {
    const e = engineAt(40, 40);
    const c = new RpgController(e);
    const before = e.state.hero.combatant.stats.attack;
    const sword = generateItem({ seed: 9, itemLevel: 30, rarity: 'epic', hero: 'warrior', templateId: 'w_sword' });
    e.state.rpg.inventory.push(sword);
    expect(c.equip(sword.id).ok).toBe(true);
    expect(e.state.hero.combatant.stats.attack).toBeGreaterThan(before);
    const chest: ChestEntry = { id: 'c1', rarity: 'rare', floor: 40, seed: 5, hero: 'warrior', source: 'drop', gainedAt: 0 };
    e.state.rpg.loot = { ...createLootState(1), chests: [chest] };
    const r = c.openChests(1);
    expect(r.ok).toBe(true);
    expect(e.state.rpg.inventory.length).toBe(r.items!.length);
    const nine: Item[] = Array.from({ length: 9 }, (_, i) => generateItem({ seed: 50 + i, itemLevel: 30, rarity: 'rare', hero: 'warrior' }));
    e.state.rpg.inventory = nine;
    e.state.rpg.essence = 100;
    e.state.wallet.gold = 1e6;
    const s = c.synthesize(nine.map((i) => i.id));
    expect(s.ok).toBe(true);
    expect(e.state.rpg.inventory).toHaveLength(1);
    expect(e.state.rpg.inventory[0]!.rarity).toBe('epic');
    expect(validateGameState(e.state)).toEqual([]);
  });

  it('a full inventory + stash + 200 chests fits the save limit', () => {
    const e = engineAt(130, 101);
    const item = (i: number) => generateItem({ seed: 1000 + i, itemLevel: 101, rarity: 'ancestral', hero: 'warrior' });
    e.state.rpg.inventory = Array.from({ length: INVENTORY_SIZE }, (_, i) => item(i));
    e.state.rpg.stash = Array.from({ length: STASH_SIZE }, (_, i) => item(500 + i));
    e.state.rpg.loot.chests = Array.from({ length: 200 }, (_, i) => ({ id: `c${i}`, rarity: 'ancestral', floor: 130, seed: i, hero: 'warrior', source: 'drop', gainedAt: 0 }) as ChestEntry);
    const bytes = JSON.stringify(e.state).length;
    expect(bytes).toBeLessThan(MAX_SAVE_BYTES);
    expect(validateGameState(e.state)).toEqual([]);
  });
});
