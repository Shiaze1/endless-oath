import type { WeatherId } from './EnvironmentTypes';
import { WEATHER_CONFIG } from './config/weather.config';
import { clamp, hashUnit, stringId } from './envMath';

export const WEATHER_IDS: readonly WeatherId[] = ['clear', 'rain', 'mist'];

/** Deterministic weather of a time window for a journey seed. */
export function weatherForWindow(seed: number, windowIndex: number, weights: Record<WeatherId, number>): WeatherId {
  const total = WEATHER_IDS.reduce((s, w) => s + Math.max(0, weights[w]), 0);
  if (total <= 0) return 'clear';
  let roll = hashUnit(seed, windowIndex, stringId('weather')) * total;
  for (const w of WEATHER_IDS) {
    roll -= Math.max(0, weights[w]);
    if (roll < 0) return w;
  }
  return 'clear';
}

/**
 * Keeps the current weather and blends towards the window's weather. A change
 * waits for a calm moment (not fighting) up to `maxDeferSeconds`, then blends
 * over `blendSeconds` — never an abrupt switch.
 */
export class WeatherSystem {
  private from: WeatherId = 'clear';
  private to: WeatherId = 'clear';
  private t = 1;
  private pendingSince: number | null = null;
  private initialized = false;
  private override: WeatherId | null = null;

  constructor(private readonly seed: number) {}

  setOverride(weather: WeatherId | null): void {
    this.override = weather;
  }

  update(gameTime: number, dt: number, weights: Record<WeatherId, number>, fighting: boolean): Record<WeatherId, number> {
    const windowIndex = Math.floor(gameTime / WEATHER_CONFIG.windowSeconds);
    const wanted = this.override ?? weatherForWindow(this.seed, windowIndex, weights);
    if (!this.initialized) {
      this.from = this.to = wanted;
      this.t = 1;
      this.initialized = true;
    }
    if (wanted !== this.to && this.t >= 1) {
      if (this.pendingSince === null) this.pendingSince = gameTime;
      const waited = gameTime - this.pendingSince;
      if (!fighting || waited >= WEATHER_CONFIG.maxDeferSeconds || this.override) {
        this.from = this.to;
        this.to = wanted;
        this.t = 0;
        this.pendingSince = null;
      }
    }
    if (this.t < 1) this.t = clamp(this.t + dt / WEATHER_CONFIG.blendSeconds, 0, 1);
    const mix: Record<WeatherId, number> = { clear: 0, rain: 0, mist: 0 };
    mix[this.from] += 1 - this.t;
    mix[this.to] += this.t;
    return mix;
  }

  /** Dominant weather of the current mix. */
  dominant(mix: Record<WeatherId, number>): WeatherId {
    let best: WeatherId = 'clear';
    for (const w of WEATHER_IDS) if (mix[w] > mix[best]) best = w;
    return best;
  }
}
