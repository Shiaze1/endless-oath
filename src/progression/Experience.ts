import { GameConfig } from '../core/GameConfig';

/** XP required to go from `level` to `level + 1`: round(50 × n^1.55). */
export function xpToNextLevel(level: number): number {
  const n = Math.max(1, Math.floor(level));
  const { xpBase, xpExponent } = GameConfig.progression;
  return Math.round(xpBase * Math.pow(n, xpExponent));
}

export interface XpGainResult {
  level: number;
  xp: number;
  levelsGained: number;
  /** XP past the level cap (goes to the historical counter). */
  overflow: number;
}

/** Adds XP, resolving any number of level ups. Pure function. */
export function addExperience(level: number, xp: number, amount: number, cap = Infinity): XpGainResult {
  let currentLevel = level;
  let currentXp = xp + Math.max(0, Number.isFinite(amount) ? amount : 0);
  let levelsGained = 0;
  while (currentLevel < cap && currentXp >= xpToNextLevel(currentLevel)) {
    currentXp -= xpToNextLevel(currentLevel);
    currentLevel++;
    levelsGained++;
  }
  let overflow = 0;
  if (currentLevel >= cap) {
    overflow = currentXp;
    currentXp = 0;
  }
  return { level: currentLevel, xp: currentXp, levelsGained, overflow };
}
