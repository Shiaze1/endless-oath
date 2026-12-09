import { archetypesOf, HERO_NAMES, itemPower, type HeroId, type Item, type SlotId } from '../../rpg/items';
import { HERO_ART, heroBuild, heroIdentity, heroTabs } from './heroes';
import { fmt, fmt1, h, img, itemSlot, LOCK_SVG, panel, pct, sectionHead, statRow } from './kit';
import type { ScreenContext } from './ScreenManager';

/**
 * "Herói e Equipamento": hero tabs, identity, paperdoll, weapon archetypes and
 * the main attributes. Shared by Inventário (interactive) and Status do Herói
 * (read-mostly). The layout follows the approved art (598×736 panel).
 */
const DOLL: ReadonlyArray<{ slot: SlotId | 'cape' | 'belt' | 'relic'; x: number; y: number; size?: number; label: string }> = [
  { slot: 'helmet', x: 268, y: 205, label: 'Elmo' },
  { slot: 'earring1', x: 92, y: 268, label: 'Brinco\n(E)' },
  { slot: 'earring2', x: 166, y: 268, label: 'Brinco\n(D)' },
  { slot: 'amulet', x: 424, y: 268, label: 'Amuleto' },
  { slot: 'bracelet1', x: 62, y: 362, label: 'Bracelete\n(E)' },
  { slot: 'bracelet2', x: 146, y: 362, label: 'Bracelete\n(D)' },
  { slot: 'cape', x: 430, y: 362, label: 'Capa' },
  { slot: 'armor', x: 270, y: 380, label: 'Armadura' },
  { slot: 'ring1', x: 62, y: 456, label: 'Anel (E)' },
  { slot: 'ring2', x: 146, y: 456, label: 'Anel (D)' },
  { slot: 'belt', x: 270, y: 470, label: 'Cinto' },
  { slot: 'gloves', x: 430, y: 456, label: 'Luvas' },
  { slot: 'mainhand', x: 64, y: 552, size: 78, label: 'Arma\nprincipal' },
  { slot: 'offhand', x: 158, y: 552, size: 78, label: 'Arma\nsecundária' },
  { slot: 'boots', x: 284, y: 566, label: 'Botas' },
  { slot: 'relic', x: 420, y: 556, label: 'Relíquia /\nTalismã' },
];
const LOCKED_SLOT_NOTE = 'Capa, cinto e relíquia ficam bloqueados até uma decisão posterior (sem efeito nesta versão).';
const PLACEHOLDER: Partial<Record<string, string>> = {
  helmet: 'items/helm_knight', armor: 'items/armor_steel', gloves: 'items/gloves_steel', boots: 'items/boots_leather', amulet: 'items/amulet_ruby',
  earring1: 'items/earring_ruby', earring2: 'items/earring_ruby', bracelet1: 'items/bracelet_gold', bracelet2: 'items/bracelet_gold',
  ring1: 'items/ring_ruby', ring2: 'items/ring_ruby', mainhand: 'items/sword_fire', offhand: 'items/shield_lion', cape: 'items/hood_red', belt: 'items/bracelet_gold', relic: 'items/lantern',
};
const ARCH_ICON: Record<string, string> = {
  sword_shield: 'items/arch_sword_shield', greatsword: 'items/arch_greatsword', mace_shield: 'items/arch_mace_shield',
  staff: 'items/staff_fire', wand_grimoire: 'items/wand_ice', scepter_orb: 'items/staff_moon',
  longbow: 'items/bow_long', shortbow: 'items/bow_long', recurve: 'items/bow_long',
};

export interface HeroPanelOptions {
  ctx: ScreenContext;
  /** Mobile pane id. */
  mpane: string;
  cls?: string;
  getHero(): HeroId;
  setHero(hero: HeroId): void;
  selectedId?(): string | null;
  /** Click on an equipped item. */
  onItem?(item: Item, slot: SlotId): void;
  /** Click on an empty slot. */
  onEmpty?(label: string, slot: SlotId): void;
  archActive?(weapon: string): boolean;
  onArch?(weapon: string): void;
}

export function heroEquipmentPanel(o: HeroPanelOptions): { root: HTMLElement; render(): void } {
  const { ctx } = o;
  const { engine } = ctx;
  const left = panel({ title: 'Herói e Equipamento', cls: `inv-left${o.cls ? ` ${o.cls}` : ''}`, attrs: { 'data-mpane': o.mpane } });
  const tabsHost = h('div.inv-tabs', {});
  const identityHost = h('div.inv-identity', {});
  const doll = h('div.inv-doll', {});
  const archHost = h('div.inv-arch', {});
  const attrsHost = h('div.inv-attrs', {});
  left.body.append(tabsHost, identityHost, doll, archHost, attrsHost);

  function render(): void {
    const hero = o.getHero();
    const st = engine.state.rpg;
    const equipment = st.heroes[hero].equipment;
    const selectedId = o.selectedId?.() ?? null;
    tabsHost.replaceChildren(heroTabs(engine, hero, (hid) => o.setHero(hid)));
    const power = Object.values(equipment).reduce((s, it) => s + (it ? itemPower(it) : 0), 0);
    identityHost.replaceChildren(heroIdentity(engine, hero, h('div.inv-power', { title: 'Soma do poder dos equipamentos' }, h('span', {}, 'Poder'), h('b', {}, fmt(power)))));
    const art = HERO_ART[hero].full;
    const kids: Node[] = [h('div.inv-doll-ring', { 'aria-hidden': 'true' })];
    kids.push(art ? img(art, '', 'inv-hero-art') : img(HERO_ART[hero].portrait, '', 'inv-hero-art pending'));
    for (const d of DOLL) {
      const label = d.label.replace('\n', ' ');
      const isLockedSlot = d.slot === 'cape' || d.slot === 'belt' || d.slot === 'relic';
      const item = isLockedSlot ? null : (equipment[d.slot as SlotId] ?? null);
      const two = d.slot === 'offhand' && equipment.mainhand?.twoHanded;
      const slot = itemSlot(item, {
        size: d.size ?? 64,
        selected: !!item && item.id === selectedId,
        placeholder: PLACEHOLDER[d.slot],
        locked: isLockedSlot || !!two,
        title: isLockedSlot ? `${label} — bloqueado` : two ? 'Ocupado pela arma de duas mãos' : item ? undefined : `${label} — vazio`,
        onClick: () => {
          if (isLockedSlot) return ctx.toast(LOCKED_SLOT_NOTE);
          if (item) o.onItem?.(item, d.slot as SlotId);
          else o.onEmpty?.(label, d.slot as SlotId);
        },
      });
      if (isLockedSlot) slot.append(h('span', { class: 'v17-lockmark', html: LOCK_SVG, 'aria-hidden': 'true' }));
      kids.push(h('div', { class: `inv-dslot${d.slot === 'armor' || d.slot === 'belt' ? ' chest' : ''}`, style: `left:${d.x}px;top:${d.y}px` }, slot, h('div.v17-slot-label', {}, d.label)));
    }
    doll.replaceChildren(...kids);

    const cur = equipment.mainhand?.weapon ?? null;
    archHost.replaceChildren(
      h('div.inv-arch-title', {}, 'Arquétipos de arma', h('br'), `(${HERO_NAMES[hero]})`),
      ...archetypesOf(hero).map((a) => {
        const b = h(
          'button',
          { type: 'button', class: 'inv-arch-card', 'aria-pressed': String(cur === a.weapon || !!o.archActive?.(a.weapon)), title: `${a.name}\nDano ×${fmt1(a.damageCoef)} · Velocidade ×${fmt1(a.speedCoef)}\n${a.effect}` },
          img(ARCH_ICON[a.id] ?? 'items/sword_fire', ''),
          h('span', {}, a.name),
        );
        b.addEventListener('click', () => (o.onArch ? o.onArch(a.weapon) : ctx.toast(`${a.name}: dano ×${fmt1(a.damageCoef)}, velocidade ×${fmt1(a.speedCoef)}. ${a.effect}`)));
        return b;
      }),
      h('div.inv-arch-info', {}, h('span.i', {}, 'i'), 'A arma muda atributos e efeitos; o sprite de batalha não muda.'),
    );

    const b = heroBuild(engine, hero);
    const s = b.stats;
    attrsHost.replaceChildren(
      sectionHead('Atributos do Herói', true),
      h(
        'div.inv-attr-grid',
        {},
        statRow('icons/stat_hp.png', 'Vida', fmt(s.maxHp)),
        statRow('icons/stat_crit.png', 'Chance de Crítico', pct(s.critChance)),
        statRow(b.offense === 'magicPower' ? 'icons/stat_skill.png' : 'icons/stat_atk.png', b.offense === 'magicPower' ? 'Poder mágico' : 'Ataque', fmt(s[b.offense])),
        statRow('icons/stat_critdmg.png', 'Dano Crítico', pct(s.critMultiplier)),
        statRow('icons/stat_def.png', 'Defesa', fmt(s.defense)),
        statRow('icons/stat_aspd.png', 'Velocidade de Ataque', `${fmt1(s.attackSpeed)} /s`),
      ),
    );
  }

  return { root: left.root, render };
}
