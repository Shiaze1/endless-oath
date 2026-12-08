import type { DecorationDef, DecorationInstance } from './EnvironmentTypes';
import { AmbientRandom, hash32, stringId } from './envMath';

export interface DecorationContext {
  /** Environment phase id that owns a world position. */
  phaseAtWorldX(worldX: number): string;
  /** Density multiplier for the segment (0..1, from the director). */
  density: number;
}

const MAX_CACHED_SEGMENTS = 48;
const SLOT = 32;

/**
 * Deterministic decoration placement per world segment. Only segments near
 * the camera are generated; a small LRU cache bounds memory for endless runs.
 */
export class ProceduralDecorationSystem {
  private readonly cache = new Map<number, DecorationInstance[]>();

  constructor(
    private readonly decorations: readonly DecorationDef[],
    private readonly segmentLength: number,
    private readonly seed: number,
    private readonly biomeId: string,
  ) {}

  cacheSize(): number {
    return this.cache.size;
  }

  segment(index: number, ctx: DecorationContext): DecorationInstance[] {
    const key = index;
    const hit = this.cache.get(key);
    if (hit) {
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }
    const generated = this.generate(index, ctx);
    this.cache.set(key, generated);
    while (this.cache.size > MAX_CACHED_SEGMENTS) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
    return generated;
  }

  private generate(index: number, ctx: DecorationContext): DecorationInstance[] {
    if (index < 0) return [];
    const start = index * this.segmentLength;
    const phase = ctx.phaseAtWorldX(start + this.segmentLength / 2);
    const eligible = this.decorations.filter((d) => d.phases.includes(phase));
    if (eligible.length === 0) return [];
    const rng = new AmbientRandom(hash32(this.seed, stringId(this.biomeId), index, 0xdec0));
    const slots = Math.floor(this.segmentLength / SLOT);
    const maxItems = Math.round(4 * Math.max(0, Math.min(1, ctx.density)));
    const totalWeight = eligible.reduce((s, d) => s + d.weight, 0);
    const out: DecorationInstance[] = [];
    const perId = new Map<string, number>();
    let lastId = '';
    for (let attempt = 0; attempt < maxItems * 3 && out.length < maxItems; attempt++) {
      let roll = rng.next() * totalWeight;
      let def = eligible[0]!;
      for (const d of eligible) {
        roll -= d.weight;
        if (roll < 0) {
          def = d;
          break;
        }
      }
      const slot = Math.floor(rng.next() * slots);
      const x = start + slot * SLOT;
      if (def.id === lastId) continue;
      if ((perId.get(def.id) ?? 0) >= def.maxPerSegment) continue;
      // Keep away from segment edges so spacing also holds across segments.
      if (x - start < def.minSpacing / 2 || start + this.segmentLength - x < def.minSpacing / 2 + def.width) continue;
      if (out.some((o) => o.def.category === def.category && Math.abs(o.worldX - x) < def.minSpacing)) continue;
      if (out.some((o) => Math.abs(o.worldX - x) < (o.def.width + def.width) / 2)) continue;
      out.push({ def, key: `${def.id}@${index}:${slot}`, worldX: x, segmentIndex: index });
      perId.set(def.id, (perId.get(def.id) ?? 0) + 1);
      lastId = def.id;
    }
    return out.sort((a, b) => a.worldX - b.worldX);
  }

  /** Decorations overlapping the world range [wMin, wMax). */
  visible(wMin: number, wMax: number, ctx: DecorationContext): DecorationInstance[] {
    const first = Math.floor(wMin / this.segmentLength);
    const last = Math.floor(wMax / this.segmentLength);
    const out: DecorationInstance[] = [];
    for (let i = first; i <= last; i++) {
      for (const d of this.segment(i, ctx)) if (d.worldX + d.def.width >= wMin && d.worldX < wMax) out.push(d);
    }
    return out;
  }
}
