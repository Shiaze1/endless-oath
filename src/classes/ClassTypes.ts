import type { Appearance } from '../characters/Appearance';
import type { StatModifiers, Stats } from '../characters/Stats';

export type ClassId = 'warrior';

export interface ClassDefinition {
  id: ClassId;
  name: string;
  description: string;
  /** Short specialty label shown in menus. */
  specialty: string;
  /** Planned skill names (implemented in Phase 4). */
  plannedSkills: readonly string[];
  /** Attributes at level 1. */
  baseStats: Stats;
  /** Automatic gains applied on each level up (provisional, Phase 1). */
  growthPerLevel: StatModifiers;
  /** Default look (starter gear). Equipment will override layers in Phase 3. */
  appearance: Appearance;
}

/** Display-only data for classes that are not playable yet (Phase 4). */
export interface ClassPreview {
  id: string;
  name: string;
  specialty: string;
  plannedSkills: readonly string[];
  unlockHint: string;
  appearance: Appearance;
}
