import type { EnvironmentPhaseDef, PhaseVisuals } from './EnvironmentTypes';
import { clamp, lerp, smoothstep } from './envMath';

/** Phase that owns an integer floor (floors past the last phase keep the last one). */
export function phaseIndexForFloor(phases: readonly EnvironmentPhaseDef[], floor: number): number {
  for (let i = 0; i < phases.length; i++) {
    const p = phases[i];
    if (p && floor <= p.maxFloor) return i;
  }
  return Math.max(0, phases.length - 1);
}

const VISUAL_KEYS: readonly (keyof PhaseVisuals)[] = [
  'nature', 'mystery', 'corruption', 'fauna', 'particles', 'mist', 'sunRays', 'tranquility',
];

export function mixVisuals(a: PhaseVisuals, b: PhaseVisuals, t: number): PhaseVisuals {
  const out = { ...a };
  for (const k of VISUAL_KEYS) out[k] = lerp(a[k], b[k], t);
  return out;
}

export interface PhaseBlend {
  phase: EnvironmentPhaseDef;
  /** Phase being blended into (null when not near a boundary). */
  next: EnvironmentPhaseDef | null;
  t: number;
  visuals: PhaseVisuals;
}

/**
 * Visuals for a continuous floor progress (e.g. 10.6 = floor 10, 60% done).
 * The phase identity follows the integer floor (10 → phase 1, 11 → phase 2),
 * while visuals start blending `blendFloors` before the boundary so the
 * atmosphere is already close to the next phase when it begins.
 */
export function blendForProgress(phases: readonly EnvironmentPhaseDef[], floorProgress: number, blendFloors: number): PhaseBlend {
  const floor = Math.max(1, Math.floor(floorProgress));
  const index = phaseIndexForFloor(phases, floor);
  const phase = phases[index];
  if (!phase) throw new Error('No environment phases');
  const next = phases[index + 1] ?? null;
  if (!next || blendFloors <= 0) return { phase, next: null, t: 0, visuals: { ...phase.visuals } };
  const boundary = phase.maxFloor + 1;
  const t = smoothstep((floorProgress - (boundary - blendFloors)) / blendFloors);
  return { phase, next: t > 0 ? next : null, t, visuals: mixVisuals(phase.visuals, next.visuals, t) };
}

/** Exponential smoothing of visuals over time, so any jump eases in. */
export class VisualSmoother {
  private current: PhaseVisuals | null = null;

  constructor(private readonly timeConstant: number) {}

  update(target: PhaseVisuals, dt: number): PhaseVisuals {
    if (!this.current) {
      this.current = { ...target };
      return this.current;
    }
    const k = this.timeConstant <= 0 ? 1 : 1 - Math.exp(-clamp(dt, 0, 10) / this.timeConstant);
    for (const key of VISUAL_KEYS) this.current[key] = lerp(this.current[key], target[key], k);
    return this.current;
  }

  reset(): void {
    this.current = null;
  }
}
