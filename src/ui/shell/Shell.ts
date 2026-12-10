import type { GameEngine } from '../../core/GameEngine';
import { Bindings, escapeHtml, required } from '../dom';
import { rankPromotion } from '../../progression/Ranks';
import { buildHudView, formatInt, type EnvironmentSnapshot, type HudView } from '../hud/HudViewModel';
import { ACTIVE_SKILL_SLOTS } from '../../rpg/state';
import { assetUrl } from '../../rpg/visual/assets';
import { skillArt } from '../../rpg/visual/nodeArt';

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
  private attributeRows: Array<{ label: HTMLElement; value: HTMLElement }> = [];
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
    this.renderSkills();
    for (const attr of buildHudView({ state: this.engine.state, speed: 1 }).attributes) {
      const row = document.createElement('div');
      row.className = 'ed-stat';
      row.innerHTML = `<span>${attr.label}</span><b></b>`;
      this.attributesEl.append(row);
      this.attributeRows.push({ label: row.querySelector('span')!, value: row.querySelector('b')! });
    }
    this.b.text('version', `v${this.sources.version}`);
  }

  private skillSig = '';

  /** V1.9: barra de habilidades com as habilidades reais do herói em campo (ordem de prioridade). */
  private renderSkills(): void {
    const skills = this.engine.build.skills;
    const hero = this.engine.state.rpg.activeHero;
    const sig = `${hero}|${skills.map((s) => `${s.def.id}:${s.rank}`).join(',')}`;
    if (sig === this.skillSig) return;
    this.skillSig = sig;
    const bar = this.root.querySelector<HTMLElement>('[data-skill-slots]');
    if (bar) {
      bar.setAttribute('aria-label', 'Habilidades em uso');
      bar.innerHTML = Array.from({ length: ACTIVE_SKILL_SLOTS }, (_, i) => {
        const s = skills[i];
        if (!s) return `<span class="ed-skill locked" data-tip-title="Espaço ${i + 1}" data-tip="Vazio. Aprenda habilidades em Talentos." tabindex="0"><small>${i + 1}</small></span>`;
        const tip = `${s.def.description}\nRank ${s.rank} · ${s.def.mana} de mana · recarga ${s.def.cooldown} s`;
        return `<span class="ed-skill" data-skill="${s.def.id}" data-tip-title="${escapeHtml(s.def.name)}" data-tip="${escapeHtml(tip)}" tabindex="0" aria-label="${escapeHtml(s.def.name)}"><img src="${assetUrl(skillArt(s.def))}" alt="" class="ed-skill-icon"><i class="ed-cd" aria-hidden="true"></i><small>${i + 1}</small></span>`;
      }).join('');
    }
    const list = this.root.querySelector<HTMLElement>('[data-skill-list]');
    if (list) {
      list.innerHTML = skills.length
        ? skills.map((s) => `<span class="ed-skill-node" title="${escapeHtml(s.def.name)}"><img src="${assetUrl(skillArt(s.def))}" alt="${escapeHtml(s.def.name)}"></span>`).join('')
        : '<span class="ed-muted">Nenhuma habilidade aprendida.</span>';
    }
    this.b.text('skill-note', skills.length ? `${skills.length} de ${ACTIVE_SKILL_SLOTS} em uso · ataque básico sempre ativo` : 'Ataque básico ativo · aprenda habilidades em Talentos');
  }

  /** Recarga (véu que desce) e falta de mana, a cada quadro, sem recriar a barra. */
  private updateSkillState(): void {
    const rt = this.engine.skills;
    const mana = this.engine.state.hero.combatant.mana;
    this.root.querySelectorAll<HTMLElement>('[data-skill]').forEach((el) => {
      const s = this.engine.build.skills.find((x) => x.def.id === el.dataset['skill']);
      if (!s) return;
      const left = rt.cooldowns.get(s.def.id) ?? 0;
      const total = Math.max(0.001, s.def.cooldown * (1 - this.engine.build.extras.cdr));
      const pct = `${Math.round(Math.min(1, left / total) * 100)}%`;
      if (el.style.getPropertyValue('--cd') !== pct) el.style.setProperty('--cd', pct);
      el.classList.toggle('no-mana', left <= 0 && mana < s.def.mana);
    });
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
      g.setAttribute('aria-label', `${kills} de ${target} ondas vencidas`);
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
    this.renderSkills();
    this.updateSkillState();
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
    b.text('hero-name', v.heroName);
    b.text('hero-hp', v.hp.text);
    this.meter('hero-hp', v.hp.ratio, v.hp.tone);
    this.enemyEl.hidden = v.enemy === null;
    if (v.enemy) {
      b.text('enemy-name', v.horde.behind ? `${v.enemy.name} +${v.horde.behind}` : v.enemy.name);
      b.text('enemy-level', String(v.enemy.level));
      b.text('enemy-hp', v.enemy.hp.text);
      this.meter('enemy-hp', v.enemy.hp.ratio);
    }
    this.dots(v.horde.cleared, v.horde.waves);
    b.text('wave-text', `Onda ${v.horde.wave}/${v.horde.waves} · ${v.horde.timeText}`);
    this.meter('floor-time', v.horde.limit > 0 ? v.horde.timeLeft / v.horde.limit : 0, v.horde.timeLeft < v.horde.limit * 0.2 ? 'critical' : 'ok');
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
    v.attributes.forEach((attr, i) => {
      const row = this.attributeRows[i];
      if (!row) return;
      if (row.label.textContent !== attr.label) row.label.textContent = attr.label;
      if (row.value.textContent !== attr.value) row.value.textContent = attr.value;
    });
    this.pointsEl.hidden = v.attributePoints <= 0;
    b.text('points', String(v.attributePoints));
    b.text('save-status', this.sources.saveStatus());
  }
}
