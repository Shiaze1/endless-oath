import type { GameState } from '../core/GameState';
import { addStats, makeStats, scaleModifiers, type StatModifiers, type Stats } from '../characters/Stats';
import { getClass } from '../classes/classData';
import { attributeModifiers, type AttributeState } from '../progression/Attributes';
import { CAPS, manaRegen } from './balance';
import { archetypeForWeapon, HERO_IDS, itemStats, type Archetype, type HeroId, type Item, type ItemStat, type SlotId } from './items';
import { prestigeStatBonus } from './portals';
import { runeBonuses, type RuneRanks } from './runes';
import { skillAtRank, skillDef, type ActiveSkill } from './skills';
import { talentBonuses, type TalentRanks } from './talents';

/**
 * Hero stat composition (spec §3 pipeline): class base + level growth +
 * attribute points + item flats → multipliers grouped additively per category
 * (items, runes, talents, prestige) → caps. Extras that the saved `Stats`
 * schema does not carry (lifesteal, CDR, boss damage…) are returned beside it.
 */
interface HeroBase {
  base: Stats;
  growth: StatModifiers;
}

/** Selene and Nyra are not playable yet; their bases are provisional and only shown in previews. */
const BASES: Record<HeroId, () => HeroBase> = {
  warrior: () => ({ base: getClass('warrior').baseStats, growth: getClass('warrior').growthPerLevel }),
  mage: () => ({
    base: makeStats({ maxHp: 90, maxMana: 60, attack: 0, magicPower: 13, defense: 3, magicDefense: 5, attackSpeed: 0.9, critChance: 0.05, critMultiplier: 1.5, moveSpeed: 1 }),
    growth: { maxHp: 10, maxMana: 4, magicPower: 2.4, defense: 0.8, magicDefense: 1 },
  }),
  archer: () => ({
    base: makeStats({ maxHp: 100, maxMana: 40, attack: 12, defense: 4, magicDefense: 3, attackSpeed: 1.1, critChance: 0.08, critMultiplier: 1.6, dodgeChance: 0.03, moveSpeed: 1 }),
    growth: { maxHp: 12, maxMana: 2.5, attack: 2.3, defense: 1, magicDefense: 0.6 },
  }),
};

export interface HeroExtras {
  lifesteal: number;
  cdr: number;
  manaRegen: number;
  bossDamagePct: number;
  bossReductionPct: number;
  skillPowerPct: number;
  skillDamagePct: number;
  barrierPct: number;
  xpPct: number;
  goldPct: number;
  chestPct: number;
  essencePct: number;
  sellPct: number;
  synthGoldPct: number;
}

export interface StatSource {
  source: string;
  value: number;
  unit: 'flat' | 'pct' | 'pp';
}

export interface HeroBuild {
  hero: HeroId;
  stats: Stats;
  extras: HeroExtras;
  archetype: Archetype | null;
  /** Basic attack damage multiplier and the offensive stat it uses. */
  damageCoef: number;
  offense: 'attack' | 'magicPower';
  skills: ActiveSkill[];
  sources: Partial<Record<string, StatSource[]>>;
  expectedDps: number;
}

export interface BuildInput {
  hero: HeroId;
  level: number;
  attributes?: AttributeState['allocated'];
  equipment: Partial<Record<SlotId, Item>>;
  talents: TalentRanks;
  skillSlots?: readonly string[];
  runes: RuneRanks;
  prestige: number;
}

const pctKeys: Partial<Record<ItemStat, keyof HeroExtras>> = {
  lifesteal: 'lifesteal',
  cdr: 'cdr',
  bossDamagePct: 'bossDamagePct',
};

export function computeBuild(input: BuildInput): HeroBuild {
  const { base, growth } = BASES[input.hero]();
  const lv = Math.max(0, Math.floor(input.level) - 1);
  const sources: HeroBuild['sources'] = {};
  const note = (key: string, source: string, value: number, unit: StatSource['unit'] = 'flat'): void => {
    if (!value) return;
    (sources[key] ??= []).push({ source, value, unit });
  };
  const growthMods = scaleModifiers(growth, lv);
  const attrMods = attributeModifiers(input.attributes ?? {});
  for (const k of Object.keys(base) as (keyof Stats)[]) {
    note(k, 'Base da classe', base[k]);
    note(k, `Crescimento (nível ${input.level})`, growthMods[k] ?? 0);
    note(k, 'Pontos de atributo', attrMods[k] ?? 0);
  }
  let s = addStats(base, growthMods, attrMods);

  // Item flats and percent stats.
  const extras: HeroExtras = {
    lifesteal: 0, cdr: 0, manaRegen: 0, bossDamagePct: 0, bossReductionPct: 0, skillPowerPct: 0, skillDamagePct: 0, barrierPct: 0,
    xpPct: 0, goldPct: 0, chestPct: 0, essencePct: 0, sellPct: 0, synthGoldPct: 0,
  };
  let aspdPct = 0;
  let manaRegenPct = 0;
  const flat: StatModifiers = {};
  for (const item of Object.values(input.equipment)) {
    if (!item) continue;
    for (const [k, v] of Object.entries(itemStats(item)) as [ItemStat, number][]) {
      const src = item.name;
      if (k === 'attackSpeedPct') {
        aspdPct += v;
        note('attackSpeed', src, v, 'pct');
      } else if (k === 'manaRegenPct') {
        manaRegenPct += v;
        note('manaRegen', src, v, 'pct');
      } else if (k === 'critChance' || k === 'critMultiplier' || k === 'dodgeChance') {
        flat[k] = (flat[k] ?? 0) + v;
        note(k, src, v, 'pp');
      } else if (pctKeys[k]) {
        extras[pctKeys[k]!] += v;
        note(pctKeys[k]!, src, v, k === 'bossDamagePct' ? 'pct' : 'pp');
      } else {
        const key = k as keyof Stats;
        flat[key] = (flat[key] ?? 0) + v;
        note(key, src, v);
      }
    }
  }
  s = addStats(s, flat);

  // Archetype.
  const weapon = input.equipment.mainhand?.weapon;
  const archetype = weapon ? archetypeForWeapon(weapon) : null;
  const ab = archetype?.bonus ?? {};

  // Multipliers by category (additive inside, multiplied across).
  const runes = runeBonuses(input.runes);
  const tal = talentBonuses(input.hero, input.talents);
  const t = tal.stats;
  const prest = prestigeStatBonus(input.prestige);
  const atkPct = (t.attackPct ?? 0) + runes.attackPct + prest;
  const magPct = (t.magicPct ?? 0) + runes.attackPct + prest;
  const hpPct = (t.hpPct ?? 0) + runes.hpPct + prest;
  const defPct = (t.defPct ?? 0) + runes.defPct + prest + (ab.defensePct ?? 0);
  note('attack', 'Runas', runes.attackPct, 'pct');
  note('attack', 'Talentos', t.attackPct ?? 0, 'pct');
  note('magicPower', 'Talentos', t.magicPct ?? 0, 'pct');
  note('magicPower', 'Runas', runes.attackPct, 'pct');
  note('maxHp', 'Runas', runes.hpPct, 'pct');
  note('maxHp', 'Talentos', t.hpPct ?? 0, 'pct');
  note('defense', 'Runas', runes.defPct, 'pct');
  note('defense', 'Talentos', t.defPct ?? 0, 'pct');
  note('defense', archetype?.name ?? 'Arquétipo', ab.defensePct ?? 0, 'pct');
  for (const k of ['attack', 'magicPower', 'maxHp', 'defense'] as const) note(k, 'Prestígio', prest, 'pct');

  s.attack *= 1 + atkPct;
  s.magicPower *= 1 + magPct;
  s.maxHp *= 1 + hpPct;
  s.defense *= 1 + defPct;
  s.magicDefense *= 1 + defPct;
  s.critChance += (t.critPp ?? 0) + (ab.critPp ?? 0);
  s.critMultiplier += t.critMultPp ?? 0;
  s.dodgeChance += (t.dodgePp ?? 0) + (ab.dodgePp ?? 0);
  note('critChance', 'Talentos', t.critPp ?? 0, 'pp');
  note('critChance', archetype?.name ?? 'Arquétipo', ab.critPp ?? 0, 'pp');
  note('critMultiplier', 'Talentos', t.critMultPp ?? 0, 'pp');
  note('dodgeChance', 'Talentos', t.dodgePp ?? 0, 'pp');
  note('dodgeChance', archetype?.name ?? 'Arquétipo', ab.dodgePp ?? 0, 'pp');
  aspdPct += t.aspdPct ?? 0;
  note('attackSpeed', 'Talentos', t.aspdPct ?? 0, 'pct');
  s.attackSpeed = s.attackSpeed * (1 + aspdPct) * (archetype?.speedCoef ?? 1);
  if (archetype && archetype.speedCoef !== 1) note('attackSpeed', archetype.name, archetype.speedCoef - 1, 'pct');

  // Caps.
  s.critChance = Math.min(CAPS.crit, s.critChance);
  s.dodgeChance = Math.min(CAPS.dodge, s.dodgeChance);
  s.critMultiplier = Math.min(CAPS.critMultiplier, s.critMultiplier);
  s.attackSpeed = Math.min(CAPS.attackSpeed, s.attackSpeed);

  extras.lifesteal = Math.min(CAPS.lifesteal, extras.lifesteal + (t.lifestealPp ?? 0));
  extras.cdr = Math.min(CAPS.cdr, extras.cdr + (t.cdrPp ?? 0));
  note('lifesteal', 'Talentos', t.lifestealPp ?? 0, 'pp');
  note('cdr', 'Talentos', t.cdrPp ?? 0, 'pp');
  manaRegenPct += (t.manaRegenPct ?? 0) + (ab.manaRegenPct ?? 0);
  note('manaRegen', 'Talentos', t.manaRegenPct ?? 0, 'pct');
  note('manaRegen', archetype?.name ?? 'Arquétipo', ab.manaRegenPct ?? 0, 'pct');
  extras.manaRegen = manaRegen(input.hero, input.level) * (1 + manaRegenPct);
  extras.bossDamagePct += (t.bossDmgPct ?? 0) + runes.bossDmgPct;
  note('bossDamagePct', 'Talentos', t.bossDmgPct ?? 0, 'pct');
  note('bossDamagePct', 'Runas', runes.bossDmgPct, 'pct');
  extras.bossReductionPct = Math.min(0.5, runes.bossDrPct);
  extras.skillPowerPct = (t.skillPowerPct ?? 0) + (ab.skillPowerPct ?? 0);
  extras.skillDamagePct = ab.skillDamagePct ?? 0;
  extras.barrierPct = ab.barrierPct ?? 0;
  extras.xpPct = runes.xpPct;
  extras.goldPct = runes.goldPct;
  extras.chestPct = runes.chestPct;
  extras.essencePct = runes.essencePct;
  extras.sellPct = runes.sellPct;
  extras.synthGoldPct = runes.synthGoldPct;

  // Active skills: chosen slots first, then any learned skill, max 5.
  const learned = new Map(tal.skills.map((sk) => [sk.id, sk]));
  const order = [...(input.skillSlots ?? []).filter((id) => learned.has(id)), ...tal.skills.map((sk) => sk.id)];
  const skills: ActiveSkill[] = [];
  for (const id of order) {
    if (skills.length >= 5 || skills.some((x) => x.def.id === id)) continue;
    const l = learned.get(id)!;
    skills.push({ def: skillDef(id)!, rank: l.rank, coefBonus: l.coefBonus });
  }

  const offense = input.hero === 'mage' ? 'magicPower' : 'attack';
  const damageCoef = archetype?.damageCoef ?? 1;
  const build: HeroBuild = { hero: input.hero, stats: s, extras, archetype, damageCoef, offense, skills, sources, expectedDps: 0 };
  build.expectedDps = expectedDps(build);
  return build;
}

/**
 * Expected DPS against an enemy without defence: basic attacks plus damaging
 * skills limited by cooldown and mana income.
 */
export function expectedDps(b: HeroBuild): number {
  const power = b.stats[b.offense];
  const critFactor = 1 + b.stats.critChance * (b.stats.critMultiplier - 1);
  const basic = power * b.damageCoef * b.stats.attackSpeed * critFactor;
  let skill = 0;
  let manaPerSec = 0;
  for (const s of b.skills) {
    const e = s.def.effect;
    const { coefMult, cooldown } = skillAtRank(s.def, s.rank, s.coefBonus);
    const cd = cooldown * (1 - b.extras.cdr);
    let coef = 0;
    if (e.kind === 'damage') coef = e.coef * (e.hits ?? 1);
    else if (e.kind === 'damage_interrupt') coef = e.coef;
    else if (e.kind === 'dot') coef = e.coefPerSecond * e.duration;
    if (!coef) continue;
    skill += (power * coef * coefMult * (1 + b.extras.skillPowerPct + b.extras.skillDamagePct) * critFactor) / cd;
    manaPerSec += s.def.mana / cd;
  }
  const manaFactor = manaPerSec > 0 ? Math.min(1, b.extras.manaRegen / manaPerSec) : 1;
  return Math.round((basic + skill * manaFactor) * 10) / 10;
}

export const isPlayableHero = (h: HeroId): boolean => h === 'warrior';
export const ALL_HEROES = HERO_IDS;

/** Build of the active hero straight from a GameState (attribute screen, admin edits). */
export function buildForState(state: Pick<GameState, 'hero' | 'rpg'>): HeroBuild {
  const { hero, rpg } = state;
  const h = rpg.heroes[rpg.activeHero];
  return computeBuild({
    hero: rpg.activeHero,
    level: hero.level,
    attributes: hero.attributes.allocated,
    equipment: h.equipment,
    talents: h.talents,
    skillSlots: h.skillSlots,
    runes: rpg.runes,
    prestige: rpg.prestige,
  });
}
