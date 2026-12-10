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
    role: 'common',
    minFloor: 1,
  },
  // ---- V1.10: horda da Amazônia. Multiplicadores sobre o Slime (HP 40 / ATK 7 / DEF 2), tabela da V1.7 §5.1.
  vine_larva: {
    id: 'vine_larva',
    name: 'Larva-de-Cipó',
    category: 'common',
    role: 'minion', // 0,4 / 0,45 / 0,5 — vem em grupo
    minFloor: 1,
    baseStats: makeStats({ maxHp: 16, attack: 3.15, defense: 1, attackSpeed: 0.9, critChance: 0.02, critMultiplier: 1.5 }),
    baseXp: 5,
    baseGold: 2,
    sprite: 'vine_larva',
  },
  dart_frog: {
    id: 'dart_frog',
    name: 'Sapo-Flecha Corrompido',
    category: 'common',
    role: 'agile', // 0,6 / 0,9 / 0,5 — esquiva 25%, ataque rápido
    minFloor: 6,
    baseStats: makeStats({ maxHp: 24, attack: 6.3, defense: 1, attackSpeed: 1.4, critChance: 0.05, critMultiplier: 1.5, dodgeChance: 0.25 }),
    baseXp: 7,
    baseGold: 3,
    sprite: 'dart_frog',
  },
  shell_beetle: {
    id: 'shell_beetle',
    name: 'Besouro-Couraça',
    category: 'common',
    role: 'armored', // 0,9 / 0,8 / 3,0 — defesa alta
    minFloor: 11,
    baseStats: makeStats({ maxHp: 36, attack: 5.6, defense: 6, magicDefense: 1, attackSpeed: 0.7, critChance: 0.03, critMultiplier: 1.5 }),
    baseXp: 11,
    baseGold: 5,
    sprite: 'shell_beetle',
  },
  howler_ape: {
    id: 'howler_ape',
    name: 'Macaco-Uivador Sombrio',
    category: 'common',
    role: 'brute', // 1,6 / 1,3 / 1,0 — lento e forte
    minFloor: 16,
    baseStats: makeStats({ maxHp: 64, attack: 9.1, defense: 2, attackSpeed: 0.6, critChance: 0.05, critMultiplier: 1.6 }),
    baseXp: 19,
    baseGold: 8,
    sprite: 'howler_ape',
  },
};

export function getEnemyDefinition(id: string): EnemyDefinition {
  const def = ENEMIES[id];
  if (!def) throw new Error(`Unknown enemy id: ${id}`);
  return def;
}
