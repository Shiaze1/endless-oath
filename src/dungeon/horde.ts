import type { Combatant } from '../combat/CombatTypes';
import { createRng } from '../core/Random';
import { ENEMIES } from '../enemies/enemyData';
import { isBossFloor } from '../rpg/balance';

/**
 * V1.10 — Horda ("Enxame com ritmo", simulado na V1.7 §4).
 *
 * Cada andar tem um plano fixo de ondas, determinístico pelo número do andar:
 * - 4 ondas de 3 inimigos, a cada 8 s × ritmo (a próxima chega antes se o campo esvaziar);
 * - um líder sozinho aos 32 s × ritmo; nos múltiplos de 10, o líder é o chefe;
 * - tempo do andar: 60 s × ritmo (chefe +50%). Estourar o tempo só recomeça o andar.
 * O plano não depende do RNG do combate, então o mesmo andar sempre tem as mesmas ondas.
 */
export interface HordeSpawn {
  enemyId: string;
  leader?: true;
  boss?: true;
}

export interface HordeWave {
  /** Segundos desde o início do andar. */
  at: number;
  spawns: HordeSpawn[];
}

export interface HordePlan {
  waves: HordeWave[];
  /** Limite de tempo do andar (s). */
  limit: number;
  /** Inimigos no andar (meta de abates). */
  total: number;
}

/** Estado salvo do andar em andamento (GameState.combat.horde). */
export interface HordeState {
  floor: number;
  elapsed: number;
  /** Próxima onda a entrar (índice em plan.waves). */
  nextWave: number;
  /** Inimigos em campo além do alvo (combat.enemy), em ordem de chegada. */
  others: Combatant[];
}

export const HORDE = {
  waves: 4,
  perWave: 3,
  gap: 8,
  leaderAt: 32,
  limit: 60,
  bossTime: 1.5,
  /** Cada inimigo extra em campo tira 15% do ataque de todos (mínimo 40%). */
  crowdPenalty: 0.15,
  crowdFloor: 0.4,
} as const;

const PACE: ReadonlyArray<[number, number]> = [[1, 1], [25, 1], [100, 2], [300, 4], [600, 7]];

/** Ritmo do andar (V1.7 §4): ×1 até o 25, ×2 no 100, ×4 no 300, ×7 no 600; interpolado em escala log. */
export function floorPace(floor: number): number {
  const f = Math.max(1, floor);
  for (let i = 1; i < PACE.length; i++) {
    const [f0, p0] = PACE[i - 1]!;
    const [f1, p1] = PACE[i]!;
    if (f <= f1) return p0 + ((p1 - p0) * Math.log(f / f0)) / Math.log(f1 / f0);
  }
  const [fa, pa] = PACE[PACE.length - 2]!;
  const [fb, pb] = PACE[PACE.length - 1]!;
  return pb * Math.pow(pb / pa, Math.log(f / fb) / Math.log(fb / fa));
}

export function crowdFactor(enemiesOnField: number): number {
  return Math.max(HORDE.crowdFloor, 1 - HORDE.crowdPenalty * Math.max(0, enemiesOnField - 1));
}

const available = (floor: number, role: string): string[] =>
  Object.values(ENEMIES).filter((e) => (e.role ?? 'common') === role && (e.minFloor ?? 1) <= floor).map((e) => e.id);

const cache = new Map<number, HordePlan>();

export function planFloor(floor: number): HordePlan {
  const f = Math.max(1, Math.floor(floor));
  const hit = cache.get(f);
  if (hit) return hit;
  const rng = createRng((Math.imul(f, 0x9e3779b1) ^ 0x51ed270b) >>> 0);
  const pace = floorPace(f);
  const agile = available(f, 'agile');
  const armored = available(f, 'armored');
  const waves: HordeWave[] = [];
  for (let w = 0; w < HORDE.waves; w++) {
    const spawns: HordeSpawn[] = [];
    for (let i = 0; i < HORDE.perWave; i++) {
      let id = 'vine_larva';
      // um lugar por onda pode virar ágil (andar 6+) ou blindado (andar 11+)
      if (i === 0 && agile.length && rng.next() < 0.4) id = agile[0]!;
      else if (i === 1 && armored.length && rng.next() < 0.25) id = armored[0]!;
      spawns.push({ enemyId: id });
    }
    waves.push({ at: w * HORDE.gap * pace, spawns });
  }
  const brutes = available(f, 'brute');
  const leaders = brutes.length ? [...brutes, ...armored] : armored.length ? armored : ['green_slime'];
  const leader = leaders[Math.floor(rng.next() * leaders.length)]!;
  const boss = isBossFloor(f);
  waves.push({ at: HORDE.leaderAt * pace, spawns: [boss ? { enemyId: leader, leader: true, boss: true } : { enemyId: leader, leader: true }] });
  const plan: HordePlan = {
    waves,
    limit: HORDE.limit * pace * (boss ? HORDE.bossTime : 1),
    total: waves.reduce((n, w) => n + w.spawns.length, 0),
  };
  cache.set(f, plan);
  return plan;
}

/**
 * Recompensa de um abate em "slimes": proporcional à vida do inimigo (Larva 0,4; Macaco 1,6).
 * Assim XP e ouro por ponto de vida derrubado são os mesmos do formato clássico, e o ganho por hora
 * não cai só porque o andar ficou mais longo.
 */
export function rewardShare(enemyId: string): number {
  const slime = ENEMIES['green_slime']!;
  const def = ENEMIES[enemyId];
  return def ? def.baseStats.maxHp / slime.baseStats.maxHp : 1;
}
