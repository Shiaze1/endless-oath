import { makeStats } from '../characters/Stats';
import type { ClassDefinition, ClassId } from './ClassTypes';

/** Class catalog. New classes are added here, not in the combat engine. */
export const CLASSES: Record<ClassId, ClassDefinition> = {
  warrior: {
    id: 'warrior',
    name: 'Guerreiro',
    description: 'Especialista em resistência e combate físico.',
    baseStats: makeStats({
      maxHp: 120,
      maxMana: 30,
      attack: 12,
      magicPower: 0,
      defense: 5,
      magicDefense: 2,
      attackSpeed: 1,
      critChance: 0.05,
      critMultiplier: 1.5,
      dodgeChance: 0,
      moveSpeed: 1,
    }),
    growthPerLevel: { maxHp: 14, maxMana: 2, attack: 2.2, defense: 1.2, magicDefense: 0.5 },
    sprite: 'warrior',
  },
};

export function getClass(id: ClassId): ClassDefinition {
  return CLASSES[id];
}
