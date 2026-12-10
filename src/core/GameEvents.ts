import type { StatModifiers } from '../characters/Stats';
import type { AttackResult, Combatant } from '../combat/CombatTypes';
import type { ChestEntry } from '../rpg/loot';
import type { SkillCast } from '../rpg/skills';

/** Every event the engine publishes. Renderer and UI only listen. */
export interface GameEvents {
  'combat:attack': AttackResult;
  'combat:death': { entityId: string; side: Combatant['side'] };
  'enemy:spawned': { enemy: Combatant; boss?: boolean };
  'hero:defeated': { floor: number };
  'hero:revived': { floor: number };
  'hero:levelUp': { level: number; gains: StatModifiers };
  /** V1.8: another hero entered the field. */
  'hero:switched': { from: import('../rpg/items').HeroId; to: import('../rpg/items').HeroId };
  'rewards:granted': { gold: number; xp: number; enemyName: string };
  'floor:cleared': { clearedFloor: number; newFloor: number };
  /** V1.10: the floor timer ran out; the floor restarts (no death, no chest). */
  'floor:timeout': { floor: number };
  /** V1.10: the hero's target changed (the front enemy died; the next one steps in). */
  'combat:target': { enemyId: string | null };
  'skill:cast': SkillCast;
  'loot:chest': { chests: ChestEntry[]; chance: number };
  /** Any change to the RPG layer (equipment, runes, talents, portal). */
  'rpg:changed': { reason: string };
}
