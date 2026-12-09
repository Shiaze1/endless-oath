/**
 * V1.7 balance (balanceVersion 1). Every number here comes from the V1.7 spec
 * (PROMPT_CLAUDE.md) plus the stage-A decisions recorded in
 * docs/V1_7_DECISOES.md. Changing a value means bumping BALANCE_VERSION and
 * re-running `npm run sim`.
 */
export const BALANCE_VERSION = 1;

/** Initial character level cap. XP past it goes to a historical counter. */
export const LEVEL_CAP = 101;

/** Recommended level R(f): linear interpolation between these (floor, level) anchors. */
const R_ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [10, 6],
  [25, 12],
  [50, 20],
  [120, 35],
  [200, 50],
  [300, 65],
  [450, 83],
  [600, 101],
];

export function recommendedLevelRaw(floor: number): number {
  const f = Math.max(1, floor);
  for (let i = 1; i < R_ANCHORS.length; i++) {
    const [f1, l1] = R_ANCHORS[i]!;
    const [f0, l0] = R_ANCHORS[i - 1]!;
    if (f <= f1) return l0 + ((l1 - l0) * (f - f0)) / (f1 - f0);
  }
  return LEVEL_CAP;
}

export function recommendedLevel(floor: number): number {
  return Math.min(LEVEL_CAP, Math.max(1, Math.round(recommendedLevelRaw(floor))));
}

/** Item power budget B(I) = (1 + (I − 1)/8)^1.35. */
export function itemBudget(itemLevel: number): number {
  return Math.pow(1 + (Math.max(1, itemLevel) - 1) / 8, 1.35);
}

const x = (f: number): number => (1 + (f - 1) / 10) / 1.9;

/**
 * Enemy scaling (decision 1: fitted exponents 1.30 / 0.85 / 0.90).
 * Floors 1–10 keep the original curves; continuity at floor 10.
 */
export const ENEMY_EXPONENTS = { hp: 1.3, attack: 0.85, defense: 0.9 } as const;

function scaled(floor: number, growth: number, exponent: number): number {
  const f = Math.max(1, floor);
  if (f <= 10) return Math.pow(growth, f - 1);
  return Math.pow(growth, 9) * Math.pow(x(f), exponent);
}

export const enemyHpFactor = (f: number): number => scaled(f, 1.12, ENEMY_EXPONENTS.hp);
export const enemyAttackFactor = (f: number): number => scaled(f, 1.09, ENEMY_EXPONENTS.attack);
export const enemyDefenseFactor = (f: number): number => scaled(f, 1.06, ENEMY_EXPONENTS.defense);

/** Gold per kill factor: 1.10^min(f−1, 9) × max(1, x^1.35). */
export function goldFactor(floor: number): number {
  const f = Math.max(1, floor);
  return Math.pow(1.1, Math.min(f - 1, 9)) * Math.max(1, Math.pow(x(f), 1.35));
}

/** Cumulative XP needed to reach a (fractional) level, interpolated. */
export function cumulativeXp(level: number, xpToNext: (l: number) => number): number {
  let sum = 0;
  const whole = Math.floor(level);
  for (let l = 1; l < whole; l++) sum += xpToNext(l);
  return sum + (level - whole) * xpToNext(whole);
}

/** XP anchored to R(f) for the 10-floor window that contains `floor` (50 kills per window). */
function anchoredXp(floor: number, xpToNext: (l: number) => number): number {
  const start = Math.floor((floor - 1) / 10) * 10 + 1;
  const diff = cumulativeXp(recommendedLevelRaw(start + 10), xpToNext) - cumulativeXp(recommendedLevelRaw(start), xpToNext);
  return Math.max(1, diff / 50);
}

/**
 * XP per kill (base 12 for the Slime). Floors 1–10: base × 1.08^(f−1).
 * Floors 11–20 (decision 2): linear ramp from the floor-10 value to the
 * floor-20 anchor, so there is no ×4 jump at 11. From 21: anchored to R(f).
 */
export function xpPerKill(baseXp: number, floor: number, xpToNext: (l: number) => number): number {
  const f = Math.max(1, floor);
  const early = (n: number): number => baseXp * Math.pow(1.08, n - 1);
  if (f <= 10) return Math.max(1, Math.round(early(f)));
  const scale = baseXp / 12;
  if (f <= 20) {
    const from = early(10);
    const to = anchoredXp(20, xpToNext) * scale;
    return Math.max(1, Math.round(from + ((to - from) * (f - 10)) / 10));
  }
  return Math.max(1, Math.round(anchoredXp(f, xpToNext) * scale));
}

/** Elite / boss archetype coefficients. Boss replaces the 5th enemy on multiples of 10. */
export const BOSS = { hp: 4, attack: 1.35, defense: 1 } as const;
export const isBossFloor = (floor: number): boolean => floor > 0 && floor % 10 === 0;

/** Hard caps (spec §3). */
export const CAPS = {
  crit: 0.75,
  dodge: 0.75,
  block: 0.5,
  cdr: 0.4,
  lifesteal: 0.1,
  critMultiplier: 3,
  attackSpeed: 3,
  chestChance: 0.75,
} as const;

/** Mana regeneration per second (spec §7). */
export function manaRegen(classId: string, level: number): number {
  return classId === 'mage' ? 3 + 0.04 * level : 2 + 0.03 * level;
}
