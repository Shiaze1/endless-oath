import { GameConfig } from '../core/GameConfig';
import type { GameEngine } from '../core/GameEngine';
import { iconImg } from '../rendering/icons';
import { escapeHtml, required } from './dom';
import { MENUS, type MenuDefinition, type MenuId, type MenuView } from './menus';
import type { Tooltip } from './Tooltip';

/** One entry of the side menu. `menu` maps to an existing window; planned entries are disabled. */
export interface SidebarEntry {
  id: string;
  label: string;
  /** SVG under /assets/ui/icones or a pixel icon from icons.ts. */
  icon: { svg: string } | { px: Parameters<typeof iconImg>[0] } | { src: string };
  menu?: MenuId;
  /** V1.7 full-screen interface opened instead of a window. */
  screen?: string;
  /** Focus target inside the window (e.g. the attribute section of Personagem). */
  anchor?: string;
  planned?: string;
}

export const SIDEBAR: readonly SidebarEntry[] = [
  { id: 'game', label: 'Jogo', icon: { svg: 'jogo' } },
  { id: 'character', label: 'Personagem', icon: { svg: 'personagem' }, menu: 'character' },
  { id: 'attributes', label: 'Atributos', icon: { svg: 'atributos' }, menu: 'character', anchor: '[data-section="attributes"]' },
  { id: 'inventory', label: 'Inventário', icon: { svg: 'inventario' }, menu: 'inventory', screen: 'inventory' },
  { id: 'status', label: 'Status do Herói', icon: { svg: 'equipamento' }, menu: 'equipment', screen: 'status' },
  { id: 'skills', label: 'Talentos', icon: { svg: 'habilidades' }, menu: 'skills', screen: 'talents' },
  { id: 'runes', label: 'Árvore de Runas', icon: { src: '/assets/ui/v17/runes/root.webp' }, screen: 'runes' },
  { id: 'loot', label: 'Câmara do Saque', icon: { src: '/assets/ui/v17/chests/legendary.png' }, screen: 'loot' },
  { id: 'cube', label: 'Cubo Arcano', icon: { src: '/assets/ui/v17/scenes/cube_icon.webp' }, screen: 'cube' },
  { id: 'dungeon', label: 'Portais', icon: { svg: 'masmorra' }, menu: 'dungeon', screen: 'portals' },
  { id: 'classes', label: 'Classes', icon: { px: 'classes' }, menu: 'classes' },
  { id: 'stats', label: 'Estatísticas', icon: { px: 'stats' }, menu: 'stats' },
  { id: 'hall', label: 'Salão dos Imortais', icon: { svg: 'salao' }, menu: 'hall' },
  { id: 'prestige', label: 'Prestígio', icon: { px: 'prestige' }, menu: 'prestige' },
  { id: 'achievements', label: 'Conquistas', icon: { svg: 'conquistas' }, planned: 'Conquistas chegam na Fase 6 — Sistemas avançados.' },
  { id: 'shop', label: 'Loja', icon: { svg: 'loja' }, planned: 'Planejada. Não há compras nem moedas extras nesta versão.' },
  { id: 'events', label: 'Eventos', icon: { svg: 'eventos' }, planned: 'Planejados. Nenhum evento ativo nesta versão.' },
];

function iconMarkup(icon: SidebarEntry['icon'], size: number): string {
  if ('src' in icon) return `<img class="ed-icon" src="${icon.src}" width="${size}" height="${size}" alt="" style="object-fit:contain">`;
  if ('svg' in icon) {
    const illustrated = ['jogo', 'personagem', 'inventario', 'habilidades', 'equipamento', 'atributos', 'conquistas', 'loja', 'eventos', 'masmorra', 'salao'].includes(icon.svg);
    const path = illustrated ? `/assets/ui/oath/icon-${icon.svg}.png` : `/assets/ui/icones/${icon.svg}.svg`;
    return `<img class="ed-icon" src="${path}" width="${size}" height="${size}" alt="">`;
  }
  return iconImg(icon.px, size, 'ed-icon');
}

/**
 * Side menu + one modal window at a time. Views are built lazily and cached;
 * the open view refreshes its bound values periodically. Combat keeps running
 * while a window is open. Escape / close / backdrop close it and focus returns
 * to the control that opened it.
 */
export class MenuSystem {
  private readonly windowEl: HTMLElement;
  private readonly boxEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly iconEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly sideButtons = new Map<string, HTMLButtonElement>();
  private readonly views = new Map<MenuId, MenuView>();
  private readonly menus = new Map<MenuId, MenuDefinition>();
  private openId: MenuId | null = null;
  private openEntry = 'game';
  private returnFocus: HTMLElement | null = null;
  /** Opens a V1.7 screen; returns false when the id is not a screen. */
  screenHook: ((id: string) => boolean) | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly engine: GameEngine,
    private readonly tooltip: Tooltip,
    extraMenus: readonly MenuDefinition[] = [],
  ) {
    for (const m of [...MENUS, ...extraMenus]) this.menus.set(m.id, m);
    this.windowEl = required(root, '[data-window]');
    this.boxEl = required(this.windowEl, '[role="dialog"]');
    this.titleEl = required(root, '[data-window-title]');
    this.iconEl = required(root, '[data-window-icon]');
    this.bodyEl = required(root, '[data-window-body]');
    required<HTMLButtonElement>(root, '[data-window-close]').addEventListener('click', () => this.close());
    required<HTMLElement>(root, '[data-window-backdrop]').addEventListener('click', () => this.close());
    document.addEventListener('keydown', (e) => this.onKey(e));
    this.buildSidebar(required(root, '[data-sidebar]'));
    this.buildSpeed(required(root, '[data-speed]'));
    // Any element with data-open="<menu id>" opens that window.
    root.addEventListener('click', (e) => {
      const trigger = (e.target as HTMLElement).closest<HTMLElement>('[data-open]');
      const id = trigger?.dataset['open'] as MenuId | undefined;
      if (trigger && id && this.screenHook?.(id)) return;
      if (trigger && id && this.menus.has(id)) this.openMenu(id, trigger);
    });
  }

  private buildSidebar(container: HTMLElement): void {
    for (const entry of SIDEBAR) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-side-btn';
      btn.innerHTML = `${iconMarkup(entry.icon, 22)}<span>${escapeHtml(entry.label)}</span>${entry.planned ? '<small>Em breve</small>' : ''}`;
      btn.dataset['entry'] = entry.id;
      if (entry.planned) {
        btn.disabled = true;
        btn.setAttribute('aria-disabled', 'true');
        // Disabled buttons do not receive pointer events in every browser: tooltip on a wrapper.
        const wrap = document.createElement('span');
        wrap.className = 'ed-side-wrap';
        wrap.dataset['tipTitle'] = entry.label;
        wrap.dataset['tip'] = entry.planned;
        wrap.append(btn);
        container.append(wrap);
      } else {
        btn.addEventListener('click', () => {
          if (entry.screen && this.screenHook?.(entry.screen)) {
            this.close();
            return;
          }
          if (!entry.menu) this.close();
          else this.openMenu(entry.menu, btn, entry);
        });
        container.append(btn);
      }
      this.sideButtons.set(entry.id, btn);
    }
    this.markActive();
  }

  private buildSpeed(container: HTMLElement): void {
    for (const speed of GameConfig.speedOptions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-btn ed-speed-btn';
      btn.textContent = `${speed}×`;
      btn.setAttribute('aria-label', `Velocidade ${speed}x`);
      btn.dataset['value'] = String(speed);
      btn.dataset['tipTitle'] = `Velocidade ${speed}x`;
      btn.dataset['tip'] = 'Acelera a simulação sem alterar as regras de combate.';
      btn.setAttribute('aria-pressed', String(speed === this.engine.clock.getSpeed()));
      btn.addEventListener('click', () => {
        this.engine.clock.setSpeed(speed);
        container.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      });
      container.append(btn);
    }
  }

  private markActive(): void {
    this.sideButtons.forEach((b, id) => {
      const active = id === this.openEntry;
      b.classList.toggle('active', active);
      if (active) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
  }

  isOpen(): boolean {
    return this.openId !== null;
  }

  openMenu(id: MenuId, opener?: HTMLElement | null, entry?: SidebarEntry): void {
    const menu = this.menus.get(id);
    if (!menu) return;
    if (!this.openId) this.returnFocus = opener ?? (document.activeElement as HTMLElement | null);
    let view = this.views.get(id);
    if (!view) {
      view = menu.build(this.engine);
      this.views.set(id, view);
    }
    this.titleEl.textContent = menu.title;
    this.iconEl.innerHTML = menu.iconSvg ? `<img class="ed-icon" src="/assets/ui/icones/${menu.iconSvg}.svg" alt="" width="24" height="24">` : iconImg(menu.icon, 24, 'ed-icon');
    this.bodyEl.replaceChildren(view.el);
    view.update?.();
    this.windowEl.hidden = false;
    this.root.classList.add('modal-open');
    this.openId = id;
    this.openEntry = entry?.id ?? SIDEBAR.find((s) => s.menu === id && !s.anchor)?.id ?? id;
    this.markActive();
    this.tooltip.hide();
    const anchor = entry?.anchor ? view.el.querySelector<HTMLElement>(entry.anchor) : null;
    this.bodyEl.scrollTop = 0;
    if (anchor) anchor.scrollIntoView({ block: 'start' });
    required<HTMLButtonElement>(this.boxEl, '[data-window-close]').focus();
  }

  close(): void {
    if (!this.openId) {
      this.openEntry = 'game';
      this.markActive();
      return;
    }
    this.windowEl.hidden = true;
    this.root.classList.remove('modal-open');
    this.openId = null;
    this.openEntry = 'game';
    this.markActive();
    this.tooltip.hide();
    const back = this.returnFocus;
    this.returnFocus = null;
    if (back && document.contains(back)) back.focus();
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.openId) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
      return;
    }
    if (e.key !== 'Tab') return;
    // Keep keyboard focus inside the window while it is open.
    const focusable = Array.from(
      this.boxEl.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input, select, [tabindex]:not([tabindex="-1"])'),
    ).filter((el) => el.offsetParent !== null);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  /** Refreshes the open window's bound values. */
  refresh(): void {
    if (!this.openId) return;
    this.views.get(this.openId)?.update?.();
  }
}
