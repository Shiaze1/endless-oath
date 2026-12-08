import type { QualityLevel } from './EnvironmentTypes';
import { isQualityLevel } from './config/quality.config';

export const QUALITY_STORAGE_KEY = 'ed.ambientQuality';

/**
 * Initial ambient quality: `?ambient=` URL parameter, then the stored choice,
 * then a default by device (reduced motion → low, touch devices → medium).
 */
export function initialQuality(): QualityLevel {
  const param = new URLSearchParams(window.location.search).get('ambient');
  if (isQualityLevel(param)) return param;
  try {
    const stored = window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (isQualityLevel(stored)) return stored;
  } catch {
    // Storage unavailable (privacy mode): fall through to the device default.
  }
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'low';
  if (window.matchMedia?.('(pointer: coarse)').matches) return 'medium';
  return 'high';
}

export function storeQuality(level: QualityLevel): void {
  try {
    window.localStorage.setItem(QUALITY_STORAGE_KEY, level);
  } catch {
    // Ignored: the choice simply is not remembered.
  }
}
