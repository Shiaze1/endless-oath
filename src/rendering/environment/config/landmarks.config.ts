import type { LandmarkDef } from '../EnvironmentTypes';

/** Candidate layer 03b (V1.6). Set to false to return to the V1.5 four-layer scene. */
export const NATURE_03B_ENABLED = true;

/**
 * Points of interest. Texture-segment landmarks reuse the approved PNGs through
 * virtual crops; sprite landmarks wait for their art (enabled, but skipped while
 * the asset is missing — no placeholders are drawn).
 */
export const AMAZONIA_LANDMARKS: readonly LandmarkDef[] = [
  {
    id: 'cabana_ribeirinha_inicio',
    biome: 'amazonia',
    category: 'building',
    tags: ['cabana', 'pier', 'canoa'],
    enabled: true,
    unique: true,
    layerId: 'midground',
    factor: 0.35,
    source: { kind: 'texture-segment', segmentId: 'mid_special_start' },
    placement: { fixedWorldX: 0 },
    minFloor: 1,
  },
  {
    id: 'cabana_ribeirinha_retorno',
    biome: 'amazonia',
    category: 'building',
    tags: ['cabana', 'pier', 'canoa'],
    // Automatic reappearance is disabled by direction (V1.5 §6); configurable here.
    enabled: false,
    unique: false,
    layerId: 'midground',
    factor: 0.35,
    source: { kind: 'texture-segment', segmentId: 'mid_special_full' },
    placement: { slotLength: 60000, probability: 0.5, minDistance: 40000, maxAppearances: 3 },
    minFloor: 2,
    maxFloor: 10,
  },
  {
    // V1.6: independent nature layer (03b) after the start cabin, same 0.35 plane.
    id: 'natureza_03b',
    biome: 'amazonia',
    category: 'nature',
    tags: ['arvores', 'natureza'],
    enabled: NATURE_03B_ENABLED,
    unique: false,
    layerId: 'midground',
    factor: 0.35,
    source: { kind: 'texture-segment', segmentId: 'mid_natureza_03b' },
    // The start segment spans 1247 layer px = 3563 world px; never overlap it.
    placement: { slotLength: 5200, probability: 0.72, minDistance: 3700, minWorldX: 3800 },
    minFloor: 1,
  },
  ...spriteLandmarks(),
];

function spriteLandmarks(): LandmarkDef[] {
  const base = { biome: 'amazonia', enabled: true, unique: false, layerId: 'midground', factor: 0.35 } as const;
  const list: Array<[string, string, string[], number, number, number, number, number]> = [
    // id, category, tags, minFloor, maxFloor, slotLength, probability, width
    ['arvore_milenar', 'tree', ['arvores-especiais'], 3, 25, 24000, 0.35, 260],
    ['tronco_colossal', 'tree', ['raizes', 'arvores-especiais'], 11, 30, 20000, 0.4, 220],
    ['clareira', 'clearing', ['flores'], 1, 20, 26000, 0.3, 300],
    ['formacao_rochosa', 'rock', ['rochas'], 11, 50, 16000, 0.45, 160],
    ['estatua_coberta', 'statue', ['estatuas', 'musgo'], 26, 50, 22000, 0.4, 120],
    ['santuario_esquecido', 'shrine', ['ruinas'], 26, 50, 30000, 0.35, 200],
    ['cristais_violetas', 'crystal', ['cristais'], 26, 50, 18000, 0.4, 90],
    ['ruinas_antigas', 'ruin', ['ruinas'], 30, 50, 24000, 0.4, 240],
    ['cais_abandonado', 'building', ['construcoes', 'canoas-abandonadas'], 41, 50, 26000, 0.45, 260],
    ['placa_antiga', 'sign', ['placas', 'caminhos'], 38, 50, 12000, 0.5, 40],
    ['cerca_quebrada', 'fence', ['cercas'], 41, 50, 14000, 0.5, 120],
    ['muro_deteriorado', 'wall', ['muros', 'construcoes'], 44, 50, 18000, 0.45, 200],
  ];
  return list.map(([id, category, tags, minFloor, maxFloor, slotLength, probability, width]) => ({
    ...base,
    id,
    category,
    tags,
    source: { kind: 'sprite', assetId: `amazonia.landmark.${id}` },
    width,
    placement: { slotLength, probability, minDistance: slotLength * 0.6 },
    minFloor,
    maxFloor,
  }));
}
