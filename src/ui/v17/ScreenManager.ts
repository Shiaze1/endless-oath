import type { GameEngine } from '../../core/GameEngine';
import type { RpgController } from '../../rpg/controller';
import { CLOSE_SVG, confirmDialog, h, img, panel, toast, type ButtonVariant } from './kit';

/**
 * Hosts the V1.7 full-screen interfaces. Desktop: a 1672×941 stage (the
 * reference art's proportions) scaled to fit the window. Narrow screens: the
 * same components stacked, with tabs. Combat keeps running underneath.
 */
export type ScreenId = 'inventory' | 'runes' | 'talents' | 'cube' | 'portals' | 'loot' | 'status';

export interface ScreenContext {
  engine: GameEngine;
  rpg: RpgController;
  stage: HTMLElement;
  mobile: () => boolean;
  open(id: ScreenId): void;
  close(): void;
  toast(text: string, bad?: boolean): void;
  confirm(title: string, text: string, label?: string, variant?: ButtonVariant): Promise<boolean>;
  /** Changes the header title while the screen is open (e.g. "Talentos de Nyra"). */
  setTitle(title: string): void;
}

export interface ScreenView {
  root: HTMLElement;
  update(): void;
  destroy?(): void;
}

export interface ScreenDef {
  id: ScreenId;
  title: string;
  subtitle?: string;
  help: string[];
  build(ctx: ScreenContext): ScreenView;
}

export const DESIGN_W = 1672;
export const DESIGN_H = 941;
const MOBILE_MAX = 900;

export class ScreenManager {
  private readonly overlay: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly subtitleEl: HTMLElement;
  private view: ScreenView | null = null;
  private current: ScreenDef | null = null;
  private returnFocus: HTMLElement | null = null;
  private timer = 0;
  private readonly defs = new Map<ScreenId, ScreenDef>();
  private readonly ctx: ScreenContext;
  private unsub: (() => void) | null = null;

  constructor(
    private readonly engine: GameEngine,
    rpg: RpgController,
    defs: readonly ScreenDef[],
  ) {
    for (const d of defs) this.defs.set(d.id, d);
    this.titleEl = h('h2', {});
    this.subtitleEl = h('div', { class: 'v17-subtitle', hidden: true });
    this.bodyEl = h('div', { class: 'v17-body' });
    const help = h('button', { type: 'button', class: 'v17-square', 'data-help': '', 'aria-label': 'Ajuda' }, '?');
    const close = h('button', { type: 'button', class: 'v17-square', 'data-close': '', 'aria-label': 'Fechar', html: CLOSE_SVG });
    help.addEventListener('click', () => this.showHelp());
    close.addEventListener('click', () => this.close());
    const logo = h('button', { type: 'button', class: 'v17-logo-hit v17-square', style: 'background:none', 'aria-label': 'Voltar ao jogo' });
    logo.addEventListener('click', () => this.close());
    const header = h(
      'header.v17-header',
      {},
      h('div.v17-header-mid', { 'aria-hidden': 'true' }),
      h('div.v17-header-left', { 'aria-hidden': 'true' }),
      h('div.v17-header-right', { 'aria-hidden': 'true' }),
      logo,
      h('div', { class: 'v17-banner l', 'aria-hidden': 'true' }),
      h('div.v17-title', {}, this.titleEl),
      h('div', { class: 'v17-banner r', 'aria-hidden': 'true' }),
      h('div.v17-header-btns', {}, help, close),
    );
    this.stage = h(
      'div',
      { class: 'v17-stage v17', role: 'dialog', 'aria-modal': 'true' },
      header,
      this.subtitleEl,
      this.bodyEl,
      h('div', { class: 'v17-frame-corner bl', 'aria-hidden': 'true' }),
      h('div', { class: 'v17-frame-corner br', 'aria-hidden': 'true' }),
    );
    this.overlay = h('div', { class: 'v17-overlay v17', hidden: true }, this.stage);
    document.body.append(this.overlay);
    this.overlay.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('resize', () => this.layout());
    this.ctx = {
      engine,
      rpg,
      stage: this.stage,
      mobile: () => this.overlay.classList.contains('mobile'),
      open: (id) => this.open(id),
      close: () => this.close(),
      toast: (t, bad) => toast(this.stage, t, bad),
      confirm: (title, text, label, variant) => confirmDialog(this.stage, title, text, label, variant),
      setTitle: (t) => {
        this.titleEl.textContent = t;
        this.stage.setAttribute('aria-label', t);
      },
    };
  }

  get isOpen(): boolean {
    return !this.overlay.hidden;
  }

  get openId(): ScreenId | null {
    return this.current?.id ?? null;
  }

  has(id: string): id is ScreenId {
    return this.defs.has(id as ScreenId);
  }

  open(id: ScreenId): void {
    const def = this.defs.get(id);
    if (!def) return;
    if (!this.isOpen) this.returnFocus = document.activeElement as HTMLElement | null;
    this.teardown();
    this.current = def;
    this.titleEl.textContent = def.title;
    this.stage.setAttribute('aria-label', def.title);
    this.stage.dataset['screen'] = id;
    this.subtitleEl.hidden = !def.subtitle;
    this.subtitleEl.replaceChildren(...(def.subtitle ? [img('frame/flourish.svg', '', 'v17-flourish'), h('span', {}, def.subtitle), img('frame/flourish.svg', '', 'v17-flourish r')] : []));
    this.overlay.hidden = false;
    this.layout();
    this.view = def.build(this.ctx);
    this.bodyEl.replaceChildren(this.view.root);
    this.view.update();
    const refresh = (): void => this.view?.update();
    this.unsub = this.engine.events.on('rpg:changed', refresh);
    const offChest = this.engine.events.on('loot:chest', refresh);
    const offFloor = this.engine.events.on('floor:cleared', refresh);
    const prev = this.unsub;
    this.unsub = () => {
      prev();
      offChest();
      offFloor();
    };
    this.timer = window.setInterval(refresh, 1000);
    window.requestAnimationFrame(() => (this.stage.querySelector<HTMLElement>('[data-autofocus]') ?? this.stage.querySelector<HTMLElement>('[data-close]'))?.focus());
  }

  close(): void {
    if (!this.isOpen) return;
    this.teardown();
    this.overlay.hidden = true;
    this.current = null;
    this.returnFocus?.focus?.();
  }

  private teardown(): void {
    window.clearInterval(this.timer);
    this.unsub?.();
    this.unsub = null;
    this.view?.destroy?.();
    this.view = null;
    this.stage.querySelector('.v17-dialog')?.remove();
  }

  private layout(): void {
    const w = window.innerWidth;
    const hgt = window.innerHeight;
    const mobile = w < MOBILE_MAX || (w < hgt && w < 1100);
    this.overlay.classList.toggle('mobile', mobile);
    this.stage.style.transform = mobile ? '' : `scale(${Math.min(w / DESIGN_W, hgt / DESIGN_H)})`;
  }

  private showHelp(): void {
    if (!this.current) return;
    const p = panel({ title: this.current.title });
    const list = h('ul', { style: 'margin:14px 24px;padding-left:18px;font-size:18px;line-height:1.4' }, ...this.current.help.map((l) => h('li', {}, l)));
    const ok = h('button', { type: 'button', class: 'v17-btn' }, 'Entendi');
    const wrap = h('div', { class: 'v17-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Ajuda — ${this.current.title}` }, p.root);
    p.body.append(list, h('div.acts', {}, ok));
    ok.addEventListener('click', () => wrap.remove());
    this.stage.append(wrap);
    ok.focus();
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      const dlg = this.stage.querySelector('.v17-dialog');
      if (dlg) dlg.remove();
      else this.close();
      e.preventDefault();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusables = [...this.stage.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input, select, [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      last.focus();
      e.preventDefault();
    } else if (!e.shiftKey && document.activeElement === last) {
      first.focus();
      e.preventDefault();
    }
  }
}
