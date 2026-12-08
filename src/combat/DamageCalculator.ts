import { GameConfig } from '../core/GameConfig';
import type { DamageInput, DamageOutcome } from './CombatTypes';

/** Keeps a number finite and non-negative. */
function sanitize(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function clampChance(chance: number): number {
  return Math.min(GameConfig.combat.maxChance, sanitize(chance));
}

/** Defense mitigation: damage × 100 / (100 + defense). */
export function mitigate(damage: number, defense: number): number {
  return sanitize(damage) * (100 / (100 + sanitize(defense)));
}

/** Expected (non-random) damage before crit/dodge. Useful for UI and balance tools. */
export function baseDamage(input: Pick<DamageInput, 'attack' | 'skillMultiplier' | 'targetDefense'>): number {
  return mitigate(sanitize(input.attack) * sanitize(input.skillMultiplier), input.targetDefense);
}

/**
 * Full damage resolution:
 *   raw     = attack × skillMultiplier
 *   final   = raw × 100 / (100 + defense)
 *   crit    = final × critMultiplier
 * Result is rounded and never below the configured minimum (unless dodged).
 */
export function calculateDamage(input: DamageInput, roll: () => number): DamageOutcome {
  if (roll() < clampChance(input.dodgeChance)) {
    return { amount: 0, crit: false, dodged: true };
  }
  let damage = baseDamage(input);
  const crit = roll() < clampChance(input.critChance);
  if (crit) damage *= Math.max(1, sanitize(input.critMultiplier));
  const amount = Math.max(GameConfig.combat.minimumDamage, Math.round(damage));
  return { amount, crit, dodged: false };
}
