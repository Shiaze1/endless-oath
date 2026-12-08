/**
 * Rarity table (structure prepared for Phase 3). Colors are part of the visual
 * identity: every item frame, tooltip and drop effect uses them.
 * Drop chances are the initial test values from GAME_BALANCE.md.
 */
export type RarityId = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic' | 'ancestral';

export interface RarityDefinition {
  id: RarityId;
  tier: number;
  name: string;
  color: string;
  dropChance: number;
}

export const RARITIES: readonly RarityDefinition[] = [
  { id: 'common', tier: 1, name: 'Comum', color: '#b8b2a7', dropChance: 0.65 },
  { id: 'uncommon', tier: 2, name: 'Incomum', color: '#5bd15b', dropChance: 0.22 },
  { id: 'rare', tier: 3, name: 'Raro', color: '#4f9cf0', dropChance: 0.09 },
  { id: 'epic', tier: 4, name: 'Épico', color: '#b06bf0', dropChance: 0.03 },
  { id: 'legendary', tier: 5, name: 'Lendário', color: '#ff9f1c', dropChance: 0.008 },
  { id: 'mythic', tier: 6, name: 'Mítico', color: '#ff4f6a', dropChance: 0.0018 },
  { id: 'ancestral', tier: 7, name: 'Ancestral', color: '#3fe0d0', dropChance: 0.0002 },
];
