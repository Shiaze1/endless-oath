import { clamp } from './envMath';

/**
 * Journey position in art px. It is derived from dungeon progress, so the
 * same floor/kill state always maps to the same place (no save needed) and
 * returning to earlier floors restores the scenery.
 */
export const WORLD_CONFIG = {
  /** Distance walked between two encounters (terrain art px). */
  encounterSpacing: 120,
  /** Seconds of walking between encounters (victory + spawn delays). */
  walkSeconds: 1.4,
  /** Above this lag (in spacings) the camera catches up faster. */
  catchUpThreshold: 2,
} as const;

export function worldXForProgress(floor: number, kills: number, enemiesPerFloor: number): number {
  const encounters = (Math.max(1, floor) - 1) * enemiesPerFloor + Math.max(0, kills);
  return encounters * WORLD_CONFIG.encounterSpacing;
}

export function floorAtWorldX(worldX: number, enemiesPerFloor: number): number {
  return Math.floor(Math.max(0, worldX) / (WORLD_CONFIG.encounterSpacing * enemiesPerFloor)) + 1;
}

export class WorldCamera {
  x = 0;
  private target = 0;

  get walkSpeed(): number {
    return WORLD_CONFIG.encounterSpacing / WORLD_CONFIG.walkSeconds;
  }

  setTarget(worldX: number): void {
    this.target = Math.max(0, worldX);
  }

  getTarget(): number {
    return this.target;
  }

  snap(): void {
    this.x = this.target;
  }

  /** True while the camera still has ground to cover. */
  isMoving(): boolean {
    return this.target - this.x > 0.01;
  }

  /** Ground still to cover, in encounter spacings (0 when standing). */
  remainingSpacings(): number {
    return Math.max(0, this.target - this.x) / WORLD_CONFIG.encounterSpacing;
  }

  /** Moves forward only (backward jumps happen through `snap`, e.g. on revive). */
  update(dt: number): void {
    const gap = this.target - this.x;
    if (gap <= 0) return;
    const lag = gap / WORLD_CONFIG.encounterSpacing;
    const speed = this.walkSpeed * (lag > WORLD_CONFIG.catchUpThreshold ? lag : 1);
    this.x = Math.min(this.target, this.x + speed * clamp(dt, 0, 1));
  }
}
