import type { AmbientEventDef, AmbientKind, DepthGroup, TimeOfDay, WeatherId } from '../EnvironmentTypes';

/**
 * Ambient life events (scheduled, occasional). Events with `assetId` stay
 * disabled until the sprite exists in the asset library — never replaced by
 * emojis or generic images. Procedural ones are tiny original pixel figures
 * drawn by canvas at the map's pixel density.
 */
export const AMBIENT_EVENTS: readonly AmbientEventDef[] = [
  { id: 'leaves_gust', label: 'Folhas caindo', kind: 'leaf', enabled: true, interval: [4, 12], probability: 1, duration: [5, 9], maxSimultaneous: 3, count: [2, 5], depth: 'foreground', speed: [8, 18], trajectory: 'flutter', minGap: 3, minFloor: 1, priority: 2, scaleBy: 'particles' },
  { id: 'butterflies', label: 'Borboletas azuis', kind: 'butterfly', enabled: true, interval: [15, 35], probability: 0.85, duration: [10, 18], maxSimultaneous: 2, count: [1, 2], depth: 'midground', speed: [10, 18], trajectory: 'flutter', timeOfDay: ['dawn', 'day', 'sunset'], weather: ['clear', 'mist'], minGap: 10, minFloor: 1, priority: 3, scaleBy: 'fauna' },
  { id: 'birds_far', label: 'Pássaros distantes', kind: 'bird', enabled: true, interval: [30, 90], probability: 0.8, duration: [12, 20], maxSimultaneous: 1, count: [3, 6], depth: 'background', speed: [26, 40], trajectory: 'glide', timeOfDay: ['dawn', 'day', 'sunset'], weather: ['clear', 'mist'], minGap: 25, minFloor: 1, priority: 2, scaleBy: 'fauna' },
  { id: 'dragonflies', label: 'Libélulas', kind: 'dragonfly', enabled: true, interval: [30, 90], probability: 0.7, duration: [8, 14], maxSimultaneous: 2, count: [1, 2], depth: 'background', speed: [30, 55], trajectory: 'dart', timeOfDay: ['day', 'sunset'], weather: ['clear'], minGap: 20, minFloor: 1, priority: 2, scaleBy: 'fauna' },
  // Sprite-based fauna: waits for art (see docs/ENVIRONMENT.md — assets needed).
  { id: 'macaws', label: 'Araras', kind: 'sprite', assetId: 'amazonia.ambient.macaw_fly', enabled: true, interval: [60, 180], probability: 0.8, duration: [8, 14], maxSimultaneous: 1, count: [1, 3], depth: 'background', speed: [40, 60], trajectory: 'glide', timeOfDay: ['dawn', 'day', 'sunset'], weather: ['clear'], minGap: 45, minFloor: 1, maxFloor: 40, priority: 4, scaleBy: 'fauna' },
  { id: 'toucans', label: 'Tucanos', kind: 'sprite', assetId: 'amazonia.ambient.toucan_fly', enabled: true, interval: [90, 240], probability: 0.7, duration: [8, 12], maxSimultaneous: 1, count: [1, 1], depth: 'midground', speed: [35, 50], trajectory: 'glide', timeOfDay: ['day'], weather: ['clear'], minGap: 60, minFloor: 1, maxFloor: 30, priority: 4, scaleBy: 'fauna' },
  { id: 'capybaras', label: 'Capivaras', kind: 'sprite', assetId: 'amazonia.ambient.capybara_walk', enabled: true, interval: [180, 480], probability: 0.6, duration: [20, 35], maxSimultaneous: 1, count: [1, 3], depth: 'background', speed: [4, 8], trajectory: 'walk', timeOfDay: ['dawn', 'day', 'sunset'], weather: ['clear', 'mist', 'rain'], minGap: 120, minFloor: 1, maxFloor: 30, priority: 5, scaleBy: 'fauna' },
  { id: 'monkeys', label: 'Pequenos macacos', kind: 'sprite', assetId: 'amazonia.ambient.monkey_swing', enabled: true, interval: [180, 420], probability: 0.6, duration: [10, 18], maxSimultaneous: 1, count: [1, 2], depth: 'midground', speed: [20, 30], trajectory: 'hover', timeOfDay: ['day'], weather: ['clear', 'mist'], minGap: 120, minFloor: 1, maxFloor: 35, priority: 5, scaleBy: 'fauna' },
  { id: 'frogs', label: 'Sapos tropicais', kind: 'sprite', assetId: 'amazonia.ambient.frog_hop', enabled: true, interval: [60, 200], probability: 0.5, duration: [6, 12], maxSimultaneous: 1, count: [1, 1], depth: 'foreground', speed: [6, 12], trajectory: 'hover', weather: ['clear', 'rain', 'mist'], minGap: 40, minFloor: 1, priority: 3, scaleBy: 'fauna' },
  { id: 'fish', label: 'Peixes na superfície', kind: 'sprite', assetId: 'amazonia.ambient.fish_jump', enabled: true, interval: [45, 150], probability: 0.6, duration: [1.5, 2.5], maxSimultaneous: 1, count: [1, 1], depth: 'background', speed: [10, 20], trajectory: 'hover', weather: ['clear', 'mist'], minGap: 30, minFloor: 1, priority: 2, scaleBy: 'fauna' },
];

export interface EmitterDef {
  id: string;
  kind: AmbientKind;
  depth: DepthGroup;
  /** Spawns per second at full intensity. */
  rate: number;
  scaleBy: 'fauna' | 'particles' | 'none';
  timeOfDay?: readonly TimeOfDay[];
  /** Emitter strength follows this weather's blend weight (otherwise 1). */
  weather?: WeatherId;
  /** Strength multiplied by the phase corruption index. */
  corruption?: boolean;
  /** Strength multiplied by the phase mist value. */
  mist?: boolean;
}

/** Continuous emitters; their rate is driven by the EnvironmentDirector. */
export const AMBIENT_EMITTERS: readonly EmitterDef[] = [
  { id: 'pollen', kind: 'pollen', depth: 'midground', rate: 1.2, scaleBy: 'particles', timeOfDay: ['dawn', 'day', 'sunset'] },
  { id: 'water_sparkles', kind: 'sparkle', depth: 'background', rate: 5, scaleBy: 'none' },
  { id: 'waterfall_spray', kind: 'spray', depth: 'background', rate: 9, scaleBy: 'none' },
  { id: 'rain', kind: 'rain', depth: 'screen', rate: 90, scaleBy: 'none', weather: 'rain' },
  { id: 'rain_splash', kind: 'splash', depth: 'foreground', rate: 14, scaleBy: 'none', weather: 'rain' },
  { id: 'humidity', kind: 'droplet', depth: 'midground', rate: 2.5, scaleBy: 'particles', mist: true },
  { id: 'fireflies', kind: 'firefly', depth: 'midground', rate: 0.9, scaleBy: 'fauna', timeOfDay: ['sunset', 'night'] },
  { id: 'corruption_motes', kind: 'mote', depth: 'midground', rate: 2.4, scaleBy: 'particles', corruption: true },
];
