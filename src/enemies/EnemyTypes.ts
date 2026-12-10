import type { Stats } from '../characters/Stats';

export type EnemyCategory = 'common' | 'elite' | 'boss' | 'special_boss';

/** V1.10 (horda): papel do inimigo na onda. Os números são multiplicadores sobre o inimigo comum do andar. */
export type EnemyRole = 'common' | 'minion' | 'brute' | 'armored' | 'agile';

export interface EnemyDefinition {
  id: string;
  name: string;
  category: EnemyCategory;
  /** Papel na horda (padrão: comum). */
  role?: EnemyRole;
  /** Primeiro andar em que aparece. */
  minFloor?: number;
  /** Attributes on floor 1, before floor scaling. */
  baseStats: Stats;
  baseXp: number;
  baseGold: number;
  /** Sprite key used by the renderer. */
  sprite: string;
}
