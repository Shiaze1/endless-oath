/**
 * Original 3×5 bitmap font used for every in-canvas text, so the HUD and
 * effects share the same pixel-art style. Text is rendered uppercase; the
 * Portuguese diacritics (á, ã, â, ç, é, ê, í, ó, õ, ô, ú) are drawn as
 * separate marks above/below the base glyph.
 */
const GLYPHS: Record<string, readonly string[]> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '##.', '.##'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['###', '..#', '.#.', '#..', '###'],
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'],
  '3': ['##.', '..#', '.#.', '..#', '##.'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '##.', '..#', '##.'],
  '6': ['.##', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '##.'],
  '+': ['...', '.#.', '###', '.#.', '...'],
  '-': ['...', '...', '###', '...', '...'],
  '/': ['..#', '..#', '.#.', '#..', '#..'],
  ':': ['.', '#', '.', '#', '.'],
  '.': ['.', '.', '.', '.', '#'],
  ',': ['.', '.', '.', '#', '#'],
  '!': ['#', '#', '#', '.', '#'],
  '?': ['##.', '..#', '.#.', '...', '.#.'],
  '%': ['#.#', '..#', '.#.', '#..', '#.#'],
  '(': ['.#', '#.', '#.', '#.', '.#'],
  ')': ['#.', '.#', '.#', '.#', '#.'],
  "'": ['#', '#', '.', '.', '.'],
  ' ': ['..', '..', '..', '..', '..'],
  '×': ['...', '#.#', '.#.', '#.#', '...'],
};

/** Diacritic marks as pixel offsets relative to the glyph's top-left corner. */
const MARKS: Record<string, ReadonlyArray<readonly [number, number]>> = {
  '́': [[1, -2], [2, -3]], // acute
  '̀': [[1, -2], [0, -3]], // grave
  '̂': [[0, -2], [1, -3], [2, -2]], // circumflex
  '̃': [[0, -2], [1, -2], [2, -2]], // tilde (flat in 3×5)
  '̧': [[1, 5], [0, 6]], // cedilla
};

export const FONT_HEIGHT = 5;
const LETTER_SPACING = 1;

interface ParsedChar {
  glyph: readonly string[];
  marks: string[];
}

function parse(text: string): ParsedChar[] {
  const result: ParsedChar[] = [];
  for (const ch of text.toUpperCase().normalize('NFD')) {
    if (MARKS[ch]) {
      result[result.length - 1]?.marks.push(ch);
      continue;
    }
    result.push({ glyph: GLYPHS[ch] ?? GLYPHS['?'] ?? [], marks: [] });
  }
  return result;
}

function glyphWidth(glyph: readonly string[]): number {
  return glyph[0]?.length ?? 0;
}

export function measureText(text: string, scale = 1): number {
  const chars = parse(text);
  if (chars.length === 0) return 0;
  const raw = chars.reduce((w, c) => w + glyphWidth(c.glyph) + LETTER_SPACING, 0) - LETTER_SPACING;
  return raw * scale;
}

export type TextAlign = 'left' | 'center' | 'right';

export interface TextOptions {
  color?: string;
  align?: TextAlign;
  scale?: number;
  /** Outline/shadow color drawn one pixel down-right; null disables it. */
  shadow?: string | null;
  /** Draw the shadow color as a full 1px outline instead of a drop shadow. */
  outline?: boolean;
  alpha?: number;
}

function drawRaw(ctx: CanvasRenderingContext2D, chars: ParsedChar[], x: number, y: number, s: number): void {
  let cx = x;
  for (const c of chars) {
    c.glyph.forEach((row, gy) => {
      for (let gx = 0; gx < row.length; gx++) {
        if (row[gx] === '#') ctx.fillRect(cx + gx * s, y + gy * s, s, s);
      }
    });
    for (const mark of c.marks) {
      for (const [mx, my] of MARKS[mark] ?? []) ctx.fillRect(cx + mx * s, y + my * s, s, s);
    }
    cx += (glyphWidth(c.glyph) + LETTER_SPACING) * s;
  }
}

/** Draws pixel text; `y` is the top of the capital letters. */
export function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, options: TextOptions = {}): void {
  const s = options.scale ?? 1;
  const chars = parse(text);
  const width = measureText(text, s);
  let left = x;
  if (options.align === 'center') left = x - width / 2;
  else if (options.align === 'right') left = x - width;
  left = Math.round(left);
  const top = Math.round(y);

  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * (options.alpha ?? 1);
  const shadow = options.shadow === undefined ? '#120c16' : options.shadow;
  if (shadow) {
    ctx.fillStyle = shadow;
    const offsets = options.outline ? [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]] : [[1, 1]];
    for (const [dx = 0, dy = 0] of offsets) drawRaw(ctx, chars, left + dx * s, top + dy * s, s);
  }
  ctx.fillStyle = options.color ?? '#f2ead8';
  drawRaw(ctx, chars, left, top, s);
  ctx.globalAlpha = prevAlpha;
}

/** Exposed for tests. */
export function hasGlyph(ch: string): boolean {
  return ch.toUpperCase() in GLYPHS;
}
