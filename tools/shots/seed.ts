/**
 * Builds a demonstration save (mid-game Dárion) for the screenshot run.
 * Real rules only: items come from the generator, equipment/talents/runes
 * pass the same checks as in the game, and the result passes validation.
 */
import { createInitialState, GameEngine } from '../../src/core/GameEngine';
import { pointsForLevel } from '../../src/progression/Attributes';
import { generateItem, RARITY_IDS, type Item, type Rarity } from '../../src/rpg/items';
import { onFloorCleared } from '../../src/rpg/loot';
import { NODES } from '../../src/rpg/talents';
import { canRuneUp } from '../../src/rpg/runes';
import { canRankUp } from '../../src/rpg/talents';
import { addItems, equip } from '../../src/rpg/state';
import { SAVE_FORMAT, SAVE_SCHEMA_VERSION } from '../../src/save/SaveManager';
import { validateGameState } from '../../src/save/validateState';

const level = Number(process.argv[2] ?? 34);
const floor = Number(process.argv[3] ?? 53);
const s = createInitialState(20261209);
s.hero.level = level;
s.hero.attributes.unspent = pointsForLevel(level) - 30;
s.hero.attributes.allocated = { maxHp: 12, attack: 12, defense: 6 };
s.dungeon.floor = floor;
s.dungeon.highestFloor = floor;
s.rpg.record = floor - 1;
s.rpg.portal.frontiers['P0'] = floor;
s.wallet.gold = 184_350;
s.rpg.essence = 214;
s.statistics.enemiesDefeated = (floor - 1) * 5 + 3;
s.statistics.totalGoldEarned = 412_000;
s.statistics.playTimeSeconds = 6.5 * 3600;

let seed = 1000;
const mk = (rarity: Rarity, opts: Partial<Parameters<typeof generateItem>[0]> = {}): Item =>
  generateItem({ seed: seed++, itemLevel: Math.max(1, level - 3 + (seed % 5)), rarity, hero: 'warrior', ...opts });

const equipSet: Item[] = [
  mk('legendary', { templateId: 'w_sword' }),
  mk('epic', { templateId: 'o_shield' }),
  mk('epic', { category: 'armor' }),
  mk('rare', { category: 'helmet' }),
  mk('rare', { category: 'gloves' }),
  mk('epic', { category: 'boots' }),
  mk('rare', { category: 'amulet' }),
  mk('uncommon', { category: 'ring' }),
  mk('rare', { category: 'ring' }),
  mk('uncommon', { category: 'earring' }),
  mk('rare', { category: 'bracelet' }),
];
let rpg = s.rpg;
const add = addItems(rpg, equipSet);
if (!add.ok) throw new Error(add.reason);
rpg = add.state;
for (const it of equipSet) {
  const r = equip(rpg, 'warrior', level, it.id);
  if (!r.ok) throw new Error(`${it.name}: ${r.reason}`);
  rpg = r.state;
}
const weights: Rarity[] = ['common', 'common', 'common', 'uncommon', 'uncommon', 'uncommon', 'rare', 'rare', 'epic', 'legendary', 'mythic'];
const bag: Item[] = [];
for (let i = 0; i < 34; i++) bag.push(mk(weights[i % weights.length]!));
bag.push(mk('rare', { templateId: 'w_greatsword' }), mk('epic', { templateId: 'w_mace' }));
for (let i = 0; i < 9; i++) bag.push(generateItem({ seed: 9000 + i, itemLevel: level - 2 + (i % 4), rarity: 'rare', hero: 'warrior' }));
bag.push(generateItem({ seed: 7777, itemLevel: level, rarity: 'ancestral', hero: 'mage', templateId: 'w_staff' }));
bag.push(generateItem({ seed: 7778, itemLevel: level, rarity: 'epic', hero: 'archer', templateId: 'w_longbow' }));
const add2 = addItems(rpg, bag);
if (!add2.ok) throw new Error(add2.reason);
rpg = add2.state;
rpg.inventory[3] = { ...rpg.inventory[3]!, locked: true };
rpg.inventory[5] = { ...rpg.inventory[5]!, favorite: true };

// Talents: spend what the level allows, along the first branch then the second.
const talents: Record<string, number> = { ...rpg.heroes.warrior.talents };
for (const n of [...NODES.warrior]) {
  while (canRankUp('warrior', talents, n.id, level).ok && (talents[n.id] ?? 0) < Math.min(n.ranks, 2)) talents[n.id] = (talents[n.id] ?? 0) + 1;
}
rpg.heroes.warrior = { ...rpg.heroes.warrior, talents };
// Runes from the record.
const runes: Record<string, number> = {};
for (const id of ['rune.combate.0', 'rune.combate.1', 'rune.combate.2', 'rune.saque.0', 'rune.saque.1', 'rune.exploracao.0', 'rune.combate.4', 'rune.chefes.0', 'rune.essencia.0']) {
  if (canRuneUp(runes, id, rpg.record).ok) runes[id] = (runes[id] ?? 0) + 1;
}
rpg.runes = runes;
// Chests earned on the way (real roll).
let loot = rpg.loot;
for (let f = 1; f < floor; f++) loot = onFloorCleared(loot, { floor: f, hero: 'warrior', relativeBonus: 0.04, difficulty: 'P0', isBoss: f % 10 === 0, now: f * 60 }).state;
rpg.loot = loot;
rpg.updatedAt = Date.now();
s.rpg = rpg;

const engine = new GameEngine(s);
engine.state.hero.combatant.hp = engine.state.hero.combatant.stats.maxHp;
const problems = validateGameState(engine.state);
if (problems.length) throw new Error(problems.join('\n'));
const envelope = { format: SAVE_FORMAT, schemaVersion: SAVE_SCHEMA_VERSION, savedAt: Date.now(), gameVersion: 'shots', payload: { state: engine.state, settings: {} } };
process.stdout.write(JSON.stringify(envelope));
