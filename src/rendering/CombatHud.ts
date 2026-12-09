import type { Combatant } from '../combat/CombatTypes';
import type { GameState } from '../core/GameState';
import { HERO_NAMES } from '../rpg/items';
import { enemiesRequired } from '../dungeon/Dungeon';
import { xpToNextLevel } from '../progression/Experience';
import { getIcon, type IconName } from './icons';
import { drawText, measureText } from './pixelFont';

/** Compact HUD drawn inside the combat canvas (pixel font + pixel icons). */
export const HUD_COLORS = {
  text: '#f2ead8',
  muted: '#a99bb5',
  gold: '#ffd23f',
  xp: '#7bd389',
  danger: '#ff6b6b',
  panel: 'rgba(14,9,18,0.78)',
  border: '#4a3a56',
  borderLight: '#6d5a7d',
} as const;

export interface RewardFeedEntry {
  gold: number;
  xp: number;
  life: number;
}

export const REWARD_FEED_LIFE = 2.6;
const PANEL_W = 86;

export function drawPanel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = HUD_COLORS.panel;
  ctx.fillRect(x + 1, y, w - 2, h);
  ctx.fillRect(x, y + 1, w, h - 2);
  ctx.fillStyle = HUD_COLORS.border;
  ctx.fillRect(x + 1, y, w - 2, 1);
  ctx.fillRect(x + 1, y + h - 1, w - 2, 1);
  ctx.fillRect(x, y + 1, 1, h - 2);
  ctx.fillRect(x + w - 1, y + 1, 1, h - 2);
  ctx.fillStyle = HUD_COLORS.borderLight;
  ctx.fillRect(x + 2, y + 1, w - 4, 1);
}

function drawIcon(ctx: CanvasRenderingContext2D, name: IconName, x: number, y: number): void {
  ctx.drawImage(getIcon(name), Math.round(x), Math.round(y));
}

function hpColor(ratio: number): string {
  return ratio > 0.5 ? '#3a9443' : ratio > 0.25 ? '#a8862a' : '#a8302a';
}

export function drawBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  color: string,
  label?: string,
): void {
  const r = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  ctx.fillStyle = '#0b0710';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#2e2236';
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  const fill = Math.round((w - 2) * r);
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, fill, h - 2);
  if (h >= 4) {
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(x + 1, y + 1, fill, 1);
  }
  if (label && h >= 7) drawText(ctx, label, x + w / 2, y + Math.floor((h - 5) / 2), { align: 'center', shadow: '#0b0710' });
}

export function formatCompact(n: number): string {
  const v = Math.floor(n);
  if (v < 100_000) return v.toLocaleString('pt-BR');
  if (v < 100_000_000) return `${Math.floor(v / 1000)}K`;
  return `${Math.floor(v / 1_000_000)}M`;
}

function drawCombatantPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  title: string,
  badge: string,
  badgeColor: string,
  icon: IconName,
  c: Combatant | null,
  xpRatio: number | null,
): void {
  const h = xpRatio === null ? 23 : 27;
  drawPanel(ctx, x, 2, PANEL_W, h);
  drawText(ctx, title, x + 4, 5, { color: HUD_COLORS.text });
  drawText(ctx, badge, x + PANEL_W - 4, 5, { align: 'right', color: badgeColor });
  drawIcon(ctx, icon, x + 3, 13);
  const ratio = c ? c.hp / Math.max(1, c.stats.maxHp) : 0;
  const label = c ? `${formatCompact(c.hp)}/${formatCompact(c.stats.maxHp)}` : '-';
  drawBar(ctx, x + 12, 12, PANEL_W - 15, 9, ratio, hpColor(ratio), label);
  if (xpRatio !== null) drawBar(ctx, x + 12, 22, PANEL_W - 15, 3, xpRatio, HUD_COLORS.xp);
}

export function drawCombatHud(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  width: number,
  height: number,
  feed: readonly RewardFeedEntry[],
  panels = true,
): void {
  const { hero, dungeon, wallet } = state;
  const enemy = state.combat.enemy;
  const by = height - 9;
  if (!panels) {
    // DOM HUD active (V1.6): only the transient reward feed stays in the canvas.
    drawRewardFeed(ctx, width, by, feed);
    return;
  }

  // Hero panel (top-left)
  const xpRatio = hero.xp / xpToNextLevel(hero.level);
  drawCombatantPanel(ctx, 2, HERO_NAMES[state.rpg?.activeHero ?? 'warrior'], `NV ${hero.level}`, HUD_COLORS.gold, 'heart', hero.combatant, xpRatio);

  // Enemy panel (top-right)
  const showEnemy = enemy && enemy.alive;
  if (showEnemy) {
    drawCombatantPanel(ctx, width - PANEL_W - 2, enemy.name, `NV ${dungeon.floor}`, HUD_COLORS.muted, 'skull', enemy, null);
  }

  // Floor + progress pips + gold (bottom-left, on the floor band)
  const required = enemiesRequired(dungeon.floor);
  const floorLabel = `ANDAR ${dungeon.floor}`;
  const goldLabel = formatCompact(wallet.gold);
  const plateW = 12 + measureText(floorLabel) + 4 + required * 5 + 6 + 10 + measureText(goldLabel) + 5;
  drawPanel(ctx, 1, by - 4, plateW, 13);
  drawIcon(ctx, 'floor', 3, by - 1);
  drawText(ctx, floorLabel, 12, by, { color: HUD_COLORS.text });
  let x = 12 + measureText(floorLabel) + 4;
  for (let i = 0; i < required; i++) {
    ctx.fillStyle = '#0b0710';
    ctx.fillRect(x, by, 5, 5);
    ctx.fillStyle = i < dungeon.killsOnFloor ? HUD_COLORS.gold : '#3a2e44';
    ctx.fillRect(x + 1, by + 1, 3, 3);
    x += 5;
  }
  x += 6;
  drawIcon(ctx, 'coin', x, by - 2);
  drawText(ctx, goldLabel, x + 10, by, { color: HUD_COLORS.gold });

  drawRewardFeed(ctx, width, by, feed);
}

/** Recent rewards (bottom-right, newest at the bottom). */
function drawRewardFeed(ctx: CanvasRenderingContext2D, width: number, by: number, feed: readonly RewardFeedEntry[]): void {
  const maxLines = width < 260 ? 1 : 3;
  const visible = feed.slice(-maxLines);
  visible.forEach((entry, i) => {
    const y = by - (visible.length - 1 - i) * 8;
    const alpha = Math.min(1, entry.life / 0.5);
    const xpText = `+${formatCompact(entry.xp)} XP`;
    const goldText = `+${formatCompact(entry.gold)}`;
    const right = width - 4;
    const xpW = measureText(xpText);
    drawText(ctx, xpText, right, y, { align: 'right', color: HUD_COLORS.xp, alpha });
    const goldRight = right - xpW - 4;
    drawText(ctx, goldText, goldRight, y, { align: 'right', color: HUD_COLORS.gold, alpha });
    ctx.globalAlpha = alpha;
    drawIcon(ctx, 'coin', goldRight - measureText(goldText) - 10, y - 2);
    ctx.globalAlpha = 1;
  });
}
