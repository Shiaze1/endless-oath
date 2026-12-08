import type { TimeOfDay, WeatherId } from '../EnvironmentTypes';

type Rgba = [number, number, number, number];

export interface TimeKeyframe {
  hour: number;
  envTint: Rgba;
  frameTint: Rgba;
  sunRays: number;
  glow: number;
  waterShine: number;
  mistBonus: number;
}

/**
 * Virtual day: hour → light. `envTint` is applied with multiply blending
 * (white × (1 − a) + color × a), so darkness keeps the art's contrast.
 * Virtual day: hour → light. Interpolated between keyframes (wraps at 24h). */
export const TIME_KEYFRAMES: readonly TimeKeyframe[] = [
  { hour: 0, envTint: [10, 22, 80, 0.58], frameTint: [10, 20, 70, 0.12], sunRays: 0, glow: 0, waterShine: 0.35, mistBonus: 0.2 },
  { hour: 5, envTint: [10, 22, 80, 0.5], frameTint: [10, 20, 70, 0.1], sunRays: 0, glow: 0, waterShine: 0.35, mistBonus: 0.4 },
  { hour: 6.5, envTint: [255, 170, 150, 0.22], frameTint: [255, 210, 190, 0.03], sunRays: 0.45, glow: 0.25, waterShine: 0.7, mistBonus: 0.6 },
  { hour: 8.5, envTint: [0, 0, 0, 0], frameTint: [0, 0, 0, 0], sunRays: 1, glow: 0, waterShine: 1, mistBonus: 0.1 },
  { hour: 16.5, envTint: [0, 0, 0, 0], frameTint: [0, 0, 0, 0], sunRays: 1, glow: 0, waterShine: 1, mistBonus: 0 },
  { hour: 18, envTint: [235, 111, 30, 0.38], frameTint: [235, 120, 40, 0.05], sunRays: 0.45, glow: 1, waterShine: 1, mistBonus: 0 },
  { hour: 19.5, envTint: [70, 30, 100, 0.46], frameTint: [40, 20, 80, 0.08], sunRays: 0, glow: 0.3, waterShine: 0.5, mistBonus: 0.1 },
  { hour: 21, envTint: [10, 22, 80, 0.58], frameTint: [10, 20, 70, 0.12], sunRays: 0, glow: 0, waterShine: 0.35, mistBonus: 0.2 },
];

export function timeOfDayAt(hour: number): TimeOfDay {
  if (hour >= 5 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 17) return 'day';
  if (hour >= 17 && hour < 19.5) return 'sunset';
  return 'night';
}

export interface WeatherDef {
  id: WeatherId;
  name: string;
  envTint: Rgba;
  fauna: number;
  flyingFauna: number;
  particles: number;
  sunRays: number;
  waterShine: number;
  mist: number;
  rain: number;
}

export const WEATHERS: Record<WeatherId, WeatherDef> = {
  clear: { id: 'clear', name: 'Dia limpo', envTint: [0, 0, 0, 0], fauna: 1, flyingFauna: 1, particles: 1, sunRays: 1, waterShine: 1, mist: 0, rain: 0 },
  rain: { id: 'rain', name: 'Chuva tropical', envTint: [30, 60, 95, 0.34], fauna: 0.45, flyingFauna: 0.2, particles: 0.6, sunRays: 0, waterShine: 1.3, mist: 0.45, rain: 1 },
  mist: { id: 'mist', name: 'Névoa', envTint: [179, 211, 209, 0.12], fauna: 0.7, flyingFauna: 0.6, particles: 0.8, sunRays: 0.35, waterShine: 0.7, mist: 1, rain: 0 },
};

/** Corruption tint (scaled by the phase corruption index). */
export const CORRUPTION_TINT: Rgba = [110, 20, 150, 0.42];

export const TIME_CONFIG = {
  /** Game seconds for a full 24h virtual day. */
  dayLengthSeconds: 1440,
  startHour: 9,
} as const;

export const WEATHER_CONFIG = {
  /** Game seconds per weather window (deterministic per journey seed). */
  windowSeconds: 300,
  /** Seconds to blend between weathers. */
  blendSeconds: 10,
  /** A pending change waits for a non-fighting moment, at most this long. */
  maxDeferSeconds: 25,
  /** Tranquility windows (game seconds). */
  calmWindowSeconds: 120,
} as const;
