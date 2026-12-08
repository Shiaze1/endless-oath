import { makeStats } from '../characters/Stats';
import type { EnemyDefinition } from './EnemyTypes';

/** Enemy catalog. Adding a monster requires only a new entry here. */
export const ENEMIES: Record<string, EnemyDefinition> = {
  green_slime: {
    id: 'green_slime',
    name: 'Slime Verde',
    category: 'common',
    baseStats: makeStats({
      maxHp: 40,
      attack: 7,
      defense: 2,
      attackSpeed: 0.8,
      critChance: 0.03,
      critMultiplier: 1.5,
    }),
    baseXp: 12,
    baseGold: 5,
    sprite: 'green_slime',
  },
};

export function getEnemyDefinition(id: string): EnemyDefinition {
  const def = ENEMIES[id];
  if (!def) throw new Error(`Unknown enemy id: ${id}`);
  return def;
}
