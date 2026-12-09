import { GameConfig } from '../core/GameConfig';
import type { GameEngine } from '../core/GameEngine';
import type { GameState } from '../core/GameState';
import { rankPromotion } from '../progression/Ranks';

/**
 * Basic offline progress (Phase 2): the same deterministic engine runs the
 * time the page was closed, at 1× speed, capped at 8 hours, in batches so the
 * page never freezes. The result is applied once: the caller saves right
 * after, moving `savedAt` to now.
 */
export const OFFLINE_CAP_SECONDS = 8 * 60 * 60;
/** Absences shorter than this are ignored (reloads, quick tab switches). */
export const OFFLINE_MIN_SECONDS = 60;
/** Fixed steps per batch (≈ 5 simulated minutes). */
export const OFFLINE_BATCH_STEPS = 6000;

/** Seconds to simulate. Clock moved backwards → 0; absence capped at 8 h. */
export function offlineSeconds(savedAt: number | null, now: number): number {
  if (savedAt === null || !Number.isFinite(savedAt) || !Number.isFinite(now)) return 0;
  const elapsed = (now - savedAt) / 1000;
  if (!(elapsed >= OFFLINE_MIN_SECONDS)) return 0;
  return Math.min(elapsed, OFFLINE_CAP_SECONDS);
}

export interface OfflineSummary {
  seconds: number;
  capped: boolean;
  enemiesDefeated: number;
  gold: number;
  xp: number;
  levelsGained: number;
  attributePoints: number;
  floorsGained: number;
  deaths: number;
  recordBefore: number;
  recordAfter: number;
  /** Rank reached during the absence (null when unchanged). */
  newRank: string | null;
}

interface Snapshot {
  kills: number;
  gold: number;
  xp: number;
  level: number;
  points: number;
  record: number;
  deaths: number;
}

function snapshot(s: GameState): Snapshot {
  return {
    kills: s.statistics.enemiesDefeated,
    gold: s.statistics.totalGoldEarned,
    xp: s.statistics.totalXpEarned,
    level: s.hero.level,
    points: s.hero.attributes.unspent,
    record: s.dungeon.highestFloor,
    deaths: s.statistics.deaths,
  };
}

function summarize(seconds: number, requested: number, a: Snapshot, b: Snapshot): OfflineSummary {
  return {
    seconds,
    capped: requested >= OFFLINE_CAP_SECONDS,
    enemiesDefeated: b.kills - a.kills,
    gold: b.gold - a.gold,
    xp: b.xp - a.xp,
    levelsGained: b.level - a.level,
    attributePoints: b.points - a.points,
    floorsGained: b.record - a.record,
    deaths: b.deaths - a.deaths,
    recordBefore: a.record,
    recordAfter: b.record,
    newRank: rankPromotion(a.record, b.record)?.name ?? null,
  };
}

/** Synchronous run (tests, tools). */
export function runOfflineSync(engine: GameEngine, seconds: number): OfflineSummary {
  const steps = Math.floor(Math.max(0, Math.min(seconds, OFFLINE_CAP_SECONDS)) / GameConfig.simulationStep);
  const before = snapshot(engine.state);
  for (let i = 0; i < steps; i++) engine.step(GameConfig.simulationStep);
  return summarize(steps * GameConfig.simulationStep, seconds, before, snapshot(engine.state));
}

/**
 * Batched run for the browser: yields between batches and reports progress
 * (0..1). Produces exactly the same state as `runOfflineSync`.
 */
export async function runOffline(
  engine: GameEngine,
  seconds: number,
  onProgress: (ratio: number) => void = () => undefined,
  yieldFn: () => Promise<void> = () => new Promise((r) => setTimeout(r, 0)),
): Promise<OfflineSummary> {
  const steps = Math.floor(Math.max(0, Math.min(seconds, OFFLINE_CAP_SECONDS)) / GameConfig.simulationStep);
  const before = snapshot(engine.state);
  let done = 0;
  while (done < steps) {
    const n = Math.min(OFFLINE_BATCH_STEPS, steps - done);
    for (let i = 0; i < n; i++) engine.step(GameConfig.simulationStep);
    done += n;
    onProgress(done / steps);
    if (done < steps) await yieldFn();
  }
  return summarize(steps * GameConfig.simulationStep, seconds, before, snapshot(engine.state));
}

/** "2 h 15 min", "45 min", "1 min". */
export function formatDuration(seconds: number): string {
  const total = Math.floor(seconds / 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h && m) return `${h} h ${m} min`;
  if (h) return `${h} h`;
  return `${Math.max(1, m)} min`;
}
