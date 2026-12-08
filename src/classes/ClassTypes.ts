import type { StatModifiers, Stats } from '../characters/Stats';

export type ClassId = 'warrior';

export interface ClassDefinition {
  id: ClassId;
  name: string;
  description: string;
  /** Attributes at level 1. */
  baseStats: Stats;
  /** Automatic gains applied on each level up (provisional, Phase 1). */
  growthPerLevel: StatModifiers;
  /** Sprite key used by the renderer. */
  sprite: string;
}
