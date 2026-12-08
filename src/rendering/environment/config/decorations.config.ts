import type { DecorationDef } from '../EnvironmentTypes';

/** World segment length for procedural decoration (art px). */
export const DECORATION_SEGMENT_LENGTH = 1024;

/**
 * Independent decorations (plants, ferns, vines...). Each requires its own
 * transparent sprite; none has been delivered yet, so all are skipped by the
 * renderer while keeping deterministic placement ready.
 */
export const AMAZONIA_DECORATIONS: readonly DecorationDef[] = [
  { id: 'flores_tropicais', category: 'plant', assetId: 'amazonia.decoration.flores_tropicais', depth: 'midground', factor: 1, width: 24, weight: 3, phases: ['amazonia_viva', 'mata_profunda'], maxPerSegment: 2, minSpacing: 160 },
  { id: 'samambaias', category: 'plant', assetId: 'amazonia.decoration.samambaias', depth: 'midground', factor: 1, width: 32, weight: 3, phases: ['amazonia_viva', 'mata_profunda', 'mata_esquecida'], maxPerSegment: 2, minSpacing: 180 },
  { id: 'cipos', category: 'vine', assetId: 'amazonia.decoration.cipos', depth: 'foreground', factor: 1.2, width: 20, weight: 2, phases: ['mata_profunda', 'mata_esquecida'], maxPerSegment: 1, minSpacing: 400 },
  { id: 'pedras_musgo', category: 'rock', assetId: 'amazonia.decoration.pedras_musgo', depth: 'midground', factor: 1, width: 28, weight: 2, phases: ['mata_esquecida', 'fronteira_perdida'], maxPerSegment: 2, minSpacing: 220 },
  { id: 'vegetacao_corrompida', category: 'plant', assetId: 'amazonia.decoration.vegetacao_corrompida', depth: 'midground', factor: 1, width: 26, weight: 1, phases: ['mata_esquecida', 'fronteira_perdida'], maxPerSegment: 1, minSpacing: 300 },
  { id: 'estacas_quebradas', category: 'fence', assetId: 'amazonia.decoration.estacas_quebradas', depth: 'midground', factor: 1, width: 30, weight: 1, phases: ['fronteira_perdida'], maxPerSegment: 1, minSpacing: 360 },
];
