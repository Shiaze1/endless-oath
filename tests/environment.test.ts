import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GameEngine, createInitialState } from '../src/core/GameEngine';
import { AmbientLifeSystem, AGENT_POOL_SIZE, PARTICLE_POOL_SIZE } from '../src/rendering/environment/AmbientLifeSystem';
import { EnvironmentDirector } from '../src/rendering/environment/EnvironmentDirector';
import { blendForProgress, phaseIndexForFloor } from '../src/rendering/environment/EnvironmentTransition';
import { LandmarkManager, type LandmarkContext } from '../src/rendering/environment/LandmarkManager';
import { ProceduralDecorationSystem } from '../src/rendering/environment/ProceduralDecorationSystem';
import { WeatherSystem, weatherForWindow } from '../src/rendering/environment/WeatherSystem';
import { floorAtWorldX, worldXForProgress, WorldCamera } from '../src/rendering/environment/WorldCamera';
import { AMAZONIA_LAYERS, AMAZONIA_NATURAL_SEGMENTS, AMAZONIA_PHASES, AMAZONIA_SEGMENTS, AMAZONIA_TEXTURE, AMAZONIA_WATER, AMAZONIA_WATERFALLS, PHASE_BLEND_FLOORS } from '../src/rendering/environment/config/amazonia.config';
import { AMBIENT_EMITTERS, AMBIENT_EVENTS } from '../src/rendering/environment/config/ambient.config';
import { ENVIRONMENT_ASSETS } from '../src/rendering/environment/config/assets.config';
import { biomeForFloor } from '../src/rendering/environment/config/biomes';
import { AMAZONIA_DECORATIONS } from '../src/rendering/environment/config/decorations.config';
import { AMAZONIA_LANDMARKS } from '../src/rendering/environment/config/landmarks.config';
import { QUALITY_LEVELS, QUALITY_PROFILES } from '../src/rendering/environment/config/quality.config';
import { loopTilePositions, spanWidth } from '../src/rendering/environment/envMath';
import type { LandmarkDef } from '../src/rendering/environment/EnvironmentTypes';

const W = AMAZONIA_TEXTURE.width;
const ALL_SEGMENTS = [...AMAZONIA_SEGMENTS, ...AMAZONIA_NATURAL_SEGMENTS];
const EPF = 5;

function ctx(overrides: Partial<LandmarkContext> = {}): LandmarkContext {
  return {
    floorAtWorldX: (x) => floorAtWorldX(x, EPF),
    weather: 'clear',
    timeOfDay: 'day',
    hasAsset: () => false,
    ...overrides,
  };
}

const mid = AMAZONIA_LAYERS.find((l) => l.role === 'midground')!;

/** Landmark keys visible for a camera position (midground layer space). */
function visibleAt(lm: LandmarkManager, cameraX: number, viewArt = 1280, c = ctx()): string[] {
  const uMin = cameraX * mid.factor;
  return lm.visible(mid.id, uMin, uMin + viewArt, c).map((i) => i.key);
}

describe('Parallax art (original PNGs)', () => {
  it('keeps the five delivered PNGs (and the V1.6 candidate) byte-identical (SHA-256)', () => {
    const originals: Record<string, string> = {
      '01_horizonte.png': '41aad71c02f91a70b4a0bf9de057b692fc6b1b19df488067fb79dfb0f8480a52',
      '02_fundo_profundo.png': 'b1ed552b31967b050ee4e6385b4c3ac822733e1a3283b8f972fcf9056c1e1553',
      '03_cenario_intermediario.png': '082db0cbf0f742b1b1c40ae1df571725671fc02d90c5797ec6912c49cb77695b',
      '04_terreno.png': 'bda08803f1fac9b1cf62dbad37ed33a7406535f72b0f0d241312aa5a378d313d',
      '05_primeiro_plano.png': 'dea6a1aa2fcf9ada8eed053d5ff6c6e9cc70762b638f31adad41a8214059ef48',
    };
    for (const [file, sha] of Object.entries(originals)) {
      const hash = createHash('sha256').update(readFileSync(`public/assets/environments/amazonia/parallax/${file}`)).digest('hex');
      expect(hash, file).toBe(sha);
    }
    const parallax = ENVIRONMENT_ASSETS.filter((a) => a.category === 'parallax');
    expect(parallax).toHaveLength(6);
    for (const a of parallax) {
      const hash = createHash('sha256').update(readFileSync(`public/${a.path}`)).digest('hex');
      expect(hash, a.path).toBe(a.sha256);
    }
  });

  it('keeps the official dimensions, ground line and speed factors', () => {
    expect(AMAZONIA_TEXTURE).toEqual({ width: 2124, height: 360, groundY: 300 });
    expect(AMAZONIA_LAYERS.map((l) => l.factor)).toEqual([0.05, 0.15, 0.35, 1.0, 1.2]);
  });

  it('covers the whole view for 100+ texture cycles, also at huge camera values', () => {
    const view = 1920;
    for (const layer of AMAZONIA_LAYERS) {
      for (const tile of [W, W * 2, Math.round(W * 1.5), Math.round(W * 0.5)]) {
        const cams = [0, 600, 1800, 4000, 10000];
        for (let c = 0; c <= 110; c++) cams.push((c * W) / layer.factor + 37.25);
        cams.push(4_250_000, 4_250_000.5, 123_456_789.75, 1e9, 1e9 + 0.25);
        for (const cam of cams) {
          const xs = loopTilePositions(cam, layer.factor, W, tile, view);
          expect(xs[0]!).toBeLessThanOrEqual(0);
          expect(xs[0]!).toBeGreaterThan(-tile - 1);
          for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBe(tile);
          expect(xs[xs.length - 1]! + tile).toBeGreaterThanOrEqual(view);
          for (const x of xs) expect(Number.isInteger(x)).toBe(true);
        }
      }
    }
  });

  it('defines the cabin segments as virtual crops of the midground (wrapping span supported)', () => {
    const start = AMAZONIA_SEGMENTS.find((s) => s.id === 'mid_special_start')!;
    const full = AMAZONIA_SEGMENTS.find((s) => s.id === 'mid_special_full')!;
    expect(spanWidth(start.span.start, start.span.end, W)).toBe(1247);
    expect(full.span.end).toBeLessThan(full.span.start);
    expect(spanWidth(full.span.start, full.span.end, W)).toBe(W - 1434 + 1247);
  });
});

describe('Cabin and landmarks', () => {
  const lm = () => new LandmarkManager(AMAZONIA_LANDMARKS, ALL_SEGMENTS, W, 1234);

  it('shows the cabin at the journey start only', () => {
    const m = lm();
    expect(visibleAt(m, 0)).toContain('cabana_ribeirinha_inicio#0');
    // The segment is 1247 px of midground (factor 0.35): gone after ~3563 world px.
    expect(visibleAt(m, 3600)).not.toContain('cabana_ribeirinha_inicio#0');
    for (let cam = 3600; cam < 3_000_000; cam += 997) {
      const keys = visibleAt(m, cam);
      expect(keys.some((k) => k.startsWith('cabana_ribeirinha')), `camera ${cam}`).toBe(false);
    }
  });

  it('places the 03b nature layer only after the cabin, without overlaps, deterministically', () => {
    const withArt = ctx({ hasAsset: () => true });
    const m = lm();
    const xs = new Set<number>();
    for (let cam = 0; cam < 400_000; cam += 700) {
      for (const i of m.visible(mid.id, cam * mid.factor, cam * mid.factor + 1280, withArt)) if (i.def.id === 'natureza_03b') xs.add(i.worldX);
    }
    const sorted = [...xs].sort((a, b) => a - b);
    expect(sorted.length).toBeGreaterThan(40);
    const cabinEnd = 1247 / mid.factor;
    const width = 1044 / mid.factor;
    expect(sorted[0]!).toBeGreaterThanOrEqual(cabinEnd);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]! - sorted[i - 1]!).toBeGreaterThanOrEqual(width);
    // Same answer on the way back.
    const again = lm();
    const back: number[] = [];
    for (let cam = 399_700; cam >= 0; cam -= 700) {
      for (const i of again.visible(mid.id, cam * mid.factor, cam * mid.factor + 1280, withArt)) if (i.def.id === 'natureza_03b' && !back.includes(i.worldX)) back.push(i.worldX);
    }
    expect(back.sort((a, b) => a - b)).toEqual(sorted);
  });

  it('keeps the 03b layer off when its asset is unavailable', () => {
    const m = lm();
    for (let cam = 0; cam < 100_000; cam += 900) expect(visibleAt(m, cam).some((k) => k.startsWith('natureza_03b'))).toBe(false);
  });

  it('keeps the cabin at its world position when the camera returns', () => {
    const m = lm();
    const at = (cam: number) => m.visible(mid.id, cam * mid.factor, cam * mid.factor + 1280, ctx()).find((i) => i.def.id === 'cabana_ribeirinha_inicio');
    const before = at(500);
    visibleAt(m, 500_000);
    const after = at(500);
    expect(before?.worldX).toBe(0);
    expect(after?.worldX).toBe(0);
    expect(after?.u).toBe(before?.u);
  });

  it('keeps the cabin reappearance disabled by default, and honours its limits when enabled', () => {
    const ret = AMAZONIA_LANDMARKS.find((l) => l.id === 'cabana_ribeirinha_retorno')!;
    expect(ret.enabled).toBe(false);
    const enabled: LandmarkDef = { ...ret, enabled: true };
    const m = new LandmarkManager([enabled], ALL_SEGMENTS, W, 99);
    const xs = new Set<number>();
    const maxFloor = ret.maxFloor ?? 50;
    for (let cam = 0; cam < maxFloor * EPF * 120 + 20000; cam += 500) {
      for (const i of m.visible(mid.id, cam * mid.factor, cam * mid.factor + 1280, ctx())) xs.add(i.worldX);
    }
    const sorted = [...xs].sort((a, b) => a - b);
    expect(sorted.length).toBeLessThanOrEqual(ret.placement.maxAppearances!);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]! - sorted[i - 1]!).toBeGreaterThanOrEqual(ret.placement.minDistance!);
    for (const x of sorted) {
      expect(floorAtWorldX(x, EPF)).toBeGreaterThanOrEqual(ret.minFloor);
      expect(floorAtWorldX(x, EPF)).toBeLessThanOrEqual(maxFloor);
    }
  });

  it('is deterministic for the same seed and independent of visiting order', () => {
    const enabled = AMAZONIA_LANDMARKS.map((l) => ({ ...l, enabled: true }));
    const all = ctx({ hasAsset: () => true });
    const a = new LandmarkManager(enabled, ALL_SEGMENTS, W, 7);
    const b = new LandmarkManager(enabled, ALL_SEGMENTS, W, 7);
    const cams = Array.from({ length: 60 }, (_, i) => i * 4100);
    const fwd = cams.map((c) => visibleAt(a, c, 1280, all).join());
    const back = [...cams].reverse().map((c) => visibleAt(b, c, 1280, all).join()).reverse();
    expect(back).toEqual(fwd);
  });

  it('skips sprite landmarks whose art is missing', () => {
    const m = new LandmarkManager(AMAZONIA_LANDMARKS.map((l) => ({ ...l, enabled: true })), ALL_SEGMENTS, W, 3);
    for (let cam = 0; cam < 300_000; cam += 2000) {
      for (const layer of AMAZONIA_LAYERS) {
        for (const i of m.visible(layer.id, cam * layer.factor, cam * layer.factor + 1280, ctx())) expect(i.def.source.kind).toBe('texture-segment');
      }
    }
  });
});

describe('Phases and transitions', () => {
  it('identifies the four Amazon phases at their borders', () => {
    const id = (f: number) => AMAZONIA_PHASES[phaseIndexForFloor(AMAZONIA_PHASES, f)]!.id;
    expect(id(1)).toBe('amazonia_viva');
    expect(id(10)).toBe('amazonia_viva');
    expect(id(11)).toBe('mata_profunda');
    expect(id(25)).toBe('mata_profunda');
    expect(id(26)).toBe('mata_esquecida');
    expect(id(40)).toBe('mata_esquecida');
    expect(id(41)).toBe('fronteira_perdida');
    expect(id(50)).toBe('fronteira_perdida');
  });

  it('blends gradually (no jumps) around each border', () => {
    for (const border of [11, 26, 41]) {
      let prev = blendForProgress(AMAZONIA_PHASES, border - PHASE_BLEND_FLOORS - 0.5, PHASE_BLEND_FLOORS).visuals;
      for (let p = border - PHASE_BLEND_FLOORS - 0.5; p <= border + PHASE_BLEND_FLOORS; p += 0.05) {
        const v = blendForProgress(AMAZONIA_PHASES, p, PHASE_BLEND_FLOORS).visuals;
        expect(Math.abs(v.corruption - prev.corruption)).toBeLessThan(0.05);
        expect(Math.abs(v.nature - prev.nature)).toBeLessThan(0.05);
        prev = v;
      }
    }
  });

  it('keeps early floors free of strong corruption and grows it towards floor 50', () => {
    const c = (p: number) => blendForProgress(AMAZONIA_PHASES, p, PHASE_BLEND_FLOORS).visuals.corruption;
    expect(c(1)).toBeLessThanOrEqual(0.05);
    expect(c(10)).toBeLessThanOrEqual(0.1);
    expect(c(50)).toBeGreaterThan(c(30));
    expect(c(30)).toBeGreaterThan(c(15));
  });

  it('keeps the Amazon biome for floors 1–50 and beyond until the next map exists', () => {
    expect(biomeForFloor(1).id).toBe('amazonia');
    expect(biomeForFloor(50).id).toBe('amazonia');
    expect(biomeForFloor(51).id).toBe('amazonia');
  });
});

describe('World camera', () => {
  it('maps progress to a continuous journey position (floor change does not jump)', () => {
    expect(worldXForProgress(1, 0, EPF)).toBe(0);
    expect(worldXForProgress(1, 5, EPF)).toBe(worldXForProgress(2, 0, EPF));
    expect(floorAtWorldX(worldXForProgress(12, 3, EPF), EPF)).toBe(12);
  });

  it('walks forward and snaps backwards only on demand', () => {
    const cam = new WorldCamera();
    cam.setTarget(120);
    for (let i = 0; i < 40; i++) cam.update(0.05);
    expect(cam.x).toBe(120);
    cam.setTarget(0);
    cam.update(0.05);
    expect(cam.x).toBe(120);
    cam.snap();
    expect(cam.x).toBe(0);
  });
});

describe('Weather, decorations and director', () => {
  it('chooses the same weather for the same seed and window', () => {
    const w = AMAZONIA_PHASES[0]!.weatherWeights;
    for (let i = 0; i < 50; i++) expect(weatherForWindow(5, i, w)).toBe(weatherForWindow(5, i, w));
  });

  it('defers weather changes while fighting, up to the maximum delay', () => {
    const w = { clear: 0, rain: 1, mist: 0 };
    const sys = new WeatherSystem(1);
    let mix = sys.update(0, 0.05, { clear: 1, rain: 0, mist: 0 }, false);
    for (let t = 0; t < 400; t += 0.5) mix = sys.update(t, 0.5, w, true);
    expect(mix.rain).toBeGreaterThan(0.99);
  });

  it('generates deterministic decorations with a bounded cache', () => {
    const c = { phaseAtWorldX: () => 'amazonia_viva', density: 1 };
    const a = new ProceduralDecorationSystem(AMAZONIA_DECORATIONS, 1024, 11, 'amazonia');
    const b = new ProceduralDecorationSystem(AMAZONIA_DECORATIONS, 1024, 11, 'amazonia');
    const first = a.segment(42, c).map((d) => d.key);
    for (let i = 0; i < 500; i++) a.segment(i * 7, c);
    expect(a.cacheSize()).toBeLessThanOrEqual(48);
    expect(a.segment(42, c).map((d) => d.key)).toEqual(first);
    expect(b.segment(42, c).map((d) => d.key)).toEqual(first);
  });

  it('produces valid frames for every quality level, weather and hour', () => {
    for (const q of QUALITY_LEVELS) {
      const d = new EnvironmentDirector(9, q);
      for (const weather of ['clear', 'rain', 'mist'] as const) {
        for (const hour of [0, 6, 12, 18.5, 21]) {
          d.setOverrides({ weather, hour, floorProgress: 1 + hour * 2 });
          const f = d.update({ floor: 1, killsOnFloor: 0, enemiesPerFloor: EPF, gameTime: 100, dt: 0.05, fighting: false });
          for (const v of [...f.lighting.envTint, ...f.lighting.frameTint, f.mist, f.nightness, f.faunaRate, f.particleRate]) expect(Number.isFinite(v)).toBe(true);
          if (q === 'off') expect(f.lighting.envTint[3]).toBe(0);
        }
      }
    }
  });
});

describe('Ambient life', () => {
  const view = { cameraX: 0, viewWidth: 1280, groundY: 300, textureWidth: W };

  function simulate(quality: (typeof QUALITY_LEVELS)[number], seconds: number, assets = false): AmbientLifeSystem {
    const life = new AmbientLifeSystem({
      seed: 4,
      events: AMBIENT_EVENTS,
      emitters: AMBIENT_EMITTERS,
      water: AMAZONIA_WATER,
      waterfalls: AMAZONIA_WATERFALLS,
      waterFactor: 0.15,
      hasAsset: () => assets,
    });
    const director = new EnvironmentDirector(4, quality);
    const profile = QUALITY_PROFILES[quality];
    const dt = 1 / 30;
    let cam = 0;
    for (let t = 0; t < seconds; t += dt) {
      const floor = 1 + Math.floor(t / 120) % 50;
      const frame = director.update({ floor, killsOnFloor: 0, enemiesPerFloor: EPF, gameTime: t, dt, fighting: false });
      cam += 40 * dt;
      life.update(dt, frame, { ...view, cameraX: cam }, floor, profile);
      const s = life.stats();
      expect(s.particles).toBeLessThanOrEqual(profile.maxParticles);
      expect(s.agents).toBeLessThanOrEqual(profile.maxAgents);
    }
    return life;
  }

  it('stays inside the pool caps over a long session (2 simulated hours, every phase)', () => {
    const life = simulate('high', 7200);
    expect(life.particles).toHaveLength(PARTICLE_POOL_SIZE);
    expect(life.agents).toHaveLength(AGENT_POOL_SIZE);
  });

  it('spawns nothing with ambient quality off', () => {
    const life = simulate('off', 120);
    expect(life.stats().particles).toBe(0);
    expect(life.stats().agents).toBe(0);
  });

  it('never schedules sprite fauna whose art is missing', () => {
    const life = simulate('high', 1200, false);
    for (const a of life.agents) if (a.active) expect(a.kind).not.toBe('sprite');
    for (const e of AMBIENT_EVENTS) if (e.assetId) expect(life.isEventAvailable(e)).toBe(false);
  });

  it('does not change the game simulation', () => {
    const run = (withAmbient: boolean) => {
      const engine = new GameEngine(createInitialState(77));
      if (withAmbient) simulate('high', 30);
      engine.simulate(600);
      // Enemy ids come from a process-wide counter (pre-existing), so they are normalized.
      return JSON.stringify(engine.state).replace(/enemy-\d+/g, 'enemy-#');
    };
    expect(run(true)).toBe(run(false));
  });
});
