import type { Rng } from '../core/Random';
import type { AttackResult, Combatant } from './CombatTypes';
import { calculateDamage } from './DamageCalculator';

/** Basic attack multiplier; skills will provide their own in Phase 4. */
export const BASIC_ATTACK_MULTIPLIER = 1;

/** Tolerance for floating point accumulation of fixed steps. */
const TIMER_EPSILON = 1e-9;

export function attackInterval(c: Combatant): number {
  return 1 / Math.max(0.05, c.stats.attackSpeed);
}

/** Resolves one attack from `attacker` on `target`, mutating the target's HP. */
export function performAttack(attacker: Combatant, target: Combatant, rng: Rng): AttackResult {
  const outcome = calculateDamage(
    {
      attack: attacker.stats.attack,
      skillMultiplier: BASIC_ATTACK_MULTIPLIER,
      targetDefense: target.stats.defense,
      critChance: attacker.stats.critChance,
      critMultiplier: attacker.stats.critMultiplier,
      dodgeChance: target.stats.dodgeChance,
    },
    () => rng.next(),
  );
  target.hp = Math.max(0, target.hp - outcome.amount);
  const killed = target.hp <= 0;
  if (killed) target.alive = false;
  return { attackerId: attacker.id, targetId: target.id, ...outcome, killed };
}

/**
 * Advances a duel by `dt` seconds. Each combatant accumulates time and
 * attacks once its interval is reached. The hero acts first within a step.
 * Returns every attack resolved during the step, in order.
 */
export function stepDuel(hero: Combatant, enemy: Combatant, dt: number, rng: Rng): AttackResult[] {
  const results: AttackResult[] = [];
  for (const [attacker, target] of [
    [hero, enemy],
    [enemy, hero],
  ] as const) {
    if (!attacker.alive) continue;
    attacker.attackTimer += dt;
    const interval = attackInterval(attacker);
    while (attacker.attackTimer + TIMER_EPSILON >= interval && attacker.alive && target.alive) {
      attacker.attackTimer -= interval;
      results.push(performAttack(attacker, target, rng));
    }
  }
  return results;
}
