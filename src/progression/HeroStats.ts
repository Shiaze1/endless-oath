import { addStats, scaleModifiers, type Stats } from '../characters/Stats';
import type { ClassDefinition } from '../classes/ClassTypes';
import { attributeModifiers, type AttributeState } from './Attributes';

/**
 * Final hero attributes: class base + automatic level growth + invested
 * attribute points (Phase 2). Equipment (Phase 3) joins as another modifier.
 */
export function computeHeroStats(classDef: ClassDefinition, level: number, allocated: AttributeState['allocated'] = {}): Stats {
  const levelsAboveOne = Math.max(0, Math.floor(level) - 1);
  return addStats(classDef.baseStats, scaleModifiers(classDef.growthPerLevel, levelsAboveOne), attributeModifiers(allocated));
}
