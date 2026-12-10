import type { Combatant } from '../combat/CombatTypes';
import type { ClassId } from '../classes/ClassTypes';
import type { DungeonState } from '../dungeon/Dungeon';
import type { Wallet } from '../economy/Wallet';
import type { AttributeState } from '../progression/Attributes';
import type { RpgState } from '../rpg/state';

export type RunPhase = 'spawning' | 'fighting' | 'victory' | 'defeat';

export interface HeroState {
  classId: ClassId;
  level: number;
  xp: number;
  combatant: Combatant;
  /** Attribute points earned/invested (v2). */
  attributes: AttributeState;
}

export interface CombatState {
  phase: RunPhase;
  /** Seconds remaining in the current non-fighting phase. */
  phaseTimer: number;
  enemy: Combatant | null;
  /** V1.7: the current enemy is the floor boss. */
  boss?: boolean;
  /** V1.7: skill cooldowns and buffs, so a reload continues the fight identically. */
  skills?: import('../rpg/skills').SkillRuntimeData;
  /** V1.10: waves of the floor in progress (other enemies on the field, timer). */
  horde?: import('../dungeon/horde').HordeState;
}

export interface Statistics {
  enemiesDefeated: number;
  deaths: number;
  totalGoldEarned: number;
  totalXpEarned: number;
  playTimeSeconds: number;
}

/** Single typed source of truth. Mutated only by engine systems. */
export interface GameState {
  version: number;
  hero: HeroState;
  wallet: Wallet;
  dungeon: DungeonState;
  combat: CombatState;
  statistics: Statistics;
  rngState: number;
  /**
   * Fixed seed of the visual journey (scenery, landmarks, weather). Never
   * advanced by gameplay, so combat RNG and scenery stay independent.
   */
  journeySeed: number;
  /** V1.7 RPG layer (v3): items, chests, runes, talents, portals. */
  rpg: RpgState;
}

/** v1: Phases 0/1. v2: hero.attributes (attribute points, Phase 2). v3: rpg (V1.7). */
export const GAME_STATE_VERSION = 3;
