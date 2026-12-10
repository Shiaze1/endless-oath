import { STAT_KEYS, type StatModifiers, type Stats } from '../characters/Stats';
import { getClass } from '../classes/classData';
import type { ClassId } from '../classes/ClassTypes';
import { applyStats, createCombatant, restoreCombatant } from '../combat/Combatant';
import { stepAttacker, stepDuel, type CombatHooks } from '../combat/CombatEngine';
import type { Combatant } from '../combat/CombatTypes';
import { createDungeonState, resetFloorProgress } from '../dungeon/Dungeon';
import { crowdFactor, planFloor, rewardShare, type HordeSpawn, type HordeState } from '../dungeon/horde';
import { addGold, createWallet } from '../economy/Wallet';
import { createEnemy, enemyGoldReward, enemyXpReward } from '../enemies/EnemyFactory';
import { getEnemyDefinition } from '../enemies/enemyData';
import { createAttributeState, pointsForLevel } from '../progression/Attributes';
import { addExperience } from '../progression/Experience';
import { computeHeroStats } from '../progression/HeroStats';
import { BOSS, LEVEL_CAP } from '../rpg/balance';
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
    // V1.10: a save from before the horde (one enemy at a time) restarts the current floor with waves
    if (!state.combat.horde) {
      state.dungeon.killsOnFloor = 0;
      if (state.combat.phase === 'fighting') {
        state.combat.enemy = null;
        state.combat.boss = false;
        state.combat.phase = 'spawning';
        state.combat.phaseTimer = GameConfig.phases.spawnDelay;
      }
    }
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
    if (!isPlayable(to) || !rpg.heroes[to].unlocked) return { ok: false, reason: `${HERO_NAMES[to]} ainda não pode ser usado(a).` };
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
    this.clearField();
    this.state.dungeon.killsOnFloor = 0;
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
    this.clearField();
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
          const boss = t.boss ? b.extras.bossDamagePct : 0;
          return { attack: a.stats[b.offense], defense: mage ? t.stats.magicDefense : t.stats.defense, multiplier: b.damageCoef * (1 + mark) * (1 + boss) };
        }
        // V1.10: each extra enemy on the field lowers everyone's attack (V1.7 §4: simultaneous attackers multiply damage)
        const crowd = crowdFactor(this.enemiesOnField().length);
        return { attack: a.stats.attack, defense: t.stats.defense, multiplier: (a.boss ? 1 - b.extras.bossReductionPct : 1) * crowd };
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

  // ------------------------------------------------------------------ horde (V1.10)
  /** Enemies on the field: the target first, then the others in order of arrival. */
  enemiesOnField(): Combatant[] {
    const { enemy, horde } = this.state.combat;
    const out = enemy && enemy.alive ? [enemy] : [];
    if (horde) for (const o of horde.others) if (o.alive) out.push(o);
    return out;
  }

  private clearField(): void {
    const { combat } = this.state;
    combat.enemy = null;
    combat.boss = false;
    delete combat.horde;
  }

  /** Walk ended: the floor's waves start. */
  private spawnEnemy(): void {
    const { combat, dungeon } = this.state;
    combat.horde = { floor: dungeon.floor, elapsed: 0, nextWave: 0, others: [] };
    combat.enemy = null;
    combat.phase = 'fighting';
    combat.phaseTimer = 0;
    this.state.hero.combatant.attackTimer = 0;
    this.spawnDueWaves(combat.horde);
  }

  private makeEnemy(spawn: HordeSpawn, floor: number): Combatant {
    const enemy = createEnemy(spawn.enemyId, floor);
    const diff = difficultyById(this.state.rpg.portal.difficulty);
    const hpMult = diff.hp * (spawn.boss ? BOSS.hp : 1);
    const atkMult = diff.attack * (spawn.boss ? BOSS.attack : 1);
    if (hpMult !== 1 || atkMult !== 1 || spawn.boss) {
      enemy.stats = { ...enemy.stats, maxHp: Math.round(enemy.stats.maxHp * hpMult), attack: enemy.stats.attack * atkMult, defense: enemy.stats.defense * (spawn.boss ? BOSS.defense : 1) };
      enemy.hp = enemy.stats.maxHp;
    }
    if (spawn.boss) {
      enemy.boss = true;
      enemy.name = `${enemy.name} Ancião`;
    }
    return enemy;
  }

  /** Brings in every wave that is due (by time, or at once when the field is empty). */
  private spawnDueWaves(h: HordeState): void {
    const plan = planFloor(h.floor);
    const { combat } = this.state;
    while (h.nextWave < plan.waves.length && (h.elapsed >= plan.waves[h.nextWave]!.at || this.enemiesOnField().length === 0)) {
      for (const spawn of plan.waves[h.nextWave]!.spawns) {
        const enemy = this.makeEnemy(spawn, h.floor);
        if (!combat.enemy || !combat.enemy.alive) {
          combat.enemy = enemy;
          this.skills.newEnemy();
          this.events.emit('combat:target', { enemyId: enemy.id });
        } else h.others.push(enemy);
        this.events.emit('enemy:spawned', enemy.boss ? { enemy, boss: true } : { enemy });
      }
      h.nextWave++;
    }
    combat.boss = this.enemiesOnField().some((e) => e.boss === true);
  }

  private stepFight(dt: number): void {
    const hero = this.state.hero.combatant;
    const { combat } = this.state;
    const h = combat.horde;
    if (!h) {
      this.enterPhase('spawning', GameConfig.phases.spawnDelay);
      return;
    }
    const plan = planFloor(h.floor);
    h.elapsed += dt;
    if (h.elapsed >= plan.limit) {
      this.onFloorTimeout();
      return;
    }
    this.spawnDueWaves(h);
    const enemy = combat.enemy;
    if (!enemy) {
      this.onFloorCleared();
      return;
    }
    const b = this._build;
    if (b.skills.length) {
      const power = hero.stats[b.offense] * (enemy.boss ? 1 + b.extras.bossDamagePct : 1);
      const magic = b.offense === 'magicPower';
      for (const cast of this.skills.step(dt, b.skills, {
        hero,
        enemy,
        others: h.others,
        defenseOf: (c) => (magic ? c.stats.magicDefense : c.stats.defense),
        rng: this.rng,
        power,
        enemyDefense: magic ? enemy.stats.magicDefense : enemy.stats.defense,
        skillPower: b.extras.skillPowerPct + b.extras.skillDamagePct,
        cdr: b.extras.cdr,
        manaRegen: b.extras.manaRegen,
        isBoss: enemy.boss === true,
      })) {
        this.events.emit('skill:cast', cast);
      }
    }
    if (enemy.alive) for (const result of stepDuel(hero, enemy, dt, this.rng, this.hooks)) this.events.emit('combat:attack', result);
    for (const o of h.others) {
      if (!hero.alive) break;
      for (const result of stepAttacker(o, hero, dt, this.rng, this.hooks)) this.events.emit('combat:attack', result);
    }
    // deaths: rewards for each, then the next in line becomes the target
    for (const e of [enemy, ...h.others]) {
      if (e.alive) continue;
      this.events.emit('combat:death', { entityId: e.id, side: 'enemy' });
      this.rewardKill(e, h.floor);
    }
    h.others = h.others.filter((o) => o.alive);
    if (!enemy.alive) {
      combat.enemy = h.others.shift() ?? null;
      if (combat.enemy) this.skills.newEnemy();
      this.events.emit('combat:target', { enemyId: combat.enemy?.id ?? null });
    }
    combat.boss = this.enemiesOnField().some((e) => e.boss === true);
    if (!hero.alive) {
      this.events.emit('combat:death', { entityId: hero.id, side: 'hero' });
      this.onHeroDefeated();
      return;
    }
    if (!combat.enemy) {
      if (h.nextWave >= plan.waves.length) this.onFloorCleared();
      else this.spawnDueWaves(h);
    }
  }

  /** Gold and XP of one kill: the floor's common enemy reward × the enemy's HP share (same reward per HP as the classic format). */
  private rewardKill(enemy: Combatant, floor: number): void {
    const { statistics, rpg, dungeon } = this.state;
    const slime = getEnemyDefinition('green_slime');
    const diff = difficultyById(rpg.portal.difficulty);
    const share = rewardShare(enemy.definitionId ?? 'green_slime') * (enemy.boss ? 3 : 1);
    const gold = Math.max(1, Math.round(enemyGoldReward(slime.baseGold, floor) * share * diff.reward * (1 + this._build.extras.goldPct)));
    const xp = Math.max(1, Math.round(enemyXpReward(slime.baseXp, floor) * share * diff.reward * (1 + this._build.extras.xpPct)));
    addGold(this.state.wallet, gold);
    statistics.enemiesDefeated++;
    statistics.totalGoldEarned += gold;
    statistics.totalXpEarned += xp;
    dungeon.killsOnFloor++;
    this.events.emit('rewards:granted', { gold, xp, enemyName: enemy.name });
    this.grantExperience(xp);
  }

  private onFloorCleared(): void {
    const { dungeon, rpg, combat } = this.state;
    const clearedFloor = combat.horde?.floor ?? dungeon.floor;
    const wasBoss = planFloor(clearedFloor).waves.some((w) => w.spawns.some((s) => s.boss));
    this.clearField();
    dungeon.floor = clearedFloor + 1;
    dungeon.killsOnFloor = 0;
    dungeon.highestFloor = Math.max(dungeon.highestFloor, dungeon.floor);
    if (GameConfig.dungeon.healOnFloorClear) {
      const hero = this.state.hero.combatant;
      hero.hp = hero.stats.maxHp;
      hero.mana = hero.stats.maxMana;
    }
    this.onFloorClearedRpg(clearedFloor, wasBoss);
    if (rpg.portal.mode === 'repeat') dungeon.floor = clearedFloor;
    this.events.emit('floor:cleared', { clearedFloor, newFloor: dungeon.floor });
    this.enterPhase('victory', GameConfig.phases.victoryDelay);
  }

  /** Time ran out: the floor restarts. No death, no chest, no other penalty (V1.7 §4). */
  private onFloorTimeout(): void {
    const floor = this.state.combat.horde?.floor ?? this.state.dungeon.floor;
    this.clearField();
    this.skills.newEnemy();
    this.state.dungeon.killsOnFloor = 0;
    const hero = this.state.hero.combatant;
    hero.hp = hero.stats.maxHp;
    hero.mana = hero.stats.maxMana;
    this.events.emit('floor:timeout', { floor });
    this.events.emit('combat:target', { enemyId: null });
    this.enterPhase('spawning', GameConfig.phases.spawnDelay);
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
    this.clearField();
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
