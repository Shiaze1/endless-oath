/**
 * Central, tunable configuration. All balance numbers used by the engine live
 * here (or in data files) so they can be adjusted without touching systems.
 * See docs/GAME_BALANCE.md for the reasoning behind each value.
 */
export const GameConfig = {
  /** Fixed simulation step in seconds. Combat never depends on frame rate. */
  simulationStep: 1 / 20,
  /** Maximum simulated seconds processed per real frame (avoids spiral of death). */
  maxFrameCatchUp: 0.25,
  /** Available simulation speed multipliers. */
  speedOptions: [1, 2, 4] as const,

  combat: {
    /** Lower bound applied to any damage that is not dodged. */
    minimumDamage: 1,
    /** Upper bound for chance-based stats (crit, dodge). */
    maxChance: 0.75,
  },

  dungeon: {
    enemiesPerFloor: 5,
    /** Restore hero HP/mana after clearing a floor. */
    healOnFloorClear: true,
  },

  /** Durations (seconds) of the non-combat phases of the run loop. */
  phases: {
    spawnDelay: 0.8,
    victoryDelay: 0.6,
    defeatDelay: 2.5,
  },

  progression: {
    /** XP(n) = round(xpBase × n^xpExponent) */
    xpBase: 50,
    xpExponent: 1.55,
    /** Attribute points granted per level gained (Phase 2, provisional). */
    attributePointsPerLevel: 3,
  },

  scaling: {
    /** HP(f) = HP_base × hpGrowth^(f-1) */
    enemyHpGrowth: 1.12,
    /** ATK(f) = ATK_base × atkGrowth^(f-1) */
    enemyAttackGrowth: 1.09,
    enemyDefenseGrowth: 1.06,
    goldGrowth: 1.1,
    xpGrowth: 1.08,
  },
} as const;

export type GameConfigType = typeof GameConfig;
