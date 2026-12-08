import type { HeroState } from '../core/GameState';
import { getClass } from '../classes/classData';
import type { Appearance } from './Appearance';

/**
 * Resolves the hero's current look. Today it is the class starter gear;
 * in Phase 3 each equipped item will override its visual slot here.
 */
export function heroAppearance(hero: HeroState): Appearance {
  return getClass(hero.classId).appearance;
}
