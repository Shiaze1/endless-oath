import type { Rng } from '../core/Random';
import { REGIONS, type RegionDefinition } from './dungeonData';
import { planFloor } from './horde';

export interface DungeonState {
  floor: number;
  highestFloor: number;
  /** Enemies defeated on the current floor. */
  killsOnFloor: number;
}

export function createDungeonState(): DungeonState {
  return { floor: 1, highestFloor: 1, killsOnFloor: 0 };
}

export function getRegionForFloor(floor: number): RegionDefinition {
  let region = REGIONS[0];
  for (const r of REGIONS) {
    if (floor >= r.startFloor) region = r;
  }
  if (!region) throw new Error('No regions configured');
  return region;
}

export function pickEnemyId(floor: number, rng: Rng): string {
  const pool = getRegionForFloor(floor).enemyPool;
  const total = pool.reduce((sum, e) => sum + e.weight, 0);
  let roll = rng.next() * total;
  for (const entry of pool) {
    roll -= entry.weight;
    if (roll < 0) return entry.enemyId;
  }
  const last = pool[pool.length - 1];
  if (!last) throw new Error('Empty enemy pool');
  return last.enemyId;
}

/** V1.10: kills needed to clear a floor = enemies in its wave plan (horde). */
export function enemiesRequired(floor: number): number {
  return planFloor(floor).total;
}

/** Registers a kill. Returns true when the floor was cleared and the hero advanced. */
export function registerKill(state: DungeonState): boolean {
  state.killsOnFloor++;
  if (state.killsOnFloor < enemiesRequired(state.floor)) return false;
  state.floor++;
  state.killsOnFloor = 0;
  state.highestFloor = Math.max(state.highestFloor, state.floor);
  return true;
}

/** On death the hero returns to the start of the last floor reached. */
export function resetFloorProgress(state: DungeonState): void {
  state.killsOnFloor = 0;
}
