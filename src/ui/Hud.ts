import { STAT_LABELS, type StatKey, type Stats } from '../characters/Stats';
import { getClass } from '../classes/classData';
import { GameConfig } from '../core/GameConfig';
import type { GameEngine } from '../core/GameEngine';
import { enemiesRequired, getRegionForFloor } from '../dungeon/Dungeon';
import { xpToNextLevel } from '../progression/Experience';

const LOG_LIMIT = 8;

function el<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`Missing UI element: ${selector}`);
  return found;
}

const VISIBLE_STATS: readonly StatKey[] = [
  'maxHp',
  'maxMana',
  'attack',
  'defense',
  'magicDefense',
  'attackSpeed',
  'critChance',
  'critMultiplier',
  'dodgeChance',
];

function formatStat(key: StatKey, stats: Stats): string {
  const v = stats[key];
  switch (key) {
    case 'critChance':
    case 'dodgeChance':
      return `${(v * 100).toFixed(1)}%`;
    case 'critMultiplier':
      return `${Math.round(v * 100)}%`;
    case 'attackSpeed':
      return `${v.toFixed(2)}/s`;
    default:
      return String(Math.round(v));
  }
}

export function formatNumber(n: number): string {
  return Math.floor(n).toLocaleString('pt-BR');
}

/** HTML panels around the canvas. Reads state, never mutates it (except speed via the clock). */
export class Hud {
  private readonly floor: HTMLElement;
  private readonly record: HTMLElement;
  private readonly region: HTMLElement;
  private readonly floorProgress: HTMLElement;
  private readonly gold: HTMLElement;
  private readonly level: HTMLElement;
  private readonly className: HTMLElement;
  private readonly xpFill: HTMLElement;
  private readonly xpText: HTMLElement;
  private readonly hpFill: HTMLElement;
  private readonly hpText: HTMLElement;
  private readonly statsList: HTMLElement;
  private readonly log: HTMLElement;
  private readonly runStats: HTMLElement;

  constructor(
    root: HTMLElement,
    private readonly engine: GameEngine,
  ) {
    this.floor = el(root, '[data-floor]');
    this.record = el(root, '[data-record]');
    this.region = el(root, '[data-region]');
    this.floorProgress = el(root, '[data-floor-progress]');
    this.gold = el(root, '[data-gold]');
    this.level = el(root, '[data-level]');
    this.className = el(root, '[data-class]');
    this.xpFill = el(root, '[data-xp-fill]');
    this.xpText = el(root, '[data-xp-text]');
    this.hpFill = el(root, '[data-hp-fill]');
    this.hpText = el(root, '[data-hp-text]');
    this.statsList = el(root, '[data-stats]');
    this.log = el(root, '[data-log]');
    this.runStats = el(root, '[data-run-stats]');
    this.setupSpeedButtons(el(root, '[data-speed]'));
    this.subscribe();
    this.refresh();
  }

  private setupSpeedButtons(container: HTMLElement): void {
    for (const speed of GameConfig.speedOptions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = `${speed}x`;
      btn.className = 'speed-btn';
      btn.dataset['value'] = String(speed);
      if (speed === this.engine.clock.getSpeed()) btn.classList.add('active');
      btn.addEventListener('click', () => {
        this.engine.clock.setSpeed(speed);
        container.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
      });
      container.appendChild(btn);
    }
  }

  private subscribe(): void {
    const ev = this.engine.events;
    ev.on('rewards:granted', ({ gold, xp, enemyName }) =>
      this.addLog(`${enemyName} derrotado: <b class="gold">+${formatNumber(gold)} ouro</b>, <b class="xp">+${formatNumber(xp)} XP</b>`),
    );
    ev.on('hero:levelUp', ({ level, gains }) => {
      const parts = (Object.keys(gains) as StatKey[])
        .map((k) => `${STAT_LABELS[k]} +${Number((gains[k] ?? 0).toFixed(1))}`)
        .join(', ');
      this.addLog(`<b class="xp">Nível ${level}!</b> ${parts}`, 'levelup');
    });
    ev.on('floor:cleared', ({ newFloor }) => this.addLog(`Avançou para o <b>andar ${newFloor}</b>.`, 'floor'));
    ev.on('hero:defeated', ({ floor }) =>
      this.addLog(`<b class="danger">Derrotado</b> no andar ${floor}. Progresso preservado.`, 'death'),
    );
  }

  private addLog(html: string, kind = ''): void {
    const li = document.createElement('li');
    li.innerHTML = html;
    if (kind) li.classList.add(kind);
    this.log.prepend(li);
    while (this.log.children.length > LOG_LIMIT) this.log.lastElementChild?.remove();
  }

  refresh(): void {
    const { hero, dungeon, wallet, statistics } = this.engine.state;
    const c = hero.combatant;
    this.floor.textContent = String(dungeon.floor);
    this.record.textContent = String(dungeon.highestFloor);
    this.region.textContent = getRegionForFloor(dungeon.floor).name;
    this.floorProgress.textContent = `${dungeon.killsOnFloor}/${enemiesRequired(dungeon.floor)}`;
    this.gold.textContent = formatNumber(wallet.gold);
    this.level.textContent = String(hero.level);
    this.className.textContent = getClass(hero.classId).name;

    const needed = xpToNextLevel(hero.level);
    this.xpFill.style.width = `${Math.min(100, (hero.xp / needed) * 100)}%`;
    this.xpText.textContent = `${formatNumber(hero.xp)} / ${formatNumber(needed)}`;
    this.hpFill.style.width = `${Math.max(0, (c.hp / c.stats.maxHp) * 100)}%`;
    this.hpText.textContent = `${formatNumber(c.hp)} / ${formatNumber(c.stats.maxHp)}`;

    this.statsList.innerHTML = VISIBLE_STATS.map(
      (k) => `<li><span>${STAT_LABELS[k]}</span><span>${formatStat(k, c.stats)}</span></li>`,
    ).join('');
    this.runStats.innerHTML = [
      ['Inimigos derrotados', formatNumber(statistics.enemiesDefeated)],
      ['Mortes', formatNumber(statistics.deaths)],
      ['Ouro total', formatNumber(statistics.totalGoldEarned)],
    ]
      .map(([label, value]) => `<li><span>${label}</span><span>${value}</span></li>`)
      .join('');
  }
}
