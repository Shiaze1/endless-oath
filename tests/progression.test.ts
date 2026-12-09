import { describe, expect, it } from 'vitest';
import { getClass } from '../src/classes/classData';
import { addExperience, xpToNextLevel } from '../src/progression/Experience';
import { computeHeroStats } from '../src/progression/HeroStats';

describe('Experience', () => {
  it('follows XP(n) = round(50 × n^1.55)', () => {
    expect(xpToNextLevel(1)).toBe(50);
    expect(xpToNextLevel(2)).toBe(Math.round(50 * Math.pow(2, 1.55)));
    expect(xpToNextLevel(10)).toBe(Math.round(50 * Math.pow(10, 1.55)));
  });

  it('resolves multiple level ups and keeps the remainder', () => {
    const needed = xpToNextLevel(1) + xpToNextLevel(2);
    const result = addExperience(1, 0, needed + 7);
    expect(result).toEqual({ level: 3, xp: 7, levelsGained: 2, overflow: 0 });
  });

  it('ignores invalid XP amounts', () => {
    expect(addExperience(1, 10, -5)).toEqual({ level: 1, xp: 10, levelsGained: 0, overflow: 0 });
    expect(addExperience(1, 10, Number.NaN)).toEqual({ level: 1, xp: 10, levelsGained: 0, overflow: 0 });
  });
});

describe('Hero stats', () => {
  it('uses documented warrior base stats at level 1', () => {
    const s = computeHeroStats(getClass('warrior'), 1);
    expect(s).toMatchObject({ maxHp: 120, maxMana: 30, attack: 12, defense: 5, attackSpeed: 1, critChance: 0.05, critMultiplier: 1.5 });
  });

  it('applies class growth per level', () => {
    const w = getClass('warrior');
    const s = computeHeroStats(w, 5);
    expect(s.maxHp).toBeCloseTo(120 + 4 * (w.growthPerLevel.maxHp ?? 0));
  });
});
