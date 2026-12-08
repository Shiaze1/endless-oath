/**
 * Visual composition of a character: a body plus one optional layer per
 * visual slot. Equipment (Phase 3) will set these layer ids, so equipped items
 * change the hero's look without new character sprites.
 */
export type VisualSlot = 'armor' | 'helmet' | 'weapon' | 'offhand';

/** Draw order, back to front (the body is always drawn first). */
export const VISUAL_SLOT_ORDER: readonly VisualSlot[] = ['armor', 'helmet', 'weapon', 'offhand'];

export interface Appearance {
  body: string;
  layers: Partial<Record<VisualSlot, string>>;
}
