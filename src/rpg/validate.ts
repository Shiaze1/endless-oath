import { CATEGORY_IDS, HERO_IDS, isHeroId, RARITY_IDS, SLOT_CATEGORY, SLOT_IDS } from './items';
import { CHEST_STORAGE } from './loot';
import { DIFFICULTIES } from './portals';
import { RUNE_KIND_INFO, runeNode, runePointsEarned, runePointsSpent } from './runes';
import { ACTIVE_SKILL_SLOTS, INVENTORY_SIZE, STASH_SIZE } from './state';
import { talentNode, talentPointsForLevel, talentPointsSpent } from './talents';
import { pointsForLevel } from '../progression/Attributes';

/**
 * Structural validation of GameState.rpg (anti-corruption and sanity checks;
 * the server still treats the client save as untrusted for competition).
 */
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const int = (v: unknown, min = 0): v is number => num(v) && Number.isInteger(v) && v >= min;

function checkItem(it: unknown, path: string, errors: string[], ids: Set<string>): void {
  if (!isObj(it)) {
    errors.push(`${path} inválido`);
    return;
  }
  if (typeof it['id'] !== 'string' || !it['id']) errors.push(`${path}.id inválido`);
  else if (ids.has(it['id'])) errors.push(`${path}: item duplicado ${it['id']}`);
  else ids.add(it['id']);
  if (typeof it['templateId'] !== 'string') errors.push(`${path}.templateId inválido`);
  if (!(CATEGORY_IDS as readonly unknown[]).includes(it['category'])) errors.push(`${path}.category inválida`);
  if (!(RARITY_IDS as readonly unknown[]).includes(it['rarity'])) errors.push(`${path}.rarity inválida`);
  if (!int(it['itemLevel'], 1) || (it['itemLevel'] as number) > 101) errors.push(`${path}.itemLevel inválido`);
  if (it['hero'] !== null && !(typeof it['hero'] === 'string' && isHeroId(it['hero']))) errors.push(`${path}.hero inválido`);
  if (!isObj(it['base'])) errors.push(`${path}.base inválido`);
  else for (const v of Object.values(it['base'])) if (!num(v) || v < 0) errors.push(`${path}.base inválido`);
  if (!Array.isArray(it['affixes']) || it['affixes'].length > 6) errors.push(`${path}.affixes inválido`);
  else for (const a of it['affixes']) if (!isObj(a) || typeof a['stat'] !== 'string' || !num(a['value'])) errors.push(`${path}.affixes inválido`);
  for (const k of ['locked', 'favorite', 'bound']) if (typeof it[k] !== 'boolean') errors.push(`${path}.${k} inválido`);
  if (!int(it['sockets']) || !int(it['seed'])) errors.push(`${path}: sockets/seed inválidos`);
}

export function validateRpgState(rpg: unknown, heroLevel: number, highestFloor: number): string[] {
  const errors: string[] = [];
  if (!isObj(rpg)) return ['rpg ausente'];
  if (!int(rpg['version'], 1)) errors.push('rpg.version inválida');
  const ids = new Set<string>();
  const inv = rpg['inventory'];
  if (!Array.isArray(inv) || inv.length > INVENTORY_SIZE) errors.push('rpg.inventory inválido');
  else inv.forEach((it, i) => checkItem(it, `rpg.inventory[${i}]`, errors, ids));
  const stash = rpg['stash'];
  if (!Array.isArray(stash) || stash.length > STASH_SIZE) errors.push('rpg.stash inválido');
  else stash.forEach((it, i) => checkItem(it, `rpg.stash[${i}]`, errors, ids));
  if (!num(rpg['essence']) || (rpg['essence'] as number) < 0) errors.push('rpg.essence inválida');
  if (typeof rpg['activeHero'] !== 'string' || !isHeroId(rpg['activeHero'])) errors.push('rpg.activeHero inválido');

  const heroes = rpg['heroes'];
  if (!isObj(heroes)) errors.push('rpg.heroes ausente');
  else
    for (const h of HERO_IDS) {
      const hs = heroes[h];
      if (!isObj(hs)) {
        errors.push(`rpg.heroes.${h} ausente`);
        continue;
      }
      if (typeof hs['unlocked'] !== 'boolean') errors.push(`rpg.heroes.${h}.unlocked inválido`);
      if (!int(hs['level'], 1) || !num(hs['xp'])) errors.push(`rpg.heroes.${h}: nível/xp inválidos`);
      const eq = hs['equipment'];
      if (!isObj(eq)) errors.push(`rpg.heroes.${h}.equipment inválido`);
      else
        for (const [slot, it] of Object.entries(eq)) {
          if (!(SLOT_IDS as readonly string[]).includes(slot)) errors.push(`rpg.heroes.${h}: espaço desconhecido ${slot}`);
          else if (isObj(it) && it['category'] !== SLOT_CATEGORY[slot as keyof typeof SLOT_CATEGORY]) errors.push(`rpg.heroes.${h}.${slot}: categoria errada`);
          else if (isObj(it) && it['hero'] !== null && it['hero'] !== h) errors.push(`rpg.heroes.${h}.${slot}: item de outro herói`);
          checkItem(it, `rpg.heroes.${h}.equipment.${slot}`, errors, ids);
        }
      const tal = hs['talents'];
      if (!isObj(tal)) errors.push(`rpg.heroes.${h}.talents inválido`);
      else {
        for (const [id, r] of Object.entries(tal)) {
          const n = talentNode(id);
          if (!n || n.hero !== h || !int(r) || r > n.ranks) errors.push(`rpg.heroes.${h}: talento inválido ${id}`);
        }
        const lvl = h === rpg['activeHero'] ? heroLevel : (hs['level'] as number);
        if (int(lvl, 1) && talentPointsSpent(h, tal as Record<string, number>) > talentPointsForLevel(lvl)) errors.push(`rpg.heroes.${h}: talentos acima do permitido`);
      }
      const at = hs['attributes'];
      if (at !== undefined) {
        if (!isObj(at) || !int(at['unspent']) || !isObj(at['allocated'])) errors.push(`rpg.heroes.${h}.attributes inválido`);
        else if (h !== rpg['activeHero'] && int(hs['level'], 1)) {
          const total = Object.values(at['allocated'] as Record<string, unknown>).reduce<number>((a, v) => a + (int(v) ? (v as number) : 0), 0);
          if (total + (at['unspent'] as number) > pointsForLevel(hs['level'] as number)) errors.push(`rpg.heroes.${h}: pontos de atributo acima do nível`);
        }
      }
      const slots = hs['skillSlots'];
      if (!Array.isArray(slots) || slots.length > ACTIVE_SKILL_SLOTS || slots.some((s) => typeof s !== 'string')) errors.push(`rpg.heroes.${h}.skillSlots inválido`);
    }

  const runes = rpg['runes'];
  if (!isObj(runes)) errors.push('rpg.runes inválido');
  else {
    for (const [id, r] of Object.entries(runes)) {
      const n = runeNode(id);
      if (!n || !int(r) || r > RUNE_KIND_INFO[n.kind].ranks) errors.push(`rune inválida ${id}`);
    }
    if (int(rpg['record']) && runePointsSpent(runes as Record<string, number>) > runePointsEarned(rpg['record'] as number)) errors.push('runas acima do permitido');
  }

  const loot = rpg['loot'];
  if (!isObj(loot)) errors.push('rpg.loot ausente');
  else {
    for (const k of ['chestMisses', 'pityEpic', 'pityLegendary', 'nextChestId', 'rngState']) if (!int(loot[k])) errors.push(`rpg.loot.${k} inválido`);
    const chests = loot['chests'];
    if (!Array.isArray(chests) || chests.length > CHEST_STORAGE) errors.push('rpg.loot.chests inválido');
    else
      for (const c of chests)
        if (!isObj(c) || typeof c['id'] !== 'string' || !(RARITY_IDS as readonly unknown[]).includes(c['rarity']) || !int(c['floor'], 1) || !int(c['seed']) || !isHeroId(String(c['hero'])))
          errors.push('rpg.loot.chests: baú inválido');
    if (!Array.isArray(loot['bossBonus'])) errors.push('rpg.loot.bossBonus inválido');
    if (!isObj(loot['opened'])) errors.push('rpg.loot.opened inválido');
  }

  const portal = rpg['portal'];
  if (!isObj(portal)) errors.push('rpg.portal ausente');
  else {
    if (portal['mode'] !== 'advance' && portal['mode'] !== 'repeat') errors.push('rpg.portal.mode inválido');
    if (!DIFFICULTIES.some((d) => d.id === portal['difficulty'])) errors.push('rpg.portal.difficulty inválida');
    if (!isObj(portal['frontiers'])) errors.push('rpg.portal.frontiers inválido');
  }
  if (!int(rpg['prestige'])) errors.push('rpg.prestige inválido');
  if (!num(rpg['overflowXp']) || (rpg['overflowXp'] as number) < 0) errors.push('rpg.overflowXp inválido');
  if (!int(rpg['record']) || (rpg['record'] as number) > Math.max(0, highestFloor - 1)) errors.push('rpg.record inválido');
  return errors;
}
