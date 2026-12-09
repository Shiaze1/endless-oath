import { STAT_KEYS, type StatModifiers, type Stats } from '../characters/Stats';
import { getClass } from '../classes/classData';
import type { ClassId } from '../classes/ClassTypes';
import { applyStats, createCombatant, restoreCombatant } from '../combat/Combatant';
import { stepDuel, type CombatHooks } from '../combat/CombatEngine';
import type { Combatant } from '../combat/CombatTypes';
import {
  createDungeonState,
  pickEnemyId,
  enemiesRequired,
  registerKill,
  resetFloorProgress,
} from '../dungeon/Dungeon';
import { addGold, createWallet } from '../economy/Wallet';
import { createEnemy, enemyGoldReward, enemyXpReward } from '../enemies/EnemyFactory';
import { getEnemyDefinition } from '../enemies/enemyData';
import { createAttributeState, pointsForLevel } from '../progression/Attributes';
import { addExperience } from '../progression/Experience';
import { computeHeroStats } from '../progression/HeroStats';
import { BOSS, isBossFloor, LEVEL_CAP } from '../rpg/balance';
import { buildForState, type HeroBuild } from '../rpg/heroBuild';
import { onFloorCleared } from '../rpg/loot';
import { canTravel, difficultyById } from '../rpg/portals';
import { SkillRuntime } from '../rpg/skills';
import type { HeroId } from '../rpg/items';
import { HERO_NAMES } from '../rpg/items';
import { createRpgState, isPlayable, unlockPlayable } from '../rpg/state';
import { EventBus } from './EventBus';
import { GameClock } from './GameClock';
import { GameConfig } from './GameConfig';
import type { GameEvents } from './GameEvents';
import { GAME_STATE_VERSION, type GameState } from './GameState';
import { createRng, randomSeed, type Rng } from './Random';

export function createInitialState(seed: number = randomSeed(), classId: ClassId = 'warrior'): GameState {
  const classDef = getClass(classId);
  const hero: Combatant = createCombatant({
    id: 'hero',
    name: classDef.name,
    side: 'hero',
    sprite: 'hero',
    stats: computeHeroStats(classDef, 1),
  });
  return {
    version: GAME_STATE_VERSION,
    hero: { classId, level: 1, xp: 0, combatant: hero, attributes: createAttributeState() },
    wallet: createWallet(),
    dungeon: createDungeonState(),
    combat: { phase: 'spawning', phaseTimer: GameConfig.phases.spawnDelay, enemy: null },
    statistics: {
      enemiesDefeated: 0,
      deaths: 0,
      totalGoldEarned: 0,
      totalXpEarned: 0,
      playTimeSeconds: 0,
    },
    rngState: seed >>> 0,
    journeySeed: (Math.imul(seed >>> 0, 0x9e3779b1) ^ 0x5bd1e995) >>> 0,
    rpg: createRpgState(seed),
  };
}

/**
 * Orchestrates the run loop: spawn → fight → rewards → advance, and
 * defeat → revive on the last floor reached. Contains no rendering code.
 */
export class GameEngine {
  readonly events = new EventBus<GameEvents>();
  readonly clock = new GameClock();
  private rng: Rng;
  /** Per-fight skill buffs and cooldowns (not saved). */
  readonly skills = new SkillRuntime();
  private _build!: HeroBuild;
  private readonly hooks: CombatHooks;

  constructor(public readonly state: GameState = createInitialState()) {
    this.rng = createRng(state.rngState);
    this.hooks = this.createHooks();
    this.skills.load(state.combat.skills);
    unlockPlayable(state.rpg);
    this.refreshBuild();
  }

  /**
   * V1.8: puts another hero in the field. Each hero keeps its own level, XP,
   * attribute points, equipment, talents and skills; floor, record, gold,
   * chests, runes and prestige belong to the account. A hero entering for the
   * first time arrives at the level of the one leaving (with the attribute
   * points of that level unspent), so Nyra is not stuck at level 1 on a high
   * floor. The current fight restarts on the same floor (no reward, no loss).
   */
  switchHero(to: HeroId): { ok: true } | { ok: false; reason: string } {
    const { rpg, hero } = this.state;
    if (to === rpg.activeHero) return { ok: false, reason: `${HERO_NAMES[to]} já está em campo.` };
    if (!isPlayable(to) || !rpg.heroes[to].unlocked) return { ok: false, reason: `${HERO_NAMES[to]} ainda não pode ser usada: a arte de combate não está pronta.` };
    const from = rpg.activeHero;
    rpg.heroes[from] = { ...rpg.heroes[from], level: hero.level, xp: hero.xp, attributes: hero.attributes, joined: true };
    const next = rpg.heroes[to];
    if (!next.joined) {
      const level = Math.max(next.level, hero.level);
      next.level = level;
      next.xp = 0;
      next.attributes = { unspent: pointsForLevel(level), allocated: {} };
      next.joined = true;
    }
    hero.level = next.level;
    hero.xp = next.xp;
    hero.attributes = next.attributes ?? createAttributeState();
    delete next.attributes;
    rpg.activeHero = to;
    this.skills.clearBuffs();
    this.skills.newEnemy();
    this.refreshBuild();
    restoreCombatant(hero.combatant);
    this.state.combat.enemy = null;
    this.state.combat.boss = false;
    if (this.state.combat.phase !== 'defeat') this.enterPhase('spawning', GameConfig.phases.spawnDelay);
    this.events.emit('hero:switched', { from, to });
    this.events.emit('rpg:changed', { reason: 'hero' });
    return { ok: true };
  }

  /** Current hero composition (stats, extras, skills, sources). */
  get build(): HeroBuild {
    return this._build;
  }

  get isBossFight(): boolean {
    return this.state.combat.boss === true;
  }

  /**
   * Recomputes the active hero from class, level, points, equipment, talents,
   * runes and prestige, and applies it to the combatant (HP only grows by the
   * max-HP gain; it is never refilled for free).
   */
  refreshBuild(): HeroBuild {
    this._build = buildForState(this.state);
    applyStats(this.state.hero.combatant, this._build.stats);
    return this._build;
  }

  /** Travels to a floor already reached (portal). The record never changes. */
  travelTo(floor: number): { ok: true } | { ok: false; reason: string } {
    const check = canTravel(floor, this.state.dungeon.highestFloor);
    if (!check.ok) return check;
    const { dungeon, combat } = this.state;
    dungeon.floor = floor;
    dungeon.killsOnFloor = 0;
    combat.enemy = null;
    this.state.combat.boss = false;
    this.skills.newEnemy();
    if (combat.phase !== 'defeat') this.enterPhase('spawning', GameConfig.phases.spawnDelay);
    this.events.emit('rpg:changed', { reason: 'portal' });
    return { ok: true };
  }

  returnToFrontier(): { ok: true } | { ok: false; reason: string } {
    return this.travelTo(this.state.dungeon.highestFloor);
  }

  private createHooks(): CombatHooks {
    const isHero = (c: Combatant): boolean => c.side === 'hero';
    return {
      attackProfile: (a, t) => {
        const b = this._build;
        if (isHero(a)) {
          const mage = b.offense === 'magicPower';
          const mark = this.skills.mark.left > 0 ? this.skills.mark.pct : 0;
          const boss = this.state.combat.boss ? b.extras.bossDamagePct : 0;
          return { attack: a.stats[b.offense], defense: mage ? t.stats.magicDefense : t.stats.defense, multiplier: b.damageCoef * (1 + mark) * (1 + boss) };
        }
        return { attack: a.stats.attack, defense: t.stats.defense, multiplier: this.state.combat.boss ? 1 - b.extras.bossReductionPct : 1 };
      },
      dodgeBonus: (t) => (isHero(t) && this.skills.dodge.left > 0 ? this.skills.dodge.pp : 0),
      speedMultiplier: (c) => {
        if (isHero(c)) return 1;
        if (this.skills.stun.left > 0) return 0;
        return this.skills.slow.left > 0 ? 1 - this.skills.slow.pct : 1;
      },
      incoming: (target, attacker, amount) => {
        if (!isHero(target)) return amount;
        const r = this.skills.absorb(amount);
        if (r.reflect > 0 && attacker.alive) {
          const dmg = Math.max(1, Math.round(target.stats.attack * r.reflect * 100 / (100 + attacker.stats.defense)));
          attacker.hp = Math.max(0, attacker.hp - dmg);
          if (attacker.hp <= 0) attacker.alive = false;
        }
        return r.amount;
      },
      afterHit: (a, _t, result) => {
        const ls = this._build.extras.lifesteal;
        if (isHero(a) && ls > 0 && result.amount > 0) a.hp = Math.min(a.stats.maxHp, a.hp + result.amount * ls);
      },
    };
  }

  /** Real-time update from the render loop. */
  update(realSeconds: number): void {
    this.clock.advance(realSeconds, (dt) => this.step(dt));
  }

  /** Simulate an exact amount of game time (tests, offline progress). */
  simulate(seconds: number): void {
    this.clock.simulate(seconds, (dt) => this.step(dt));
  }

  /** One fixed simulation step. */
  step(dt: number): void {
    const { combat } = this.state;
    this.state.statistics.playTimeSeconds += dt;

    switch (combat.phase) {
      case 'spawning':
      case 'victory':
        combat.phaseTimer -= dt;
        if (combat.phaseTimer <= 0) this.spawnEnemy();
        break;
      case 'defeat':
        combat.phaseTimer -= dt;
        if (combat.phaseTimer <= 0) this.reviveHero();
        break;
      case 'fighting':
        this.stepFight(dt);
        break;
    }
    this.state.rngState = this.rng.getState();
    if (this._build.skills.length) this.state.combat.skills = this.skills.snapshot();
  }

  private spawnEnemy(): void {
    const { dungeon, rpg } = this.state;
    const floor = dungeon.floor;
    const enemy = createEnemy(pickEnemyId(floor, this.rng), floor);
    // Boss replaces the last enemy on multiples of 10.
    this.state.combat.boss = isBossFloor(floor) && dungeon.killsOnFloor === enemiesRequired(floor) - 1;
    const diff = difficultyById(rpg.portal.difficulty);
    const hpMult = diff.hp * (this.state.combat.boss ? BOSS.hp : 1);
    const atkMult = diff.attack * (this.state.combat.boss ? BOSS.attack : 1);
    if (hpMult !== 1 || atkMult !== 1 || this.state.combat.boss) {
      enemy.stats = { ...enemy.stats, maxHp: Math.round(enemy.stats.maxHp * hpMult), attack: enemy.stats.attack * atkMult, defense: enemy.stats.defense * (this.state.combat.boss ? BOSS.defense : 1) };
      enemy.hp = enemy.stats.maxHp;
      if (this.state.combat.boss) enemy.name = `${enemy.name} Ancião`;
    }
    this.skills.newEnemy();
    this.state.combat.enemy = enemy;
    this.state.combat.phase = 'fighting';
    this.state.combat.phaseTimer = 0;
    this.state.hero.combatant.attackTimer = 0;
    this.events.emit('enemy:spawned', this.state.combat.boss ? { enemy, boss: true } : { enemy });
  }

  private stepFight(dt: number): void {
    const hero = this.state.hero.combatant;
    const enemy = this.state.combat.enemy;
    if (!enemy) {
      this.enterPhase('spawning', GameConfig.phases.spawnDelay);
      return;
    }
    const b = this._build;
    if (b.skills.length) {
      const power = hero.stats[b.offense] * (this.state.combat.boss ? 1 + b.extras.bossDamagePct : 1);
      for (const cast of this.skills.step(dt, b.skills, {
        hero,
        enemy,
        rng: this.rng,
        power,
        enemyDefense: b.offense === 'magicPower' ? enemy.stats.magicDefense : enemy.stats.defense,
        skillPower: b.extras.skillPowerPct + b.extras.skillDamagePct,
        cdr: b.extras.cdr,
        manaRegen: b.extras.manaRegen,
        isBoss: this.isBossFight,
      })) {
        this.events.emit('skill:cast', cast);
      }
    }
    if (enemy.alive) {
      for (const result of stepDuel(hero, enemy, dt, this.rng, this.hooks)) {
        this.events.emit('combat:attack', result);
      }
    }
    if (!enemy.alive) {
      this.events.emit('combat:death', { entityId: enemy.id, side: 'enemy' });
      this.onEnemyDefeated(enemy);
    } else if (!hero.alive) {
      this.events.emit('combat:death', { entityId: hero.id, side: 'hero' });
      this.onHeroDefeated();
    }
  }

  private onEnemyDefeated(enemy: Combatant): void {
    const { dungeon, statistics, rpg } = this.state;
    const def = getEnemyDefinition(enemy.definitionId ?? '');
    const diff = difficultyById(rpg.portal.difficulty);
    const bossMult = this.state.combat.boss ? 3 : 1;
    const gold = Math.round(enemyGoldReward(def.baseGold, dungeon.floor) * diff.reward * bossMult * (1 + this._build.extras.goldPct));
    const xp = Math.round(enemyXpReward(def.baseXp, dungeon.floor) * diff.reward * bossMult * (1 + this._build.extras.xpPct));
    const wasBoss = this.isBossFight;
    this.state.combat.boss = false;

    addGold(this.state.wallet, gold);
    statistics.enemiesDefeated++;
    statistics.totalGoldEarned += gold;
    statistics.totalXpEarned += xp;
    this.events.emit('rewards:granted', { gold, xp, enemyName: enemy.name });
    this.grantExperience(xp);

    const clearedFloor = dungeon.floor;
    if (registerKill(dungeon)) {
      if (GameConfig.dungeon.healOnFloorClear) {
        const hero = this.state.hero.combatant;
        hero.hp = hero.stats.maxHp;
        hero.mana = hero.stats.maxMana;
      }
      this.onFloorClearedRpg(clearedFloor, wasBoss);
      if (rpg.portal.mode === 'repeat') dungeon.floor = clearedFloor;
      this.events.emit('floor:cleared', { clearedFloor, newFloor: dungeon.floor });
    }
    this.enterPhase('victory', GameConfig.phases.victoryDelay);
  }

  /** Chest roll, record and frontier bookkeeping for one valid floor clear. */
  private onFloorClearedRpg(clearedFloor: number, boss: boolean): void {
    const { rpg, dungeon } = this.state;
    const diff = difficultyById(rpg.portal.difficulty);
    if (diff.id === 'P0') rpg.record = Math.max(rpg.record, clearedFloor);
    rpg.portal.frontiers[diff.id] = Math.max(rpg.portal.frontiers[diff.id] ?? 1, dungeon.highestFloor);
    const res = onFloorCleared(rpg.loot, {
      floor: clearedFloor,
      hero: rpg.activeHero,
      relativeBonus: this._build.extras.chestPct + diff.chestBonus,
      difficulty: diff.id,
      isBoss: boss,
      now: Math.round(this.state.statistics.playTimeSeconds),
    });
    rpg.loot = res.state;
    if (res.gained.length) this.events.emit('loot:chest', { chests: res.gained, chance: res.chance });
  }

  private onHeroDefeated(): void {
    this.state.statistics.deaths++;
    this.events.emit('hero:defeated', { floor: this.state.dungeon.floor });
    this.enterPhase('defeat', GameConfig.phases.defeatDelay);
  }

  private reviveHero(): void {
    // Gold, XP, level and items are preserved; only floor progress restarts.
    resetFloorProgress(this.state.dungeon);
    restoreCombatant(this.state.hero.combatant);
    this.state.combat.enemy = null;
    this.state.combat.boss = false;
    this.skills.clearBuffs();
    this.events.emit('hero:revived', { floor: this.state.dungeon.floor });
    this.enterPhase('spawning', GameConfig.phases.spawnDelay);
  }

  private grantExperience(amount: number): void {
    const hero = this.state.hero;
    const result = addExperience(hero.level, hero.xp, amount, LEVEL_CAP);
    hero.xp = result.xp;
    this.state.rpg.overflowXp += result.overflow;
    if (result.levelsGained === 0) return;

    const before = hero.combatant.stats;
    hero.level = result.level;
    hero.attributes.unspent += result.levelsGained * GameConfig.progression.attributePointsPerLevel;
    const after = this.refreshBuild().stats;
    this.events.emit('hero:levelUp', { level: hero.level, gains: diffStats(before, after) });
  }

  private enterPhase(phase: GameState['combat']['phase'], duration: number): void {
    this.state.combat.phase = phase;
    this.state.combat.phaseTimer = duration;
  }
}

function diffStats(before: Stats, after: Stats): StatModifiers {
  const gains: StatModifiers = {};
  for (const key of STAT_KEYS) {
    const delta = after[key] - before[key];
    if (Math.abs(delta) > 1e-9) gains[key] = delta;
  }
  return gains;
}
