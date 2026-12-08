import type {
  DecorationDef,
  EnvironmentPhaseDef,
  LandmarkDef,
  ParallaxLayerDef,
  TextureSegmentDef,
  WaterfallDef,
  WaterSurfaceDef,
} from '../EnvironmentTypes';
import {
  AMAZONIA_LAYERS,
  AMAZONIA_NATURAL_SEGMENTS,
  AMAZONIA_PHASES,
  AMAZONIA_SEGMENTS,
  AMAZONIA_TEXTURE,
  AMAZONIA_WATER,
  AMAZONIA_WATERFALLS,
} from './amazonia.config';
import { AMAZONIA_DECORATIONS } from './decorations.config';
import { AMAZONIA_LANDMARKS } from './landmarks.config';

/** Everything the environment systems need for one biome. New biomes add an entry. */
export interface BiomeDef {
  id: string;
  name: string;
  minFloor: number;
  maxFloor: number;
  assetFolder: string;
  texture: { width: number; height: number; groundY: number };
  layers: readonly ParallaxLayerDef[];
  segments: readonly TextureSegmentDef[];
  naturalSegments: readonly TextureSegmentDef[];
  phases: readonly EnvironmentPhaseDef[];
  landmarks: readonly LandmarkDef[];
  decorations: readonly DecorationDef[];
  water: readonly WaterSurfaceDef[];
  waterfalls: readonly WaterfallDef[];
}

export const BIOMES: readonly BiomeDef[] = [
  {
    id: 'amazonia',
    name: 'Floresta Amazônica',
    minFloor: 1,
    maxFloor: 50,
    assetFolder: 'assets/environments/amazonia/parallax',
    texture: AMAZONIA_TEXTURE,
    layers: AMAZONIA_LAYERS,
    segments: [...AMAZONIA_SEGMENTS, ...AMAZONIA_NATURAL_SEGMENTS],
    naturalSegments: AMAZONIA_NATURAL_SEGMENTS,
    phases: AMAZONIA_PHASES,
    landmarks: AMAZONIA_LANDMARKS,
    decorations: AMAZONIA_DECORATIONS,
    water: AMAZONIA_WATER,
    waterfalls: AMAZONIA_WATERFALLS,
  },
];

/**
 * Biome for a floor. Floors beyond the last implemented biome keep the last
 * one (the next map, Cidade Abandonada at floor 51, is not implemented yet).
 */
export function biomeForFloor(floor: number): BiomeDef {
  let found = BIOMES[0];
  for (const b of BIOMES) if (floor >= b.minFloor) found = b;
  if (!found) throw new Error('No biomes configured');
  return found;
}
