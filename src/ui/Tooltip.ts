import { escapeHtml } from './dom';

/** Single delegated tooltip for every `[data-tip]` element (mouse, keyboard and touch). */
export class Tooltip {
  private current: HTMLElement | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly box: HTMLElement,
  ) {
    root.addEventListener('pointerover', (e) => this.onOver(e));
    root.addEventListener('pointermove', (e) => this.position(e.clientX, e.clientY));
    root.addEventListener('pointerout', (e) => {
      if (!this.current) return;
      const to = (e as PointerEvent).relatedTarget as Node | null;
      if (!to || !this.current.contains(to)) this.hide();
    });
    root.addEventListener('focusin', (e) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-tip]');
      if (!target) return;
      this.show(target);
      const r = target.getBoundingClientRect();
      this.position(r.right, r.top);
    });
    root.addEventListener('focusout', () => this.hide());
    window.addEventListener('scroll', () => this.hide(), true);
  }

  private onOver(e: PointerEvent): void {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-tip]');
    if (!target || !this.root.contains(target)) return;
    if (target !== this.current) this.show(target);
    this.position(e.clientX, e.clientY);
  }

  private show(target: HTMLElement): void {
    this.current = target;
    const title = target.dataset['tipTitle'] ?? '';
    const body = target.dataset['tip'] ?? '';
    const color = target.dataset['tipColor'];
    const lines = body
      .split('\n')
      .map((l) => `<p>${escapeHtml(l)}</p>`)
      .join('');
    this.box.innerHTML = `<h4${color ? ` style="color:${escapeHtml(color)}"` : ''}>${escapeHtml(title)}</h4>${lines}`;
    this.box.hidden = false;
  }

  hide(): void {
    this.current = null;
    this.box.hidden = true;
  }

  private position(x: number, y: number): void {
    if (this.box.hidden) return;
    const margin = 12;
    const { offsetWidth: w, offsetHeight: h } = this.box;
    let left = x + margin;
    let top = y - h - margin;
    if (left + w > window.innerWidth - 4) left = x - w - margin;
    if (top < 4) top = y + margin;
    this.box.style.left = `${Math.max(4, left)}px`;
    this.box.style.top = `${Math.max(4, Math.min(top, window.innerHeight - h - 4))}px`;
  }

  /** Hides the tooltip if its anchor was removed from the DOM. */
  validate(): void {
    if (this.current && !this.current.isConnected) this.hide();
  }
}
