import { GameConfig } from '../core/GameConfig';
import type { GameEngine } from '../core/GameEngine';
import { iconImg } from '../rendering/icons';
import { required } from './dom';
import { MENUS, type MenuDefinition, type MenuId, type MenuView } from './menus';
import { pixelTextCanvas } from './pixelText';
import type { Tooltip } from './Tooltip';

/**
 * Dock of icon buttons + one expandable window at a time. Views are built
 * lazily and cached; open views refresh their bound values periodically.
 */
export class MenuSystem {
  private readonly windowEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly iconEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly buttons = new Map<MenuId, HTMLButtonElement>();
  private readonly views = new Map<MenuId, MenuView>();
  private openId: MenuId | null = null;

  constructor(
    root: HTMLElement,
    private readonly engine: GameEngine,
    private readonly tooltip: Tooltip,
  ) {
    this.windowEl = required(root, '[data-window]');
    this.titleEl = required(root, '[data-window-title]');
    this.iconEl = required(root, '[data-window-icon]');
    this.bodyEl = required(root, '[data-window-body]');
    const closeBtn = required<HTMLButtonElement>(root, '[data-window-close]');
    closeBtn.innerHTML = iconImg('close', 14);
    closeBtn.addEventListener('click', () => this.close());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
    });
    this.buildDock(required(root, '[data-menu-buttons]'));
    this.buildSpeed(required(root, '[data-speed]'));
  }

  private buildDock(container: HTMLElement): void {
    for (const menu of MENUS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dock-btn';
      btn.innerHTML = iconImg(menu.icon, 24);
      btn.setAttribute('aria-label', menu.title);
      btn.setAttribute('aria-pressed', 'false');
      btn.dataset['tipTitle'] = menu.title;
      btn.dataset['tip'] = 'Abrir menu';
      btn.addEventListener('click', () => this.toggle(menu));
      container.append(btn);
      this.buttons.set(menu.id, btn);
    }
  }

  private buildSpeed(container: HTMLElement): void {
    for (const speed of GameConfig.speedOptions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'speed-btn';
      btn.append(pixelTextCanvas(`${speed}×`, '#f2ead8', 2));
      btn.setAttribute('aria-label', `Velocidade ${speed}x`);
      btn.dataset['value'] = String(speed);
      btn.dataset['tipTitle'] = `Velocidade ${speed}x`;
      btn.dataset['tip'] = 'Acelera a simulação sem alterar as regras de combate.';
      btn.classList.toggle('active', speed === this.engine.clock.getSpeed());
      btn.addEventListener('click', () => {
        this.engine.clock.setSpeed(speed);
        container.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
      });
      container.append(btn);
    }
  }

  toggle(menu: MenuDefinition): void {
    if (this.openId === menu.id) this.close();
    else this.open(menu);
  }

  open(menu: MenuDefinition): void {
    let view = this.views.get(menu.id);
    if (!view) {
      view = menu.build(this.engine);
      this.views.set(menu.id, view);
    }
    this.titleEl.replaceChildren(pixelTextCanvas(menu.title, '#ffd23f', 3));
    this.iconEl.innerHTML = iconImg(menu.icon, 24);
    this.bodyEl.replaceChildren(view.el);
    this.bodyEl.scrollTop = 0;
    view.update?.();
    this.windowEl.hidden = false;
    this.openId = menu.id;
    this.buttons.forEach((b, id) => {
      b.classList.toggle('active', id === menu.id);
      b.setAttribute('aria-pressed', String(id === menu.id));
    });
    this.tooltip.validate();
  }

  close(): void {
    this.windowEl.hidden = true;
    this.openId = null;
    this.buttons.forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-pressed', 'false');
    });
    this.tooltip.hide();
  }

  /** Refreshes the open window's bound values. */
  refresh(): void {
    if (!this.openId) return;
    this.views.get(this.openId)?.update?.();
  }
}
