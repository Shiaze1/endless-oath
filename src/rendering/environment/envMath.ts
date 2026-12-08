/** Deterministic helpers for the environment (pure, DOM-free). */

/** 32-bit integer hash of up to four integers (order-sensitive). */
export function hash32(a: number, b = 0, c = 0, d = 0): number {
  let h = 0x9e3779b9 ^ Math.imul(a | 0, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) ^ Math.imul(b | 0, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) ^ Math.imul(c | 0, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 16), 0x165667b1) ^ Math.imul(d | 0, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

/** Hash → float in [0, 1). */
export function hashUnit(a: number, b = 0, c = 0, d = 0): number {
  return hash32(a, b, c, d) / 4294967296;
}

/** Stable numeric id for a string (FNV-1a). */
export function stringId(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Positive modulo; safe for very large coordinates. */
export function wrap(x: number, width: number): number {
  return ((x % width) + width) % width;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Small seeded PRNG (mulberry32) for ambient spawning. */
export class AmbientRandom {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }
}

/** Width of a (possibly wrapping) texture span. */
export function spanWidth(start: number, end: number, textureWidth: number): number {
  return end > start ? end - start : textureWidth - start + end;
}

/**
 * Screen positions (in device px) of consecutive copies of a looping layer so
 * that [0, viewWidth) is fully covered. Pure: used by the renderer and tests.
 */
export function loopTilePositions(cameraX: number, factor: number, textureWidth: number, tileWidth: number, viewWidth: number): number[] {
  const offsetArt = wrap(cameraX * factor, textureWidth);
  const start = -Math.floor((offsetArt / textureWidth) * tileWidth);
  const positions: number[] = [];
  for (let x = start; x < viewWidth; x += tileWidth) positions.push(x);
  return positions;
}
