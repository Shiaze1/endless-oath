import type { AmbientEventDef, AmbientKind, DepthGroup, EnvironmentFrame, WaterfallDef, WaterSurfaceDef } from './EnvironmentTypes';
import type { EmitterDef } from './config/ambient.config';
import type { QualityProfile } from './config/quality.config';
import { WEATHERS } from './config/weather.config';
import { WEATHER_IDS } from './WeatherSystem';
import { AmbientRandom, clamp } from './envMath';

export interface AmbientParticle {
  active: boolean;
  kind: AmbientKind;
  group: DepthGroup;
  /** Parallax factor of the coordinate space (0 = screen space). */
  factor: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  seed: number;
}

export interface AmbientAgent {
  active: boolean;
  eventId: string;
  kind: AmbientKind;
  group: DepthGroup;
  factor: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseY: number;
  age: number;
  life: number;
  seed: number;
  pause: number;
  targetX: number;
  targetY: number;
}

export interface AmbientView {
  cameraX: number;
  /** Visible width in art px. */
  viewWidth: number;
  groundY: number;
  textureWidth: number;
}

export interface AmbientOptions {
  seed: number;
  events: readonly AmbientEventDef[];
  emitters: readonly EmitterDef[];
  water: readonly WaterSurfaceDef[];
  waterfalls: readonly WaterfallDef[];
  /** Parallax factor of the layer holding the water (deep layer). */
  waterFactor: number;
  hasAsset(assetId: string): boolean;
}

/** Hard caps (the high-quality profile); pools are allocated once. */
export const PARTICLE_POOL_SIZE = 320;
export const AGENT_POOL_SIZE = 14;
const CULL_MARGIN = 48;

interface EventState {
  nextAt: number;
  lastStart: number;
  sessionCount: number;
}

const FLYING: ReadonlySet<AmbientKind> = new Set<AmbientKind>(['bird', 'butterfly', 'dragonfly', 'sprite']);

/**
 * Decorative life: emitters (pollen, rain, sparkles, fireflies…) and scheduled
 * fauna events. No collision, health or rewards; never reads or writes combat.
 * One central scheduler, fixed pools, no per-object timers or allocations per frame.
 */
export class AmbientLifeSystem {
  readonly particles: AmbientParticle[] = [];
  readonly agents: AmbientAgent[] = [];
  private readonly rng: AmbientRandom;
  private readonly eventState = new Map<string, EventState>();
  private readonly emitterAcc = new Map<string, number>();
  private time = 0;
  private particleCount = 0;
  private agentCount = 0;

  constructor(private readonly opts: AmbientOptions) {
    this.rng = new AmbientRandom(opts.seed ^ 0xa11ce);
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({ active: false, kind: 'pollen', group: 'midground', factor: 0, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 0, seed: 0 });
    }
    for (let i = 0; i < AGENT_POOL_SIZE; i++) {
      this.agents.push({ active: false, eventId: '', kind: 'bird', group: 'background', factor: 0, x: 0, y: 0, vx: 0, vy: 0, baseY: 0, age: 0, life: 0, seed: 0, pause: 0, targetX: 0, targetY: 0 });
    }
    for (const e of opts.events) {
      this.eventState.set(e.id, { nextAt: this.rng.range(e.interval[0] * 0.3, e.interval[1] * 0.6), lastStart: -Infinity, sessionCount: 0 });
    }
  }

  stats(): { particles: number; agents: number; particlePool: number; agentPool: number } {
    return { particles: this.particleCount, agents: this.agentCount, particlePool: this.particles.length, agentPool: this.agents.length };
  }

  /** Whether an event can currently run (enabled and its art is available). */
  isEventAvailable(e: AmbientEventDef): boolean {
    return e.enabled && (!e.assetId || this.opts.hasAsset(e.assetId));
  }

  clear(): void {
    for (const p of this.particles) p.active = false;
    for (const a of this.agents) a.active = false;
    this.particleCount = 0;
    this.agentCount = 0;
  }

  update(dt: number, frame: EnvironmentFrame, view: AmbientView, floor: number, quality: QualityProfile): void {
    const step = clamp(dt, 0, 0.25);
    this.time += step;
    if (!quality.ambient) {
      if (this.particleCount > 0 || this.agentCount > 0) this.clear();
      return;
    }
    this.updateParticles(step, view);
    this.updateAgents(step, view);
    this.runEmitters(step, frame, view, quality);
    this.runEvents(frame, view, floor, quality);
  }

  // ------------------------------------------------------------- spawning
  private allocParticle(limit: number): AmbientParticle | null {
    if (this.particleCount >= limit) return null;
    for (const p of this.particles) {
      if (!p.active) {
        p.active = true;
        p.age = 0;
        p.seed = this.rng.next();
        this.particleCount++;
        return p;
      }
    }
    return null;
  }

  private allocAgent(limit: number): AmbientAgent | null {
    if (this.agentCount >= limit) return null;
    for (const a of this.agents) {
      if (!a.active) {
        a.active = true;
        a.age = 0;
        a.pause = 0;
        a.seed = this.rng.next();
        this.agentCount++;
        return a;
      }
    }
    return null;
  }

  private emitterStrength(e: EmitterDef, frame: EnvironmentFrame): number {
    let s = 1;
    if (e.scaleBy === 'fauna') s *= frame.faunaRate;
    else if (e.scaleBy === 'particles') s *= frame.particleRate;
    if (e.weather) s *= frame.weatherMix[e.weather];
    if (e.corruption) s *= Math.max(0, frame.visuals.corruption - 0.08) / 0.92;
    if (e.mist) s *= frame.mist;
    if (e.timeOfDay) {
      const night = frame.nightness;
      const wantsNight = e.timeOfDay.includes('night');
      const wantsDay = e.timeOfDay.includes('day');
      s *= wantsNight && !wantsDay ? night : wantsDay && !wantsNight ? 1 - night : 1;
    }
    if (e.kind === 'sparkle') s *= frame.lighting.waterShine;
    return s;
  }

  private runEmitters(dt: number, frame: EnvironmentFrame, view: AmbientView, q: QualityProfile): void {
    for (const e of this.opts.emitters) {
      const strength = this.emitterStrength(e, frame);
      const isEnvironmental = e.kind === 'sparkle' || e.kind === 'spray' || e.kind === 'rain' || e.kind === 'splash';
      const rate = e.rate * strength * (isEnvironmental ? Math.max(0.25, q.particleScale) : 1);
      let acc = (this.emitterAcc.get(e.id) ?? 0) + rate * dt;
      while (acc >= 1) {
        acc -= 1;
        this.spawnEmitterParticle(e, view, q.maxParticles);
      }
      this.emitterAcc.set(e.id, Math.min(acc, 4));
    }
  }

  /** Layer-space x of a texture column, choosing the copy inside the view (or null). */
  private visibleCopy(textureX: number, factor: number, view: AmbientView): number | null {
    const uMin = view.cameraX * factor;
    const W = view.textureWidth;
    const n = Math.ceil((uMin - textureX) / W);
    const x = textureX + n * W;
    return x <= uMin + view.viewWidth ? x : null;
  }

  private spawnEmitterParticle(e: EmitterDef, view: AmbientView, limit: number): void {
    const r = this.rng;
    if (e.kind === 'sparkle' || e.kind === 'spray') {
      const f = this.opts.waterFactor;
      if (e.kind === 'sparkle') {
        const s = this.opts.water[Math.floor(r.next() * this.opts.water.length)];
        if (!s) return;
        const x = this.visibleCopy(s.x0 + r.next() * (s.x1 - s.x0), f, view);
        if (x === null) return;
        const p = this.allocParticle(limit);
        if (!p) return;
        Object.assign(p, { kind: 'sparkle', group: e.depth, factor: f, x, y: s.y + 1 + r.next() * s.depth * 0.6, vx: 0, vy: 0, life: r.range(0.35, 0.9) });
      } else {
        const w = this.opts.waterfalls[Math.floor(r.next() * this.opts.waterfalls.length)];
        if (!w) return;
        const x = this.visibleCopy(w.x0 + r.next() * (w.x1 - w.x0), f, view);
        if (x === null) return;
        const p = this.allocParticle(limit);
        if (!p) return;
        Object.assign(p, { kind: 'spray', group: e.depth, factor: f, x, y: w.foot - r.next() * 6, vx: r.range(-6, 6), vy: r.range(-10, -3), life: r.range(0.8, 1.8) });
      }
      return;
    }
    const p = this.allocParticle(limit);
    if (!p) return;
    const base = (f: number): number => view.cameraX * f + r.next() * view.viewWidth;
    switch (e.kind) {
      case 'pollen':
        Object.assign(p, { kind: 'pollen', group: e.depth, factor: 0.6, x: base(0.6), y: r.range(110, 280), vx: r.range(-3, 3), vy: r.range(-1.5, 1.5), life: r.range(6, 10) });
        break;
      case 'rain':
        Object.assign(p, { kind: 'rain', group: 'screen', factor: 0, x: r.next() * (view.viewWidth + 80), y: r.range(-40, -4), vx: -40, vy: r.range(300, 360), life: 1.6 });
        break;
      case 'splash':
        Object.assign(p, { kind: 'splash', group: e.depth, factor: 1, x: base(1), y: view.groundY + 4 + r.next() * 18, vx: 0, vy: 0, life: 0.22 });
        break;
      case 'droplet':
        Object.assign(p, { kind: 'droplet', group: e.depth, factor: 0.5, x: base(0.5), y: r.range(140, 290), vx: r.range(-1, 1), vy: r.range(-5, -2), life: r.range(4, 7) });
        break;
      case 'firefly':
        Object.assign(p, { kind: 'firefly', group: e.depth, factor: 0.6, x: base(0.6), y: r.range(170, 290), vx: r.range(-4, 4), vy: r.range(-3, 3), life: r.range(6, 12) });
        break;
      case 'mote':
        Object.assign(p, { kind: 'mote', group: e.depth, factor: 0.6, x: base(0.6), y: r.range(200, 300), vx: r.range(-3, 3), vy: r.range(-12, -6), life: r.range(4, 7) });
        break;
      default:
        p.active = false;
        this.particleCount--;
    }
  }

  private flyingFactor(frame: EnvironmentFrame): number {
    let f = 0;
    for (const w of WEATHER_IDS) f += WEATHERS[w].flyingFauna * frame.weatherMix[w];
    return f;
  }

  private runEvents(frame: EnvironmentFrame, view: AmbientView, floor: number, q: QualityProfile): void {
    for (const e of this.opts.events) {
      const st = this.eventState.get(e.id);
      if (!st || this.time < st.nextAt) continue;
      const scale = e.scaleBy === 'fauna' ? frame.faunaRate : frame.particleRate;
      st.nextAt = this.time + this.rng.range(e.interval[0], e.interval[1]) / Math.max(0.15, scale);
      if (!this.isEventAvailable(e) || scale <= 0.01) continue;
      if (e.timeOfDay && !e.timeOfDay.includes(frame.timeOfDay)) continue;
      if (e.weather && !e.weather.includes(frame.weather)) continue;
      if (floor < e.minFloor || (e.maxFloor !== undefined && floor > e.maxFloor)) continue;
      if (e.sessionLimit !== undefined && st.sessionCount >= e.sessionLimit) continue;
      if (this.time - st.lastStart < e.minGap) continue;
      const flying = FLYING.has(e.kind) ? this.flyingFactor(frame) : 1;
      if (this.rng.next() >= e.probability * flying) continue;
      if (e.kind !== 'leaf') {
        let active = 0;
        for (const a of this.agents) if (a.active && a.eventId === e.id) active++;
        if (active >= e.maxSimultaneous) continue;
      }
      st.lastStart = this.time;
      st.sessionCount++;
      this.spawnEvent(e, view, q);
    }
  }

  private spawnEvent(e: AmbientEventDef, view: AmbientView, q: QualityProfile): void {
    const r = this.rng;
    const count = Math.round(r.range(e.count[0], e.count[1]));
    if (e.kind === 'leaf') {
      for (let i = 0; i < count; i++) {
        const p = this.allocParticle(q.maxParticles);
        if (!p) return;
        Object.assign(p, { kind: 'leaf', group: 'foreground', factor: 1.2, x: view.cameraX * 1.2 + r.next() * view.viewWidth, y: r.range(-30, -4), vx: r.range(-8, 4), vy: r.range(e.speed[0], e.speed[1]), life: 14 });
      }
      return;
    }
    const dir = r.next() < 0.5 ? 1 : -1;
    const duration = r.range(e.duration[0], e.duration[1]);
    const speed = r.range(e.speed[0], e.speed[1]);
    if (e.kind === 'bird') {
      const factor = 0.15;
      const startX = view.cameraX * factor + (dir > 0 ? -20 : view.viewWidth + 20);
      const y = r.range(50, 130);
      for (let i = 0; i < count; i++) {
        const a = this.allocAgent(q.maxAgents);
        if (!a) return;
        const row = Math.ceil(i / 2);
        Object.assign(a, { eventId: e.id, kind: 'bird', group: 'background', factor, x: startX - dir * row * 9, y: y + row * 4 * (i % 2 === 0 ? 1 : -1) * 0.6, baseY: y + row * 3, vx: dir * speed, vy: 0, life: duration });
      }
      return;
    }
    if (e.kind === 'butterfly') {
      const factor = 0.9;
      for (let i = 0; i < count; i++) {
        const a = this.allocAgent(q.maxAgents);
        if (!a) return;
        const y = r.range(215, 268);
        Object.assign(a, { eventId: e.id, kind: 'butterfly', group: 'midground', factor, x: view.cameraX * factor + (dir > 0 ? -10 - i * 14 : view.viewWidth + 10 + i * 14), y, baseY: y, vx: dir * speed, vy: 0, life: duration });
      }
      return;
    }
    if (e.kind === 'dragonfly') {
      const f = this.opts.waterFactor;
      for (let i = 0; i < count; i++) {
        const s = this.opts.water[Math.floor(r.next() * this.opts.water.length)];
        if (!s) return;
        const x = this.visibleCopy(s.x0 + r.next() * (s.x1 - s.x0), f, view);
        if (x === null) continue;
        const a = this.allocAgent(q.maxAgents);
        if (!a) return;
        const y = s.y - r.range(6, 18);
        Object.assign(a, { eventId: e.id, kind: 'dragonfly', group: 'background', factor: f, x, y, baseY: y, vx: 0, vy: 0, life: duration, targetX: x, targetY: y });
      }
      return;
    }
    // 'sprite' fauna is only reachable when its asset exists; drawn by the renderer.
    const a = this.allocAgent(q.maxAgents);
    if (!a) return;
    const factor = e.depth === 'background' ? 0.15 : e.depth === 'midground' ? 0.35 : 1;
    const y = e.trajectory === 'walk' ? view.groundY - 2 : r.range(80, 200);
    Object.assign(a, { eventId: e.id, kind: 'sprite', group: e.depth, factor, x: view.cameraX * factor + (dir > 0 ? -40 : view.viewWidth + 40), y, baseY: y, vx: dir * speed, vy: 0, life: duration });
  }

  // ------------------------------------------------------------- updates
  private offscreen(x: number, factor: number, view: AmbientView): boolean {
    const sx = x - view.cameraX * factor;
    return sx < -CULL_MARGIN * 2 || sx > view.viewWidth + CULL_MARGIN * 2;
  }

  private updateParticles(dt: number, view: AmbientView): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.age += dt;
      switch (p.kind) {
        case 'leaf':
          p.x += (p.vx + Math.sin(p.age * 1.8 + p.seed * 6) * 9) * dt;
          p.y += p.vy * dt;
          break;
        case 'firefly':
        case 'pollen':
          p.vx += Math.sin(p.age * 0.9 + p.seed * 9) * 2 * dt;
          p.vy += Math.cos(p.age * 1.1 + p.seed * 7) * 2 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          break;
        default:
          p.x += p.vx * dt;
          p.y += p.vy * dt;
      }
      const dead =
        p.age >= p.life ||
        (p.kind === 'rain' && p.y > view.groundY + 30) ||
        (p.kind === 'leaf' && p.y > view.groundY + 50) ||
        (p.factor > 0 && this.offscreen(p.x, p.factor, view));
      if (dead) {
        p.active = false;
        this.particleCount--;
      }
    }
  }

  private updateAgents(dt: number, view: AmbientView): void {
    const r = this.rng;
    for (const a of this.agents) {
      if (!a.active) continue;
      a.age += dt;
      switch (a.kind) {
        case 'bird':
          a.x += a.vx * dt;
          a.y = a.baseY + Math.sin(a.age * 1.3 + a.seed * 5) * 4;
          break;
        case 'butterfly':
          if (a.pause > 0) {
            a.pause -= dt;
          } else {
            a.x += a.vx * (0.6 + 0.4 * Math.sin(a.age * 2.2 + a.seed * 4)) * dt;
            a.y = a.baseY + Math.sin(a.age * 3 + a.seed * 7) * 6 + Math.sin(a.age * 7.3) * 2;
            if (r.next() < 0.12 * dt) a.pause = r.range(0.8, 2);
          }
          break;
        case 'dragonfly': {
          const dx = a.targetX - a.x;
          const dy = a.targetY - a.y;
          if (Math.abs(dx) + Math.abs(dy) < 1.5) {
            if (a.pause > 0) a.pause -= dt;
            else {
              a.targetX = a.x + r.range(-30, 30);
              a.targetY = a.baseY + r.range(-5, 5);
              a.pause = r.range(0.4, 1.3);
            }
          } else {
            const d = Math.hypot(dx, dy);
            const s = Math.min(d, 60 * dt);
            a.x += (dx / d) * s;
            a.y += (dy / d) * s;
          }
          break;
        }
        default:
          a.x += a.vx * dt;
          a.y = a.baseY + (a.group === 'foreground' ? 0 : Math.sin(a.age * 1.5) * 3);
      }
      const leaving = a.age > a.life && this.offscreen(a.x, a.factor, view);
      const expired = a.age > a.life + 30 || (a.kind === 'dragonfly' && a.age > a.life);
      if (leaving || expired) {
        a.active = false;
        this.agentCount--;
      }
    }
  }
}
