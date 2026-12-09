import { GameConfig } from '../core/GameConfig';
import type { Stats } from '../characters/Stats';
import type { Combatant } from '../combat/CombatTypes';
import { createCombatant } from '../combat/Combatant';
import { getEnemyDefinition } from './enemyData';
import { xpToNextLevel } from '../progression/Experience';
import { enemyAttackFactor, enemyDefenseFactor, enemyHpFactor, goldFactor, xpPerKill } from '../rpg/balance';

const { scaling } = GameConfig;

export function floorFactor(growth: number, floor: number): number {
  return Math.pow(growth, Math.max(0, floor - 1));
}

/**
 * Applies floor scaling to an enemy's base stats. Floors 1–10 keep the
 * original exponential curves; from 11 the V1.7 fitted curve (balance.ts)
 * takes over, continuous at floor 10.
 */
export function scaleEnemyStats(base: Stats, floor: number): Stats {
  return {
    ...base,
    maxHp: Math.round(base.maxHp * enemyHpFactor(floor)),
    attack: base.attack * enemyAttackFactor(floor),
    defense: base.defense * enemyDefenseFactor(floor),
  };
}

export function enemyGoldReward(baseGold: number, floor: number): number {
  return Math.max(1, Math.round(baseGold * goldFactor(floor)));
}

export function enemyXpReward(baseXp: number, floor: number): number {
  return xpPerKill(baseXp, floor, xpToNextLevel);
}

/** Legacy curves (V1.6), kept for the simulator's comparisons. */
export const legacyFactor = (kind: keyof typeof scaling, floor: number): number => floorFactor(scaling[kind], floor);

let enemyCounter = 0;

export function createEnemy(definitionId: string, floor: number): Combatant {
  const def = getEnemyDefinition(definitionId);
  enemyCounter++;
  return createCombatant({
    id: `enemy-${enemyCounter}`,
    name: def.name,
    side: 'enemy',
    sprite: def.sprite,
    stats: scaleEnemyStats(def.baseStats, floor),
    definitionId: def.id,
  });
}
