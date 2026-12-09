import { STAT_KEYS } from '../characters/Stats';
import { CLASSES } from '../classes/classData';
import { GAME_STATE_VERSION, type GameState } from '../core/GameState';
import { getEnemyDefinition } from '../enemies/enemyData';
import { ATTRIBUTE_KEYS, pointsForLevel } from '../progression/Attributes';
import { validateRpgState } from '../rpg/validate';

/**
 * Runtime validation of a GameState read from storage. Returns readable
 * problems (empty = valid). Nothing loaded from disk reaches the engine
 * without passing here.
 */
const PHASES = new Set(['spawning', 'fighting', 'victory', 'defeat']);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const nonNeg = (v: unknown): v is number => num(v) && v >= 0;
const int = (v: unknown, min = 0): v is number => num(v) && Number.isInteger(v) && v >= min;
const uint32 = (v: unknown): v is number => int(v) && v <= 0xffffffff;

function checkCombatant(c: unknown, path: string, errors: string[]): void {
  if (!isObj(c)) {
    errors.push(`${path}: ausente`);
    return;
  }
  if (typeof c['id'] !== 'string' || !c['id']) errors.push(`${path}.id inválido`);
  if (typeof c['name'] !== 'string') errors.push(`${path}.name inválido`);
  if (c['side'] !== 'hero' && c['side'] !== 'enemy') errors.push(`${path}.side inválido`);
  if (typeof c['sprite'] !== 'string') errors.push(`${path}.sprite inválido`);
  if (typeof c['alive'] !== 'boolean') errors.push(`${path}.alive inválido`);
  if (!nonNeg(c['attackTimer'])) errors.push(`${path}.attackTimer inválido`);
  const stats = c['stats'];
  if (!isObj(stats)) {
    errors.push(`${path}.stats ausente`);
    return;
  }
  for (const k of STAT_KEYS) if (!nonNeg(stats[k])) errors.push(`${path}.stats.${k} inválido`);
  if (num(stats['maxHp']) && stats['maxHp'] <= 0) errors.push(`${path}.stats.maxHp deve ser > 0`);
  if (!nonNeg(c['hp']) || (num(stats['maxHp']) && (c['hp'] as number) > (stats['maxHp'] as number) + 1e-6)) errors.push(`${path}.hp inválido`);
  if (!nonNeg(c['mana']) || (num(stats['maxMana']) && (c['mana'] as number) > (stats['maxMana'] as number) + 1e-6)) errors.push(`${path}.mana inválido`);
  if (c['definitionId'] !== undefined && typeof c['definitionId'] !== 'string') errors.push(`${path}.definitionId inválido`);
}

export function validateGameState(value: unknown): string[] {
  const errors: string[] = [];
  if (!isObj(value)) return ['estado ausente'];
  if (value['version'] !== GAME_STATE_VERSION) errors.push(`versão ${String(value['version'])} (esperado ${GAME_STATE_VERSION})`);

  const hero = value['hero'];
  if (!isObj(hero)) errors.push('hero ausente');
  else {
    if (typeof hero['classId'] !== 'string' || !(hero['classId'] in CLASSES)) errors.push('hero.classId desconhecido');
    if (!int(hero['level'], 1) || (hero['level'] as number) > 100_000) errors.push('hero.level inválido');
    if (!nonNeg(hero['xp'])) errors.push('hero.xp inválido');
    checkCombatant(hero['combatant'], 'hero.combatant', errors);
    const attrs = hero['attributes'];
    if (!isObj(attrs)) errors.push('hero.attributes ausente');
    else {
      if (!int(attrs['unspent'])) errors.push('hero.attributes.unspent inválido');
      const alloc = attrs['allocated'];
      if (!isObj(alloc)) errors.push('hero.attributes.allocated ausente');
      else {
        let total = 0;
        for (const [k, v] of Object.entries(alloc)) {
          if (!(ATTRIBUTE_KEYS as readonly string[]).includes(k)) errors.push(`atributo desconhecido ${k}`);
          else if (!int(v)) errors.push(`hero.attributes.allocated.${k} inválido`);
          else total += v;
        }
        // Points can never exceed what the level granted (anti-tampering sanity check).
        if (int(hero['level'], 1) && int(attrs['unspent']) && total + (attrs['unspent'] as number) > pointsForLevel(hero['level'] as number)) {
          errors.push('pontos de atributo acima do permitido para o nível');
        }
      }
    }
  }

  const wallet = value['wallet'];
  if (!isObj(wallet) || !nonNeg(wallet['gold'])) errors.push('wallet.gold inválido');

  const dungeon = value['dungeon'];
  if (!isObj(dungeon)) errors.push('dungeon ausente');
  else {
    if (!int(dungeon['floor'], 1)) errors.push('dungeon.floor inválido');
    if (!int(dungeon['highestFloor'], 1)) errors.push('dungeon.highestFloor inválido');
    if (int(dungeon['floor'], 1) && int(dungeon['highestFloor'], 1) && dungeon['highestFloor'] < dungeon['floor']) errors.push('recorde menor que o andar atual');
    if (!int(dungeon['killsOnFloor'])) errors.push('dungeon.killsOnFloor inválido');
  }

  const combat = value['combat'];
  if (!isObj(combat)) errors.push('combat ausente');
  else {
    if (typeof combat['phase'] !== 'string' || !PHASES.has(combat['phase'])) errors.push('combat.phase inválida');
    if (!num(combat['phaseTimer'])) errors.push('combat.phaseTimer inválido');
    if (combat['enemy'] !== null) {
      checkCombatant(combat['enemy'], 'combat.enemy', errors);
      const id = isObj(combat['enemy']) ? combat['enemy']['definitionId'] : undefined;
      if (typeof id === 'string') {
        try {
          getEnemyDefinition(id);
        } catch {
          errors.push(`inimigo desconhecido ${id}`);
        }
      }
    }
    if (combat['phase'] === 'fighting' && combat['enemy'] === null) errors.push('combate sem inimigo');
    if (combat['boss'] !== undefined && typeof combat['boss'] !== 'boolean') errors.push('combat.boss inválido');
    const sk = combat['skills'];
    if (sk !== undefined && (!isObj(sk) || !isObj(sk['cooldowns']) || !isObj(sk['buffs']))) errors.push('combat.skills inválido');
  }

  const stats = value['statistics'];
  if (!isObj(stats)) errors.push('statistics ausente');
  else for (const k of ['enemiesDefeated', 'deaths', 'totalGoldEarned', 'totalXpEarned', 'playTimeSeconds']) if (!nonNeg(stats[k])) errors.push(`statistics.${k} inválido`);

  if (!uint32(value['rngState'])) errors.push('rngState inválido');
  if (!uint32(value['journeySeed'])) errors.push('journeySeed inválido');
  const level = isObj(hero) && int(hero['level'], 1) ? (hero['level'] as number) : 1;
  const highest = isObj(dungeon) && int(dungeon['highestFloor'], 1) ? (dungeon['highestFloor'] as number) : 1;
  errors.push(...validateRpgState(value['rpg'], level, highest));
  return errors;
}

export function isValidGameState(value: unknown): value is GameState {
  return validateGameState(value).length === 0;
}
