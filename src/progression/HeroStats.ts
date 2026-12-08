import { addStats, scaleModifiers, type Stats } from '../characters/Stats';
import type { ClassDefinition } from '../classes/ClassTypes';

/**
 * Final hero attributes. Currently class base + level growth; equipment and
 * attribute points (Phases 2–3) will be added as extra modifiers here.
 */
export function computeHeroStats(classDef: ClassDefinition, level: number): Stats {
  const levelsAboveOne = Math.max(0, Math.floor(level) - 1);
  return addStats(classDef.baseStats, scaleModifiers(classDef.growthPerLevel, levelsAboveOne));
}
