import type {
  EnvironmentPhaseDef,
  ParallaxLayerDef,
  TextureSegmentDef,
  WaterfallDef,
  WaterSurfaceDef,
} from '../EnvironmentTypes';

/**
 * Map 01 — Floresta Amazônica (floors 1–50).
 * Layer files, size, ground line and parallax factors are the approved V1.4
 * values and MUST NOT change (see docs/ENVIRONMENT.md).
 */
export const AMAZONIA_TEXTURE = { width: 2124, height: 360, groundY: 300 } as const;

export const AMAZONIA_LAYERS: readonly ParallaxLayerDef[] = [
  { id: 'horizon', file: '01_horizonte.png', role: 'horizon', factor: 0.05, mode: 'loop' },
  { id: 'deep', file: '02_fundo_profundo.png', role: 'deep', factor: 0.15, mode: 'loop' },
  { id: 'midground', file: '03_cenario_intermediario.png', role: 'midground', factor: 0.35, mode: 'segments' },
  { id: 'terrain', file: '04_terreno.png', role: 'terrain', factor: 1.0, mode: 'loop' },
  { id: 'foreground', file: '05_primeiro_plano.png', role: 'foreground', factor: 1.2, mode: 'loop' },
];

/**
 * Virtual crops of 03_cenario_intermediario.png (measured from the PNG alpha):
 * - Columns 1247–1433 are the ONLY fully transparent columns of the layer.
 * - Columns 0–1246 hold the seam tree, macaws, the big tree, the cabin, pier and canoe
 *   with no transparent column between them (canopy and bushes overlap the cabin).
 * - Columns 1434–2123 continue into column 0 (a tree crosses the texture seam).
 * Therefore no building-free ("natural") segment with clean edges exists in this texture.
 */
export const AMAZONIA_SEGMENTS: readonly TextureSegmentDef[] = [
  {
    id: 'mid_special_start',
    layerId: 'midground',
    kind: 'special',
    span: { start: 0, end: 1247 },
    // The left edge (column 0) is only ever at or beyond the screen's left border,
    // because the journey camera never goes below 0.
    cleanEdges: { left: false, right: true },
    note: 'Journey start: original composition from column 0 up to the transparent gap (cabin, pier, canoe).',
  },
  {
    id: 'mid_special_full',
    layerId: 'midground',
    kind: 'special',
    span: { start: 1434, end: 1247 },
    cleanEdges: { left: true, right: true },
    note: 'Complete original composition between the transparent gap, wrapping the seam: safe anywhere.',
  },
];

/**
 * Natural (building-free) midground segments. The original layer 3 has none;
 * V1.6 delivered an independent candidate layer (03b, trees only, binary alpha,
 * opaque columns 547–1575, base at row 281 like layer 3). It is cropped with
 * source rectangles exactly like the originals and never modified.
 */
export const AMAZONIA_NATURAL_SEGMENTS: readonly TextureSegmentDef[] = [
  {
    id: 'mid_natureza_03b',
    layerId: 'midground',
    kind: 'natural',
    assetId: 'amazonia.parallax.midground_nature',
    span: { start: 540, end: 1584 },
    cleanEdges: { left: true, right: true },
    note: 'V1.6 candidate: three rainforest trees with undergrowth, no buildings.',
  },
];

/** River surfaces measured in 02_fundo_profundo.png (cyan pixels, rows 230–313). */
export const AMAZONIA_WATER: readonly WaterSurfaceDef[] = [
  { layerId: 'deep', x0: 0, x1: 64, y: 295, depth: 6 },
  { layerId: 'deep', x0: 417, x1: 659, y: 282, depth: 10 },
  { layerId: 'deep', x0: 958, x1: 1165, y: 282, depth: 10 },
  { layerId: 'deep', x0: 1263, x1: 1354, y: 283, depth: 8 },
  { layerId: 'deep', x0: 1432, x1: 1692, y: 256, depth: 14 },
  { layerId: 'deep', x0: 1712, x1: 1800, y: 292, depth: 6 },
  { layerId: 'deep', x0: 1992, x1: 2123, y: 295, depth: 6 },
];

/** Waterfalls of 02_fundo_profundo.png (bright streaks, rows 154–295). */
export const AMAZONIA_WATERFALLS: readonly WaterfallDef[] = [
  { layerId: 'deep', x0: 1425, x1: 1465, top: 190, foot: 252 },
  { layerId: 'deep', x0: 1540, x1: 1590, top: 159, foot: 254 },
  { layerId: 'deep', x0: 1640, x1: 1708, top: 154, foot: 254 },
];

export const AMAZONIA_PHASES: readonly EnvironmentPhaseDef[] = [
  {
    id: 'amazonia_viva',
    name: 'Amazônia Viva',
    minFloor: 1,
    maxFloor: 10,
    visuals: { nature: 0.95, mystery: 0.1, corruption: 0.05, fauna: 1, particles: 0.8, mist: 0.15, sunRays: 0.9, tranquility: 0.3 },
    weatherWeights: { clear: 0.75, rain: 0.15, mist: 0.1 },
    priorityTags: ['cabana', 'araras', 'tucanos', 'borboletas', 'flores', 'raios-solares'],
  },
  {
    id: 'mata_profunda',
    name: 'Mata Profunda',
    minFloor: 11,
    maxFloor: 25,
    visuals: { nature: 0.75, mystery: 0.4, corruption: 0.1, fauna: 0.8, particles: 0.9, mist: 0.55, sunRays: 0.6, tranquility: 0.3 },
    weatherWeights: { clear: 0.5, rain: 0.25, mist: 0.25 },
    priorityTags: ['raizes', 'cipos', 'arvores-especiais', 'rochas', 'nevoa'],
  },
  {
    id: 'mata_esquecida',
    name: 'Mata Esquecida',
    minFloor: 26,
    maxFloor: 40,
    visuals: { nature: 0.45, mystery: 0.65, corruption: 0.35, fauna: 0.5, particles: 0.9, mist: 0.6, sunRays: 0.4, tranquility: 0.35 },
    weatherWeights: { clear: 0.45, rain: 0.2, mist: 0.35 },
    priorityTags: ['musgo', 'estatuas', 'ruinas', 'cristais', 'particulas-misteriosas'],
  },
  {
    id: 'fronteira_perdida',
    name: 'Fronteira Perdida',
    minFloor: 41,
    maxFloor: 50,
    visuals: { nature: 0.25, mystery: 0.85, corruption: 0.6, fauna: 0.3, particles: 1, mist: 0.5, sunRays: 0.3, tranquility: 0.35 },
    weatherWeights: { clear: 0.45, rain: 0.25, mist: 0.3 },
    priorityTags: ['cercas', 'placas', 'construcoes', 'canoas-abandonadas', 'caminhos', 'muros'],
  },
];

/** Floors over which visuals blend into the next phase (ending at the boundary). */
export const PHASE_BLEND_FLOORS = 2;
