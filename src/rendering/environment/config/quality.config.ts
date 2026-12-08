import type { QualityLevel } from '../EnvironmentTypes';

export interface QualityProfile {
  level: QualityLevel;
  label: string;
  ambient: boolean;
  lighting: boolean;
  particleScale: number;
  faunaScale: number;
  maxParticles: number;
  maxAgents: number;
  sunRays: boolean;
  mistBands: boolean;
  decorations: boolean;
}

export const QUALITY_PROFILES: Record<QualityLevel, QualityProfile> = {
  off: { level: 'off', label: 'Desativado', ambient: false, lighting: false, particleScale: 0, faunaScale: 0, maxParticles: 0, maxAgents: 0, sunRays: false, mistBands: false, decorations: false },
  low: { level: 'low', label: 'Baixo', ambient: true, lighting: true, particleScale: 0.35, faunaScale: 0.4, maxParticles: 60, maxAgents: 4, sunRays: false, mistBands: true, decorations: true },
  medium: { level: 'medium', label: 'Médio', ambient: true, lighting: true, particleScale: 0.7, faunaScale: 0.75, maxParticles: 160, maxAgents: 8, sunRays: true, mistBands: true, decorations: true },
  high: { level: 'high', label: 'Alto', ambient: true, lighting: true, particleScale: 1, faunaScale: 1, maxParticles: 320, maxAgents: 14, sunRays: true, mistBands: true, decorations: true },
};

export const QUALITY_LEVELS: readonly QualityLevel[] = ['off', 'low', 'medium', 'high'];

export function isQualityLevel(value: unknown): value is QualityLevel {
  return typeof value === 'string' && (QUALITY_LEVELS as readonly string[]).includes(value);
}
