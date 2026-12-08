import { heroAppearance } from '../characters/heroAppearance';
import type { Combatant } from '../combat/CombatTypes';
import type { GameEngine } from '../core/GameEngine';
import { BACKDROP_TILE_WIDTH, renderBackdropTile, TORCH_POSITIONS } from './background';
import { drawCombatHud, REWARD_FEED_LIFE, type RewardFeedEntry } from './CombatHud';
import { drawText } from './pixelFont';
import { getCharacterSprite, getSprite, type AnimationFrame, type SpriteSheet } from './sprites';

/** Logical height of the combat strip. Width adapts to the container. */
export const VIEW_HEIGHT = 96;
const GROUND_Y = 82;
const SPRITE_SCALE = 2;
const MIN_VIEW_WIDTH = 180;
const MAX_VIEW_WIDTH = 480;
const WALK_SPEED = 38;

const ATTACK_TIME = 0.22;
const HIT_TIME = 0.16;
const DEATH_TIME = 0.7;
const SPAWN_TIME = 0.5;
const SLASH_TIME = 0.14;

interface Visual {
  id: string;
  side: Combatant['side'];
  facing: 1 | -1;
  attackT: number;
  hitT: number;
  deathT: number;
  spawnT: number;
  dying: boolean;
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

interface Banner {
  text: string;
  sub: string;
  life: number;
  color: string;
}

/** Picks an integer pixel scale and logical width for a container width. */
export function computeViewport(cssWidth: number): { scale: number; width: number } {
  const scale = Math.max(2, Math.ceil(cssWidth / MAX_VIEW_WIDTH));
  const width = Math.max(MIN_VIEW_WIDTH, Math.min(MAX_VIEW_WIDTH, Math.floor(cssWidth / scale)));
  return { scale, width };
}

/**
 * Draws the persistent combat strip. It only represents events already
 * resolved by the engine and never changes game state.
 */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly backdrop: HTMLCanvasElement;
  private width = 320;
  private scale = 3;
  private hero: Visual;
  private enemy: Visual | null = null;
  private texts: FloatingText[] = [];
  private particles: Particle[] = [];
  private slashes: Slash[] = [];
  private feed: RewardFeedEntry[] = [];
  private banner: Banner | null = null;
  private time = 0;
  private scroll = 0;
  private walkTime = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly engine: GameEngine,
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.backdrop = renderBackdropTile(VIEW_HEIGHT, GROUND_Y);
    this.hero = this.makeVisual(engine.state.hero.combatant, 1);
    this.hero.spawnT = 0;
    const enemy = engine.state.combat.enemy;
    if (enemy?.alive) {
      this.enemy = this.makeVisual(enemy, -1);
      this.enemy.spawnT = 0;
    }
    this.subscribe();
  }

  /** Adapts the strip to the available CSS width, keeping integer pixel scaling. */
  resize(cssWidth: number): void {
    const { scale, width } = computeViewport(cssWidth);
    const dpr = window.devicePixelRatio || 1;
    this.width = width;
    this.scale = scale;
    this.canvas.width = Math.round(width * scale * dpr);
    this.canvas.height = Math.round(VIEW_HEIGHT * scale * dpr);
    this.canvas.style.width = `${width * scale}px`;
    this.canvas.style.height = `${VIEW_HEIGHT * scale}px`;
  }

  private get heroX(): number {
    return Math.round(this.width * 0.32);
  }

  private get enemyX(): number {
    return Math.round(this.width * 0.68);
  }

  private makeVisual(c: Combatant, facing: 1 | -1): Visual {
    return { id: c.id, side: c.side, facing, attackT: 0, hitT: 0, deathT: 0, spawnT: SPAWN_TIME, dying: false };
  }

  private visualFor(id: string): Visual | null {
    if (this.hero.id === id) return this.hero;
    if (this.enemy?.id === id) return this.enemy;
    return null;
  }

  private xOf(v: Visual): number {
    return v.side === 'hero' ? this.heroX : this.enemyX;
  }

  private subscribe(): void {
    const ev = this.engine.events;
    ev.on('enemy:spawned', ({ enemy }) => {
      this.enemy = this.makeVisual(enemy, -1);
    });
    ev.on('combat:attack', (r) => {
      const attacker = this.visualFor(r.attackerId);
      const target = this.visualFor(r.targetId);
      if (attacker) attacker.attackT = ATTACK_TIME;
      if (!target) return;
      const tx = this.xOf(target);
      const x = tx + (Math.random() * 8 - 4);
      const y = GROUND_Y - 46;
      if (r.dodged) {
        this.addText('ESQUIVA', x, y, '#9fd7ff', 1);
        return;
      }
      target.hitT = HIT_TIME;
      const heroHit = target === this.hero;
      if (!heroHit) this.slashes.push({ x: tx, y: GROUND_Y - 16, life: SLASH_TIME, crit: r.crit });
      else this.burst(tx + 6, GROUND_Y - 16, '#9be06a', 4);
      if (r.crit) {
        this.addText(String(r.amount), x, y - 6, '#ffd23f', 2);
        this.addText('CRÍTICO!', x, y + 6, '#ff9f1c', 1);
        this.burst(tx, GROUND_Y - 18, '#ffd23f', 8);
      } else {
        this.addText(String(r.amount), x, y, heroHit ? '#ff6b6b' : '#f2ead8', 1);
      }
    });
    ev.on('combat:death', ({ entityId }) => {
      const v = this.visualFor(entityId);
      if (!v) return;
      v.dying = true;
      v.deathT = DEATH_TIME;
      this.burst(this.xOf(v), GROUND_Y - 10, v === this.hero ? '#c7372f' : '#4fb04a', 16);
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
      this.banner = { text: 'DERROTADO', sub: 'VOLTANDO AO INÍCIO DO ANDAR', life: 2.4, color: '#ff6b6b' };
    });
    ev.on('hero:revived', () => {
      this.hero = this.makeVisual(this.engine.state.hero.combatant, 1);
      this.enemy = null;
    });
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

  private isWalking(): boolean {
    const phase = this.engine.state.combat.phase;
    return (phase === 'spawning' || phase === 'victory') && !this.hero.dying && this.hero.spawnT <= 0;
  }

  /** `dt` is real seconds already multiplied by the game speed. */
  render(dt: number): void {
    this.time += dt;
    this.update(dt);
    const ctx = this.ctx;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(this.scale * dpr, 0, 0, this.scale * dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    this.drawBackdrop();
    const state = this.engine.state;
    this.drawEntity(this.hero);
    if (this.enemy && state.combat.enemy) this.drawEntity(this.enemy);
    this.drawSlashes();
    this.drawParticles();
    this.drawTexts();
    drawCombatHud(ctx, state, this.width, VIEW_HEIGHT, this.feed);
    this.drawBanner();
  }

  private update(dt: number): void {
    if (this.isWalking()) {
      this.scroll += WALK_SPEED * dt;
      this.walkTime += dt;
    }
    for (const v of [this.hero, this.enemy]) {
      if (!v) continue;
      v.attackT = Math.max(0, v.attackT - dt);
      v.hitT = Math.max(0, v.hitT - dt);
      v.spawnT = Math.max(0, v.spawnT - dt);
      if (v.dying) v.deathT = Math.max(0, v.deathT - dt);
    }
    if (this.enemy?.dying && this.enemy.deathT <= 0) this.enemy = null;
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
    const offset = Math.floor(this.scroll) % BACKDROP_TILE_WIDTH;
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
      const frame: AnimationFrame = this.isWalking() && Math.floor(this.walkTime / 0.16) % 2 === 1 ? 'walk' : 'idle';
      return getCharacterSprite(heroAppearance(this.engine.state.hero), frame);
    }
    return getSprite(this.engine.state.combat.enemy?.sprite ?? 'green_slime');
  }

  private drawEntity(v: Visual): void {
    const ctx = this.ctx;
    const sheet = this.spriteFor(v);
    const w = sheet.width * SPRITE_SCALE;
    let h = sheet.height * SPRITE_SCALE;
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
      if (v.side === 'enemy') {
        // Slimes squash rhythmically instead of bobbing.
        h += Math.round(Math.sin(this.time * 5) * 1.5) * 2;
      } else if (this.isWalking()) {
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
