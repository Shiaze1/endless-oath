/**
 * The seven planned map regions (V1.6 direction). Only the Amazon has art and
 * environment today; floors beyond 50 keep the Amazon scenery and the UI says
 * honestly that the next map is in production. Gameplay regions (enemy pools)
 * stay in dungeonData.ts.
 */
export interface WorldRegion {
  id: string;
  index: number;
  name: string;
  minFloor: number;
  /** Inclusive; null = open ended. */
  maxFloor: number | null;
  status: 'available' | 'planned';
}

export const WORLD_REGIONS: readonly WorldRegion[] = [
  { id: 'amazonia', index: 1, name: 'Floresta Amazônica', minFloor: 1, maxFloor: 50, status: 'available' },
  { id: 'cidade', index: 2, name: 'Cidade Abandonada', minFloor: 51, maxFloor: 120, status: 'planned' },
  { id: 'minas', index: 3, name: 'Minas de Cristal', minFloor: 121, maxFloor: 200, status: 'planned' },
  { id: 'ruinas', index: 4, name: 'Ruínas Ancestrais', minFloor: 201, maxFloor: 300, status: 'planned' },
  { id: 'corrompida', index: 5, name: 'Floresta Corrompida', minFloor: 301, maxFloor: 450, status: 'planned' },
  { id: 'fortaleza', index: 6, name: 'Fortaleza Abissal', minFloor: 451, maxFloor: 600, status: 'planned' },
  { id: 'castelo', index: 7, name: 'Castelo da Lua Carmesim', minFloor: 601, maxFloor: null, status: 'planned' },
];

/** Region whose floor range contains `floor` (planned regions included). */
export function worldRegionForFloor(floor: number): WorldRegion {
  const f = Number.isFinite(floor) ? Math.max(1, Math.floor(floor)) : 1;
  return WORLD_REGIONS.find((r) => f >= r.minFloor && (r.maxFloor === null || f <= r.maxFloor)) ?? WORLD_REGIONS[0]!;
}

/** Region actually shown on screen: the last available one at or before `floor`. */
export function displayedRegionForFloor(floor: number): WorldRegion {
  const target = worldRegionForFloor(floor);
  if (target.status === 'available') return target;
  let shown = WORLD_REGIONS[0]!;
  for (const r of WORLD_REGIONS) if (r.status === 'available' && r.minFloor <= target.minFloor) shown = r;
  return shown;
}
