import { getClass } from '../classes/classData';
import { GameConfig } from '../core/GameConfig';
import type { GameState } from '../core/GameState';
import { ATTRIBUTE_KEYS, pointsForLevel, totalAllocated, type AttributeKey } from '../progression/Attributes';
import { computeHeroStats } from '../progression/HeroStats';

/**
 * The admin panel's friendly fields over a GameState. Applying them keeps the
 * save consistent: stats are recomputed from level + attributes (the same
 * formula the game uses), HP/mana are clamped, and the fight restarts from
 * "spawning" so no half-finished duel survives an edit.
 */
export interface EditableFields {
  level: number;
  xp: number;
  gold: number;
  floor: number;
  highestFloor: number;
  killsOnFloor: number;
  hp: number;
  unspent: number;
  allocated: Record<AttributeKey, number>;
  enemiesDefeated: number;
  deaths: number;
  totalGoldEarned: number;
  totalXpEarned: number;
  playTimeSeconds: number;
}

export function fieldsOf(state: GameState): EditableFields {
  const allocated = {} as Record<AttributeKey, number>;
  for (const k of ATTRIBUTE_KEYS) allocated[k] = state.hero.attributes.allocated[k] ?? 0;
  return {
    level: state.hero.level,
    xp: state.hero.xp,
    gold: state.wallet.gold,
    floor: state.dungeon.floor,
    highestFloor: state.dungeon.highestFloor,
    killsOnFloor: state.dungeon.killsOnFloor,
    hp: Math.round(state.hero.combatant.hp),
    unspent: state.hero.attributes.unspent,
    allocated,
    enemiesDefeated: state.statistics.enemiesDefeated,
    deaths: state.statistics.deaths,
    totalGoldEarned: state.statistics.totalGoldEarned,
    totalXpEarned: state.statistics.totalXpEarned,
    playTimeSeconds: Math.round(state.statistics.playTimeSeconds),
  };
}

export function applyFields(source: GameState, f: EditableFields): GameState {
  const state = structuredClone(source);
  state.hero.level = f.level;
  state.hero.xp = f.xp;
  state.wallet.gold = f.gold;
  state.dungeon.floor = f.floor;
  state.dungeon.highestFloor = Math.max(f.highestFloor, f.floor);
  state.dungeon.killsOnFloor = f.killsOnFloor;
  const allocated: Partial<Record<AttributeKey, number>> = {};
  for (const k of ATTRIBUTE_KEYS) if (f.allocated[k] > 0) allocated[k] = f.allocated[k];
  state.hero.attributes = { unspent: f.unspent, allocated };
  const stats = computeHeroStats(getClass(state.hero.classId), f.level, allocated);
  const c = state.hero.combatant;
  c.stats = { ...stats };
  // A hero edited to 0 HP would never revive from an edit: it starts healthy instead.
  c.hp = f.hp > 0 ? Math.min(f.hp, stats.maxHp) : stats.maxHp;
  c.mana = Math.min(c.mana, stats.maxMana);
  c.alive = true;
  state.statistics = {
    enemiesDefeated: f.enemiesDefeated,
    deaths: f.deaths,
    totalGoldEarned: f.totalGoldEarned,
    totalXpEarned: f.totalXpEarned,
    playTimeSeconds: f.playTimeSeconds,
  };
  state.combat = { phase: 'spawning', phaseTimer: GameConfig.phases.spawnDelay, enemy: null };
  return state;
}

/** Points still free for a level after what is allocated (never negative). */
export function freePointsFor(level: number, allocated: Record<AttributeKey, number>): number {
  return Math.max(0, pointsForLevel(level) - totalAllocated(allocated));
}
