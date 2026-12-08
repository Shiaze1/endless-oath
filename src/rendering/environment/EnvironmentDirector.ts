import type { EnvironmentFrame, QualityLevel, WeatherId } from './EnvironmentTypes';
import { blendForProgress, VisualSmoother } from './EnvironmentTransition';
import { biomeForFloor, type BiomeDef } from './config/biomes';
import { PHASE_BLEND_FLOORS } from './config/amazonia.config';
import { QUALITY_PROFILES, type QualityProfile } from './config/quality.config';
import { timeOfDayAt, WEATHER_CONFIG, WEATHERS } from './config/weather.config';
import { computeLighting, hourAt, keyframeAt } from './Lighting';
import { WeatherSystem, WEATHER_IDS } from './WeatherSystem';
import { clamp, hashUnit, smoothstep, stringId } from './envMath';

/** 0 during the day, 1 at night, with gradual dusk/dawn ramps. */
export function nightnessAt(hour: number): number {
  if (hour >= 17.5 && hour < 20.5) return smoothstep((hour - 17.5) / 3);
  if (hour >= 4.5 && hour < 7) return 1 - smoothstep((hour - 4.5) / 2.5);
  return hour >= 20.5 || hour < 4.5 ? 1 : 0;
}

export interface DirectorInput {
  floor: number;
  killsOnFloor: number;
  enemiesPerFloor: number;
  /** Game time in seconds (deterministic, follows the simulation speed). */
  gameTime: number;
  dt: number;
  fighting: boolean;
}

export interface DirectorOverrides {
  weather?: WeatherId | null;
  hour?: number | null;
  floorProgress?: number | null;
}

/**
 * Central environment coordinator: biome, phase (with gradual transitions),
 * weather, virtual time, tranquility and quality. It never touches combat,
 * rewards or progression — it only reads progress and outputs a frame.
 */
export class EnvironmentDirector {
  private readonly smoother = new VisualSmoother(3);
  private readonly weather: WeatherSystem;
  private profile: QualityProfile;
  private overrides: DirectorOverrides = {};
  private frame: EnvironmentFrame | null = null;

  constructor(
    private readonly seed: number,
    quality: QualityLevel,
  ) {
    this.weather = new WeatherSystem(seed);
    this.profile = QUALITY_PROFILES[quality];
  }

  get quality(): QualityProfile {
    return this.profile;
  }

  setQuality(level: QualityLevel): void {
    this.profile = QUALITY_PROFILES[level];
  }

  setOverrides(overrides: DirectorOverrides): void {
    this.overrides = { ...this.overrides, ...overrides };
    this.weather.setOverride(this.overrides.weather ?? null);
    if (overrides.floorProgress !== undefined) this.smoother.reset();
  }

  biomeFor(floor: number): BiomeDef {
    return biomeForFloor(floor);
  }

  current(): EnvironmentFrame | null {
    return this.frame;
  }

  update(input: DirectorInput): EnvironmentFrame {
    const progress = this.overrides.floorProgress ?? input.floor + input.killsOnFloor / Math.max(1, input.enemiesPerFloor);
    const biome = biomeForFloor(Math.floor(progress));
    const blend = blendForProgress(biome.phases, progress, PHASE_BLEND_FLOORS);
    const visuals = this.smoother.update(blend.visuals, input.dt);

    const weights = { ...blend.phase.weatherWeights };
    const weatherMix = this.weather.update(input.gameTime, input.dt, weights, input.fighting);
    const weather = this.weather.dominant(weatherMix);
    const hour = this.overrides.hour ?? hourAt(input.gameTime);

    const calmWindow = Math.floor(input.gameTime / WEATHER_CONFIG.calmWindowSeconds);
    const calm = hashUnit(this.seed, calmWindow, stringId('calm')) < visuals.tranquility;

    let faunaWeather = 0;
    let particleWeather = 0;
    for (const w of WEATHER_IDS) {
      faunaWeather += WEATHERS[w].fauna * weatherMix[w];
      particleWeather += WEATHERS[w].particles * weatherMix[w];
    }
    const calmFactor = calm ? 0.45 : 1;
    const p = this.profile;
    const lighting = computeLighting(hour, weatherMix, p.lighting ? visuals.corruption : 0, visuals.sunRays);
    if (!p.lighting) {
      lighting.envTint = [0, 0, 0, 0];
      lighting.frameTint = [0, 0, 0, 0];
      lighting.sunRays = 0;
      lighting.glow = 0;
    }

    this.frame = {
      biomeId: biome.id,
      phaseId: blend.phase.id,
      floorProgress: progress,
      visuals,
      timeOfDay: timeOfDayAt(hour),
      hour,
      weather,
      weatherMix,
      lighting,
      calm,
      quality: p.level,
      mist: p.ambient ? clamp(visuals.mist * 0.45 + weatherMix.mist * 0.8 + weatherMix.rain * 0.35 + keyframeAt(hour).mistBonus * 0.5, 0, 1) : 0,
      nightness: nightnessAt(hour),
      faunaRate: visuals.fauna * faunaWeather * calmFactor * p.faunaScale,
      particleRate: visuals.particles * particleWeather * calmFactor * p.particleScale,
    };
    return this.frame;
  }
}
