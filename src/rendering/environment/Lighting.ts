import type { LightingState, WeatherId } from './EnvironmentTypes';
import { CORRUPTION_TINT, TIME_CONFIG, TIME_KEYFRAMES, WEATHERS, type TimeKeyframe } from './config/weather.config';
import { lerp, wrap } from './envMath';

type Rgba = [number, number, number, number];

export function hourAt(gameTime: number): number {
  return wrap(TIME_CONFIG.startHour + (gameTime / TIME_CONFIG.dayLengthSeconds) * 24, 24);
}

function mixRgba(a: Rgba, b: Rgba, t: number): Rgba {
  // Blend colors weighted by alpha so a transparent end does not darken the other.
  const alpha = lerp(a[3], b[3], t);
  if (alpha <= 1e-6) return [0, 0, 0, 0];
  const wa = a[3] * (1 - t);
  const wb = b[3] * t;
  const w = wa + wb || 1;
  return [(a[0] * wa + b[0] * wb) / w, (a[1] * wa + b[1] * wb) / w, (a[2] * wa + b[2] * wb) / w, alpha];
}

/** Composites `top` over `base` (both semi-transparent overlays) into one overlay. */
function over(base: Rgba, top: Rgba): Rgba {
  const a = top[3] + base[3] * (1 - top[3]);
  if (a <= 1e-6) return [0, 0, 0, 0];
  const c = (i: number): number => (top[i]! * top[3] + base[i]! * base[3] * (1 - top[3])) / a;
  return [c(0), c(1), c(2), a];
}

export function keyframeAt(hour: number): TimeKeyframe & { mistBonus: number } {
  const frames = TIME_KEYFRAMES;
  for (let i = 0; i < frames.length; i++) {
    const a = frames[i]!;
    const b = frames[(i + 1) % frames.length]!;
    const end = i + 1 < frames.length ? b.hour : b.hour + 24;
    if (hour >= a.hour && hour < end) {
      const t = (hour - a.hour) / (end - a.hour);
      return {
        hour,
        envTint: mixRgba(a.envTint, b.envTint, t),
        frameTint: mixRgba(a.frameTint, b.frameTint, t),
        sunRays: lerp(a.sunRays, b.sunRays, t),
        glow: lerp(a.glow, b.glow, t),
        waterShine: lerp(a.waterShine, b.waterShine, t),
        mistBonus: lerp(a.mistBonus, b.mistBonus, t),
      };
    }
  }
  return frames[0]!;
}

/** Final lighting from time of day, weather blend and corruption. */
export function computeLighting(hour: number, weatherMix: Record<WeatherId, number>, corruption: number, phaseSunRays: number): LightingState {
  const k = keyframeAt(hour);
  let envTint = k.envTint;
  let sunRays = 0;
  let waterShine = 0;
  for (const id of Object.keys(weatherMix) as WeatherId[]) {
    const w = weatherMix[id];
    if (w <= 0) continue;
    const def = WEATHERS[id];
    envTint = over(envTint, [def.envTint[0], def.envTint[1], def.envTint[2], def.envTint[3] * w]);
    sunRays += def.sunRays * w;
    waterShine += def.waterShine * w;
  }
  envTint = over(envTint, [CORRUPTION_TINT[0], CORRUPTION_TINT[1], CORRUPTION_TINT[2], CORRUPTION_TINT[3] * corruption]);
  return {
    envTint,
    frameTint: k.frameTint,
    sunRays: k.sunRays * sunRays * phaseSunRays,
    glow: k.glow * (1 - weatherMix.rain * 0.7),
    waterShine: k.waterShine * waterShine,
  };
}

export function rgbaString(c: readonly [number, number, number, number]): string {
  return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${c[3].toFixed(3)})`;
}
