/**
 * Shared types of the environment system (parallax, landmarks, ambient life,
 * weather, phases). Everything here is pure data: no DOM, no combat state.
 *
 * Coordinate conventions (all in "art pixels", the native pixel unit of the
 * biome textures, 360 px tall):
 * - worldX: distance travelled along the journey (terrain layer moves 1:1).
 * - layer space: u = worldX × factor for a layer with parallax `factor`.
 * - screen art x = u − cameraX × factor.
 */
export type DepthGroup = 'background' | 'midground' | 'foreground' | 'screen';
export type TimeOfDay = 'dawn' | 'day' | 'sunset' | 'night';
export type WeatherId = 'clear' | 'rain' | 'mist';
export type QualityLevel = 'off' | 'low' | 'medium' | 'high';
export type LayerRole = 'horizon' | 'deep' | 'midground' | 'terrain' | 'foreground';

export interface ParallaxLayerDef {
  id: string;
  /** File name inside the biome's parallax folder. */
  file: string;
  role: LayerRole;
  factor: number;
  /** 'loop' repeats the full texture; 'segments' draws only landmark/natural segments. */
  mode: 'loop' | 'segments';
}

/** Source x range of a texture; `end` < `start` means it wraps around the texture width. */
export interface TextureSpan {
  start: number;
  end: number;
}

/** A virtual crop of a layer texture, drawn with drawImage source rectangles (never exported). */
export interface TextureSegmentDef {
  id: string;
  layerId: string;
  kind: 'special' | 'natural';
  span: TextureSpan;
  /** Texture to crop when it is not the layer's own PNG (e.g. an independent nature layer). */
  assetId?: string;
  /** Both edges verified as fully transparent columns (no object is cut). */
  cleanEdges: { left: boolean; right: boolean };
  note: string;
}

export interface ArtisticIndices {
  nature: number;
  mystery: number;
  corruption: number;
}

/** Visual intensities interpolated between phases (0..1 unless noted). */
export interface PhaseVisuals extends ArtisticIndices {
  fauna: number;
  particles: number;
  mist: number;
  sunRays: number;
  /** Probability that a tranquility window is calm. */
  tranquility: number;
}

export interface EnvironmentPhaseDef {
  id: string;
  name: string;
  minFloor: number;
  maxFloor: number;
  visuals: PhaseVisuals;
  weatherWeights: Record<WeatherId, number>;
  /** Landmark/decoration tags preferred in this phase. */
  priorityTags: readonly string[];
}

export interface WaterSurfaceDef {
  layerId: string;
  /** Texture x range and the surface row (art px) measured from the PNG. */
  x0: number;
  x1: number;
  y: number;
  depth: number;
}

export interface WaterfallDef {
  layerId: string;
  x0: number;
  x1: number;
  top: number;
  foot: number;
}

export interface LandmarkPlacement {
  /** Unique landmarks: fixed world position. */
  fixedWorldX?: number;
  /** Repeatable landmarks: world slot length used for deterministic placement. */
  slotLength?: number;
  probability?: number;
  minDistance?: number;
  maxAppearances?: number;
  /** Repeatable landmarks never start before this world X (keeps the journey start free). */
  minWorldX?: number;
}

export interface LandmarkDef {
  id: string;
  biome: string;
  category: string;
  tags: readonly string[];
  enabled: boolean;
  unique: boolean;
  layerId: string;
  /** Parallax factor (normally the factor of `layerId`). */
  factor: number;
  source: { kind: 'texture-segment'; segmentId: string } | { kind: 'sprite'; assetId: string };
  /** Width in art px (texture segments derive it from the span). */
  width?: number;
  placement: LandmarkPlacement;
  minFloor: number;
  maxFloor?: number;
  conditions?: { weather?: readonly WeatherId[]; timeOfDay?: readonly TimeOfDay[] };
}

export interface LandmarkInstance {
  def: LandmarkDef;
  /** Stable key: landmark id + slot index. */
  key: string;
  worldX: number;
  /** Position in the landmark's layer space (u = worldX × factor). */
  u: number;
  width: number;
}

export interface DecorationDef {
  id: string;
  category: string;
  assetId: string;
  depth: DepthGroup;
  factor: number;
  width: number;
  weight: number;
  phases: readonly string[];
  /** Max per world segment. */
  maxPerSegment: number;
  /** Minimum distance (art px, world) to another decoration of the same category. */
  minSpacing: number;
}

export interface DecorationInstance {
  def: DecorationDef;
  key: string;
  worldX: number;
  segmentIndex: number;
}

export type AmbientKind =
  | 'leaf'
  | 'pollen'
  | 'rain'
  | 'splash'
  | 'firefly'
  | 'mote'
  | 'sparkle'
  | 'spray'
  | 'droplet'
  | 'bird'
  | 'butterfly'
  | 'dragonfly'
  | 'sprite';

export interface AmbientEventDef {
  id: string;
  label: string;
  kind: AmbientKind;
  /** Asset required to run; events whose asset is missing stay disabled. */
  assetId?: string;
  enabled: boolean;
  /** Interval range in seconds between attempts. */
  interval: [number, number];
  probability: number;
  duration: [number, number];
  maxSimultaneous: number;
  count: [number, number];
  depth: DepthGroup;
  speed: [number, number];
  trajectory: 'glide' | 'flutter' | 'dart' | 'walk' | 'hover';
  timeOfDay?: readonly TimeOfDay[];
  weather?: readonly WeatherId[];
  minGap: number;
  minFloor: number;
  maxFloor?: number;
  sessionLimit?: number;
  priority: number;
  /** Which phase visual scales its frequency. */
  scaleBy: 'fauna' | 'particles';
}

/** Weather/time look, interpolated over time. Colors are rgba() strings. */
export interface LightingState {
  /** Tint applied to the environment (behind actors). */
  envTint: [number, number, number, number];
  /** Light tint applied to the whole frame (after foreground); keep subtle. */
  frameTint: [number, number, number, number];
  /** 0..1 sun ray strength. */
  sunRays: number;
  /** 0..1 warm glow strength (sunset). */
  glow: number;
  /** Water highlight color strength. */
  waterShine: number;
}

/** Snapshot produced by the EnvironmentDirector each frame. */
export interface EnvironmentFrame {
  biomeId: string;
  phaseId: string;
  /** Continuous floor progress (floor + kills / required). */
  floorProgress: number;
  visuals: PhaseVisuals;
  timeOfDay: TimeOfDay;
  hour: number;
  weather: WeatherId;
  /** Per-weather blend weights (sum 1). */
  weatherMix: Record<WeatherId, number>;
  lighting: LightingState;
  calm: boolean;
  quality: QualityLevel;
  /** 0..1 mist/humidity strength (phase + weather + dawn). */
  mist: number;
  /** 0..1 how dark it is (0 day, 1 deep night), for gradual night life. */
  nightness: number;
  /** Final multipliers after phase × weather × calm × quality. */
  faunaRate: number;
  particleRate: number;
}
