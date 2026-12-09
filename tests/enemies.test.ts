import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/Random';
import { pickEnemyId, registerKill, createDungeonState, resetFloorProgress } from '../src/dungeon/Dungeon';
import { getEnemyDefinition } from '../src/enemies/enemyData';
import { scaleEnemyStats } from '../src/enemies/EnemyFactory';
import { GameConfig } from '../src/core/GameConfig';
import { enemyHpFactor } from '../src/rpg/balance';

describe('Enemy scaling', () => {
  const base = getEnemyDefinition('green_slime').baseStats;

  it('keeps base stats on floor 1', () => {
    expect(scaleEnemyStats(base, 1)).toMatchObject({ maxHp: base.maxHp, attack: base.attack });
  });

  it('follows HP × 1.12^(f-1) and ATK × 1.09^(f-1) up to floor 10', () => {
    const s = scaleEnemyStats(base, 10);
    expect(s.maxHp).toBe(Math.round(base.maxHp * Math.pow(1.12, 9)));
    expect(s.attack).toBeCloseTo(base.attack * Math.pow(1.09, 9));
  });

  it('switches to the V1.7 fitted curve from floor 11, continuous and growing', () => {
    const hp = (f: number) => scaleEnemyStats(base, f).maxHp;
    expect(hp(11)).toBe(Math.round(base.maxHp * enemyHpFactor(11)));
    expect(hp(11)).toBeGreaterThanOrEqual(hp(10));
    expect(hp(11) / hp(10)).toBeLessThan(1.12);
    expect(hp(600)).toBeLessThan(base.maxHp * 1e4);
  });
});

describe('Dungeon progression', () => {
  it('advances floor after the required kills and tracks the record', () => {
    const d = createDungeonState();
    for (let i = 0; i < GameConfig.dungeon.enemiesPerFloor - 1; i++) expect(registerKill(d)).toBe(false);
    expect(registerKill(d)).toBe(true);
    expect(d).toEqual({ floor: 2, highestFloor: 2, killsOnFloor: 0 });
  });

  it('resets only the floor progress on death', () => {
    const d = { floor: 4, highestFloor: 4, killsOnFloor: 3 };
    resetFloorProgress(d);
    expect(d).toEqual({ floor: 4, highestFloor: 4, killsOnFloor: 0 });
  });

  it('picks enemies from the region pool', () => {
    expect(pickEnemyId(1, createRng(1))).toBe('green_slime');
  });
});
