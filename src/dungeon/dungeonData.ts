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
    id: 'amazonia',
    name: 'Floresta Amazônica',
    startFloor: 1,
    enemyPool: [{ enemyId: 'green_slime', weight: 1 }],
  },
];

/** Future regions shown as locked in the Dungeon menu (Phase 5). */
export const FUTURE_REGION_NAMES: readonly string[] = [
  'Cidade Abandonada',
  'Minas de Cristal',
  'Ruínas Ancestrais',
  'Floresta Corrompida',
  'Fortaleza Abissal',
  'Castelo da Lua Carmesim',
];

/** Proposed boss interval (GAME_DESIGN §6.2); bosses arrive in Phase 5. */
export const BOSS_FLOOR_INTERVAL = 10;
