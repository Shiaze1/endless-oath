import type { LandmarkDef, LandmarkInstance, TextureSegmentDef, TimeOfDay, WeatherId } from './EnvironmentTypes';
import { hashUnit, spanWidth, stringId } from './envMath';

export interface LandmarkContext {
  floorAtWorldX(worldX: number): number;
  weather: WeatherId;
  timeOfDay: TimeOfDay;
  /** Returns false for sprite assets that are not available (they are skipped). */
  hasAsset(assetId: string): boolean;
}

interface MaxTracker {
  scannedUpTo: number;
  accepted: number[];
}

/**
 * Deterministic points of interest. Unique landmarks sit at a fixed world X;
 * repeatable ones are placed per world slot from (seed, landmark id, slot).
 * Nothing is random per frame: the same journey position always yields the
 * same landmarks, also when the camera goes back.
 */
export class LandmarkManager {
  private readonly segmentWidths = new Map<string, number>();
  private readonly segmentAssets = new Map<string, string>();
  private readonly maxTrackers = new Map<string, MaxTracker>();
  /** Landmarks currently on screen (conditions are only checked on entry). */
  private readonly sticky = new Set<string>();

  constructor(
    private readonly landmarks: readonly LandmarkDef[],
    segments: readonly TextureSegmentDef[],
    textureWidth: number,
    private readonly seed: number,
  ) {
    for (const s of segments) {
      this.segmentWidths.set(s.id, spanWidth(s.span.start, s.span.end, textureWidth));
      if (s.assetId) this.segmentAssets.set(s.id, s.assetId);
    }
  }

  widthOf(def: LandmarkDef): number {
    if (def.source.kind === 'texture-segment') return this.segmentWidths.get(def.source.segmentId) ?? 0;
    return def.width ?? 0;
  }

  /** World-space length occupied by a landmark (its layer width ÷ factor). */
  private worldLength(def: LandmarkDef): number {
    return this.widthOf(def) / Math.max(1e-6, def.factor);
  }

  /** Candidate of slot n before distance rules (null when the roll fails). */
  private candidate(def: LandmarkDef, n: number, ctx: LandmarkContext): number | null {
    const L = def.placement.slotLength ?? 0;
    if (L <= 0 || n < 0) return null;
    const id = stringId(def.id);
    if (hashUnit(this.seed, id, n, 1) >= (def.placement.probability ?? 1)) return null;
    const free = Math.max(0, L - this.worldLength(def));
    const worldX = n * L + hashUnit(this.seed, id, n, 2) * free;
    if (worldX < (def.placement.minWorldX ?? 0)) return null;
    const floor = ctx.floorAtWorldX(worldX);
    if (floor < def.minFloor || (def.maxFloor !== undefined && floor > def.maxFloor)) return null;
    return worldX;
  }

  /**
   * Accepts slot n unless a neighbour candidate within `minDistance` has a
   * higher priority hash. Symmetric and local, so placements never chain.
   */
  private acceptedLocal(def: LandmarkDef, n: number, ctx: LandmarkContext): number | null {
    const x = this.candidate(def, n, ctx);
    if (x === null) return null;
    const minD = def.placement.minDistance ?? 0;
    if (minD <= 0) return x;
    const L = def.placement.slotLength ?? 1;
    const reach = Math.ceil(minD / L) + 1;
    const id = stringId(def.id);
    const mine = hashUnit(this.seed, id, n, 3);
    for (let m = n - reach; m <= n + reach; m++) {
      if (m === n) continue;
      const other = this.candidate(def, m, ctx);
      if (other === null || Math.abs(other - x) >= minD) continue;
      const theirs = hashUnit(this.seed, id, m, 3);
      if (theirs > mine || (theirs === mine && m < n)) return null;
    }
    return x;
  }

  /** Applies `maxAppearances` by scanning slots once (bounded by the max). */
  private accepted(def: LandmarkDef, n: number, ctx: LandmarkContext): number | null {
    const max = def.placement.maxAppearances;
    if (max === undefined) return this.acceptedLocal(def, n, ctx);
    let t = this.maxTrackers.get(def.id);
    if (!t) {
      t = { scannedUpTo: -1, accepted: [] };
      this.maxTrackers.set(def.id, t);
    }
    while (t.scannedUpTo < n && t.accepted.length < max) {
      t.scannedUpTo++;
      if (this.acceptedLocal(def, t.scannedUpTo, ctx) !== null) t.accepted.push(t.scannedUpTo);
    }
    return t.accepted.includes(n) ? this.acceptedLocal(def, n, ctx) : null;
  }

  private usable(def: LandmarkDef, ctx: LandmarkContext): boolean {
    if (!def.enabled) return false;
    if (def.source.kind === 'sprite' && !ctx.hasAsset(def.source.assetId)) return false;
    if (def.source.kind === 'texture-segment') {
      const assetId = this.segmentAssets.get(def.source.segmentId);
      if (assetId && !ctx.hasAsset(assetId)) return false;
    }
    return true;
  }

  private conditionsMet(def: LandmarkDef, ctx: LandmarkContext): boolean {
    const c = def.conditions;
    if (!c) return true;
    if (c.weather && !c.weather.includes(ctx.weather)) return false;
    if (c.timeOfDay && !c.timeOfDay.includes(ctx.timeOfDay)) return false;
    return true;
  }

  /** Landmarks of a layer overlapping the layer-space range [uMin, uMax). */
  visible(layerId: string, uMin: number, uMax: number, ctx: LandmarkContext): LandmarkInstance[] {
    const out: LandmarkInstance[] = [];
    for (const def of this.landmarks) {
      if (def.layerId !== layerId || !this.usable(def, ctx)) continue;
      const width = this.widthOf(def);
      const wMin = (uMin - width) / def.factor;
      const wMax = uMax / def.factor;
      const push = (key: string, worldX: number): void => {
        const u = worldX * def.factor;
        if (u + width <= uMin || u >= uMax) {
          this.sticky.delete(key);
          return;
        }
        if (!this.sticky.has(key)) {
          if (!this.conditionsMet(def, ctx)) return;
          this.sticky.add(key);
        }
        out.push({ def, key, worldX, u, width });
      };
      if (def.unique) {
        const x = def.placement.fixedWorldX ?? 0;
        const floor = ctx.floorAtWorldX(x);
        if (floor >= def.minFloor && (def.maxFloor === undefined || floor <= def.maxFloor)) push(`${def.id}#0`, x);
        continue;
      }
      const L = def.placement.slotLength ?? 0;
      if (L <= 0) continue;
      const first = Math.max(0, Math.floor(wMin / L));
      const last = Math.floor(wMax / L);
      for (let n = first; n <= last; n++) {
        const x = this.accepted(def, n, ctx);
        if (x !== null) push(`${def.id}#${n}`, x);
      }
    }
    if (this.sticky.size > 256) this.sticky.clear();
    return out;
  }
}
