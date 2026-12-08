/**
 * Combat attributes shared by every combatant (hero and enemies).
 * New attributes (life steal, elemental resistance, ...) are added here and to
 * `ZERO_STATS`; every system that sums or scales stats picks them up automatically.
 */
export interface Stats {
  maxHp: number;
  maxMana: number;
  attack: number;
  magicPower: number;
  defense: number;
  magicDefense: number;
  /** Attacks per second. */
  attackSpeed: number;
  /** 0..1 */
  critChance: number;
  /** Damage multiplier on critical hits (1.5 = 150%). */
  critMultiplier: number;
  /** 0..1 */
  dodgeChance: number;
  moveSpeed: number;
}

export type StatKey = keyof Stats;
export type StatModifiers = Partial<Stats>;

export const STAT_KEYS: readonly StatKey[] = [
  'maxHp',
  'maxMana',
  'attack',
  'magicPower',
  'defense',
  'magicDefense',
  'attackSpeed',
  'critChance',
  'critMultiplier',
  'dodgeChance',
  'moveSpeed',
];

export const ZERO_STATS: Readonly<Stats> = Object.freeze({
  maxHp: 0,
  maxMana: 0,
  attack: 0,
  magicPower: 0,
  defense: 0,
  magicDefense: 0,
  attackSpeed: 0,
  critChance: 0,
  critMultiplier: 0,
  dodgeChance: 0,
  moveSpeed: 0,
});

/** Builds a full Stats object from a partial one, filling the rest with zeros. */
export function makeStats(partial: StatModifiers): Stats {
  return { ...ZERO_STATS, ...partial };
}

/** Sums a base Stats with any number of additive modifiers. */
export function addStats(base: Stats, ...modifiers: StatModifiers[]): Stats {
  const result: Stats = { ...base };
  for (const mod of modifiers) {
    for (const key of STAT_KEYS) {
      const value = mod[key];
      if (value !== undefined) result[key] += value;
    }
  }
  return result;
}

/** Multiplies every stat in `modifiers` by `factor`. */
export function scaleModifiers(modifiers: StatModifiers, factor: number): StatModifiers {
  const result: StatModifiers = {};
  for (const key of STAT_KEYS) {
    const value = modifiers[key];
    if (value !== undefined) result[key] = value * factor;
  }
  return result;
}

/** Display labels (pt-BR) for the UI. */
export const STAT_LABELS: Record<StatKey, string> = {
  maxHp: 'Vida máxima',
  maxMana: 'Mana máxima',
  attack: 'Ataque físico',
  magicPower: 'Poder mágico',
  defense: 'Defesa física',
  magicDefense: 'Defesa mágica',
  attackSpeed: 'Vel. de ataque',
  critChance: 'Chance crítica',
  critMultiplier: 'Dano crítico',
  dodgeChance: 'Esquiva',
  moveSpeed: 'Vel. de movimento',
};
