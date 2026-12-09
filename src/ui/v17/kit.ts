import { RARITIES, type Item, type Rarity } from '../../rpg/items';
import { assetUrl } from '../../rpg/visual/assets';
import { itemArtId, type ItemArtPick } from '../../rpg/visual/itemArt';
import './kit.css';

/**
 * V1.7 UI kit: small, independent DOM components shared by the seven screens.
 * Components only render data handed to them; they never touch game rules.
 */

export const ASSET = '/assets/ui/v17/';
/** Resolves an asset ID through the central manifest (src/rpg/visual). */
export const asset = (id: string): string => assetUrl(id);

type Attrs = Record<string, string | number | boolean | null | undefined | ((e: Event) => void)>;
type Child = Node | string | number | null | undefined | false;

/** Hyperscript: h('div.cls#id', {attrs}, ...children). */
type Tag<T extends string> = T extends keyof HTMLElementTagNameMap ? HTMLElementTagNameMap[T] : HTMLElement;
export function h<T extends string>(tag: T, attrs: Attrs = {}, ...children: (Child | Child[])[]): Tag<T> {
  const [name, ...rest] = tag.split(/(?=[.#])/);
  const el = document.createElement(name || 'div') as Tag<T>;
  for (const part of rest) {
    if (part.startsWith('.')) el.classList.add(part.slice(1));
    else if (part.startsWith('#')) el.id = part.slice(1);
  }
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, '').toLowerCase(), v as EventListener);
    else if (k === 'class') el.className += ` ${String(v)}`;
    else if (k === 'html') el.innerHTML = String(v);
    else if (k === 'style') el.setAttribute('style', String(v));
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  append(el, children);
  return el;
}

export function append(el: Element, children: (Child | Child[])[]): void {
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function img(src: string, alt = '', cls = ''): HTMLImageElement {
  const url = src.startsWith('/') ? src : asset(src);
  // V1.8: pixel art de verdade (grade nativa) nunca é suavizada ao escalar
  const c = url.includes('/assets/rpg/') ? `${cls} v18-px`.trim() : cls;
  return h('img', { src: url, alt, class: c || undefined, loading: 'lazy', decoding: 'async', draggable: 'false' });
}

// ---------------------------------------------------------------- formatting
const nf = new Intl.NumberFormat('pt-BR');
const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmt = (n: number): string => nf.format(Math.round(n));
export const fmt1 = (n: number): string => nf1.format(n);
export const fmt2 = (n: number): string => nf2.format(n);
/** 0.123 → "12,3%". */
export const pct = (n: number, digits = 1): string => `${digits ? nf1.format(n * 100) : nf.format(Math.round(n * 100))}%`;
/** 0.05 → "5,0 p.p." */
export const pp = (n: number): string => `${nf1.format(n * 100)} p.p.`;
export const signed = (n: number, f: (x: number) => string = fmt): string => `${n >= 0 ? '+' : '−'}${f(Math.abs(n))}`;

// ---------------------------------------------------------------- ornaments
export const FLOURISH = (side: 'l' | 'r' = 'l'): HTMLImageElement => img('frame/flourish.svg', '', `v17-flourish ${side}`);

export function corners(el: HTMLElement): HTMLElement {
  for (const c of ['tl', 'tr', 'bl', 'br']) el.append(h('span', { class: `v17-corner ${c}`, 'aria-hidden': 'true' }));
  return el;
}

export interface PanelOptions {
  title?: string;
  icon?: string;
  cls?: string;
  /** Title bar aligned left (with icon) instead of centred with flourishes. */
  left?: boolean;
  flat?: boolean;
  extra?: Node[];
  attrs?: Attrs;
}

/** Gold-bevelled panel with an optional crimson title bar. `body` is where content goes. */
export function panel(opts: PanelOptions = {}): { root: HTMLElement; body: HTMLElement; head: HTMLElement | null } {
  const root = h('section', { class: `v17-panel${opts.flat ? ' flat' : ''}${opts.cls ? ` ${opts.cls}` : ''}`, ...(opts.attrs ?? {}) });
  if (!opts.flat) corners(root);
  let head: HTMLElement | null = null;
  if (opts.title !== undefined) {
    head = h('header', { class: `v17-ph${opts.left ? ' left' : ''}` });
    if (opts.left) {
      if (opts.icon) head.append(img(opts.icon, '', 'v17-ph-icon'));
      head.append(h('span', {}, opts.title));
    } else {
      head.append(FLOURISH('l'), h('span', {}, opts.title), FLOURISH('r'));
    }
    if (opts.extra?.length) head.append(h('div.v17-ph-extra', {}, ...opts.extra));
    root.append(head);
    root.setAttribute('aria-label', opts.title);
  }
  const body = h('div', { class: 'v17-pbody' });
  root.append(body);
  return { root, body, head };
}

export function sectionHead(text: string, bar = false): HTMLElement {
  return h('div', { class: `v17-sh${bar ? ' bar' : ''}`, role: 'heading', 'aria-level': '3' }, text);
}

export type ButtonVariant = 'green' | 'blue' | 'red' | 'gold' | 'dark';
export function button(label: string, variant: ButtonVariant = 'green', opts: { icon?: string; size?: 'big' | 'sm'; onClick?: () => void; title?: string; disabled?: boolean } = {}): HTMLButtonElement {
  const b = h('button', { type: 'button', class: `v17-btn ${variant === 'green' ? '' : variant}${opts.size ? ` ${opts.size}` : ''}`, title: opts.title, disabled: opts.disabled });
  if (opts.icon) b.append(opts.icon.startsWith('<') ? h('span', { html: opts.icon, 'aria-hidden': 'true', style: 'display:contents' }) : img(opts.icon));
  b.append(h('span', {}, label));
  if (opts.onClick) b.addEventListener('click', opts.onClick);
  return b;
}

export function resource(icon: string, label: string, value: string): { root: HTMLElement; value: HTMLElement } {
  const v = h('b', {}, value);
  const root = h('div.v17-res', {}, img(icon), h('span', {}, `${label}:`), v);
  return { root, value: v };
}

export function meter(ratio: number, text = '', cls = ''): HTMLElement {
  const r = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  return h('div', { class: `v17-meter ${cls}`, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(r * 100) }, h('span', { style: `width:calc(${r * 100}% - 2px)` }), text ? h('b', {}, text) : null);
}

export function statRow(icon: string | null, label: string, value: string, delta?: { text: string; cls?: string }): HTMLElement {
  return h('div.v17-stat', {}, icon ? img(icon) : null, h('span.lbl', {}, label), h('span.val', {}, value), delta ? h('span', { class: `delta ${delta.cls ?? ''}` }, delta.text) : null);
}

export function note(text: string): HTMLElement {
  return h('div.v17-note', {}, h('span.i', { 'aria-hidden': 'true' }, 'i'), h('span', {}, text));
}

// ---------------------------------------------------------------- items
/** V1.8: arte do item pelo manifesto (arquétipo + raridade + semente); o `icon` do save só é usado como último recurso. */
export const itemIcon = (item: ItemArtPick): string => asset(itemArtId(item));

export interface SlotOptions {
  size?: number | undefined;
  selected?: boolean | undefined;
  badge?: string | undefined;
  label?: string | undefined;
  placeholder?: string | undefined;
  locked?: boolean | undefined;
  onClick?: ((e: MouseEvent) => void) | undefined;
  title?: string | undefined;
}

/** Item frame coloured by rarity; empty when `item` is null. */
export function itemSlot(item: Item | null, opts: SlotOptions = {}): HTMLButtonElement {
  const b = h('button', {
    type: 'button',
    class: `v17-slot${item ? '' : ' empty'}${opts.locked ? ' locked-slot' : ''}`,
    'data-rarity': item?.rarity,
    'aria-pressed': opts.selected ? 'true' : 'false',
    'aria-label': opts.title ?? (item ? `${item.name} — ${RARITIES[item.rarity].name}, nível ${item.itemLevel}` : (opts.label ?? 'Espaço vazio')),
    style: opts.size ? `--s:${opts.size}px` : undefined,
    disabled: opts.locked && !opts.onClick ? true : undefined,
  });
  if (item) {
    b.append(img(itemIcon(item), ''));
    if (item.favorite) b.append(h('span.v17-star', { 'aria-hidden': 'true' }, '★'));
    if (item.locked) b.append(h('span', { class: 'v17-lockmark', html: LOCK_SVG, 'aria-hidden': 'true' }));
  } else if (opts.placeholder) b.append(img(opts.placeholder, ''));
  if (opts.badge) b.append(h('span.v17-badge', {}, opts.badge));
  if (opts.onClick) b.addEventListener('click', opts.onClick);
  return b;
}

export function rarityChip(r: Rarity, pressed: boolean, onClick?: () => void, label?: string): HTMLButtonElement {
  return h('button', { type: 'button', class: 'v17-chip', 'data-rarity': r, 'aria-pressed': pressed ? 'true' : 'false', onclick: onClick ? () => onClick() : undefined }, label ?? RARITIES[r].name);
}

// ---------------------------------------------------------------- inline SVG glyphs
export const LOCK_SVG = `<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="#1a0f04" stroke-width="4"/><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="#d8b15b" stroke-width="2"/><rect x="4" y="10" width="16" height="12" rx="2" fill="#c99a45" stroke="#1a0f04" stroke-width="1.5"/><rect x="11" y="13" width="2" height="5" fill="#3a2508"/></svg>`;
export const CLOSE_SVG = `<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" stroke="#1a0f04" stroke-width="6" stroke-linecap="round"/><path d="M5 5l14 14M19 5L5 19" stroke="#f3d88f" stroke-width="3" stroke-linecap="round"/></svg>`;
export const CHECK_SVG = `<svg viewBox="0 0 24 24"><path d="M4 13l5 5L20 6" fill="none" stroke="#0c2a08" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 13l5 5L20 6" fill="none" stroke="#9bf07a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const ARROW_SVG = `<svg viewBox="0 0 24 24"><path d="M12 3l8 9h-5v9H9v-9H4z" fill="#ffe08a" stroke="#1a0f04" stroke-width="1.5"/></svg>`;
export const CYCLE_SVG = `<svg viewBox="0 0 24 24"><path d="M19 8a8 8 0 0 0-14 2M5 16a8 8 0 0 0 14-2" fill="none" stroke="#1a0f04" stroke-width="4.5" stroke-linecap="round"/><path d="M19 8a8 8 0 0 0-14 2M5 16a8 8 0 0 0 14-2" fill="none" stroke="#bfe0ff" stroke-width="2.2" stroke-linecap="round"/><path d="M20 3v6h-6M4 21v-6h6" fill="none" stroke="#bfe0ff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const TRASH_SVG = `<svg viewBox="0 0 24 24"><path d="M5 7h14l-1.2 13H6.2zM9 7V4h6v3M3 7h18" fill="#c9c2b6" stroke="#1a0f04" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

// ---------------------------------------------------------------- feedback
export function toast(stage: HTMLElement, text: string, bad = false): void {
  stage.querySelector('.v17-toast')?.remove();
  const t = h('div', { class: `v17-toast${bad ? ' bad' : ''}`, role: 'status', 'aria-live': 'polite' }, text);
  stage.append(t);
  window.setTimeout(() => (t.style.opacity = '0'), 2200);
  window.setTimeout(() => t.remove(), 2600);
}

/** Modal confirmation inside the screen. Resolves true on confirm. */
export function confirmDialog(stage: HTMLElement, title: string, text: string, confirmLabel = 'Confirmar', variant: ButtonVariant = 'red'): Promise<boolean> {
  return new Promise((resolve) => {
    const p = panel({ title });
    const done = (v: boolean): void => {
      wrap.remove();
      resolve(v);
    };
    const ok = button(confirmLabel, variant, { onClick: () => done(true) });
    p.body.append(h('p', {}, text), h('div.acts', {}, button('Cancelar', 'dark', { onClick: () => done(false) }), ok));
    const wrap = h('div', { class: 'v17-dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title }, p.root);
    wrap.addEventListener('keydown', (e) => {
      if ((e as KeyboardEvent).key === 'Escape') {
        e.stopPropagation();
        done(false);
      }
    });
    stage.append(wrap);
    ok.focus();
  });
}
