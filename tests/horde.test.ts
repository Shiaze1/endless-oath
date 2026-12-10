import { describe, expect, it } from 'vitest';
import { createInitialState, GameEngine } from '../src/core/GameEngine';
import { crowdFactor, floorPace, HORDE, planFloor, rewardShare } from '../src/dungeon/horde';
import { enemiesRequired } from '../src/dungeon/Dungeon';
import { ENEMIES } from '../src/enemies/enemyData';
import { validateGameState } from '../src/save/validateState';

const idsOn = (f: number): string[] => planFloor(f).waves.flatMap((w) => w.spawns.map((s) => s.enemyId));

function engineAt(floor: number, level = 30, seed = 4): GameEngine {
  const s = createInitialState(seed);
  s.hero.level = level;
  s.dungeon.floor = floor;
  s.dungeon.highestFloor = floor;
  s.rpg.record = floor - 1;
  return new GameEngine(s);
}

describe('V1.10 — horde plan', () => {
  it('every floor: 4 waves of 3 and one leader; deterministic; boss on multiples of 10', () => {
    for (const f of [1, 7, 10, 23, 40, 100]) {
      const p = planFloor(f);
      expect(p.waves).toHaveLength(HORDE.waves + 1);
      expect(p.total).toBe(13);
      expect(enemiesRequired(f)).toBe(13);
      expect(p.waves.at(-1)!.spawns).toHaveLength(1);
      expect(p.waves.at(-1)!.spawns[0]!.leader).toBe(true);
      expect(!!p.waves.at(-1)!.spawns[0]!.boss).toBe(f % 10 === 0);
      expect(planFloor(f)).toEqual(p);
    }
  });

  it('each enemy only appears from its floor (frog 6+, beetle 11+, ape 16+)', () => {
    for (let f = 1; f <= 60; f++) {
      for (const id of idsOn(f)) expect(ENEMIES[id]!.minFloor ?? 1, `${id} on floor ${f}`).toBeLessThanOrEqual(f);
    }
    expect(new Set(Array.from({ length: 40 }, (_, i) => idsOn(i + 20)).flat())).toEqual(new Set(['vine_larva', 'dart_frog', 'shell_beetle', 'howler_ape']));
  });

  it('pace follows the V1.7 points and the timer grows with it', () => {
    expect(floorPace(1)).toBe(1);
    expect(floorPace(25)).toBeCloseTo(1);
    expect(floorPace(100)).toBeCloseTo(2);
    expect(floorPace(300)).toBeCloseTo(4);
    expect(floorPace(600)).toBeCloseTo(7);
    expect(planFloor(100).limit).toBeCloseTo(HORDE.limit * 2 * HORDE.bossTime);
    expect(planFloor(101).limit).toBeGreaterThan(planFloor(51).limit);
  });

  it('crowd: each extra enemy on the field lowers attack by 15% (floor 40%); rewards follow HP share', () => {
    expect(crowdFactor(1)).toBe(1);
    expect(crowdFactor(3)).toBeCloseTo(0.7);
    expect(crowdFactor(9)).toBe(0.4);
    expect(rewardShare('vine_larva')).toBeCloseTo(0.4);
    expect(rewardShare('howler_ape')).toBeCloseTo(1.6);
  });
});

describe('V1.10 — horde in the engine', () => {
  it('a floor is cleared only when every wave fell; kills count every enemy', () => {
    const e = engineAt(12);
    let cleared = 0;
    e.events.on('floor:cleared', () => cleared++);
    let kills = 0;
    e.events.on('rewards:granted', () => kills++);
    for (let i = 0; i < 20 * 120 && !cleared; i++) e.step(0.05);
    expect(cleared).toBe(1);
    expect(kills).toBe(13);
    expect(e.state.dungeon.floor).toBe(13);
    expect(e.state.combat.horde).toBeUndefined();
  });

  it('every enemy on the field attacks the hero', () => {
    const e = engineAt(3, 60);
    const attackers = new Set<string>();
    e.events.on('combat:attack', (r) => r.targetId === 'hero' && attackers.add(r.attackerId));
    let maxField = 0;
    for (let i = 0; i < 20 * 20; i++) {
      e.step(0.05);
      maxField = Math.max(maxField, e.enemiesOnField().length);
    }
    expect(maxField).toBeGreaterThanOrEqual(2);
    expect(attackers.size).toBeGreaterThanOrEqual(3);
  });

  it('time out restarts the floor: no death, no chest, floor and record unchanged', () => {
    const e = engineAt(30, 1);
    const hero = e.state.hero.combatant;
    const god = { ...hero.stats, maxHp: 1e9, attack: 0.01, magicPower: 0, defense: 1e6, critChance: 0 };
    let timeouts = 0;
    let chests = 0;
    e.events.on('floor:timeout', () => timeouts++);
    e.events.on('loot:chest', () => chests++);
    e.events.on('rpg:changed', () => undefined);
    const limit = planFloor(30).limit;
    for (let t = 0; t < limit + 3 && !timeouts; t += 0.05) {
      // test hero: invulnerable and harmless (the engine rebuilds real stats on level-ups)
      hero.stats = god;
      hero.hp = god.maxHp;
      e.step(0.05);
    }
    expect(timeouts).toBe(1);
    expect(chests).toBe(0);
    expect(e.state.statistics.deaths).toBe(0);
    expect(e.state.dungeon.floor).toBe(30);
    expect(e.state.dungeon.killsOnFloor).toBe(0);
  });

  it('area skills hit the others on the field', () => {
    const s = createInitialState(9);
    s.hero.level = 40;
    s.dungeon.floor = 8;
    s.dungeon.highestFloor = 8;
    s.rpg.activeHero = 'archer';
    s.rpg.heroes.archer = { ...s.rpg.heroes.archer, joined: true, talents: { 'archer.precisao.root': 1, 'archer.precisao.e2': 1 } };
    const e = new GameEngine(s);
    let splashed = false;
    e.events.on('skill:cast', (c) => {
      if (c.skillId !== 'nyra_shadow_rain') return;
      const others = e.state.combat.horde?.others ?? [];
      if (others.some((o) => o.hp < o.stats.maxHp)) splashed = true;
    });
    for (let i = 0; i < 20 * 60 && !splashed; i++) e.step(0.05);
    expect(splashed).toBe(true);
  });

  it('a save from before the horde restarts the current floor with waves; mid-horde saves are valid', () => {
    const s = createInitialState(2);
    s.dungeon.floor = 5;
    s.dungeon.highestFloor = 5;
    s.rpg.record = 4;
    s.dungeon.killsOnFloor = 3;
    s.combat.phase = 'fighting';
    s.combat.enemy = { id: 'enemy-1', name: 'Slime Verde', side: 'enemy', sprite: 'green_slime', stats: s.hero.combatant.stats, hp: 10, mana: 0, attackTimer: 0, alive: true, definitionId: 'green_slime' };
    const e = new GameEngine(s);
    expect(e.state.combat.phase).toBe('spawning');
    expect(e.state.dungeon.killsOnFloor).toBe(0);
    for (let i = 0; i < 60; i++) e.step(0.05);
    expect(e.state.combat.horde).toBeDefined();
    expect(validateGameState(JSON.parse(JSON.stringify(e.state)))).toEqual([]);
    // reload mid-floor: same waves continue
    const again = new GameEngine(JSON.parse(JSON.stringify(e.state)));
    expect(again.state.combat.horde?.nextWave).toBe(e.state.combat.horde?.nextWave);
  });
});
