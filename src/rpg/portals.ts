import { WORLD_REGIONS, worldRegionForFloor, type WorldRegion } from '../dungeon/worldMap';

/**
 * Portals and difficulties (spec §8). The portal returns to any floor already
 * completed, by pages of 10, without teleporting past the record. Modes:
 * advance automatically, repeat the floor; "return to the frontier" is an
 * action. Difficulties come from prestige and stay locked until the first
 * prestige exists (after floor 600 with its content ready).
 */
export type PortalMode = 'advance' | 'repeat';
export const PAGE_SIZE = 10;
export const PRESTIGE_FLOOR = 600;

export interface Difficulty {
  id: string;
  level: number;
  name: string;
  hp: number;
  attack: number;
  reward: number;
  chestBonus: number;
}

/** P2 and P4 interpolated (decision 9). */
export const DIFFICULTIES: readonly Difficulty[] = [
  { id: 'P0', level: 0, name: 'Normal', hp: 1, attack: 1, reward: 1, chestBonus: 0 },
  { id: 'P1', level: 1, name: 'Tormento', hp: 1.7, attack: 1.25, reward: 1.35, chestBonus: 0.05 },
  { id: 'P2', level: 2, name: 'Pesadelo', hp: 2.35, attack: 1.43, reward: 1.58, chestBonus: 0.075 },
  { id: 'P3', level: 3, name: 'Abissal', hp: 3, attack: 1.6, reward: 1.8, chestBonus: 0.1 },
  { id: 'P4', level: 4, name: 'Infernal', hp: 4, attack: 1.8, reward: 2.1, chestBonus: 0.125 },
  { id: 'P5', level: 5, name: 'Eterno', hp: 5, attack: 2, reward: 2.4, chestBonus: 0.15 },
];
export const difficultyById = (id: string): Difficulty => DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[0]!;

/** A difficulty needs that many prestiges. */
export function difficultyUnlocked(d: Difficulty, prestige: number): boolean {
  return d.level <= Math.max(0, prestige);
}

/** Permanent prestige bonus: +2% ATK/HP/DEF each, soft cap after 10. */
export function prestigeStatBonus(prestige: number): number {
  let sum = 0;
  for (let p = 1; p <= prestige; p++) sum += p <= 10 ? 0.02 : 0.02 / (1 + 0.1 * (p - 10));
  return sum;
}

/** Prestige requires the 600th floor completed and every region up to it available. */
export function prestigeAvailable(completed: number): { ok: true } | { ok: false; reason: string } {
  if (completed < PRESTIGE_FLOOR) return { ok: false, reason: `Conclua o andar ${PRESTIGE_FLOOR} para liberar o primeiro prestígio.` };
  if (WORLD_REGIONS.some((r) => r.maxFloor !== null && r.maxFloor <= PRESTIGE_FLOOR && r.status !== 'available'))
    return { ok: false, reason: 'O prestígio abre quando a campanha até o andar 600 estiver disponível.' };
  return { ok: true };
}

export interface Act extends WorldRegion {
  /** Last floor shown on the act's map (open-ended acts show one page past the frontier). */
  lastFloor: number;
  pages: number;
}

export function acts(frontier: number): Act[] {
  return WORLD_REGIONS.map((r) => {
    const lastFloor = r.maxFloor ?? Math.max(r.minFloor + PAGE_SIZE - 1, Math.ceil(frontier / PAGE_SIZE) * PAGE_SIZE);
    return { ...r, lastFloor, pages: Math.ceil((lastFloor - r.minFloor + 1) / PAGE_SIZE) };
  });
}

export type FloorStatus = 'completed' | 'frontier' | 'locked';

export interface PortalFloor {
  floor: number;
  status: FloorStatus;
  boss: boolean;
  current: boolean;
}

/** `frontier` = dungeon.highestFloor (the floor reached, not yet completed). */
export function floorStatus(floor: number, frontier: number): FloorStatus {
  if (floor < frontier) return 'completed';
  return floor === frontier ? 'frontier' : 'locked';
}

export function actPage(act: Act, page: number, frontier: number, current: number): PortalFloor[] {
  const start = act.minFloor + page * PAGE_SIZE;
  const out: PortalFloor[] = [];
  for (let f = start; f < start + PAGE_SIZE && f <= act.lastFloor; f++) {
    out.push({ floor: f, status: floorStatus(f, frontier), boss: f % 10 === 0, current: f === current });
  }
  return out;
}

/** Page of an act that contains `floor`. */
export function pageOf(act: Act, floor: number): number {
  return Math.max(0, Math.min(act.pages - 1, Math.floor((floor - act.minFloor) / PAGE_SIZE)));
}

export function actOf(floor: number): WorldRegion {
  return worldRegionForFloor(floor);
}

/** Travel is allowed to completed floors and to the frontier. */
export function canTravel(target: number, frontier: number): { ok: true } | { ok: false; reason: string } {
  if (!Number.isInteger(target) || target < 1) return { ok: false, reason: 'Andar inválido.' };
  if (target > frontier) return { ok: false, reason: 'Só é possível viajar para andares já alcançados.' };
  return { ok: true };
}
