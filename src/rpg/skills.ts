import type { Combatant } from '../combat/CombatTypes';
import { calculateDamage } from '../combat/DamageCalculator';
import type { Rng } from '../core/Random';
import type { HeroId } from './items';

/**
 * Active skills (spec §7). Skills are cast automatically, in slot order, when
 * off cooldown and with enough mana. Everything runs inside the fixed 20 Hz
 * step; visuals only listen to the emitted casts.
 */
export type SkillEffect =
  | { kind: 'damage'; coef: number; hits?: number }
  | { kind: 'damage_interrupt'; coef: number; stun: number }
  | { kind: 'dot'; coefPerSecond: number; duration: number }
  | { kind: 'damage_reduction'; pct: number; duration: number }
  | { kind: 'barrier'; hpPct: number; duration: number; belowHp?: number }
  | { kind: 'retaliate'; coef: number; window: number }
  | { kind: 'slow'; pct: number; duration: number }
  | { kind: 'mark'; pct: number; duration: number }
  | { kind: 'dodge'; pp: number; duration: number };

export interface SkillDef {
  id: string;
  hero: HeroId;
  name: string;
  description: string;
  cooldown: number;
  mana: number;
  effect: SkillEffect;
  icon: string;
  /** V1.10: area skill — every other enemy on the field takes this fraction of the hit. */
  splash?: number;
}

export const SKILLS: readonly SkillDef[] = [
  { id: 'darion_oath_cut', hero: 'warrior', name: 'Corte do Juramento', description: 'Golpe que causa 180% do ataque.', cooldown: 6, mana: 6, effect: { kind: 'damage', coef: 1.8 }, icon: 'runes/cmb_swords' },
  { id: 'darion_iron_bastion', hero: 'warrior', name: 'Bastião de Ferro', description: 'Reduz o dano recebido em 25% por 3 s.', cooldown: 14, mana: 8, effect: { kind: 'damage_reduction', pct: 0.25, duration: 3 }, icon: 'runes/cmb_shield' },
  { id: 'darion_guardian_charge', hero: 'warrior', name: 'Investida do Guardião', description: '140% do ataque e interrompe o inimigo por 0,5 s.', cooldown: 9, mana: 7, effect: { kind: 'damage_interrupt', coef: 1.4, stun: 0.5 }, icon: 'runes/cmb_burst' },
  { id: 'darion_retaliation', hero: 'warrior', name: 'Retaliação', description: 'Por 5 s, o próximo golpe recebido é bloqueado (−50%) e devolve 100% do ataque.', cooldown: 12, mana: 6, effect: { kind: 'retaliate', coef: 1, window: 5 }, icon: 'runes/boss_spike' },
  { id: 'darion_last_oath', hero: 'warrior', name: 'Último Juramento', description: 'Com vida ≤ 35%: barreira de 15% da vida por 4 s.', cooldown: 25, mana: 12, effect: { kind: 'barrier', hpPct: 0.15, duration: 4, belowHp: 0.35 }, icon: 'runes/cmb_heart' },
  { id: 'selene_arcane_shard', hero: 'mage', name: 'Fragmento Arcano', description: 'Projétil que causa 170% do poder mágico.', cooldown: 5, mana: 7, effect: { kind: 'damage', coef: 1.7 }, icon: 'runes/ess_crystal' },
  { id: 'selene_time_prison', hero: 'mage', name: 'Prisão Temporal', description: 'Reduz a velocidade do inimigo em 20% por 3 s.', cooldown: 12, mana: 9, effect: { kind: 'slow', pct: 0.2, duration: 3 }, icon: 'runes/ess_hourglass' },
  { id: 'selene_astral_collapse', hero: 'mage', name: 'Colapso Astral', description: 'Causa 260% do poder mágico no alvo; os outros inimigos em campo recebem 60% disso.', cooldown: 12, mana: 14, effect: { kind: 'damage', coef: 2.6 }, splash: 0.6, icon: 'runes/ess_lotus_blue' },
  { id: 'selene_veil_barrier', hero: 'mage', name: 'Barreira do Véu', description: 'Escudo de 15% da vida por 4 s.', cooldown: 15, mana: 12, effect: { kind: 'barrier', hpPct: 0.15, duration: 4 }, icon: 'runes/ess_vortex' },
  { id: 'selene_reality_rift', hero: 'mage', name: 'Rasgo da Realidade', description: '55% do poder mágico por segundo durante 4 s.', cooldown: 18, mana: 16, effect: { kind: 'dot', coefPerSecond: 0.55, duration: 4 }, icon: 'runes/ess_lotus' },
  { id: 'nyra_shadow_arrow', hero: 'archer', name: 'Flecha Sombria', description: 'Flecha que causa 160% do ataque.', cooldown: 5, mana: 6, effect: { kind: 'damage', coef: 1.6 }, icon: 'talents/nyra_b_root' },
  { id: 'nyra_shadow_rain', hero: 'archer', name: 'Chuva de Sombras', description: '4 flechas de 45% do ataque no alvo; os outros inimigos em campo recebem 60% disso.', cooldown: 9, mana: 9, effect: { kind: 'damage', coef: 0.45, hits: 4 }, splash: 0.6, icon: 'talents/nyra_b_r3b' },
  { id: 'nyra_hunter_mark', hero: 'archer', name: 'Marca do Caçador', description: 'O alvo recebe +12% de dano por 4 s (não acumula).', cooldown: 14, mana: 8, effect: { kind: 'mark', pct: 0.12, duration: 4 }, icon: 'talents/nyra_b_r1b' },
  { id: 'nyra_abyssal_burst', hero: 'archer', name: 'Explosão Abissal', description: 'Causa 240% do ataque.', cooldown: 13, mana: 12, effect: { kind: 'damage', coef: 2.4 }, icon: 'talents/nyra_a_r1c' },
  { id: 'nyra_shadow_step', hero: 'archer', name: 'Passo Sombrio', description: '+15 p.p. de esquiva por 2 s.', cooldown: 12, mana: 8, effect: { kind: 'dodge', pp: 0.15, duration: 2 }, icon: 'talents/nyra_a_r1b' },
];
const BY_ID = new Map(SKILLS.map((s) => [s.id, s]));
export const skillDef = (id: string): SkillDef | undefined => BY_ID.get(id);

/** Rank scaling: +8% coefficient and −2% cooldown per rank above 1 (up to rank 5). */
export function skillAtRank(def: SkillDef, rank: number, coefBonus = 0): { coefMult: number; cooldown: number } {
  const r = Math.max(1, Math.min(5, rank));
  return { coefMult: (1 + 0.08 * (r - 1)) * (1 + coefBonus), cooldown: def.cooldown * (1 - 0.02 * (r - 1)) };
}

export interface ActiveSkill {
  def: SkillDef;
  rank: number;
  coefBonus: number;
}

export interface SkillContext {
  hero: Combatant;
  enemy: Combatant;
  /** V1.10: other enemies on the field (area skills splash them). */
  others?: readonly Combatant[];
  /** Defence of another enemy against this hero's offence (physical or magic). */
  defenseOf?: (c: Combatant) => number;
  rng: Rng;
  /** Offensive stat used by skills (attack or magic power) and the matching enemy defence. */
  power: number;
  enemyDefense: number;
  skillPower: number;
  cdr: number;
  manaRegen: number;
  isBoss: boolean;
}

export interface SkillCast {
  skillId: string;
  name: string;
  amount: number;
  crit: boolean;
  dodged: boolean;
}

type Timed = { left: number } & Record<string, number>;
/** Plain snapshot of the runtime, stored in GameState.combat so a reload continues identically. */
export interface SkillRuntimeData {
  cooldowns: Record<string, number>;
  buffs: Record<string, Timed>;
}
const BUFF_KEYS = ['damageReduction', 'barrier', 'retaliate', 'slow', 'stun', 'mark', 'dodge', 'dot'] as const;

/** Per-fight runtime of buffs and cooldowns (snapshotted into the save). */
export class SkillRuntime {
  cooldowns = new Map<string, number>();
  damageReduction = { pct: 0, left: 0 };
  barrier = { amount: 0, left: 0 };
  retaliate = { coef: 0, left: 0 };
  slow = { pct: 0, left: 0 };
  stun = { left: 0, immune: 0 };
  mark = { pct: 0, left: 0 };
  dodge = { pp: 0, left: 0 };
  dot = { perSecond: 0, left: 0 };

  snapshot(): SkillRuntimeData {
    const buffs: Record<string, Timed> = {};
    for (const k of BUFF_KEYS) buffs[k] = { ...(this[k] as Timed) };
    return { cooldowns: Object.fromEntries(this.cooldowns), buffs };
  }

  load(data: SkillRuntimeData | undefined): void {
    this.cooldowns = new Map();
    if (!data) return;
    for (const [id, v] of Object.entries(data.cooldowns ?? {})) if (Number.isFinite(v)) this.cooldowns.set(id, Math.max(0, v));
    for (const k of BUFF_KEYS) {
      const b = data.buffs?.[k];
      if (b && typeof b === 'object') Object.assign(this[k], b);
    }
  }

  /** Called when a new enemy appears: buffs on the enemy end, cooldowns keep running. */
  newEnemy(): void {
    this.slow.left = 0;
    this.stun.left = 0;
    this.stun.immune = 0;
    this.mark.left = 0;
    this.dot.left = 0;
  }

  /** Full reset (hero revived). Cooldowns are kept on purpose (spec: no free reset). */
  clearBuffs(): void {
    this.newEnemy();
    this.damageReduction.left = 0;
    this.barrier.left = 0;
    this.barrier.amount = 0;
    this.retaliate.left = 0;
    this.dodge.left = 0;
  }

  tick(dt: number): void {
    for (const [id, cd] of this.cooldowns) this.cooldowns.set(id, Math.max(0, cd - dt));
    for (const b of [this.damageReduction, this.barrier, this.retaliate, this.slow, this.mark, this.dodge, this.dot]) b.left = Math.max(0, b.left - dt);
    this.stun.left = Math.max(0, this.stun.left - dt);
    this.stun.immune = Math.max(0, this.stun.immune - dt);
    if (this.barrier.left <= 0) this.barrier.amount = 0;
  }

  /** Mana regen, damage over time and automatic casts for one step. */
  step(dt: number, skills: readonly ActiveSkill[], ctx: SkillContext): SkillCast[] {
    const { hero, enemy } = ctx;
    hero.mana = Math.min(hero.stats.maxMana, hero.mana + ctx.manaRegen * dt);
    this.tick(dt);
    const casts: SkillCast[] = [];
    if (this.dot.left > 0 && enemy.alive) {
      const dmg = this.dot.perSecond * dt;
      enemy.hp = Math.max(0, enemy.hp - dmg);
      if (enemy.hp <= 0) enemy.alive = false;
    }
    if (!hero.alive || !enemy.alive) return casts;
    for (const s of skills) {
      if ((this.cooldowns.get(s.def.id) ?? 0) > 0 || hero.mana < s.def.mana) continue;
      const e = s.def.effect;
      if (e.kind === 'barrier' && e.belowHp !== undefined && hero.hp > hero.stats.maxHp * e.belowHp) continue;
      if (e.kind === 'mark' && this.mark.left > 0) continue;
      const scaled = skillAtRank(s.def, s.rank, s.coefBonus);
      hero.mana -= s.def.mana;
      this.cooldowns.set(s.def.id, scaled.cooldown * (1 - ctx.cdr));
      casts.push(this.apply(s.def, e, scaled.coefMult, ctx));
      break; // one cast per step keeps casts readable and deterministic
    }
    return casts;
  }

  private hit(coef: number, ctx: SkillContext, target: Combatant = ctx.enemy): { amount: number; crit: boolean; dodged: boolean } {
    const out = calculateDamage(
      {
        attack: ctx.power,
        skillMultiplier: coef * (1 + ctx.skillPower) * (1 + (this.mark.left > 0 ? this.mark.pct : 0)),
        targetDefense: target === ctx.enemy ? ctx.enemyDefense : (ctx.defenseOf?.(target) ?? ctx.enemyDefense),
        critChance: ctx.hero.stats.critChance,
        critMultiplier: ctx.hero.stats.critMultiplier,
        dodgeChance: target.stats.dodgeChance,
      },
      () => ctx.rng.next(),
    );
    target.hp = Math.max(0, target.hp - out.amount);
    if (target.hp <= 0) target.alive = false;
    return out;
  }

  private apply(def: SkillDef, e: SkillEffect, coefMult: number, ctx: SkillContext): SkillCast {
    const cast: SkillCast = { skillId: def.id, name: def.name, amount: 0, crit: false, dodged: false };
    // Control on bosses lasts half as long, with 3 s of immunity to reapplication.
    const ctrl = (d: number): number => (ctx.isBoss ? d * 0.5 : d);
    switch (e.kind) {
      case 'damage':
      case 'damage_interrupt': {
        for (let i = 0; i < (e.kind === 'damage' ? (e.hits ?? 1) : 1) && ctx.enemy.alive; i++) {
          const r = this.hit(e.coef * coefMult, ctx);
          cast.amount += r.amount;
          cast.crit ||= r.crit;
          cast.dodged ||= r.dodged;
        }
        // V1.10: área — os outros inimigos em campo recebem uma fração (um golpe só, com defesa e esquiva próprias)
        if (def.splash && ctx.others?.length) {
          const total = e.kind === 'damage' ? e.coef * (e.hits ?? 1) : e.coef;
          for (const o of ctx.others) if (o.alive) this.hit(total * coefMult * def.splash, ctx, o);
        }
        if (e.kind === 'damage_interrupt' && this.stun.immune <= 0) {
          this.stun.left = ctrl(e.stun);
          if (ctx.isBoss) this.stun.immune = 3;
        }
        break;
      }
      case 'dot':
        this.dot = { perSecond: (ctx.power * e.coefPerSecond * coefMult * (1 + ctx.skillPower) * 100) / (100 + ctx.enemyDefense), left: e.duration };
        break;
      case 'damage_reduction':
        this.damageReduction = { pct: e.pct, left: e.duration };
        break;
      case 'barrier':
        this.barrier = { amount: ctx.hero.stats.maxHp * e.hpPct * coefMult, left: e.duration };
        break;
      case 'retaliate':
        this.retaliate = { coef: e.coef * coefMult, left: e.window };
        break;
      case 'slow':
        this.slow = { pct: e.pct, left: ctrl(e.duration) };
        break;
      case 'mark':
        this.mark = { pct: e.pct, left: e.duration };
        break;
      case 'dodge':
        this.dodge = { pp: e.pp, left: e.duration };
        break;
    }
    return cast;
  }

  /** Damage the hero actually takes (barrier, reduction, retaliation block). */
  absorb(amount: number): { amount: number; reflect: number } {
    let a = amount;
    let reflect = 0;
    if (this.retaliate.left > 0) {
      a *= 0.5;
      reflect = this.retaliate.coef;
      this.retaliate.left = 0;
    }
    if (this.damageReduction.left > 0) a *= 1 - this.damageReduction.pct;
    if (this.barrier.amount > 0) {
      const taken = Math.min(this.barrier.amount, a);
      this.barrier.amount -= taken;
      a -= taken;
    }
    return { amount: a, reflect };
  }
}
