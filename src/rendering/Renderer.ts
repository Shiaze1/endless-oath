import { heroAppearance } from '../characters/heroAppearance';
import type { CharacterAnimation, ProjectileKind, SheetEffect } from '../characters/sheets/CharacterSheetTypes';
import type { CharacterSheetLibrary, LoadedSheet } from '../characters/sheets/CharacterSheetLibrary';
import { animationDuration, frameTime, sampleFrame } from '../characters/sheets/sheetLayout';
import type { AttackResult, Combatant } from '../combat/CombatTypes';
import type { GameEngine } from '../core/GameEngine';
import { enemiesRequired } from '../dungeon/Dungeon';
import { BACKDROP_TILE_WIDTH, renderBackdropTile, TORCH_POSITIONS } from './background';
import { drawCombatHud, REWARD_FEED_LIFE, type RewardFeedEntry } from './CombatHud';
import { PROJECTILE_STYLES, projectileSprite } from './effects/projectiles';
import { entryClip, SkillVfxLayer } from './effects/skillVfx';
import { EnvironmentRenderer } from './environment/EnvironmentRenderer';
import type { QualityLevel } from './environment/EnvironmentTypes';
import { drawText } from './pixelFont';
import { getCharacterSprite, getSprite, type AnimationFrame, type SpriteSheet } from './sprites';

/** Logical height of the combat strip. Width adapts to the container. */
export const VIEW_HEIGHT = 90;
/** Logical ground line: the parallax art ground (300 of 360 art px) at 1 logical px = 4 art px. */
const GROUND_Y = 75;
/** Art px per logical px (environment textures are 360 art px tall). */
export const ART_PER_LOGICAL = 4;
const SPRITE_SCALE = 2;
/** V1.10: distance between enemies in the line (logical px) and how fast they step forward. */
const ENEMY_SPACING = 30;
/** The floor boss is drawn 1.5× larger. */
const BOSS_SCALE = 1.5;
const SQUISHY = new Set(['green_slime', 'vine_larva']);
const ENEMY_STEP_SPEED = 40;
const MIN_VIEW_WIDTH = 180;
const MAX_VIEW_WIDTH = 720;
const MIN_SCALE = 2;
const MAX_SCALE = 6;

const ATTACK_TIME = 0.22;
const HIT_TIME = 0.16;
const DEATH_TIME = 0.7;
/** Boards play the whole death animation, then fade (enemies) over this time. */
const BOARD_DEATH_FADE = 0.35;
const SPAWN_TIME = 0.5;
const SLASH_TIME = 0.14;
/** Safety net: a shot that has not landed after this long resolves anyway. */
const PROJECTILE_MAX_LIFE = 1.2;
/** Hits up to this share of max HP are shown as blocked (shield/armour); pure presentation. */
const BLOCK_SHARE = 0.06;
/** The hero runs while more than this much of the way to the next encounter is left. */
const RUN_SPACINGS = 0.45;

interface Visual {
  id: string;
  side: Combatant['side'];
  facing: 1 | -1;
  attackT: number;
  hitT: number;
  deathT: number;
  spawnT: number;
  dying: boolean;
  /** One-shot board animation (attack/hurt) and its elapsed time; presentation only. */
  action: CharacterAnimation | null;
  actionTime: number;
  deathTime: number;
  /** V1.10: enemies stand in a line; x is their current logical position (eases to their slot). */
  x: number;
  sprite: string;
  /** Floor boss: drawn larger (presentation only). */
  boss: boolean;
}

interface FloatingText {
  text: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  scale: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface Slash {
  x: number;
  y: number;
  life: number;
  crit: boolean;
}

interface Projectile {
  kind: ProjectileKind;
  attackerId: string;
  /** Game seconds until the release frame. */
  delay: number;
  launched: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  effect: SheetEffect;
  /** Hit already resolved by the engine, shown on arrival. */
  result: AttackResult;
  /** The target died from this hit: its death waits for the arrival. */
  kill: boolean;
  trailT: number;
}

interface Banner {
  text: string;
  sub: string;
  life: number;
  color: string;
}

/**
 * Picks an integer logical pixel scale `s` and logical width for a container.
 * The environment art is drawn at k = s·dpr/4 device px per art px; integer
 * k ≥ 1 keeps the PNG pixels crisp, so those scales are preferred, then the
 * smallest k ≥ 1, then the largest available k (small screens).
 */
export function computeViewport(cssWidth: number, dpr = 1, maxCssHeight = Infinity): { scale: number; width: number; artScale: number } {
  let best: { scale: number; width: number; artScale: number } | null = null;
  let bestRank = Infinity;
  for (let s = MIN_SCALE; s <= MAX_SCALE; s++) {
    const fit = Math.floor(cssWidth / s);
    if (s > MIN_SCALE && (fit < MIN_VIEW_WIDTH || VIEW_HEIGHT * s > maxCssHeight)) break;
    const width = Math.max(MIN_VIEW_WIDTH, Math.min(MAX_VIEW_WIDTH, fit));
    const k = (s * dpr) / ART_PER_LOGICAL;
    const integer = k >= 1 && Math.abs(k - Math.round(k)) < 1e-6;
    // Lower rank wins: integer k (smallest), then k ≥ 1 (smallest), then the largest k.
    const rank = integer ? k : k >= 1 ? 100 + k : 1000 - k;
    if (rank < bestRank) {
      bestRank = rank;
      best = { scale: s, width, artScale: k };
    }
  }
  return best ?? { scale: MIN_SCALE, width: MIN_VIEW_WIDTH, artScale: (MIN_SCALE * dpr) / ART_PER_LOGICAL };
}

export interface RendererOptions {
  quality: QualityLevel;
  /** false when the DOM HUD (V1.6 shell) shows names and bars: never draw both. */
  canvasHud?: boolean;
  baseUrl: string;
  seed: number;
  /** Approved character boards; without one the procedural sprite is drawn. */
  sheets?: CharacterSheetLibrary;
}

/**
 * Draws the persistent combat strip. It only represents events already
 * resolved by the engine and never changes game state.
 */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly backdrop: HTMLCanvasElement;
  readonly environment: EnvironmentRenderer;
  private width = 320;
  private scale = 3;
  private hero: Visual;
  /** V1.10: every enemy on the field (target first), plus the ones still fading out. */
  private enemies: Visual[] = [];
  private texts: FloatingText[] = [];
  private particles: Particle[] = [];
  private slashes: Slash[] = [];
  private projectiles: Projectile[] = [];
  /** V1.9: efeitos das habilidades (só leitura do motor). */
  readonly vfx = new SkillVfxLayer();
  private feed: RewardFeedEntry[] = [];
  private banner: Banner | null = null;
  private time = 0;
  private walkTime = 0;
  private snapCamera = true;
  private debugCamera: number | null = null;
  private readonly canvasHud: boolean;
  private readonly sheets: CharacterSheetLibrary | null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly engine: GameEngine,
    options: RendererOptions,
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.backdrop = renderBackdropTile(VIEW_HEIGHT, GROUND_Y);
    this.environment = new EnvironmentRenderer(options.seed, options.quality, options.baseUrl);
    this.canvasHud = options.canvasHud ?? true;
    this.sheets = options.sheets ?? null;
    this.hero = this.makeVisual(engine.state.hero.combatant, 1);
    this.hero.spawnT = 0;
    engine.enemiesOnField().forEach((e, i) => {
      const v = this.makeVisual(e, -1);
      v.spawnT = 0;
      v.x = this.slotX(i);
      this.enemies.push(v);
    });
    this.subscribe();
    this.vfx.preload(engine.build.skills.map((s) => s.def.id));
  }

  /** Adapts the strip to the available CSS width, keeping integer pixel scaling. */
  resize(cssWidth: number, maxCssHeight = Infinity): void {
    const dpr = window.devicePixelRatio || 1;
    const { scale, width } = computeViewport(cssWidth, dpr, maxCssHeight);
    this.width = width;
    this.scale = scale;
    this.canvas.width = Math.round(width * scale * dpr);
    this.canvas.height = Math.round(VIEW_HEIGHT * scale * dpr);
    this.canvas.style.width = `${width * scale}px`;
    this.canvas.style.height = `${VIEW_HEIGHT * scale}px`;
  }

  /** Movimento reduzido do sistema: efeitos de habilidade mais discretos. */
  private get reducedMotion(): boolean {
    return typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  }

  private get heroX(): number {
    return Math.round(this.width * 0.32);
  }

  private get enemyX(): number {
    return Math.round(this.width * 0.56);
  }

  /** Logical x of the i-th place in the enemy line (0 = the target, nearest the hero). */
  private slotX(i: number): number {
    return Math.min(this.width - 8, this.enemyX + i * ENEMY_SPACING);
  }

  private targetVisual(): Visual | null {
    const id = this.engine.state.combat.enemy?.id;
    const v = id ? this.enemies.find((e) => e.id === id) : undefined;
    return v && !v.dying ? v : null;
  }

  /** The line follows the engine's order; when the front one falls, the others step forward. */
  private layoutEnemies(dt: number): void {
    const order = this.engine.enemiesOnField().map((e) => e.id);
    for (const v of this.enemies) {
      if (v.dying) continue;
      const i = order.indexOf(v.id);
      if (i < 0) continue;
      const to = this.slotX(i);
      const step = ENEMY_STEP_SPEED * dt;
      v.x = Math.abs(to - v.x) <= step ? to : v.x + Math.sign(to - v.x) * step;
    }
    // drawing order = engine order (target first), dying ones keep their place at the end
    this.enemies.sort((a, b) => (a.dying ? 99 : order.indexOf(a.id)) - (b.dying ? 99 : order.indexOf(b.id)));
  }

  private makeVisual(c: Combatant, facing: 1 | -1): Visual {
    return { id: c.id, side: c.side, facing, attackT: 0, hitT: 0, deathT: 0, spawnT: SPAWN_TIME, dying: false, action: null, actionTime: 0, deathTime: 0, x: 0, sprite: c.sprite, boss: c.boss === true };
  }

  private visualFor(id: string): Visual | null {
    if (this.hero.id === id) return this.hero;
    return this.enemies.find((e) => e.id === id) ?? null;
  }

  private xOf(v: Visual): number {
    return v.side === 'hero' ? this.heroX : v.x;
  }

  private subscribe(): void {
    const ev = this.engine.events;
    ev.on('enemy:spawned', ({ enemy }) => {
      const v = this.makeVisual(enemy, -1);
      v.x = this.slotX(this.enemies.filter((e) => !e.dying).length);
      this.enemies.push(v);
    });
    ev.on('combat:target', () => this.vfx.clear('target'));
    ev.on('floor:timeout', () => {
      this.enemies = [];
      this.projectiles = [];
      this.vfx.clear('all');
      this.banner = { text: 'TEMPO ESGOTADO', sub: 'O ANDAR RECOMEÇA', life: 2, color: '#ffb347' };
    });
    ev.on('skill:cast', ({ skillId }) => {
      this.vfx.cast(skillId);
      // pose de entrada (não interrompe morte nem outra ação de golpe em curso)
      const board = this.boardFor(this.hero);
      const clip = board ? entryClip(board.def, skillId) : null;
      if (clip && !this.hero.dying) {
        this.hero.action = clip;
        this.hero.actionTime = 0;
      }
    });
    ev.on('hero:switched', () => {
      this.vfx.clear('all');
      this.projectiles = [];
      this.vfx.preload(this.engine.build.skills.map((s) => s.def.id));
    });
    ev.on('rpg:changed', () => this.vfx.preload(this.engine.build.skills.map((s) => s.def.id)));
    ev.on('combat:attack', (r) => {
      if (r.targetId === this.hero.id) this.vfx.heroHit(this.engine.skills);
      const attacker = this.visualFor(r.attackerId);
      const target = this.visualFor(r.targetId);
      let effect: SheetEffect | undefined;
      let anim: CharacterAnimation = 'attack';
      if (attacker) {
        const board = this.boardFor(attacker);
        // Critical hits play the board's skill row (when it has one) with its stronger effect.
        if (board && r.crit && board.def.animations.skill) anim = 'skill';
        attacker.attackT = ATTACK_TIME;
        attacker.action = anim;
        attacker.actionTime = 0;
        effect = board?.def.effects?.[anim === 'skill' ? 'skill' : 'attack'];
        if (board && effect && target) {
          // The shot leaves the weapon on its release frame; the hit shows when it lands.
          this.projectiles.push({
            kind: effect.kind,
            attackerId: attacker.id,
            delay: frameTime(board.def, anim, effect.releaseFrame),
            launched: false,
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            age: 0,
            effect,
            result: r,
            kill: false,
            trailT: 0,
          });
          return;
        }
      }
      this.applyHit(r, false);
    });
    ev.on('combat:death', ({ entityId }) => {
      // A shot still in the air carries the death with it.
      const pending = this.projectiles.find((p) => p.result.targetId === entityId);
      if (pending) {
        pending.kill = true;
        return;
      }
      this.applyDeath(entityId);
    });
    ev.on('rewards:granted', ({ gold, xp }) => {
      this.feed.push({ gold, xp, life: REWARD_FEED_LIFE });
      if (this.feed.length > 4) this.feed.shift();
    });
    ev.on('hero:levelUp', ({ level }) => {
      this.addText(`NÍVEL ${level}!`, this.heroX, GROUND_Y - 58, '#7bd389', 1, 1.6);
      this.burst(this.heroX, GROUND_Y - 18, '#7bd389', 14);
    });
    ev.on('floor:cleared', ({ newFloor }) => {
      this.banner = { text: `ANDAR ${newFloor}`, sub: 'ANDAR CONCLUÍDO', life: 1.8, color: '#ffd23f' };
    });
    ev.on('hero:defeated', () => {
      this.vfx.clear('all');
      this.banner = { text: 'DERROTADO', sub: 'VOLTANDO AO INÍCIO DO ANDAR', life: 2.4, color: '#ff6b6b' };
    });
    ev.on('hero:revived', () => {
      this.projectiles = [];
      this.vfx.clear('all');
      this.hero = this.makeVisual(this.engine.state.hero.combatant, 1);
      this.enemies = [];
      this.snapCamera = true;
    });
  }

  /** Hit feedback on the target: number, flash and pose (hurt, block or dodge). */
  private applyHit(r: AttackResult, fromProjectile: boolean, impact?: string): void {
    const target = this.visualFor(r.targetId);
    if (!target) return;
    const tx = this.xOf(target);
    const x = tx + (Math.random() * 8 - 4);
    const y = GROUND_Y - 46;
    const board = this.boardFor(target);
    if (r.dodged) {
      if (target.action !== 'attack' && target.action !== 'skill') {
        target.action = 'dodge';
        target.actionTime = 0;
      }
      this.addText('ESQUIVA', x, y, '#9fd7ff', 1);
      return;
    }
    target.hitT = HIT_TIME;
    if (target.action !== 'attack' && target.action !== 'skill') {
      // Weak hits are taken on the shield/armour (block pose); the damage still shows.
      const maxHp = this.combatantFor(target)?.stats.maxHp ?? 0;
      const weak = !r.crit && maxHp > 0 && r.amount <= maxHp * BLOCK_SHARE;
      target.action = weak && board?.def.animations.block ? 'block' : 'hurt';
      target.actionTime = 0;
    }
    const heroHit = target === this.hero;
    if (fromProjectile) this.burst(tx + 4 * target.facing, GROUND_Y - 14, impact ?? '#f2ead8', r.crit ? 12 : 7);
    else if (!heroHit) this.slashes.push({ x: tx, y: GROUND_Y - 16, life: SLASH_TIME, crit: r.crit });
    else this.burst(tx + 6, GROUND_Y - 16, '#9be06a', 4);
    if (r.crit) {
      this.addText(String(r.amount), x, y - 6, '#ffd23f', 2);
      this.addText('CRÍTICO!', x, y + 6, '#ff9f1c', 1);
      this.burst(tx, GROUND_Y - 18, '#ffd23f', 8);
    } else {
      this.addText(String(r.amount), x, y, heroHit ? '#ff6b6b' : '#f2ead8', 1);
    }
  }

  private applyDeath(entityId: string): void {
    const v = this.visualFor(entityId);
    if (!v) return;
    v.dying = true;
    v.deathT = DEATH_TIME;
    const board = this.boardFor(v);
    if (board) {
      const anim = animationDuration(board.def, 'death');
      if (Number.isFinite(anim)) v.deathT = Math.max(DEATH_TIME, anim + BOARD_DEATH_FADE);
    }
    this.burst(this.xOf(v), GROUND_Y - 10, v === this.hero ? '#c7372f' : '#4fb04a', 16);
  }

  /** Where shots land: the target's front edge (it faces the shooter). */
  private hitX(v: Visual): number {
    return this.xOf(v) + 3 * v.facing;
  }

  private combatantFor(v: Visual): Combatant | null {
    if (v.side === 'hero') return this.engine.state.hero.combatant;
    const e = this.engine.state.combat.enemy;
    return e && e.id === v.id ? e : null;
  }

  /** Moves shots: wait for the release frame, fly to the target, then show the hit. */
  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      p.age += dt;
      const target = this.visualFor(p.result.targetId);
      const attacker = this.visualFor(p.attackerId);
      if (!p.launched) {
        p.delay -= dt;
        if (p.delay > 0) continue;
        if (!attacker || !target) {
          p.age = Infinity; // nothing to fly from/to: resolve at once
          continue;
        }
        const ox = this.xOf(attacker) + (p.effect.origin.x / ART_PER_LOGICAL) * attacker.facing;
        const oy = GROUND_Y + 1 + p.effect.origin.y / ART_PER_LOGICAL;
        const tx = this.hitX(target);
        const ty = GROUND_Y - 14;
        const len = Math.hypot(tx - ox, ty - oy) || 1;
        p.x = ox;
        p.y = oy;
        p.vx = ((tx - ox) / len) * p.effect.speed;
        p.vy = ((ty - oy) / len) * p.effect.speed;
        p.launched = true;
        continue;
      }
      const style = PROJECTILE_STYLES[p.kind];
      if (style.trail) {
        p.trailT -= dt;
        if (p.trailT <= 0) {
          p.trailT = 0.025;
          this.particles.push({ x: p.x - Math.sign(p.vx) * 3, y: p.y + (Math.random() * 4 - 2), vx: -p.vx * 0.08, vy: -10 - Math.random() * 10, life: 0.25 + Math.random() * 0.15, color: style.trail });
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (target && Math.sign(this.hitX(target) - p.x) !== Math.sign(p.vx)) p.age = Infinity;
    }
    for (const p of this.projectiles) {
      if (p.age === Infinity || p.age > PROJECTILE_MAX_LIFE) {
        this.applyHit(p.result, true, PROJECTILE_STYLES[p.kind].impact);
        if (p.kill) this.applyDeath(p.result.targetId);
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.age !== Infinity && p.age <= PROJECTILE_MAX_LIFE);
  }

  private drawProjectiles(): void {
    const ctx = this.ctx;
    for (const p of this.projectiles) {
      if (!p.launched) continue;
      const style = PROJECTILE_STYLES[p.kind];
      const img = projectileSprite(p.kind);
      const k = (1 + style.grow * Math.min(1, p.age * 3)) / ART_PER_LOGICAL;
      const w = img.width * k;
      const h = img.height * k;
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.vx < 0) ctx.scale(-1, 1);
      if (style.rotate) ctx.rotate(Math.atan2(p.vy, Math.abs(p.vx)));
      ctx.globalAlpha = style.rotate ? 1 : 0.92;
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  private addText(text: string, x: number, y: number, color: string, scale: number, life = 0.9): void {
    this.texts.push({ text, x, y, vy: -20, life, maxLife: life, color, scale });
  }

  private burst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 18 + Math.random() * 44;
      this.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 26, life: 0.45 + Math.random() * 0.35, color });
    }
  }

  /** The hero walks while the camera covers the distance to the next encounter. */
  private isWalking(): boolean {
    const phase = this.engine.state.combat.phase;
    return (phase === 'spawning' || phase === 'victory') && !this.hero.dying && this.hero.spawnT <= 0;
  }

  private isMoving(): boolean {
    return this.isWalking() && this.environment.camera.isMoving();
  }

  /** Debug only (`?envdebug`): pins the camera to a world position; null resumes progress. */
  setDebugCamera(worldX: number | null): void {
    this.debugCamera = worldX;
    if (worldX === null) this.snapCamera = true;
  }

  private logicalTransform(): void {
    const dpr = window.devicePixelRatio || 1;
    this.ctx.setTransform(this.scale * dpr, 0, 0, this.scale * dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  /** `dt` is real seconds already multiplied by the game speed. */
  render(dt: number): void {
    this.time += dt;
    this.updateEnvironment(dt);
    this.update(dt);
    const ctx = this.ctx;
    const env = this.environment;
    const state = this.engine.state;

    // 1–7: horizon, deep, background ambient, midground, midground ambient, terrain, light.
    if (env.isReady()) {
      env.begin(ctx);
      env.drawBack(ctx);
      env.drawMiddle(ctx);
      this.logicalTransform();
    } else {
      this.logicalTransform();
      this.drawBackdrop();
    }
    // 8–9: actors and combat effects.
    this.drawEntity(this.hero);
    // back to front: the far end of the line first, the target (nearest the hero) last
    for (let i = this.enemies.length - 1; i >= 0; i--) this.drawEntity(this.enemies[i]!);
    this.drawSlashes();
    this.drawProjectiles();
    this.vfx.draw(ctx, {
      heroX: this.heroX,
      enemyX: this.targetVisual() ? this.targetVisual()!.x : null,
      groundY: GROUND_Y + 1,
      scale: 1 / ART_PER_LOGICAL,
      reducedMotion: this.reducedMotion,
    });
    // 10–12: foreground, foreground ambient, screen ambient.
    if (env.isReady()) {
      env.begin(ctx);
      env.drawFront(ctx);
      this.logicalTransform();
    }
    // 13–14: combat indicators and interface.
    this.drawParticles();
    this.drawTexts();
    drawCombatHud(ctx, state, this.width, VIEW_HEIGHT, this.feed, this.canvasHud);
    this.drawBanner();
  }

  private updateEnvironment(dt: number): void {
    const env = this.environment;
    const { dungeon, combat, statistics } = this.engine.state;
    const enemiesPerFloor = enemiesRequired(dungeon.floor);
    if (this.debugCamera !== null) {
      env.camera.setTarget(this.debugCamera);
      env.camera.snap();
    } else {
      // V1.10: the hero walks between floors (the waves come to him): one encounter spacing per floor
      env.syncProgress(dungeon.floor, 0, 1, this.snapCamera);
      this.snapCamera = false;
    }
    const k = this.canvas.height / env.textureHeight;
    env.update(
      {
        floor: dungeon.floor,
        killsOnFloor: dungeon.killsOnFloor,
        enemiesPerFloor,
        gameTime: statistics.playTimeSeconds,
        dt,
        fighting: combat.phase === 'fighting',
        walking: this.isWalking() && this.debugCamera === null,
      },
      this.canvas.width / Math.max(0.0001, k),
    );
  }

  private update(dt: number): void {
    if (this.isMoving()) this.walkTime += dt;
    this.layoutEnemies(dt);
    for (const v of [this.hero, ...this.enemies]) {
      v.attackT = Math.max(0, v.attackT - dt);
      v.actionTime += dt;
      if (v.dying) v.deathTime += dt;
      v.hitT = Math.max(0, v.hitT - dt);
      v.spawnT = Math.max(0, v.spawnT - dt);
      if (v.dying) v.deathT = Math.max(0, v.deathT - dt);
    }
    this.enemies = this.enemies.filter((e) => !(e.dying && e.deathT <= 0));
    for (const t of this.texts) {
      t.y += t.vy * dt;
      t.vy *= 0.94;
      t.life -= dt;
    }
    this.texts = this.texts.filter((t) => t.life > 0);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 150 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0 && p.y < GROUND_Y + 3);
    this.updateProjectiles(dt);
    this.vfx.update(dt, this.engine.skills);
    for (const s of this.slashes) s.life -= dt;
    this.slashes = this.slashes.filter((s) => s.life > 0);
    for (const f of this.feed) f.life -= dt;
    this.feed = this.feed.filter((f) => f.life > 0);
    if (this.banner) {
      this.banner.life -= dt;
      if (this.banner.life <= 0) this.banner = null;
    }
  }

  private drawBackdrop(): void {
    const ctx = this.ctx;
    // Fallback while (or if) the biome art is unavailable: follows the same world camera.
    const scroll = this.environment.camera.x / ART_PER_LOGICAL;
    const offset = Math.floor(scroll) % BACKDROP_TILE_WIDTH;
    for (let x = -offset; x < this.width; x += BACKDROP_TILE_WIDTH) {
      ctx.drawImage(this.backdrop, x, 0);
      for (const tx of TORCH_POSITIONS) this.drawFlame(x + tx, 29);
    }
  }

  private drawFlame(x: number, y: number): void {
    if (x < -40 || x > this.width + 40) return;
    const ctx = this.ctx;
    const flicker = 0.85 + Math.sin(this.time * 13 + x * 0.3) * 0.08 + Math.sin(this.time * 7.3 + x) * 0.07;
    const glow = ctx.createRadialGradient(x, y - 3, 1, x, y - 3, 34 * flicker);
    glow.addColorStop(0, 'rgba(255,170,70,0.32)');
    glow.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 36, y - 38, 72, 72);
    const fh = Math.round(4 + flicker * 3);
    ctx.fillStyle = '#ff7a1a';
    ctx.fillRect(x - 2, y - fh, 5, fh);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(x - 1, y - fh + 2, 3, fh - 2);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(x, y - 2, 1, 1);
  }

  private spriteFor(v: Visual): SpriteSheet {
    if (v.side === 'hero') {
      const frame: AnimationFrame = this.isMoving() && Math.floor(this.walkTime / 0.16) % 2 === 1 ? 'walk' : 'idle';
      return getCharacterSprite(heroAppearance(this.engine.state.hero), frame);
    }
    return getSprite(v.sprite || 'green_slime');
  }

  private boardFor(v: Visual): LoadedSheet | null {
    if (!this.sheets) return null;
    if (v.side === 'hero') return this.sheets.heroBoard(this.engine.state.rpg.activeHero);
    return v.sprite ? this.sheets.get('enemy', v.sprite) : null;
  }

  /** Board frame for the current visual state (never affects the simulation). */
  private boardFrame(v: Visual, board: LoadedSheet): { row: number; column: number } | null {
    if (v.dying) return sampleFrame(board.def, 'death', v.deathTime);
    if (v.action) {
      const f = sampleFrame(board.def, v.action, v.actionTime);
      if (f && !f.finished) return f;
      v.action = null;
    }
    const moving = v.side === 'hero' && this.isMoving();
    if (!moving) return sampleFrame(board.def, 'idle', this.time);
    // Runs to close most of the gap, then walks into the encounter.
    const run = this.environment.camera.remainingSpacings() > RUN_SPACINGS;
    return sampleFrame(board.def, run ? 'run' : 'walk', this.walkTime);
  }

  private drawBoard(v: Visual, board: LoadedSheet, x: number, alpha: number, sinkY: number): void {
    const frame = this.boardFrame(v, board);
    if (!frame) return;
    const { def, image } = board;
    const ctx = this.ctx;
    const w = def.frameWidth / ART_PER_LOGICAL;
    const h = def.frameHeight / ART_PER_LOGICAL;
    const px = def.pivot.x / ART_PER_LOGICAL;
    const py = def.pivot.y / ART_PER_LOGICAL;
    const bodyW = def.bodyHeight / ART_PER_LOGICAL;
    ctx.globalAlpha = 0.35 * alpha;
    ctx.fillStyle = '#000';
    ctx.fillRect(Math.round(x - bodyW * 0.3), GROUND_Y, Math.round(bodyW * 0.6), 2);
    ctx.globalAlpha = alpha;
    const mirror = (def.facing === 'right') !== (v.facing === 1);
    const top = Math.round(GROUND_Y + 1 + sinkY - py);
    ctx.save();
    if (mirror) {
      ctx.translate(Math.round(x), 0);
      ctx.scale(-1, 1);
      ctx.drawImage(image, frame.column * def.frameWidth, frame.row * def.frameHeight, def.frameWidth, def.frameHeight, -px, top, w, h);
    } else {
      ctx.drawImage(image, frame.column * def.frameWidth, frame.row * def.frameHeight, def.frameWidth, def.frameHeight, Math.round(x) - px, top, w, h);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private drawEntity(v: Visual): void {
    const ctx = this.ctx;
    const board = this.boardFor(v);
    if (board) {
      let bx = this.xOf(v);
      let balpha = 1;
      // No extra lunge: the board's attack frames already carry the step forward.
      if (v.spawnT > 0) {
        const k = v.spawnT / SPAWN_TIME;
        if (v.side === 'enemy') bx += k * 70;
        balpha = 1 - k;
      }
      // The fallen hero stays down (last death frame) until revived; enemies fade after the animation.
      if (v.dying) balpha = v.side === 'hero' ? 1 : Math.min(1, v.deathT / BOARD_DEATH_FADE);
      this.drawBoard(v, board, bx, balpha, 0);
      return;
    }
    const sheet = this.spriteFor(v);
    const k = v.boss ? BOSS_SCALE : 1;
    const w = sheet.width * SPRITE_SCALE * k;
    let h = sheet.height * SPRITE_SCALE * k;
    let x = this.xOf(v);
    let alpha = 1;

    if (v.attackT > 0) x += Math.sin((1 - v.attackT / ATTACK_TIME) * Math.PI) * 14 * v.facing;
    if (v.hitT > 0) x -= (v.hitT / HIT_TIME) * 3 * v.facing;
    if (v.spawnT > 0) {
      const k = v.spawnT / SPAWN_TIME;
      if (v.side === 'enemy') x += k * 70;
      alpha = 1 - k;
    }
    if (v.dying) alpha = v.deathT / DEATH_TIME;

    let bob = 0;
    if (!v.dying) {
      if (v.side === 'enemy' && SQUISHY.has(v.sprite)) {
        // Soft bodies (slime, larva) squash rhythmically instead of bobbing.
        h += Math.round(Math.sin(this.time * 5) * 1.5) * 2;
      } else if (v.side === 'enemy') {
        bob = Math.sin(this.time * 4 + v.x) > 0.6 ? -1 : 0;
      } else if (this.isMoving()) {
        bob = Math.floor(this.walkTime / 0.16) % 2 === 0 ? 0 : -1;
      } else {
        bob = Math.round(Math.sin(this.time * 3.5)) * 0.5 > 0 ? -1 : 0;
      }
    }
    const sinkY = v.dying ? (1 - v.deathT / DEATH_TIME) * 6 : 0;
    const drawX = Math.round(x - w / 2);
    const drawY = Math.round(GROUND_Y - h + bob + sinkY + 1);

    ctx.globalAlpha = 0.35 * alpha;
    ctx.fillStyle = '#000';
    ctx.fillRect(Math.round(x - w * 0.32), GROUND_Y, Math.round(w * 0.64), 2);
    ctx.globalAlpha = alpha;
    const img = v.hitT > HIT_TIME * 0.4 ? sheet.flash : sheet.normal;
    ctx.drawImage(img, drawX, drawY, w, h);
    ctx.globalAlpha = 1;
  }

  private drawSlashes(): void {
    const ctx = this.ctx;
    for (const s of this.slashes) {
      const k = 1 - s.life / SLASH_TIME;
      const len = s.crit ? 9 : 6;
      ctx.globalAlpha = 1 - k * 0.6;
      ctx.fillStyle = s.crit ? '#ffd23f' : '#f2ead8';
      // Diagonal pixel arc that sweeps downwards.
      for (let i = -len; i <= len; i++) {
        const px = Math.round(s.x + i - 2 + k * 4);
        const py = Math.round(s.y - i + Math.abs(i) * 0.35 * (s.crit ? 1 : 0.6));
        ctx.fillRect(px, py, 2, 1);
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawParticles(): void {
    const ctx = this.ctx;
    for (const p of this.particles) {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  private drawTexts(): void {
    for (const t of this.texts) {
      drawText(this.ctx, t.text, t.x, t.y, {
        align: 'center',
        color: t.color,
        scale: t.scale,
        alpha: Math.min(1, (t.life / t.maxLife) * 2),
      });
    }
  }

  private drawBanner(): void {
    if (!this.banner) return;
    const ctx = this.ctx;
    const b = this.banner;
    const alpha = Math.min(1, b.life * 2);
    const cx = this.width / 2;
    ctx.globalAlpha = alpha * 0.7;
    ctx.fillStyle = '#0b0710';
    ctx.fillRect(0, 32, this.width, 22);
    ctx.globalAlpha = 1;
    drawText(ctx, b.text, cx, 35, { align: 'center', color: b.color, scale: 2, alpha });
    drawText(ctx, b.sub, cx, 47, { align: 'center', color: '#d8cfe0', alpha });
  }
}
