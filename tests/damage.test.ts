import { describe, expect, it } from 'vitest';
import { calculateDamage, clampChance, mitigate } from '../src/combat/DamageCalculator';

const base = {
  attack: 100,
  skillMultiplier: 1,
  targetDefense: 0,
  critChance: 0,
  critMultiplier: 1.5,
  dodgeChance: 0,
};
const always = (v: number) => () => v;

describe('DamageCalculator', () => {
  it('applies defense mitigation: dmg × 100 / (100 + def)', () => {
    expect(mitigate(100, 100)).toBeCloseTo(50);
    expect(mitigate(12, 5)).toBeCloseTo(11.4286, 3);
  });

  it('computes normal damage', () => {
    expect(calculateDamage({ ...base, targetDefense: 100 }, always(0.99))).toEqual({
      amount: 50,
      crit: false,
      dodged: false,
    });
  });

  it('applies critical multiplier', () => {
    const out = calculateDamage({ ...base, critChance: 0.5 }, always(0.1));
    expect(out).toEqual({ amount: 150, crit: true, dodged: false });
  });

  it('dodges with zero damage', () => {
    const out = calculateDamage({ ...base, dodgeChance: 0.5 }, always(0.1));
    expect(out).toEqual({ amount: 0, crit: false, dodged: true });
  });

  it('never produces negative, NaN or zero damage on a hit', () => {
    const out = calculateDamage(
      { ...base, attack: -50, targetDefense: Number.NaN, critMultiplier: -3 },
      always(0.99),
    );
    expect(out.amount).toBe(1);
    expect(calculateDamage({ ...base, attack: Number.POSITIVE_INFINITY }, always(0.99)).amount).toBe(1);
  });

  it('clamps chances', () => {
    expect(clampChance(5)).toBe(0.75);
    expect(clampChance(-1)).toBe(0);
  });
});
