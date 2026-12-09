import { STAT_KEYS, type StatModifiers, type Stats } from '../characters/Stats';
import { getClass } from '../classes/classData';
import type { ClassId } from '../classes/ClassTypes';
import { applyStats, createCombatant, restoreCombatant } from '../combat/Combatant';
import { stepDuel } from '../combat/CombatEngine';
import type { Combatant } from '../combat/CombatTypes';
import {
  createDungeonState,
  pickEnemyId,
  registerKill,
  resetFloorProgress,
} from '../dungeon/Dungeon';
import { addGold, createWallet } from '../economy/Wallet';
import { createEnemy, enemyGoldReward, enemyXpReward } from '../enemies/EnemyFactory';
import { getEnemyDefinition } from '../enemies/enemyData';
import { createAttributeState } from '../progression/Attributes';
import { addExperience } from '../progression/Experience';
import { computeHeroStats } from '../progression/HeroStats';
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

  constructor(public readonly state: GameState = createInitialState()) {
    this.rng = createRng(state.rngState);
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
  }

  private spawnEnemy(): void {
    const floor = this.state.dungeon.floor;
    const enemy = createEnemy(pickEnemyId(floor, this.rng), floor);
    this.state.combat.enemy = enemy;
    this.state.combat.phase = 'fighting';
    this.state.combat.phaseTimer = 0;
    this.state.hero.combatant.attackTimer = 0;
    this.events.emit('enemy:spawned', { enemy });
  }

  private stepFight(dt: number): void {
    const hero = this.state.hero.combatant;
    const enemy = this.state.combat.enemy;
    if (!enemy) {
      this.enterPhase('spawning', GameConfig.phases.spawnDelay);
      return;
    }
    for (const result of stepDuel(hero, enemy, dt, this.rng)) {
      this.events.emit('combat:attack', result);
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
    const { dungeon, statistics } = this.state;
    const def = getEnemyDefinition(enemy.definitionId ?? '');
    const gold = enemyGoldReward(def.baseGold, dungeon.floor);
    const xp = enemyXpReward(def.baseXp, dungeon.floor);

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
      this.events.emit('floor:cleared', { clearedFloor, newFloor: dungeon.floor });
    }
    this.enterPhase('victory', GameConfig.phases.victoryDelay);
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
    this.events.emit('hero:revived', { floor: this.state.dungeon.floor });
    this.enterPhase('spawning', GameConfig.phases.spawnDelay);
  }

  private grantExperience(amount: number): void {
    const hero = this.state.hero;
    const result = addExperience(hero.level, hero.xp, amount);
    hero.xp = result.xp;
    if (result.levelsGained === 0) return;

    const before = hero.combatant.stats;
    hero.level = result.level;
    hero.attributes.unspent += result.levelsGained * GameConfig.progression.attributePointsPerLevel;
    const after = computeHeroStats(getClass(hero.classId), hero.level, hero.attributes.allocated);
    applyStats(hero.combatant, after);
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
