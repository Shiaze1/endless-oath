/** Small DOM helpers shared by the menus. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Attributes for a tooltip target. Body lines are separated by "\n". */
export function tip(title: string, body: string, color?: string): string {
  const colorAttr = color ? ` data-tip-color="${escapeHtml(color)}"` : '';
  return `data-tip-title="${escapeHtml(title)}" data-tip="${escapeHtml(body)}"${colorAttr} tabindex="0"`;
}

export function required<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Missing UI element: ${selector}`);
  return el;
}

/**
 * Binds `[data-bind="key"]` elements so values can be refreshed without
 * rebuilding the DOM (keeps hover/tooltip state stable).
 */
export class Bindings {
  private readonly nodes = new Map<string, HTMLElement[]>();

  constructor(root: HTMLElement) {
    root.querySelectorAll<HTMLElement>('[data-bind]').forEach((el) => {
      const key = el.dataset['bind'] ?? '';
      const list = this.nodes.get(key) ?? [];
      list.push(el);
      this.nodes.set(key, list);
    });
  }

  text(key: string, value: string): void {
    for (const el of this.nodes.get(key) ?? []) if (el.textContent !== value) el.textContent = value;
  }

  width(key: string, ratio: number): void {
    const pct = `${Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0)) * 100}%`;
    for (const el of this.nodes.get(key) ?? []) el.style.width = pct;
  }
}
