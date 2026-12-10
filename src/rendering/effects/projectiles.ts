import type { ProjectileKind } from '../../characters/sheets/CharacterSheetTypes';

/**
 * Projectile and wave sprites, drawn procedurally at art resolution (4 art px
 * per logical px, the same detail as the character boards) and cached once.
 * All face right; the renderer mirrors/rotates them.
 */
export interface ProjectileStyle {
  /** Trail and impact particle colours. */
  trail: string | null;
  impact: string;
  /** Rotate with the flight direction (arrows) or stay upright (waves). */
  rotate: boolean;
  /** Waves grow slightly while travelling. */
  grow: number;
}

export const PROJECTILE_STYLES: Readonly<Record<ProjectileKind, ProjectileStyle>> = {
  arrow: { trail: null, impact: '#e8e4ee', rotate: true, grow: 0 },
  'shadow-arrow': { trail: '#b07cff', impact: '#c99cff', rotate: true, grow: 0 },
  'slash-wave': { trail: '#ffd23f', impact: '#ffe08a', rotate: false, grow: 0.15 },
  'oath-wave': { trail: '#ff9f1c', impact: '#ffd23f', rotate: false, grow: 0.25 },
  // V1.9: ataque básico da Selene (orbe do cristal do cajado)
  'arcane-bolt': { trail: '#b98cff', impact: '#d8c2ff', rotate: false, grow: 0.1 },
};

const cache = new Map<ProjectileKind, HTMLCanvasElement>();

/** Sprite for a projectile kind (art px; anchor = its centre). */
export function projectileSprite(kind: ProjectileKind): HTMLCanvasElement {
  let c = cache.get(kind);
  if (!c) {
    c = draw(kind);
    cache.set(kind, c);
  }
  return c;
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  return [c, ctx];
}

function px(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w = 1, h = 1): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function draw(kind: ProjectileKind): HTMLCanvasElement {
  switch (kind) {
    case 'arrow':
      return arrow(false);
    case 'shadow-arrow':
      return arrow(true);
    case 'slash-wave':
      return crescent(64, 9, ['#fff8dc', '#ffe08a', '#ffc23f', '#d9861c'], null);
    case 'oath-wave':
      return crescent(104, 14, ['#fffbe8', '#ffe8a3', '#ffc23f', '#e0861c'], '#b3202a');
    case 'arcane-bolt':
      return orb();
  }
}

/** Arrow, 48×9 art px (shaft, steel head, crimson fletching); the shadow one glows violet. */
function arrow(shadow: boolean): HTMLCanvasElement {
  const glow = shadow ? 8 : 0;
  const [c, ctx] = canvas(48 + glow * 2, 9 + glow * 2);
  const ox = glow;
  const oy = glow;
  if (shadow) {
    const g = ctx.createRadialGradient(c.width / 2 + 6, c.height / 2, 2, c.width / 2 + 6, c.height / 2, c.width / 2);
    g.addColorStop(0, 'rgba(190,120,255,0.55)');
    g.addColorStop(0.5, 'rgba(140,70,230,0.25)');
    g.addColorStop(1, 'rgba(90,30,180,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  const shaft = shadow ? '#e6d2ff' : '#c9b79a';
  const shaftDark = shadow ? '#8a55d8' : '#6e5a43';
  const head = shadow ? '#ffffff' : '#eef0f4';
  const headDark = shadow ? '#b07cff' : '#8f96a3';
  const fletch = shadow ? '#7b3fd6' : '#b3243b';
  const fletchDark = shadow ? '#4b1f94' : '#6e1428';
  // shaft
  px(ctx, shaft, ox + 9, oy + 4, 30, 1);
  px(ctx, shaftDark, ox + 9, oy + 5, 30, 1);
  // head (triangle)
  for (let i = 0; i < 9; i++) {
    const half = Math.floor((8 - i) / 2);
    px(ctx, i < 3 ? headDark : head, ox + 39 + i, oy + 4 - half, 1, half * 2 + 1);
  }
  px(ctx, headDark, ox + 39, oy + 7, 4, 1);
  // fletching
  for (let i = 0; i < 9; i++) {
    const up = Math.max(0, 4 - Math.floor(i / 2));
    px(ctx, fletch, ox + i, oy + 4 - up, 1, up);
    px(ctx, fletchDark, ox + i, oy + 5, 1, Math.max(1, up - 1));
  }
  if (shadow) for (let i = 0; i < 6; i++) px(ctx, '#f3e8ff', ox + 12 + i * 5, oy + 3, 2, 1);
  return c;
}

/** Arcane orb, 28×28 art px: violet glow, cyan-white core, pixel-stepped rings (no smoothing). */
function orb(): HTMLCanvasElement {
  const [c, ctx] = canvas(28, 28);
  const rings: ReadonlyArray<[number, string]> = [[13, 'rgba(120,60,220,0.35)'], [10, '#6a34c8'], [8, '#9a62f0'], [6, '#c8a0ff'], [4, '#e8f6ff'], [2, '#ffffff']];
  for (const [r, col] of rings) {
    for (let y = -r; y <= r; y++) {
      const w = Math.floor(Math.sqrt(r * r - y * y));
      px(ctx, col, 14 - w, 14 + y, w * 2, 1);
    }
  }
  return c;
}

/**
 * Crescent ")" facing right: `height` art px tall, `thick` at the middle,
 * tapering to points, coloured from the leading edge (light) to the back;
 * an optional outer rim (crimson for the oath wave).
 */
function crescent(height: number, thick: number, colors: readonly string[], rim: string | null): HTMLCanvasElement {
  const r = height / 2;
  const bulge = Math.round(height * 0.28);
  const pad = rim ? 2 : 0;
  const [c, ctx] = canvas(bulge + thick + pad * 2 + 2, height + pad * 2);
  for (let y = 0; y < height; y++) {
    const t = (y + 0.5 - r) / r; // -1..1
    const outer = Math.sqrt(Math.max(0, 1 - t * t));
    const xFront = Math.round(outer * bulge) + thick;
    const w = Math.max(1, Math.round(thick * (1 - Math.abs(t)) ** 0.8));
    for (let i = 0; i < w; i++) {
      const band = Math.min(colors.length - 1, Math.floor((i / w) * colors.length));
      px(ctx, colors[band]!, pad + xFront - i, pad + y);
    }
    if (rim) {
      px(ctx, rim, pad + xFront + 1, pad + y);
      if (w > 2) px(ctx, rim, pad + xFront - w, pad + y);
    }
  }
  return c;
}
