import type { Rng } from '../core/Random';
import type { AttackResult, Combatant } from './CombatTypes';
import { calculateDamage } from './DamageCalculator';

/** Basic attack multiplier; skills will provide their own in Phase 4. */
export const BASIC_ATTACK_MULTIPLIER = 1;

/** Tolerance for floating point accumulation of fixed steps. */
const TIMER_EPSILON = 1e-9;

export function attackInterval(c: Combatant, speedMultiplier = 1): number {
  return 1 / Math.max(0.05, c.stats.attackSpeed * speedMultiplier);
}

/**
 * Optional rules layered on a duel (V1.7: weapons, skills, runes). Without
 * hooks every function here behaves exactly as before.
 */
export interface CombatHooks {
  /** Which stats an attack uses and its multiplier (weapon coefficient, marks, boss damage). */
  attackProfile?(attacker: Combatant, target: Combatant): { attack: number; defense: number; multiplier: number };
  /** Extra dodge chance of a target (temporary buffs). */
  dodgeBonus?(target: Combatant): number;
  /** Attack-speed multiplier (slows, stuns → 0). */
  speedMultiplier?(c: Combatant): number;
  /** Final damage a target takes after mitigation (barriers, damage reduction, block). */
  incoming?(target: Combatant, attacker: Combatant, amount: number): number;
  /** Called after a landed hit (life steal, retaliation). */
  afterHit?(attacker: Combatant, target: Combatant, result: AttackResult): void;
}

/** Resolves one attack from `attacker` on `target`, mutating the target's HP. */
export function performAttack(attacker: Combatant, target: Combatant, rng: Rng, hooks?: CombatHooks, skillMultiplier = BASIC_ATTACK_MULTIPLIER): AttackResult {
  const profile = hooks?.attackProfile?.(attacker, target) ?? { attack: attacker.stats.attack, defense: target.stats.defense, multiplier: 1 };
  const outcome = calculateDamage(
    {
      attack: profile.attack,
      skillMultiplier: skillMultiplier * profile.multiplier,
      targetDefense: profile.defense,
      critChance: attacker.stats.critChance,
      critMultiplier: attacker.stats.critMultiplier,
      dodgeChance: target.stats.dodgeChance + (hooks?.dodgeBonus?.(target) ?? 0),
    },
    () => rng.next(),
  );
  if (!outcome.dodged && hooks?.incoming) outcome.amount = Math.max(0, Math.round(hooks.incoming(target, attacker, outcome.amount)));
  target.hp = Math.max(0, target.hp - outcome.amount);
  const killed = target.hp <= 0;
  if (killed) target.alive = false;
  const result: AttackResult = { attackerId: attacker.id, targetId: target.id, ...outcome, killed };
  if (!outcome.dodged) hooks?.afterHit?.(attacker, target, result);
  return result;
}

/**
 * Advances a duel by `dt` seconds. Each combatant accumulates time and
 * attacks once its interval is reached. The hero acts first within a step.
 * Returns every attack resolved during the step, in order.
 */
export function stepDuel(hero: Combatant, enemy: Combatant, dt: number, rng: Rng, hooks?: CombatHooks): AttackResult[] {
  return [...stepAttacker(hero, enemy, dt, rng, hooks), ...stepAttacker(enemy, hero, dt, rng, hooks)];
}

/** Advances one attacker against one target (V1.10: every enemy on the field attacks the hero). */
export function stepAttacker(attacker: Combatant, target: Combatant, dt: number, rng: Rng, hooks?: CombatHooks): AttackResult[] {
  const results: AttackResult[] = [];
  if (!attacker.alive) return results;
  const speed = hooks?.speedMultiplier?.(attacker) ?? 1;
  if (speed <= 0) return results;
  attacker.attackTimer += dt;
  const interval = attackInterval(attacker, speed);
  while (attacker.attackTimer + TIMER_EPSILON >= interval && attacker.alive && target.alive) {
    attacker.attackTimer -= interval;
    results.push(performAttack(attacker, target, rng, hooks));
  }
  return results;
}
