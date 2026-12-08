import type { StatModifiers } from '../characters/Stats';
import type { AttackResult, Combatant } from '../combat/CombatTypes';

/** Every event the engine publishes. Renderer and UI only listen. */
export interface GameEvents {
  'combat:attack': AttackResult;
  'combat:death': { entityId: string; side: Combatant['side'] };
  'enemy:spawned': { enemy: Combatant };
  'hero:defeated': { floor: number };
  'hero:revived': { floor: number };
  'hero:levelUp': { level: number; gains: StatModifiers };
  'rewards:granted': { gold: number; xp: number; enemyName: string };
  'floor:cleared': { clearedFloor: number; newFloor: number };
}
