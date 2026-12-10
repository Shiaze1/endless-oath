/**
 * Character boards ("pranchas") — technical sprite sheets for heroes and
 * enemies. A board is pure presentation: frames never decide damage, hitboxes
 * or simulation time; the renderer only picks a frame from combat events that
 * the engine has already resolved.
 *
 * Unit: art px (1 logical px = 4 art px, the same unit as the environment).
 * The reference standing body is 144 art px tall (40% of the 360 px scene).
 */
export const CHARACTER_ANIMATIONS = [
  'idle',
  'walk',
  'run',
  'attack',
  'shoot',
  'cast',
  'skill',
  'block',
  'dodge',
  'hurt',
  'death',
] as const;

export type CharacterAnimation = (typeof CHARACTER_ANIMATIONS)[number];

/** A board must have at least these to be activated. */
export const REQUIRED_ANIMATIONS: readonly CharacterAnimation[] = ['idle', 'attack', 'hurt', 'death'];

/**
 * When an animation is missing on a board, the renderer falls back along this
 * chain (e.g. run → walk → idle), so partial boards still work.
 */
export const ANIMATION_FALLBACK: Readonly<Record<CharacterAnimation, CharacterAnimation | null>> = {
  idle: null,
  walk: 'idle',
  run: 'walk',
  attack: 'idle',
  shoot: 'attack',
  cast: 'attack',
  skill: 'attack',
  block: 'idle',
  dodge: 'idle',
  hurt: 'idle',
  death: 'hurt',
};

/** Visual cue on a frame (sound/particles later). Never a gameplay trigger. */
export interface SheetCue {
  frame: number;
  cue: 'impact' | 'release' | 'footstep' | 'cast';
}

export interface SheetAnimation {
  /** Row of the board (0-based). */
  row: number;
  /** Frames used in that row, from column 0. */
  frames: number;
  fps: number;
  loop: boolean;
  cues?: readonly SheetCue[];
}

/** Procedural effects that leave a character (drawn by the renderer, not on the board). */
export type ProjectileKind = 'arrow' | 'shadow-arrow' | 'slash-wave' | 'oath-wave' | 'arcane-bolt';

/**
 * A shot or wave that leaves the character on a given frame and travels to
 * the target; the hit (number, flash, hurt pose) is shown when it arrives.
 * Presentation only: damage was already resolved by the engine.
 */
export interface SheetEffect {
  kind: ProjectileKind;
  /** Frame of the animation where it leaves the weapon. */
  releaseFrame: number;
  /** Where it leaves, in art px from the pivot (art facing right). */
  origin: { x: number; y: number };
  /** Travel speed in logical px per second of game time. */
  speed: number;
}

/**
 * planned   — no art yet (procedural sprite stays).
 * concept   — concept art exists (not a technical board); never loaded.
 * candidate — board delivered; loaded only with `?sheets=candidate` for review.
 * approved  — board active in the game.
 */
export type SheetStatus = 'planned' | 'concept' | 'candidate' | 'approved';

export interface CharacterSheetDef {
  id: string;
  label: string;
  /** Short name for URLs (`?hero=<alias>`), e.g. `nyra`. */
  alias?: string;
  kind: 'hero' | 'enemy';
  /** Class id (heroes) or enemy sprite id (enemies) this board dresses. */
  target: string;
  status: SheetStatus;
  /** Path under the site root, e.g. `assets/characters/heroes/warrior.png`. */
  file: string | null;
  /** SHA-256 of the delivered PNG (checked by the test suite). */
  sha256: string | null;
  frameWidth: number;
  frameHeight: number;
  columns: number;
  rows: number;
  /** Feet point inside every frame (art px); it sits on the ground line. */
  pivot: { x: number; y: number };
  /** Height of the standing body in art px (heroes: 126–144). */
  bodyHeight: number;
  /** Direction the art faces. Heroes face right; enemies are mirrored as needed. */
  facing: 'right' | 'left';
  animations: Partial<Record<CharacterAnimation, SheetAnimation>>;
  /** Projectiles/waves per action (`attack` on normal hits, `skill` on critical hits). */
  effects?: Partial<Record<'attack' | 'skill', SheetEffect>>;
  /** Reference material (concepts) kept outside the build. */
  references?: readonly string[];
  notes?: string;
}
