import { GAME_STATE_VERSION } from '../core/GameState';
import { createAttributeState, pointsForLevel } from '../progression/Attributes';
import { createRpgState } from '../rpg/state';

/**
 * GameState migrations, one step per version. They only ADD data: no
 * attribute already earned is reduced and no gain is applied twice.
 *
 * v1 → v2: attribute points. The automatic growth per level stays as it was
 * (stats are not recalculated), and the hero receives the points for the
 * levels already reached (3 per level above 1) as unspent points.
 *
 * v2 → v3: V1.7 RPG layer. Empty inventory and chests, the free starting
 * skill, the record = floors already completed (rune points come from it).
 * Gold, XP, level and attribute points are untouched. Running it again on a
 * v3 save does nothing (the loop only runs below the current version).
 */
type Raw = Record<string, unknown>;

const STEPS: Readonly<Record<number, (state: Raw) => Raw>> = {
  1: (state) => {
    const hero = (state['hero'] ?? {}) as Raw;
    const level = typeof hero['level'] === 'number' ? hero['level'] : 1;
    const attributes = createAttributeState();
    attributes.unspent = pointsForLevel(level);
    return { ...state, version: 2, hero: { ...hero, attributes } };
  },
  2: (state) => {
    const dungeon = (state['dungeon'] ?? {}) as Raw;
    const highest = typeof dungeon['highestFloor'] === 'number' ? dungeon['highestFloor'] : 1;
    const seed = typeof state['rngState'] === 'number' ? state['rngState'] : 1;
    const rpg = state['rpg'] ?? createRpgState(Math.imul(seed, 0x85ebca6b) >>> 0, Math.max(0, Math.floor(highest) - 1));
    return { ...state, version: 3, rpg };
  },
};

export interface MigrationResult {
  state: unknown;
  from: number;
  steps: number;
}

/** Brings a raw state to GAME_STATE_VERSION. Unknown or future versions are returned untouched (and fail validation). */
export function migrateState(raw: unknown): MigrationResult {
  if (typeof raw !== 'object' || raw === null) return { state: raw, from: NaN, steps: 0 };
  let state = structuredClone(raw) as Raw;
  const from = typeof state['version'] === 'number' ? state['version'] : NaN;
  let steps = 0;
  while (typeof state['version'] === 'number' && state['version'] < GAME_STATE_VERSION) {
    const step = STEPS[state['version']];
    if (!step) break;
    state = step(state);
    steps++;
  }
  return { state, from, steps };
}
