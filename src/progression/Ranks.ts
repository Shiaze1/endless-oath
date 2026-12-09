/**
 * Patentes (V1.6): purely cosmetic titles computed from the HIGHEST floor ever
 * reached. They never grant combat bonuses or resources, and dying or returning
 * to an earlier floor never lowers them. Thresholds are data (direction may
 * re-map names to milestones).
 */
export interface RankDef {
  id: string;
  name: string;
  /** First floor (inclusive) of the rank. */
  minFloor: number;
  /** Emblem path relative to the site root (cut from the approved board, dark plate kept). */
  emblem: string;
}

export const RANKS: readonly RankDef[] = [
  { id: 'errante', name: 'Errante', minFloor: 1 },
  { id: 'aventureiro', name: 'Aventureiro', minFloor: 50 },
  { id: 'explorador_do_veu', name: 'Explorador do Véu', minFloor: 120 },
  { id: 'guardiao_das_ruinas', name: 'Guardião das Ruínas', minFloor: 200 },
  { id: 'cacador_do_abismo', name: 'Caçador do Abismo', minFloor: 300 },
  { id: 'arauto_carmesim', name: 'Arauto Carmesim', minFloor: 450 },
  { id: 'lorde_das_runas', name: 'Lorde das Runas', minFloor: 600 },
  { id: 'conquistador_eterno', name: 'Conquistador Eterno', minFloor: 1000 },
  { id: 'imortal_do_labirinto', name: 'Imortal do Labirinto', minFloor: 2500 },
  { id: 'lenda_infinita', name: 'Lenda Infinita', minFloor: 5000 },
].map((r) => ({ ...r, emblem: `assets/ui/patentes/${r.id}.png` }));

export interface RankProgress {
  rank: RankDef;
  index: number;
  next: RankDef | null;
  /** 0..1 progress from this rank's first floor to the next rank (1 at the maximum rank). */
  progress: number;
  /** Floors still needed for the next rank (0 at the maximum rank). */
  remaining: number;
}

function safeFloor(n: number): number {
  return Number.isFinite(n) ? Math.max(1, Math.floor(n)) : 1;
}

/** Rank for a record (highest floor reached). */
export function rankForRecord(record: number): RankProgress {
  const floor = safeFloor(record);
  let index = 0;
  for (let i = 1; i < RANKS.length; i++) {
    if (floor >= RANKS[i]!.minFloor) index = i;
    else break;
  }
  const rank = RANKS[index]!;
  const next = RANKS[index + 1] ?? null;
  if (!next) return { rank, index, next: null, progress: 1, remaining: 0 };
  const span = next.minFloor - rank.minFloor;
  return { rank, index, next, progress: Math.max(0, Math.min(1, (floor - rank.minFloor) / span)), remaining: next.minFloor - floor };
}

/**
 * Highest rank newly reached when the record goes from `before` to `after`
 * (null when no threshold was crossed). Ranks only go up: a lower `after`
 * never produces a promotion or a demotion.
 */
export function rankPromotion(before: number, after: number): RankDef | null {
  const a = rankForRecord(before).index;
  const b = rankForRecord(after).index;
  return b > a ? RANKS[b]! : null;
}
