import type { Stats } from '../characters/Stats';
import type { CombatSide, Combatant } from './CombatTypes';

export interface CombatantInit {
  id: string;
  name: string;
  side: CombatSide;
  sprite: string;
  stats: Stats;
  definitionId?: string;
}

export function createCombatant(init: CombatantInit): Combatant {
  const combatant: Combatant = {
    id: init.id,
    name: init.name,
    side: init.side,
    sprite: init.sprite,
    stats: { ...init.stats },
    hp: init.stats.maxHp,
    mana: init.stats.maxMana,
    attackTimer: 0,
    alive: true,
  };
  if (init.definitionId !== undefined) combatant.definitionId = init.definitionId;
  return combatant;
}

/** Restores HP/mana and combat readiness. */
export function restoreCombatant(c: Combatant): void {
  c.hp = c.stats.maxHp;
  c.mana = c.stats.maxMana;
  c.attackTimer = 0;
  c.alive = true;
}

/** Replaces stats while keeping current HP/mana coherent (gains are added, values clamped). */
export function applyStats(c: Combatant, stats: Stats): void {
  const hpGain = stats.maxHp - c.stats.maxHp;
  const manaGain = stats.maxMana - c.stats.maxMana;
  c.stats = { ...stats };
  c.hp = clamp(c.hp + Math.max(0, hpGain), 0, stats.maxHp);
  c.mana = clamp(c.mana + Math.max(0, manaGain), 0, stats.maxMana);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
