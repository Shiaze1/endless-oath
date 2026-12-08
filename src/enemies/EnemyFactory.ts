import { GameConfig } from '../core/GameConfig';
import type { Stats } from '../characters/Stats';
import type { Combatant } from '../combat/CombatTypes';
import { createCombatant } from '../combat/Combatant';
import { getEnemyDefinition } from './enemyData';

const { scaling } = GameConfig;

export function floorFactor(growth: number, floor: number): number {
  return Math.pow(growth, Math.max(0, floor - 1));
}

/** Applies floor scaling to an enemy's base stats. */
export function scaleEnemyStats(base: Stats, floor: number): Stats {
  return {
    ...base,
    maxHp: Math.round(base.maxHp * floorFactor(scaling.enemyHpGrowth, floor)),
    attack: base.attack * floorFactor(scaling.enemyAttackGrowth, floor),
    defense: base.defense * floorFactor(scaling.enemyDefenseGrowth, floor),
  };
}

export function enemyGoldReward(baseGold: number, floor: number): number {
  return Math.max(1, Math.round(baseGold * floorFactor(scaling.goldGrowth, floor)));
}

export function enemyXpReward(baseXp: number, floor: number): number {
  return Math.max(1, Math.round(baseXp * floorFactor(scaling.xpGrowth, floor)));
}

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
