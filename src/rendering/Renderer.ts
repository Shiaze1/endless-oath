import type { GameEngine } from '../core/GameEngine';
import type { Combatant } from '../combat/CombatTypes';
import { renderDungeonBackground } from './background';
import { getSprite } from './sprites';

/** Logical resolution; everything is drawn in these units. */
export const VIEW_WIDTH = 320;
export const VIEW_HEIGHT = 180;
const GROUND_Y = 132;
const SPRITE_SCALE = 2;
const HERO_X = 112;
const ENEMY_X = 212;
const PIXEL_RATIO = 3;

const ATTACK_TIME = 0.22;
const HIT_TIME = 0.16;
const DEATH_TIME = 0.7;
const SPAWN_TIME = 0.45;

interface Visual {
  id: string;
  sprite: string;
  facing: 1 | -1;
  baseX: number;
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
  size: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface Banner {
  text: string;
  sub: string;
  life: number;
  color: string;
}

/**
 * Draws the combat scene. It only *represents* events already resolved by the
 * engine: it never changes game state.
 */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly background: HTMLCanvasElement;
  private hero: Visual;
  private enemy: Visual | null = null;
  private texts: FloatingText[] = [];
  private particles: Particle[] = [];
  private banner: Banner | null = null;
  private time = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly engine: GameEngine,
  ) {
    canvas.width = VIEW_WIDTH * PIXEL_RATIO;
    canvas.height = VIEW_HEIGHT * PIXEL_RATIO;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.background = renderDungeonBackground(VIEW_WIDTH, VIEW_HEIGHT, GROUND_Y);
    this.hero = this.makeVisual(engine.state.hero.combatant, HERO_X, 1);
    this.hero.spawnT = 0;
    const enemy = engine.state.combat.enemy;
    if (enemy?.alive) {
      this.enemy = this.makeVisual(enemy, ENEMY_X, -1);
      this.enemy.spawnT = 0;
    }
    this.subscribe();
  }

  private makeVisual(c: Combatant, x: number, facing: 1 | -1): Visual {
    return { id: c.id, sprite: c.sprite, facing, baseX: x, attackT: 0, hitT: 0, deathT: 0, spawnT: SPAWN_TIME, dying: false };
  }

  private visualFor(id: string): Visual | null {
    if (this.hero.id === id) return this.hero;
    if (this.enemy?.id === id) return this.enemy;
    return null;
  }

  private subscribe(): void {
    const ev = this.engine.events;
    ev.on('enemy:spawned', ({ enemy }) => {
      this.enemy = this.makeVisual(enemy, ENEMY_X, -1);
    });
    ev.on('combat:attack', (r) => {
      const attacker = this.visualFor(r.attackerId);
      const target = this.visualFor(r.targetId);
      if (attacker) attacker.attackT = ATTACK_TIME;
      if (!target) return;
      const x = target.baseX + (Math.random() * 10 - 5);
      const y = GROUND_Y - 56;
      if (r.dodged) {
        this.addText('Esquiva!', x, y, '#9fd7ff', 8);
        return;
      }
      target.hitT = HIT_TIME;
      const heroHit = target === this.hero;
      if (r.crit) {
        this.addText(`${r.amount}!`, x, y - 4, '#ffd23f', 12);
        this.addText('CRÍTICO', x, y + 6, '#ff9f1c', 6);
        this.burst(target.baseX, GROUND_Y - 18, '#ffd23f', 8);
      } else {
        this.addText(String(r.amount), x, y, heroHit ? '#ff6b6b' : '#ffffff', 9);
      }
    });
    ev.on('combat:death', ({ entityId }) => {
      const v = this.visualFor(entityId);
      if (!v) return;
      v.dying = true;
      v.deathT = DEATH_TIME;
      this.burst(v.baseX, GROUND_Y - 12, v === this.hero ? '#c7372f' : '#4fb04a', 18);
    });
    ev.on('rewards:granted', ({ gold, xp }) => {
      this.addText(`+${gold} ouro`, ENEMY_X, GROUND_Y - 30, '#ffd23f', 7, 1.4);
      this.addText(`+${xp} XP`, ENEMY_X, GROUND_Y - 20, '#7bd389', 7, 1.4);
    });
    ev.on('hero:levelUp', ({ level }) => {
      this.addText(`NÍVEL ${level}!`, HERO_X, GROUND_Y - 58, '#7bd389', 10, 1.6);
      this.burst(HERO_X, GROUND_Y - 20, '#7bd389', 16);
    });
    ev.on('floor:cleared', ({ newFloor }) => {
      this.banner = { text: `ANDAR ${newFloor}`, sub: 'Andar concluído!', life: 1.8, color: '#ffd23f' };
    });
    ev.on('hero:defeated', () => {
      this.banner = { text: 'DERROTADO', sub: 'Retornando ao início do andar...', life: 2.4, color: '#ff6b6b' };
    });
    ev.on('hero:revived', () => {
      this.hero = this.makeVisual(this.engine.state.hero.combatant, HERO_X, 1);
      this.enemy = null;
    });
  }

  private addText(text: string, x: number, y: number, color: string, size: number, life = 0.9): void {
    this.texts.push({ text, x, y, vy: -22, life, maxLife: life, color, size });
  }

  private burst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 20 + Math.random() * 50;
      this.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 30, life: 0.5 + Math.random() * 0.4, color });
    }
  }

  /** `dt` is real seconds already multiplied by the game speed. */
  render(dt: number): void {
    this.time += dt;
    this.updateVisuals(dt);
    const ctx = this.ctx;
    ctx.setTransform(PIXEL_RATIO, 0, 0, PIXEL_RATIO, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.background, 0, 0);
    this.drawTorch(48, 64);
    this.drawTorch(272, 64);

    const heroC = this.engine.state.hero.combatant;
    this.drawEntity(this.hero, heroC);
    const enemyC = this.engine.state.combat.enemy;
    if (this.enemy && enemyC) this.drawEntity(this.enemy, enemyC);

    this.drawParticles();
    this.drawTexts();
    this.drawBanner();
  }

  private updateVisuals(dt: number): void {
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
      p.vy += 160 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0 && p.y < GROUND_Y + 4);
    if (this.banner) {
      this.banner.life -= dt;
      if (this.banner.life <= 0) this.banner = null;
    }
  }

  private drawEntity(v: Visual, c: Combatant): void {
    const ctx = this.ctx;
    const sheet = getSprite(v.sprite);
    const w = sheet.width * SPRITE_SCALE;
    const h = sheet.height * SPRITE_SCALE;

    let x = v.baseX;
    let alpha = 1;
    // Lunge towards the opponent while attacking.
    if (v.attackT > 0) x += Math.sin((1 - v.attackT / ATTACK_TIME) * Math.PI) * 14 * v.facing;
    // Recoil when hit.
    if (v.hitT > 0) x -= (v.hitT / HIT_TIME) * 3 * v.facing;
    // Slide in from outside when spawning (enemies) / fade in (hero).
    if (v.spawnT > 0) {
      const k = v.spawnT / SPAWN_TIME;
      if (v.facing === -1) x += k * 80;
      alpha = 1 - k;
    }
    if (v.dying) alpha = v.deathT / DEATH_TIME;

    const bob = v.dying ? 0 : Math.round(Math.sin(this.time * 4 + (v.facing === 1 ? 0 : 1.7)) * 1);
    const sinkY = v.dying ? (1 - v.deathT / DEATH_TIME) * 6 : 0;
    const drawX = Math.round(x - w / 2);
    const drawY = Math.round(GROUND_Y - h + bob + sinkY + 2);

    // Shadow
    ctx.globalAlpha = 0.35 * alpha;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(Math.round(x), GROUND_Y + 2, w * 0.38, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = alpha;
    const img = v.hitT > HIT_TIME * 0.4 ? sheet.flash : sheet.normal;
    ctx.drawImage(img, drawX, drawY, w, h);
    ctx.globalAlpha = 1;

    if (!v.dying && v.spawnT <= 0) this.drawHealthBar(Math.round(v.baseX), drawY - 8, c);
  }

  private drawHealthBar(cx: number, y: number, c: Combatant): void {
    const ctx = this.ctx;
    const width = 34;
    const ratio = Math.max(0, Math.min(1, c.hp / Math.max(1, c.stats.maxHp)));
    const x = cx - width / 2;
    ctx.fillStyle = '#120c16';
    ctx.fillRect(x - 1, y - 1, width + 2, 5);
    ctx.fillStyle = '#3b2a35';
    ctx.fillRect(x, y, width, 3);
    ctx.fillStyle = ratio > 0.5 ? '#5bd15b' : ratio > 0.25 ? '#e8c547' : '#e2453c';
    ctx.fillRect(x, y, Math.round(width * ratio), 3);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x, y, Math.round(width * ratio), 1);

    ctx.font = '5px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d8cfe0';
    ctx.fillText(c.name, cx, y - 3);
  }

  private drawTorch(x: number, y: number): void {
    const ctx = this.ctx;
    const flicker = 0.85 + Math.sin(this.time * 13 + x) * 0.08 + Math.sin(this.time * 7.3 + x * 2) * 0.07;
    const glow = ctx.createRadialGradient(x, y - 4, 2, x, y - 4, 46 * flicker);
    glow.addColorStop(0, 'rgba(255,170,70,0.35)');
    glow.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 50, y - 54, 100, 100);
    // Bracket
    ctx.fillStyle = '#3a2a1e';
    ctx.fillRect(x - 1, y, 3, 10);
    ctx.fillStyle = '#5b4030';
    ctx.fillRect(x - 3, y, 7, 2);
    // Flame
    const fh = Math.round(5 + flicker * 3);
    ctx.fillStyle = '#ff7a1a';
    ctx.fillRect(x - 2, y - fh, 5, fh);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(x - 1, y - fh + 2, 3, fh - 2);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(x, y - 3, 1, 2);
  }

  private drawParticles(): void {
    const ctx = this.ctx;
    for (const p of this.particles) {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  private drawTexts(): void {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.min(1, (t.life / t.maxLife) * 2);
      ctx.font = `bold ${t.size}px monospace`;
      ctx.fillStyle = '#120c16';
      ctx.fillText(t.text, t.x + 0.6, t.y + 0.6);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  private drawBanner(): void {
    if (!this.banner) return;
    const ctx = this.ctx;
    const b = this.banner;
    const alpha = Math.min(1, b.life * 2);
    ctx.globalAlpha = alpha * 0.6;
    ctx.fillStyle = '#0b0710';
    ctx.fillRect(0, 34, VIEW_WIDTH, 30);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px monospace';
    ctx.fillStyle = '#120c16';
    ctx.fillText(b.text, VIEW_WIDTH / 2 + 1, 52 + 1);
    ctx.fillStyle = b.color;
    ctx.fillText(b.text, VIEW_WIDTH / 2, 52);
    ctx.font = '6px monospace';
    ctx.fillStyle = '#d8cfe0';
    ctx.fillText(b.sub, VIEW_WIDTH / 2, 60);
    ctx.globalAlpha = 1;
  }
}
