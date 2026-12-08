import type { Stats } from '../characters/Stats';

export type EnemyCategory = 'common' | 'elite' | 'boss' | 'special_boss';

export interface EnemyDefinition {
  id: string;
  name: string;
  category: EnemyCategory;
  /** Attributes on floor 1, before floor scaling. */
  baseStats: Stats;
  baseXp: number;
  baseGold: number;
  /** Sprite key used by the renderer. */
  sprite: string;
}
