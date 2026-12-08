import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/Random';
import { createInitialState, GameEngine } from '../src/core/GameEngine';
import { GameClock } from '../src/core/GameClock';
import { createCombatant } from '../src/combat/Combatant';
import { stepDuel } from '../src/combat/CombatEngine';
import { makeStats } from '../src/characters/Stats';

describe('Combat engine', () => {
  it('respects attack speed independently of step size', () => {
    const run = (dt: number) => {
      const hero = createCombatant({ id: 'h', name: 'h', side: 'hero', sprite: 'x', stats: makeStats({ maxHp: 1e9, attack: 10, attackSpeed: 2 }) });
      const dummy = createCombatant({ id: 'e', name: 'e', side: 'enemy', sprite: 'x', stats: makeStats({ maxHp: 1e9, attack: 0, attackSpeed: 0.05 }) });
      const rng = createRng(1);
      let attacks = 0;
      for (let t = 0; t < 10 - 1e-9; t += dt) attacks += stepDuel(hero, dummy, dt, rng).filter((r) => r.attackerId === 'h').length;
      return attacks;
    };
    expect(run(0.05)).toBe(20);
    expect(run(0.5)).toBe(20);
  });
});

describe('GameClock', () => {
  it('runs fixed steps scaled by speed and caps catch-up', () => {
    const clock = new GameClock(0.05, 0.25);
    let steps = 0;
    clock.setSpeed(2);
    clock.advance(0.1, () => steps++);
    expect(steps).toBe(4);
    steps = 0;
    clock.setSpeed(1);
    clock.advance(10, () => steps++);
    expect(steps).toBe(5);
  });
});

describe('GameEngine run loop', () => {
  it('fights, earns gold and XP and advances floors', () => {
    const engine = new GameEngine(createInitialState(42));
    let spawned = 0;
    engine.events.on('enemy:spawned', () => spawned++);
    engine.simulate(120);
    const s = engine.state;
    expect(spawned).toBeGreaterThan(5);
    expect(s.statistics.enemiesDefeated).toBeGreaterThan(5);
    expect(s.wallet.gold).toBeGreaterThan(0);
    expect(s.dungeon.floor).toBeGreaterThan(1);
    expect(s.hero.level).toBeGreaterThan(1);
  });

  it('is deterministic for the same seed', () => {
    const a = new GameEngine(createInitialState(7));
    const b = new GameEngine(createInitialState(7));
    a.simulate(300);
    b.simulate(300);
    expect(a.state.wallet.gold).toBe(b.state.wallet.gold);
    expect(a.state.dungeon).toEqual(b.state.dungeon);
  });

  it('revives on the same floor, keeping gold, XP and level', () => {
    const engine = new GameEngine(createInitialState(3));
    engine.simulate(30);
    const s = engine.state;
    s.dungeon.killsOnFloor = 2;
    const gold = s.wallet.gold;
    const level = s.hero.level;
    const xp = s.hero.xp;
    const floor = s.dungeon.floor;

    // Force a lethal situation.
    s.hero.combatant.stats.defense = 0;
    s.hero.combatant.hp = 1;
    let defeated = false;
    let revived = false;
    engine.events.on('hero:defeated', () => (defeated = true));
    engine.events.on('hero:revived', () => (revived = true));
    s.combat.phase = 'fighting';
    while (!revived) engine.step(0.05);

    expect(defeated).toBe(true);
    expect(s.dungeon.floor).toBe(floor);
    expect(s.dungeon.killsOnFloor).toBe(0);
    expect(s.wallet.gold).toBeGreaterThanOrEqual(gold);
    expect(s.hero.level).toBe(level);
    expect(s.hero.xp).toBe(xp);
    expect(s.hero.combatant.hp).toBe(s.hero.combatant.stats.maxHp);
    expect(s.statistics.deaths).toBe(1);
  });
});
