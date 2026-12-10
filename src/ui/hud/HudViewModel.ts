import { STAT_LABELS, type StatKey, type Stats } from '../../characters/Stats';
import { HERO_CLASS_NAMES, HERO_NAMES } from '../../rpg/items';
import type { GameState } from '../../core/GameState';
import { enemiesRequired } from '../../dungeon/Dungeon';
import { planFloor } from '../../dungeon/horde';
import { displayedRegionForFloor, worldRegionForFloor } from '../../dungeon/worldMap';
import { xpToNextLevel } from '../../progression/Experience';
import { rankForRecord, type RankProgress } from '../../progression/Ranks';

/**
 * Pure adapter between the real GameState and the DOM HUD. It reads only;
 * it never creates a second state, clock or RNG. Values are clamped and
 * guarded against NaN/Infinity so the UI can never show broken numbers.
 */
export type HealthTone = 'healthy' | 'warning' | 'critical';

export interface EnvironmentSnapshot {
  phaseName: string;
  weatherName: string;
  timeOfDayName: string;
  qualityLabel: string;
}

export interface HudSource {
  state: Readonly<GameState>;
  speed: number;
  environment?: EnvironmentSnapshot | null;
  /** Unspent attribute points (Phase 2); 0 while the system is unavailable. */
  attributePoints?: number;
}

export interface MeterView {
  value: number;
  max: number;
  ratio: number;
  text: string;
}

export interface HudView {
  /** Class of the hero in the field ("Guerreiro", "Arqueira"). */
  className: string;
  /** Name of the hero in the field ("Dárion", "Nyra"). */
  heroName: string;
  level: number;
  hp: MeterView & { tone: HealthTone };
  xp: MeterView;
  enemy: null | { name: string; level: number; hp: MeterView & { tone: HealthTone } };
  /** V1.10: waves of the floor (dots), enemies waiting behind the target and the floor timer. */
  horde: { wave: number; waves: number; cleared: number; behind: number; timeLeft: number; limit: number; timeText: string };
  gold: number;
  goldText: string;
  floor: number;
  record: number;
  kills: number;
  killsTarget: number;
  mapLabel: string;
  mapName: string;
  /** Floors of the current map: position and size (for the progress bar). */
  mapFloor: number;
  mapFloors: number | null;
  mapRatio: number;
  /** Honest note when the floor belongs to a map that is not produced yet. */
  mapNote: string | null;
  rank: RankProgress;
  rankNext: string;
  phaseName: string;
  weatherName: string;
  timeOfDayName: string;
  qualityLabel: string;
  speed: number;
  objective: string;
  attributePoints: number;
  attributes: ReadonlyArray<{ key: StatKey; label: string; value: string }>;
}

export function finite(n: number, fallback = 0): number {
  return Number.isFinite(n) ? n : fallback;
}

export function ratio(value: number, max: number): number {
  return max > 0 && Number.isFinite(max) ? Math.max(0, Math.min(1, finite(value) / max)) : 0;
}

export function healthTone(value: number, max: number): HealthTone {
  const r = ratio(value, max);
  return r <= 0.25 ? 'critical' : r <= 0.5 ? 'warning' : 'healthy';
}

const NUMBER = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

export function formatInt(n: number): string {
  return NUMBER.format(Math.floor(Math.max(0, finite(n))));
}

function meter(value: number, max: number): MeterView {
  const v = Math.max(0, finite(value));
  const m = Math.max(0, finite(max));
  return { value: v, max: m, ratio: ratio(v, m), text: `${formatInt(Math.ceil(v))} / ${formatInt(m)}` };
}

export const HUD_ATTRIBUTES: readonly StatKey[] = ['maxHp', 'attack', 'defense', 'critChance', 'dodgeChance', 'attackSpeed'];

export function formatStatValue(key: StatKey, stats: Stats): string {
  const v = finite(stats[key]);
  switch (key) {
    case 'critChance':
    case 'dodgeChance':
      return `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
    case 'critMultiplier':
      return `${Math.round(v * 100)}%`;
    case 'attackSpeed':
      return `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/s`;
    default:
      return formatInt(Math.round(v));
  }
}

export function buildHudView(src: HudSource): HudView {
  const { hero, dungeon, wallet, combat } = src.state;
  const c = hero.combatant;
  const level = Math.max(1, Math.floor(finite(hero.level, 1)));
  const floor = Math.max(1, Math.floor(finite(dungeon.floor, 1)));
  const record = Math.max(floor, Math.floor(finite(dungeon.highestFloor, 1)));
  const killsTarget = enemiesRequired(floor);
  const kills = Math.max(0, Math.min(killsTarget, Math.floor(finite(dungeon.killsOnFloor))));
  const hp = meter(c.hp, c.stats.maxHp);
  const enemy = combat.enemy && combat.enemy.alive ? combat.enemy : null;

  const target = worldRegionForFloor(floor);
  const shown = displayedRegionForFloor(floor);
  const mapFloors = shown.maxFloor === null ? null : shown.maxFloor - shown.minFloor + 1;
  const mapFloor = floor - shown.minFloor + 1;
  const rank = rankForRecord(record);
  const remaining = killsTarget - kills;
  const env = src.environment;

  const plan = planFloor(floor);
  const h = combat.horde;
  const behind = h ? h.others.filter((o) => o.alive).length : 0;
  const onField = (enemy ? 1 : 0) + behind;
  const entered = h ? Math.min(plan.waves.length, h.nextWave) : 0;
  const timeLeft = Math.max(0, plan.limit - finite(h?.elapsed ?? 0));
  const horde = {
    wave: Math.max(1, entered),
    waves: plan.waves.length,
    cleared: Math.max(0, entered - (onField > 0 ? 1 : 0)),
    behind,
    timeLeft,
    limit: plan.limit,
    timeText: `${Math.floor(timeLeft / 60)}:${String(Math.floor(timeLeft % 60)).padStart(2, '0')}`,
  };

  return {
    horde,
    className: HERO_CLASS_NAMES[src.state.rpg?.activeHero ?? 'warrior'],
    heroName: HERO_NAMES[src.state.rpg?.activeHero ?? 'warrior'],
    level,
    hp: { ...hp, tone: healthTone(hp.value, hp.max) },
    xp: meter(hero.xp, xpToNextLevel(level)),
    enemy: enemy
      ? (() => {
          const m = meter(enemy.hp, enemy.stats.maxHp);
          return { name: enemy.name, level: floor, hp: { ...m, tone: healthTone(m.value, m.max) } };
        })()
      : null,
    gold: Math.max(0, finite(wallet.gold)),
    goldText: formatInt(wallet.gold),
    floor,
    record,
    kills,
    killsTarget,
    mapLabel: `MAPA ${String(shown.index).padStart(2, '0')} — ${shown.name.toUpperCase()}`,
    mapName: shown.name,
    mapFloor: Math.min(mapFloor, mapFloors ?? mapFloor),
    mapFloors,
    mapRatio: mapFloors === null ? 0 : ratio(mapFloor, mapFloors),
    mapNote: target.id !== shown.id ? `${target.name} (andares ${target.minFloor}${target.maxFloor ? `–${target.maxFloor}` : '+'}) em produção.` : null,
    rank,
    rankNext: rank.next ? `${rank.next.name} no andar ${formatInt(rank.next.minFloor)}` : 'Patente máxima alcançada',
    phaseName: env?.phaseName ?? '—',
    weatherName: env?.weatherName ?? '—',
    timeOfDayName: env?.timeOfDayName ?? '—',
    qualityLabel: env?.qualityLabel ?? '—',
    speed: src.speed,
    objective: `Derrotar ${remaining} ${remaining === 1 ? 'inimigo' : 'inimigos'} para chegar ao andar ${floor + 1}`,
    attributePoints: Math.max(0, Math.floor(finite(src.attributePoints ?? 0))),
    // V1.9: a Maga ataca com Poder mágico; o painel mostra o atributo de ataque do herói em campo
    attributes: HUD_ATTRIBUTES.map((k) => (k === 'attack' && src.state.rpg?.activeHero === 'mage' ? 'magicPower' : k)).map((key) => ({ key, label: STAT_LABELS[key], value: formatStatValue(key, c.stats) })),
  };
}
