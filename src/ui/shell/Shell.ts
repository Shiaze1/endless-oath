import type { GameEngine } from '../../core/GameEngine';
import { Bindings, required } from '../dom';
import { rankPromotion } from '../../progression/Ranks';
import { buildHudView, formatInt, type EnvironmentSnapshot, type HudView } from '../hud/HudViewModel';

export interface ShellSources {
  environment(): EnvironmentSnapshot | null;
  attributePoints(): number;
  saveStatus(): string;
  version: string;
}

/**
 * Page shell (V1.6): resource bar, DOM HUD over the canvas, side and lower
 * panels. Renders from `HudViewModel` snapshots; every write goes through
 * Bindings, which skips unchanged values, so the DOM is never rebuilt per frame.
 * It never writes game state.
 */
export class Shell {
  private readonly b: Bindings;
  private readonly meters = new Map<string, HTMLElement>();
  private readonly dotGroups: HTMLElement[];
  private readonly enemyEl: HTMLElement;
  private readonly emblems: HTMLImageElement[];
  private readonly attributesEl: HTMLElement;
  private readonly pointsEl: HTMLElement;
  private readonly mapNoteEl: HTMLElement;
  private attributeRows = new Map<string, HTMLElement>();
  private lastDots = '';
  private lastEmblem = '';
  /** Record already announced; promotions above it show a notice once. */
  private announcedRecord: number;
  private readonly toast: HTMLElement;
  private toastTimer = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly engine: GameEngine,
    private readonly sources: ShellSources,
  ) {
    this.b = new Bindings(root);
    root.querySelectorAll<HTMLElement>('[data-meter]').forEach((el) => this.meters.set(el.dataset['meter'] ?? '', el));
    this.dotGroups = Array.from(root.querySelectorAll<HTMLElement>('[data-dots]'));
    this.enemyEl = required(root, '[data-enemy]');
    this.emblems = Array.from(root.querySelectorAll<HTMLImageElement>('[data-rank-emblem]'));
    this.attributesEl = required(root, '[data-attributes]');
    this.pointsEl = required(root, '[data-points]');
    this.mapNoteEl = required(root, '[data-bind="map-note"]');
    this.announcedRecord = engine.state.dungeon.highestFloor;
    this.toast = this.buildToast();
    this.buildStatic();
  }

  private buildStatic(): void {
    // Locked placeholder slots and planned skill slots (no fake cooldowns).
    this.root.querySelectorAll<HTMLElement>('[data-empty-slots]').forEach((el) => {
      const n = Number(el.dataset['emptySlots'] ?? 0);
      if (el.classList.contains('ed-equipment-slots')) {
        const types = [['helmet','Elmo'],['weapon','Arma'],['armor','Armadura'],['gloves','Luvas'],['ring','Anel'],['amulet','Amuleto'],['boots','Botas']];
        el.innerHTML = types.map(([id,label]) => `<span class="ed-slot ed-slot-type" role="img" title="${label} — Fase 3" aria-label="${label}, bloqueado"><img src="/assets/ui/oath/slot-${id}.png" alt=""></span>`).join('');
      } else {
        el.innerHTML = Array.from({ length: n }, () => '<span class="ed-slot"></span>').join('');
      }
    });
    const skills = required<HTMLElement>(this.root, '[data-skill-slots]');
    skills.innerHTML = Array.from(
      { length: 5 },
      (_, i) => `<span class="ed-skill locked" data-tip-title="Habilidade ${i + 1}" data-tip="Bloqueada. Habilidades chegam na Fase 4." tabindex="0"><img src="/assets/ui/icones/habilidades.svg" alt="" class="ed-icon"><small>${i + 1}</small></span>`,
    ).join('');
    for (const attr of buildHudView({ state: this.engine.state, speed: 1 }).attributes) {
      const row = document.createElement('div');
      row.className = 'ed-stat';
      row.innerHTML = `<span>${attr.label}</span><b></b>`;
      this.attributesEl.append(row);
      this.attributeRows.set(attr.key, row.querySelector('b')!);
    }
    this.b.text('version', `v${this.sources.version}`);
  }

  private meter(name: string, ratio: number, tone?: string): void {
    const el = this.meters.get(name);
    if (!el) return;
    const pct = `${(Math.max(0, Math.min(1, ratio)) * 100).toFixed(1)}%`;
    if (el.style.getPropertyValue('--value') !== pct) el.style.setProperty('--value', pct);
    el.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    if (tone && el.dataset['tone'] !== tone) el.dataset['tone'] = tone;
  }

  private dots(kills: number, target: number): void {
    const key = `${kills}/${target}`;
    if (key === this.lastDots) return;
    this.lastDots = key;
    const html = Array.from({ length: target }, (_, i) => `<span class="ed-dot${i < kills ? ' done' : ''}"></span>`).join('');
    for (const g of this.dotGroups) {
      g.innerHTML = html;
      g.setAttribute('aria-label', `${kills} de ${target} inimigos derrotados`);
    }
  }

  view(): HudView {
    return buildHudView({
      state: this.engine.state,
      speed: this.engine.clock.getSpeed(),
      environment: this.sources.environment(),
      attributePoints: this.sources.attributePoints(),
    });
  }

  /** Discreet notice for a new rank (cosmetic; opens the Salão dos Imortais). */
  private buildToast(): HTMLElement {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'ed-toast';
    el.dataset['open'] = 'hall';
    el.hidden = true;
    el.innerHTML = '<img alt="" width="54" height="50"><span><small>Nova patente</small><strong></strong></span>';
    const live = document.createElement('div');
    live.className = 'ed-sr-only';
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    live.dataset['toastLive'] = '';
    this.root.append(el, live);
    return el;
  }

  private announcePromotion(record: number): void {
    const rank = rankPromotion(this.announcedRecord, record);
    this.announcedRecord = Math.max(this.announcedRecord, record);
    if (!rank) return;
    const img = this.toast.querySelector('img');
    if (img) img.src = `/${rank.emblem}`;
    const name = this.toast.querySelector('strong');
    if (name) name.textContent = rank.name;
    this.toast.setAttribute('aria-label', `Nova patente: ${rank.name}. Abrir Salão dos Imortais`);
    this.toast.hidden = false;
    const live = this.root.querySelector('[data-toast-live]');
    if (live) live.textContent = `Nova patente alcançada: ${rank.name}.`;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (this.toast.hidden = true), 7000);
  }

  update(): void {
    const v = this.view();
    const b = this.b;
    this.announcePromotion(v.record);
    b.text('rank-name', v.rank.rank.name);
    b.text('class-line', `${v.className} · ${v.mapName}`);
    b.text('level', String(v.level));
    b.text('xp-text', v.xp.text);
    this.meter('xp', v.xp.ratio);
    b.text('gold', v.goldText);
    b.text('floor', String(v.floor));
    b.text('record', String(v.record));
    b.text('total-kills', formatInt(this.engine.state.statistics.enemiesDefeated));
    b.text('deaths', formatInt(this.engine.state.statistics.deaths));
    b.text('map-label', v.mapLabel);
    b.text('hero-name', v.className);
    b.text('hero-hp', v.hp.text);
    this.meter('hero-hp', v.hp.ratio, v.hp.tone);
    this.enemyEl.hidden = v.enemy === null;
    if (v.enemy) {
      b.text('enemy-name', v.enemy.name);
      b.text('enemy-level', String(v.enemy.level));
      b.text('enemy-hp', v.enemy.hp.text);
      this.meter('enemy-hp', v.enemy.hp.ratio);
    }
    this.dots(v.kills, v.killsTarget);
    b.text('map-name', v.mapName);
    b.text('map-text', v.mapFloors === null ? `Andar ${v.mapFloor}` : `Andar ${v.mapFloor} de ${v.mapFloors}`);
    this.meter('map', v.mapRatio);
    b.text('phase', v.phaseName);
    b.text('kills-text', `${v.kills} / ${v.killsTarget}`);
    b.text('objective', v.objective);
    this.mapNoteEl.hidden = v.mapNote === null;
    b.text('map-note', v.mapNote ?? '');
    b.text('rank-next', v.rankNext);
    b.text('rank-progress', v.rank.next ? `${Math.floor(v.rank.progress * 100)}%` : 'Máxima');
    this.meter('rank', v.rank.progress);
    if (v.rank.rank.emblem !== this.lastEmblem) {
      this.lastEmblem = v.rank.rank.emblem;
      for (const img of this.emblems) {
        img.src = `/${v.rank.rank.emblem}`;
        img.alt = `Emblema da patente ${v.rank.rank.name}`;
      }
    }
    b.text('weather', v.weatherName);
    b.text('time-of-day', v.timeOfDayName);
    b.text('quality', v.qualityLabel);
    for (const attr of v.attributes) {
      const cell = this.attributeRows.get(attr.key);
      if (cell && cell.textContent !== attr.value) cell.textContent = attr.value;
    }
    this.pointsEl.hidden = v.attributePoints <= 0;
    b.text('points', String(v.attributePoints));
    b.text('save-status', this.sources.saveStatus());
  }
}
