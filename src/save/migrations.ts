import { GAME_STATE_VERSION } from '../core/GameState';
import { createAttributeState, pointsForLevel } from '../progression/Attributes';

/**
 * GameState migrations, one step per version. They only ADD data: no
 * attribute already earned is reduced and no gain is applied twice.
 *
 * v1 → v2: attribute points. The automatic growth per level stays as it was
 * (stats are not recalculated), and the hero receives the points for the
 * levels already reached (3 per level above 1) as unspent points.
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
