import type { Stats } from '../characters/Stats';

export type CombatSide = 'hero' | 'enemy';

/** Runtime state of anything that fights. Pure data: no rendering concerns. */
export interface Combatant {
  id: string;
  name: string;
  side: CombatSide;
  sprite: string;
  stats: Stats;
  hp: number;
  mana: number;
  /** Seconds accumulated towards the next basic attack. */
  attackTimer: number;
  alive: boolean;
  /** Catalog id for enemies (rewards lookup). */
  definitionId?: string;
}

export interface AttackResult {
  attackerId: string;
  targetId: string;
  amount: number;
  crit: boolean;
  dodged: boolean;
  killed: boolean;
}

export interface DamageInput {
  attack: number;
  skillMultiplier: number;
  targetDefense: number;
  critChance: number;
  critMultiplier: number;
  dodgeChance: number;
}

export interface DamageOutcome {
  amount: number;
  crit: boolean;
  dodged: boolean;
}
