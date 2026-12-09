import {
  ANIMATION_FALLBACK,
  CHARACTER_ANIMATIONS,
  REQUIRED_ANIMATIONS,
  type CharacterAnimation,
  type CharacterSheetDef,
  type SheetAnimation,
} from './CharacterSheetTypes';

/**
 * Standard board ("prancha padrão"): 192×192 art px frames, 8 columns, one
 * row per animation in CHARACTER_ANIMATIONS order (11 rows) → 1536×2112 PNG.
 * Feet pivot at (96, 184); the standing body is 144 art px tall.
 * The template image lives in docs/templates/.
 */
export const STANDARD_SHEET = {
  frameWidth: 192,
  frameHeight: 192,
  columns: 8,
  rows: CHARACTER_ANIMATIONS.length,
  pivot: { x: 96, y: 184 },
  bodyHeight: 144,
} as const;

/** Reference body height and the range direction allows testing (35–40% of 360). */
export const HERO_BODY_HEIGHT = { reference: 144, min: 126, max: 144 } as const;

export const DEFAULT_FPS: Readonly<Record<CharacterAnimation, number>> = {
  idle: 6,
  walk: 10,
  run: 12,
  attack: 14,
  shoot: 12,
  cast: 10,
  skill: 12,
  block: 8,
  dodge: 12,
  hurt: 10,
  death: 8,
};

const LOOPING: ReadonlySet<CharacterAnimation> = new Set(['idle', 'walk', 'run']);

/**
 * Builds the animation table of a standard board from frame counts, e.g.
 * `standardAnimations({ idle: 6, attack: 6, hurt: 3, death: 7 })`.
 * Rows follow CHARACTER_ANIMATIONS, so empty rows simply stay unused.
 */
export function standardAnimations(
  frames: Partial<Record<CharacterAnimation, number>>,
  overrides: Partial<Record<CharacterAnimation, Partial<SheetAnimation>>> = {},
): Partial<Record<CharacterAnimation, SheetAnimation>> {
  const out: Partial<Record<CharacterAnimation, SheetAnimation>> = {};
  CHARACTER_ANIMATIONS.forEach((anim, row) => {
    const count = frames[anim];
    if (!count) return;
    out[anim] = { row, frames: count, fps: DEFAULT_FPS[anim], loop: LOOPING.has(anim), ...overrides[anim] };
  });
  return out;
}

/** First animation available on the board following the fallback chain. */
export function resolveAnimation(def: Pick<CharacterSheetDef, 'animations'>, wanted: CharacterAnimation): CharacterAnimation | null {
  let a: CharacterAnimation | null = wanted;
  while (a) {
    if (def.animations[a]) return a;
    a = ANIMATION_FALLBACK[a];
  }
  return def.animations.idle ? 'idle' : null;
}

export interface SampledFrame {
  animation: CharacterAnimation;
  row: number;
  column: number;
  /** True once a non-looping animation has shown its last frame for a full frame time. */
  finished: boolean;
}

/** Frame to show `time` seconds after the animation started (non-looping ones hold the last frame). */
export function sampleFrame(def: Pick<CharacterSheetDef, 'animations'>, wanted: CharacterAnimation, time: number): SampledFrame | null {
  const animation = resolveAnimation(def, wanted);
  if (!animation) return null;
  const a = def.animations[animation]!;
  const t = Number.isFinite(time) ? Math.max(0, time) : 0;
  const index = Math.floor(t * a.fps);
  if (a.loop) return { animation, row: a.row, column: index % a.frames, finished: false };
  return { animation, row: a.row, column: Math.min(index, a.frames - 1), finished: index >= a.frames };
}

/** Seconds from the start of an animation until a given frame begins (0 if absent). */
export function frameTime(def: Pick<CharacterSheetDef, 'animations'>, anim: CharacterAnimation, frame: number): number {
  const resolved = resolveAnimation(def, anim);
  const a = resolved ? def.animations[resolved] : undefined;
  return a ? Math.max(0, Math.min(frame, a.frames - 1)) / a.fps : 0;
}

/** Duration in seconds of one pass of an animation (Infinity if absent). */
export function animationDuration(def: Pick<CharacterSheetDef, 'animations'>, anim: CharacterAnimation): number {
  const resolved = resolveAnimation(def, anim);
  const a = resolved ? def.animations[resolved] : undefined;
  return a ? a.frames / a.fps : Infinity;
}

/**
 * Checks a board definition (and, when given, the delivered image size).
 * Returns readable problems; an empty list means the board can be used.
 */
export function validateSheet(def: CharacterSheetDef, image?: { width: number; height: number }): string[] {
  const errors: string[] = [];
  const int = (n: number) => Number.isInteger(n) && n > 0;
  if (!int(def.frameWidth) || !int(def.frameHeight)) errors.push('quadro com tamanho inválido');
  if (!int(def.columns) || !int(def.rows)) errors.push('grade com colunas/linhas inválidas');
  if (def.pivot.x < 0 || def.pivot.x > def.frameWidth || def.pivot.y < 0 || def.pivot.y > def.frameHeight) errors.push('pivô fora do quadro');
  if (def.kind === 'hero' && (def.bodyHeight < HERO_BODY_HEIGHT.min || def.bodyHeight > HERO_BODY_HEIGHT.max)) {
    errors.push(`altura do corpo ${def.bodyHeight} fora de ${HERO_BODY_HEIGHT.min}–${HERO_BODY_HEIGHT.max} px (escala aprovada)`);
  }
  if (def.bodyHeight > def.pivot.y) errors.push('o corpo não cabe acima do pivô');

  const usedRows = new Map<number, CharacterAnimation>();
  for (const anim of CHARACTER_ANIMATIONS) {
    const a = def.animations[anim];
    if (!a) continue;
    if (!Number.isInteger(a.row) || a.row < 0 || a.row >= def.rows) errors.push(`${anim}: linha ${a.row} fora da grade`);
    if (!Number.isInteger(a.frames) || a.frames < 1 || a.frames > def.columns) errors.push(`${anim}: ${a.frames} quadros (máx. ${def.columns})`);
    if (!(a.fps > 0 && a.fps <= 30)) errors.push(`${anim}: fps ${a.fps} fora de 1–30`);
    const other = usedRows.get(a.row);
    if (other) errors.push(`${anim}: linha ${a.row} já usada por ${other}`);
    usedRows.set(a.row, anim);
    for (const c of a.cues ?? []) if (c.frame < 0 || c.frame >= a.frames) errors.push(`${anim}: marcação no quadro ${c.frame} inexistente`);
  }

  for (const [anim, fx] of Object.entries(def.effects ?? {}) as [CharacterAnimation, NonNullable<CharacterSheetDef['effects']>['attack']][]) {
    if (!fx) continue;
    const a = def.animations[anim];
    if (!a) errors.push(`efeito de ${anim} sem a animação ${anim}`);
    else if (!Number.isInteger(fx.releaseFrame) || fx.releaseFrame < 0 || fx.releaseFrame >= a.frames) errors.push(`efeito de ${anim}: quadro de saída ${fx.releaseFrame} inexistente`);
    if (!(fx.speed > 0)) errors.push(`efeito de ${anim}: velocidade inválida`);
    if (Math.abs(fx.origin.x) > def.frameWidth || fx.origin.y > 0 || -fx.origin.y > def.frameHeight) errors.push(`efeito de ${anim}: origem fora do quadro`);
  }

  const active = def.status === 'approved' || def.status === 'candidate';
  if (active) {
    for (const req of REQUIRED_ANIMATIONS) if (!def.animations[req]) errors.push(`falta a animação obrigatória ${req}`);
    if (!def.file) errors.push('prancha ativa sem arquivo');
  }
  if (def.status === 'approved' && !def.sha256) errors.push('prancha aprovada sem SHA-256');
  if (image && (image.width !== def.columns * def.frameWidth || image.height !== def.rows * def.frameHeight)) {
    errors.push(`imagem ${image.width}×${image.height}, esperado ${def.columns * def.frameWidth}×${def.rows * def.frameHeight}`);
  }
  return errors;
}
