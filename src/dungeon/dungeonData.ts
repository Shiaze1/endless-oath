export interface RegionDefinition {
  id: string;
  name: string;
  /** First floor (inclusive) of the region. */
  startFloor: number;
  /** Enemy ids with relative spawn weights. */
  enemyPool: ReadonlyArray<{ enemyId: string; weight: number }>;
}

/** Regions ordered by start floor. More regions are added in Phase 5. */
export const REGIONS: readonly RegionDefinition[] = [
  {
    id: 'catacombs',
    name: 'Catacumbas',
    startFloor: 1,
    enemyPool: [{ enemyId: 'green_slime', weight: 1 }],
  },
];
