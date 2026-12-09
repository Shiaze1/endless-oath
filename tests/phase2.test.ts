import { describe, expect, it } from 'vitest';
import { getClass } from '../src/classes/classData';
import { createInitialState, GameEngine } from '../src/core/GameEngine';
import { GameConfig } from '../src/core/GameConfig';
import type { GameState } from '../src/core/GameState';
import { allocateAttributes, ATTRIBUTE_KEYS, checkAllocation, pointsForLevel, totalAllocated } from '../src/progression/Attributes';
import { computeHeroStats } from '../src/progression/HeroStats';
import { migrateState } from '../src/save/migrations';
import { offlineSeconds, OFFLINE_CAP_SECONDS, runOffline, runOfflineSync } from '../src/save/offline';
import { BACKUP_KEY, CORRUPT_KEY, readEnvelope, SAVE_KEY, SaveManager, type StorageLike } from '../src/save/SaveManager';
import { validateGameState } from '../src/save/validateState';

class MemoryStorage implements StorageLike {
  data = new Map<string, string>();
  failWrites: false | 'quota' | 'blocked' = false;
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.failWrites === 'quota') throw new DOMException('full', 'QuotaExceededError');
    if (this.failWrites === 'blocked') throw new Error('blocked');
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

function played(seed = 7, seconds = 600): GameEngine {
  const engine = new GameEngine(createInitialState(seed));
  engine.simulate(seconds);
  return engine;
}

/** Drops presentation-only counters (enemy instance ids) before comparing states. */
function comparable(s: GameState): unknown {
  return JSON.parse(JSON.stringify(s, (k, v) => (k === 'id' && typeof v === 'string' && v !== 'hero' ? 'enemy' : v)));
}

describe('Attribute points', () => {
  it('grants 3 points per level gained and keeps the base growth', () => {
    const engine = played(3, 900);
    const { hero } = engine.state;
    expect(hero.level).toBeGreaterThan(1);
    expect(hero.attributes.unspent).toBe(pointsForLevel(hero.level));
    expect(hero.combatant.stats).toEqual(computeHeroStats(getClass('warrior'), hero.level));
  });

  it('with no points invested, stats equal the previous formula (no balance change)', () => {
    const w = getClass('warrior');
    const s = computeHeroStats(w, 10, {});
    expect(s.maxHp).toBeCloseTo(120 + 14 * 9);
    expect(s.attack).toBeCloseTo(12 + 2.2 * 9);
  });

  it('allocates atomically and adds HP gains like a level up', () => {
    const engine = played(3, 900);
    const { hero } = engine.state;
    const points = hero.attributes.unspent;
    const hpBefore = hero.combatant.hp;
    const maxBefore = hero.combatant.stats.maxHp;
    const r = allocateAttributes(engine.state, { maxHp: 2, attack: 1 });
    expect(r).toEqual({ ok: true, spent: 3 });
    expect(hero.attributes.unspent).toBe(points - 3);
    expect(hero.combatant.stats.maxHp).toBeCloseTo(maxBefore + 12);
    expect(hero.combatant.hp).toBeCloseTo(Math.min(hpBefore + 12, hero.combatant.stats.maxHp));
    expect(hero.combatant.stats).toEqual(computeHeroStats(getClass('warrior'), hero.level, hero.attributes.allocated));
  });

  it('rejects invalid requests without changing anything', () => {
    const engine = played(3, 900);
    const before = JSON.stringify(engine.state);
    const have = engine.state.hero.attributes.unspent;
    for (const req of [{ attack: have + 1 }, { attack: -1 }, { attack: 1.5 }, { attack: NaN }, { moveSpeed: 1 }, { hack: 1 }, {}, { attack: Infinity }]) {
      expect(allocateAttributes(engine.state, req).ok).toBe(false);
    }
    expect(JSON.stringify(engine.state)).toBe(before);
    expect(checkAllocation({ unspent: 2, allocated: {} }, { attack: 1, defense: 1 }).ok).toBe(true);
  });

  it('invested points survive later level ups', () => {
    const engine = played(3, 900);
    allocateAttributes(engine.state, { attack: 3 });
    engine.simulate(900);
    const h = engine.state.hero;
    expect(totalAllocated(h.attributes.allocated) + h.attributes.unspent).toBe(pointsForLevel(h.level));
    expect(h.combatant.stats).toEqual(computeHeroStats(getClass('warrior'), h.level, h.attributes.allocated));
  });
});

describe('State validation and migration', () => {
  it('accepts real states and rejects corrupted ones', () => {
    const s = played().state;
    expect(validateGameState(s)).toEqual([]);
    const bad = (mut: (x: GameState) => void) => {
      const c = structuredClone(s);
      mut(c);
      return validateGameState(c);
    };
    expect(bad((x) => (x.wallet.gold = NaN))).not.toEqual([]);
    expect(bad((x) => (x.dungeon.floor = 0))).not.toEqual([]);
    expect(bad((x) => (x.dungeon.highestFloor = x.dungeon.floor - 1))).not.toEqual([]);
    expect(bad((x) => (x.hero.combatant.hp = -1))).not.toEqual([]);
    expect(bad((x) => (x.hero.attributes.unspent = 9999))).not.toEqual([]);
    expect(bad((x) => (x.rngState = 2 ** 40))).not.toEqual([]);
    expect(bad((x) => ((x.hero as { classId: string }).classId = 'god'))).not.toEqual([]);
    expect(validateGameState(null)).not.toEqual([]);
  });

  it('migrates a v1 state granting points for levels already reached, without touching stats', () => {
    const s = played(5, 900).state;
    const v1 = structuredClone(s) as unknown as Record<string, unknown>;
    v1['version'] = 1;
    delete (v1['hero'] as Record<string, unknown>)['attributes'];
    const { state, steps, from } = migrateState(v1);
    expect(from).toBe(1);
    expect(steps).toBe(2);
    expect(validateGameState(state)).toEqual([]);
    const m = state as GameState;
    expect(m.hero.attributes).toEqual({ unspent: pointsForLevel(s.hero.level), allocated: {} });
    expect(m.hero.combatant.stats).toEqual(s.hero.combatant.stats);
  });

  it('does not accept future versions', () => {
    const s = structuredClone(played().state) as unknown as Record<string, unknown>;
    s['version'] = 99;
    expect(validateGameState(migrateState(s).state)).not.toEqual([]);
  });
});

describe('SaveManager', () => {
  it('round-trips the full state (RNG, journeySeed, record) and continues identically', () => {
    const store = new MemoryStorage();
    const engine = played(11, 700);
    const saves = new SaveManager(store, 'test', () => 1_000_000);
    expect(saves.save(engine.state, { compact: true }).ok).toBe(true);
    const loaded = new SaveManager(store, 'test').load();
    expect(loaded.source).toBe('main');
    expect(loaded.settings).toEqual({ compact: true });
    expect(loaded.savedAt).toBe(1_000_000);
    expect(loaded.state).toEqual(engine.state);
    const resumed = new GameEngine(loaded.state!);
    engine.simulate(300);
    resumed.simulate(300);
    expect(comparable(resumed.state)).toEqual(comparable(engine.state));
  });

  it('keeps the previous valid save as backup and restores it when the main one is corrupted', () => {
    const store = new MemoryStorage();
    const saves = new SaveManager(store, 'test');
    const engine = played(2, 300);
    saves.save(engine.state);
    const firstFloor = engine.state.dungeon.floor;
    engine.simulate(600);
    saves.save(engine.state);
    expect(store.getItem(BACKUP_KEY)).not.toBeNull();
    store.setItem(SAVE_KEY, store.getItem(SAVE_KEY)!.slice(0, 200));
    const r = new SaveManager(store, 'test').load();
    expect(r.source).toBe('backup');
    expect(r.state?.dungeon.floor).toBe(firstFloor);
    expect(r.notes.join(' ')).toMatch(/Backup restaurado/);
    expect(store.getItem(CORRUPT_KEY)).not.toBeNull();
  });

  it('starts fresh (without crashing) when nothing valid exists', () => {
    const store = new MemoryStorage();
    store.setItem(SAVE_KEY, '{"format":"endless-oath-save","schemaVersion":1,"savedAt":5,"payload":{"state":{"version":2}}}');
    const r = new SaveManager(store, 'test').load();
    expect(r.state).toBeNull();
    expect(r.source).toBe('none');
    expect(new SaveManager(new MemoryStorage(), 'test').load().notes).toEqual([]);
  });

  it('reports quota and blocked storage instead of throwing', () => {
    const store = new MemoryStorage();
    const saves = new SaveManager(store, 'test');
    store.failWrites = 'quota';
    expect(saves.save(played().state)).toEqual({ ok: false, error: 'espaço de armazenamento esgotado' });
    expect(saves.status()).toMatch(/esgotado/);
    store.failWrites = 'blocked';
    expect(saves.save(played().state).ok).toBe(false);
    const none = new SaveManager(null, 'test');
    expect(none.save(played().state).ok).toBe(false);
    expect(none.load().state).toBeNull();
  });

  it('never writes an invalid state', () => {
    const store = new MemoryStorage();
    const s = structuredClone(played().state);
    s.wallet.gold = Infinity;
    expect(new SaveManager(store, 'test').save(s).ok).toBe(false);
    expect(store.getItem(SAVE_KEY)).toBeNull();
  });

  it('rejects envelopes from unknown formats or newer schemas', () => {
    expect(readEnvelope('not json').ok).toBe(false);
    expect(readEnvelope('{"format":"other"}').ok).toBe(false);
    expect(readEnvelope('{"format":"endless-oath-save","schemaVersion":9,"savedAt":1,"payload":{}}').ok).toBe(false);
  });
});

describe('Offline progress', () => {
  it('clamps the absence: ignores short or negative gaps, caps at 8 h', () => {
    expect(offlineSeconds(null, 1e12)).toBe(0);
    expect(offlineSeconds(1_000_000, 1_000_000 + 30_000)).toBe(0);
    expect(offlineSeconds(1_000_000, 1_000_000 - 5_000_000)).toBe(0);
    expect(offlineSeconds(1_000_000, 1_000_000 + 600_000)).toBe(600);
    expect(offlineSeconds(0 + 1, 1 + 100 * 3600 * 1000)).toBe(OFFLINE_CAP_SECONDS);
    expect(offlineSeconds(1, NaN)).toBe(0);
  });

  it('is deterministic and the batched run equals the synchronous one', async () => {
    const a = new GameEngine(createInitialState(21));
    const b = new GameEngine(createInitialState(21));
    const sa = runOfflineSync(a, 1800);
    let calls = 0;
    const sb = await runOffline(b, 1800, () => calls++, () => Promise.resolve());
    expect(sb).toEqual(sa);
    expect(comparable(b.state)).toEqual(comparable(a.state));
    expect(calls).toBeGreaterThan(1);
    expect(sa.enemiesDefeated).toBeGreaterThan(0);
    expect(sa.gold).toBeGreaterThan(0);
    expect(sa.newRank).toBeNull();
  });

  it('runs at 1× regardless of the live speed setting', () => {
    const a = new GameEngine(createInitialState(4));
    a.clock.setSpeed(4);
    const b = new GameEngine(createInitialState(4));
    runOfflineSync(a, 600);
    runOfflineSync(b, 600);
    expect(a.state.statistics.playTimeSeconds).toBeCloseTo(600, 6);
    expect(comparable(a.state)).toEqual(comparable(b.state));
  });

  it('simulates the full 8 h cap in reasonable time', () => {
    const engine = new GameEngine(createInitialState(99));
    const t0 = performance.now();
    const summary = runOfflineSync(engine, 20 * 3600);
    const ms = performance.now() - t0;
    expect(summary.seconds).toBeCloseTo(OFFLINE_CAP_SECONDS, 3);
    expect(summary.capped).toBe(true);
    expect(validateGameState(engine.state)).toEqual([]);
    expect(engine.state.hero.attributes.unspent).toBe(pointsForLevel(engine.state.hero.level));
    console.info(`[offline] 8 h = ${Math.round(OFFLINE_CAP_SECONDS / GameConfig.simulationStep)} passos em ${Math.round(ms)} ms; nível ${engine.state.hero.level}, recorde ${engine.state.dungeon.highestFloor}`);
    expect(ms).toBeLessThan(20_000);
  });

  it('attribute keys exclude movement speed', () => {
    expect(ATTRIBUTE_KEYS).not.toContain('moveSpeed');
  });
});
