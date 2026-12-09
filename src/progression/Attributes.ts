import { STAT_LABELS, type StatKey, type StatModifiers } from '../characters/Stats';
import { getClass } from '../classes/classData';
import { applyStats } from '../combat/Combatant';
import { GameConfig } from '../core/GameConfig';
import type { GameState } from '../core/GameState';
import { computeHeroStats } from './HeroStats';

/**
 * Attribute points (Phase 2, provisional values — see GAME_BALANCE.md).
 * Each level gained grants `GameConfig.progression.attributePointsPerLevel`
 * points. The automatic base growth per level is kept unchanged; invested
 * points are an extra, separate modifier. Final stats =
 *   class base + growth × (level − 1) + Σ points × value-per-point
 * (equipment and other modifiers join in later phases).
 */
export type AttributeKey = Exclude<StatKey, 'moveSpeed'>;

export interface AttributeState {
  /** Points earned and not yet invested. */
  unspent: number;
  /** Points invested per attribute (non-negative integers). */
  allocated: Partial<Record<AttributeKey, number>>;
}

export interface AttributeDef {
  key: AttributeKey;
  label: string;
  /** Stat gained per invested point. */
  perPoint: number;
  /** How the bonus is shown (`+6`, `+0,2%`, `+0,01/s`). */
  unit: 'flat' | 'percent' | 'perSecond';
}

export const ATTRIBUTES: readonly AttributeDef[] = [
  { key: 'maxHp', label: STAT_LABELS.maxHp, perPoint: 6, unit: 'flat' },
  { key: 'maxMana', label: STAT_LABELS.maxMana, perPoint: 3, unit: 'flat' },
  { key: 'attack', label: STAT_LABELS.attack, perPoint: 1, unit: 'flat' },
  { key: 'magicPower', label: STAT_LABELS.magicPower, perPoint: 1, unit: 'flat' },
  { key: 'defense', label: STAT_LABELS.defense, perPoint: 0.6, unit: 'flat' },
  { key: 'magicDefense', label: STAT_LABELS.magicDefense, perPoint: 0.6, unit: 'flat' },
  { key: 'attackSpeed', label: STAT_LABELS.attackSpeed, perPoint: 0.01, unit: 'perSecond' },
  { key: 'critChance', label: STAT_LABELS.critChance, perPoint: 0.002, unit: 'percent' },
  { key: 'critMultiplier', label: STAT_LABELS.critMultiplier, perPoint: 0.01, unit: 'percent' },
  { key: 'dodgeChance', label: STAT_LABELS.dodgeChance, perPoint: 0.002, unit: 'percent' },
];

export const ATTRIBUTE_KEYS: readonly AttributeKey[] = ATTRIBUTES.map((a) => a.key);

const BY_KEY = new Map(ATTRIBUTES.map((a) => [a.key, a]));

export function isAttributeKey(key: string): key is AttributeKey {
  return BY_KEY.has(key as AttributeKey);
}

export function createAttributeState(): AttributeState {
  return { unspent: 0, allocated: {} };
}

/** Points granted for reaching `level` from level 1. */
export function pointsForLevel(level: number): number {
  return Math.max(0, Math.floor(level) - 1) * GameConfig.progression.attributePointsPerLevel;
}

export function totalAllocated(allocated: AttributeState['allocated']): number {
  let sum = 0;
  for (const key of ATTRIBUTE_KEYS) sum += allocated[key] ?? 0;
  return sum;
}

/** Stat modifiers produced by invested points. */
export function attributeModifiers(allocated: AttributeState['allocated']): StatModifiers {
  const mods: StatModifiers = {};
  for (const def of ATTRIBUTES) {
    const points = allocated[def.key] ?? 0;
    if (points > 0) mods[def.key] = points * def.perPoint;
  }
  return mods;
}

export type AllocationRequest = Partial<Record<string, number>>;

export type AllocationResult = { ok: true; spent: number } | { ok: false; error: string };

/** Checks a request without changing anything. */
export function checkAllocation(attributes: AttributeState, request: AllocationRequest): AllocationResult {
  let spent = 0;
  for (const [key, value] of Object.entries(request)) {
    if (!isAttributeKey(key)) return { ok: false, error: `Atributo desconhecido: ${key}` };
    if (value === undefined || value === 0) continue;
    if (!Number.isInteger(value) || value < 0) return { ok: false, error: 'Use apenas pontos inteiros e positivos.' };
    spent += value;
  }
  if (spent === 0) return { ok: false, error: 'Nenhum ponto selecionado.' };
  if (spent > attributes.unspent) return { ok: false, error: `Pontos insuficientes (${attributes.unspent} disponíveis).` };
  return { ok: true, spent };
}

/**
 * Invests points atomically: either the whole request is applied (stats
 * recalculated, HP/mana gains added as on level up) or nothing changes.
 */
export function allocateAttributes(state: GameState, request: AllocationRequest): AllocationResult {
  const hero = state.hero;
  const check = checkAllocation(hero.attributes, request);
  if (!check.ok) return check;
  const allocated = { ...hero.attributes.allocated };
  for (const [key, value] of Object.entries(request)) {
    if (value && isAttributeKey(key)) allocated[key] = (allocated[key] ?? 0) + value;
  }
  hero.attributes = { unspent: hero.attributes.unspent - check.spent, allocated };
  applyStats(hero.combatant, computeHeroStats(getClass(hero.classId), hero.level, allocated));
  return check;
}

/** Display text for the bonus of `points` points of an attribute. */
export function formatAttributeBonus(key: AttributeKey, points: number): string {
  const def = BY_KEY.get(key);
  if (!def) return '';
  const value = points * def.perPoint;
  const fmt = (n: number, digits: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: digits });
  switch (def.unit) {
    case 'percent':
      return `+${fmt(value * 100, 1)}%`;
    case 'perSecond':
      return `+${fmt(value, 2)}/s`;
    default:
      return `+${fmt(value, 1)}`;
  }
}
