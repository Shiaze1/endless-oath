import { buildForState } from '../../../rpg/heroBuild';
import {
  archetypeForWeapon,
  archetypesOf,
  CATEGORY_NAMES,
  ITEM_STAT_LABELS,
  ITEM_STAT_UNIT,
  itemPower,
  itemStats,
  RARITIES,
  RARITY_IDS,
  requiredLevel,
  sellValue,
  SLOT_CATEGORY,
  SLOT_NAMES,
  slotsFor,
  type HeroId,
  type Item,
  type ItemStat,
  type Rarity,
  type SlotId,
} from '../../../rpg/items';
import { INVENTORY_SIZE, needsConfirmation, STASH_SIZE } from '../../../rpg/state';
import { HERO_ART, heroIdentity, heroLevel, heroLocked, heroTabs } from '../heroes';
import { button, fmt, fmt1, h, img, itemSlot, LOCK_SVG, meter, panel, pct, pp, rarityChip, resource, sectionHead, signed, statRow, TRASH_SVG } from '../kit';
import type { ScreenContext, ScreenDef, ScreenView } from '../ScreenManager';
import './inventory.css';

const PAGE = 48;

/** Paperdoll layout (left panel coordinates, centre of each slot), following the approved art. */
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
const STAT_ICON: Partial<Record<ItemStat, string>> = {
  attack: 'icons/stat_atk.png', magicPower: 'icons/stat_skill.png', maxHp: 'icons/stat_hp.png', defense: 'icons/stat_def.png', magicDefense: 'icons/stat_shield.png',
  critChance: 'icons/stat_crit.png', critMultiplier: 'icons/stat_critdmg.png', attackSpeedPct: 'icons/stat_aspd.png', lifesteal: 'icons/stat_lifesteal.png',
  cdr: 'icons/stat_cdr.png', bossDamagePct: 'icons/stat_boss.png', manaRegenPct: 'icons/stat_regen.png', dodgeChance: 'icons/stat_aspd.png', maxMana: 'icons/stat_cost.png',
};

export function statText(stat: ItemStat, v: number): string {
  const u = ITEM_STAT_UNIT[stat];
  return u === 'flat' ? `+${fmt(v)}` : u === 'pp' ? `+${fmt1(v * 100)}${stat === 'critMultiplier' ? '%' : '%'}` : `+${fmt1(v * 100)}%`;
}

function weaponTypeLabel(item: Item): string {
  if (item.weapon) return `${archetypeForWeapon(item.weapon).name.split(' e ')[0]} (${item.twoHanded ? '2M' : '1M'})`;
  return CATEGORY_NAMES[item.category];
}

function buildInventory(ctx: ScreenContext): ScreenView {
  const { engine, rpg } = ctx;
  let viewHero: HeroId = engine.state.rpg.activeHero;
  let selectedId: string | null = null;
  let source: 'inventory' | 'stash' = 'inventory';
  let page = 0;
  let filter = new Set<Rarity>(RARITY_IDS);
  let sort: 'recent' | 'rarity' | 'level' | 'power' | 'slot' = 'rarity';
  let search = '';
  let archFilter: string | null = null;
  let compareIndex = 0;

  const root = h('div.v17-inv', {});
  // ---------------------------------------------------------------- left
  const left = panel({ title: 'Herói e Equipamento', cls: 'inv-left', attrs: { 'data-mpane': 'hero' } });
  const tabsHost = h('div.inv-tabs', {});
  const identityHost = h('div.inv-identity', {});
  const doll = h('div.inv-doll', {});
  const archHost = h('div.inv-arch', {});
  const attrsHost = h('div.inv-attrs', {});
  left.body.append(tabsHost, identityHost, doll, archHost, attrsHost);

  // ---------------------------------------------------------------- middle
  const countEl = h('span', {});
  const srcInv = h('button', { type: 'button', class: 'inv-src', 'aria-pressed': 'true' }, img('runes/loot_bag.png', ''), h('span', {}, 'Inventário '), countEl);
  const stashCount = h('span', {});
  const srcStash = h('button', { type: 'button', class: 'inv-src', 'aria-pressed': 'false' }, h('span', {}, 'Depósito '), stashCount);
  const sortSel = h('select', { class: 'v17-select', 'aria-label': 'Ordenar' },
    ...[['rarity', 'Raridade'], ['level', 'Nível'], ['power', 'Poder'], ['slot', 'Espaço'], ['recent', 'Recentes']].map(([v, l]) => h('option', { value: v! }, l!)));
  const searchIn = h('input', { class: 'v17-input', type: 'search', placeholder: 'Buscar…', 'aria-label': 'Buscar no inventário' });
  const mid = panel({ title: '', left: true, cls: 'inv-mid', attrs: { 'data-mpane': 'items' } });
  mid.head!.replaceChildren(srcInv, srcStash, h('div.v17-ph-extra', {}, sortSel, searchIn));
  const chips = h('div.inv-chips', { role: 'group', 'aria-label': 'Filtrar por raridade' });
  const grid = h('div', { class: 'inv-grid', role: 'grid', 'aria-label': 'Itens' });
  const pager = h('nav', { class: 'inv-pager', 'aria-label': 'Páginas' });
  const archNote = h('div.inv-archnote', { hidden: true });
  mid.body.append(chips, archNote, grid, pager);

  // ---------------------------------------------------------------- right
  const right = panel({ cls: 'inv-right', attrs: { 'data-mpane': 'detail' } });
  const detail = h('div.inv-detail', {});
  const actions = h('div.inv-actions', {});
  right.body.append(detail, actions);

  // ---------------------------------------------------------------- bottom bar
  const gold = resource('icons/gold.png', 'Ouro', '0');
  const essence = resource('icons/essence.png', 'Essência', '0');
  const sell = resource('icons/gold.png', 'Valor de Venda', '—');
  const bottom = h('div.inv-bottom', {}, h('div.inv-res', {}, gold.root, essence.root), sell.root);

  const mtabs = h('div.v17-mtabs', { role: 'tablist' });
  const panes: Array<[string, string]> = [['hero', 'Herói'], ['items', 'Itens'], ['detail', 'Detalhes']];
  let mpane = 'items';
  const setPane = (id: string): void => {
    mpane = id;
    for (const el of root.querySelectorAll<HTMLElement>('[data-mpane]')) el.classList.toggle('mshow', el.dataset['mpane'] === id);
    for (const b of mtabs.querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset['p'] === id));
  };
  for (const [id, label] of panes) {
    const b = h('button', { type: 'button', class: 'v17-tab', 'data-p': id, role: 'tab' }, label);
    b.addEventListener('click', () => setPane(id));
    mtabs.append(b);
  }
  root.append(mtabs, left.root, mid.root, right.root, bottom);

  // ---------------------------------------------------------------- data helpers
  const st = () => engine.state.rpg;
  const equipment = () => st().heroes[viewHero].equipment;
  const editable = () => viewHero === st().activeHero && !heroLocked(engine, viewHero);
  const allItems = (): Item[] => [...st().inventory, ...st().stash, ...Object.values(equipment()).filter((i): i is Item => !!i)];
  const selected = (): Item | null => allItems().find((i) => i.id === selectedId) ?? null;
  const equippedSlotOf = (id: string): SlotId | null => (Object.entries(equipment()).find(([, it]) => it?.id === id)?.[0] as SlotId) ?? null;
  const list = (): Item[] => {
    const q = search.trim().toLowerCase();
    const items = (source === 'inventory' ? st().inventory : st().stash).filter(
      (i) => filter.has(i.rarity) && (!q || i.name.toLowerCase().includes(q) || CATEGORY_NAMES[i.category].toLowerCase().includes(q)) && (!archFilter || i.weapon === archFilter),
    );
    const idx = new Map(st().inventory.map((i, n) => [i.id, n]));
    const order: Record<string, (a: Item, b: Item) => number> = {
      rarity: (a, b) => RARITIES[b.rarity].index - RARITIES[a.rarity].index || b.itemLevel - a.itemLevel,
      level: (a, b) => b.itemLevel - a.itemLevel,
      power: (a, b) => itemPower(b) - itemPower(a),
      slot: (a, b) => a.category.localeCompare(b.category) || RARITIES[b.rarity].index - RARITIES[a.rarity].index,
      recent: (a, b) => (idx.get(b.id) ?? 0) - (idx.get(a.id) ?? 0),
    };
    return items.sort(order[sort]);
  };

  /** Equipped item the selection would replace (cycles between paired slots). */
  const compareTarget = (item: Item): Item | null => {
    const slots = slotsFor(item.category);
    const s = slots[compareIndex % slots.length]!;
    return equippedSlotOf(item.id) ? null : (equipment()[s] ?? null);
  };

  const run = (r: { ok: boolean; reason?: string; message?: string }): void => {
    if (!r.ok) ctx.toast(r.reason ?? 'Ação indisponível.', true);
    else if (r.message) ctx.toast(r.message);
  };

  // ---------------------------------------------------------------- renderers
  function renderLeft(): void {
    tabsHost.replaceChildren(heroTabs(engine, viewHero, (hid) => {
      viewHero = hid;
      selectedId = null;
      update();
    }));
    const power = Object.values(equipment()).reduce((s, it) => s + (it ? itemPower(it) : 0), 0);
    identityHost.replaceChildren(heroIdentity(engine, viewHero, h('div.inv-power', { title: 'Soma do poder dos equipamentos' }, h('span', {}, 'Poder'), h('b', {}, fmt(power)))));
    const art = HERO_ART[viewHero].full;
    const kids: Node[] = [h('div.inv-doll-ring', { 'aria-hidden': 'true' })];
    kids.push(art ? img(art, '', 'inv-hero-art') : img(HERO_ART[viewHero].portrait, '', 'inv-hero-art pending'));
    for (const d of DOLL) {
      const isLockedSlot = d.slot === 'cape' || d.slot === 'belt' || d.slot === 'relic';
      const item = isLockedSlot ? null : (equipment()[d.slot as SlotId] ?? null);
      const two = d.slot === 'offhand' && equipment().mainhand?.twoHanded;
      const slot = itemSlot(item, {
        size: d.size ?? 64,
        selected: !!item && item.id === selectedId,
        placeholder: PLACEHOLDER[d.slot],
        locked: isLockedSlot || !!two,
        title: isLockedSlot ? `${d.label.replace('\n', ' ')} — bloqueado` : two ? 'Ocupado pela arma de duas mãos' : item ? undefined : `${d.label.replace('\n', ' ')} — vazio`,
        onClick: () => {
          if (isLockedSlot) return ctx.toast(LOCKED_SLOT_NOTE);
          if (item) {
            selectedId = item.id;
            if (ctx.mobile()) setPane('detail');
          } else {
            // Empty slot: filter the bag to what fits here.
            search = '';
            archFilter = null;
            source = 'inventory';
            ctx.toast(`Itens para ${d.label.replace('\n', ' ')}: ${CATEGORY_NAMES[SLOT_CATEGORY[d.slot as SlotId]]}`);
          }
          update();
        },
      });
      if (isLockedSlot) slot.append(h('span', { class: 'v17-lockmark', html: LOCK_SVG, 'aria-hidden': 'true' }));
      const cell = h('div', { class: `inv-dslot${d.slot === 'armor' || d.slot === 'belt' ? ' chest' : ''}`, style: `left:${d.x}px;top:${d.y}px` }, slot, h('div.v17-slot-label', {}, d.label));
      kids.push(cell);
    }
    doll.replaceChildren(...kids);

    // archetypes
    const cur = equipment().mainhand?.weapon ?? null;
    archHost.replaceChildren(
      h('div.inv-arch-title', {}, 'Arquétipos de arma', h('br'), `(${(viewHero === 'warrior' ? 'Dárion' : viewHero === 'mage' ? 'Selene' : 'Nyra')})`),
      ...archetypesOf(viewHero).map((a) => {
        const b = h(
          'button',
          { type: 'button', class: 'inv-arch-card', 'aria-pressed': String(cur === a.weapon || archFilter === a.weapon), title: `${a.name}\nDano ×${fmt1(a.damageCoef)} · Velocidade ×${fmt1(a.speedCoef)}\n${a.effect}` },
          img(ARCH_ICON[a.id] ?? 'items/sword_fire', ''),
          h('span', {}, a.name),
        );
        b.addEventListener('click', () => {
          archFilter = archFilter === a.weapon ? null : a.weapon;
          page = 0;
          update();
        });
        return b;
      }),
      h('div.inv-arch-info', {}, h('span.i', {}, 'i'), 'A arma muda atributos e efeitos; o sprite de batalha não muda.'),
    );

    const b = viewHero === st().activeHero ? engine.build : buildForState({ hero: engine.state.hero, rpg: { ...st(), activeHero: viewHero } });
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

  function renderMid(): void {
    countEl.textContent = `(${st().inventory.length} / ${INVENTORY_SIZE})`;
    stashCount.textContent = `(${st().stash.length} / ${STASH_SIZE})`;
    srcInv.setAttribute('aria-pressed', String(source === 'inventory'));
    srcStash.setAttribute('aria-pressed', String(source === 'stash'));
    chips.replaceChildren(
      ...RARITY_IDS.map((r) =>
        rarityChip(r, filter.has(r), () => {
          if (filter.size === RARITY_IDS.length) filter = new Set([r]);
          else if (filter.has(r) && filter.size === 1) filter = new Set(RARITY_IDS);
          else filter.has(r) ? filter.delete(r) : filter.add(r);
          page = 0;
          update();
        }),
      ),
    );
    archNote.hidden = !archFilter;
    archNote.textContent = archFilter ? `Mostrando só armas do arquétipo selecionado. Clique no arquétipo de novo para limpar.` : '';
    const items = list();
    const pages = Math.max(1, Math.ceil((source === 'inventory' ? INVENTORY_SIZE : STASH_SIZE) / PAGE));
    page = Math.min(page, pages - 1);
    const shown = items.slice(page * PAGE, page * PAGE + PAGE);
    const cells: Node[] = shown.map((it) =>
      itemSlot(it, {
        size: 74,
        selected: it.id === selectedId,
        badge: `${it.itemLevel}`,
        onClick: () => {
          selectedId = it.id;
          compareIndex = 0;
          if (ctx.mobile()) setPane('detail');
          update();
        },
      }),
    );
    while (cells.length < PAGE) cells.push(h('div', { class: 'v17-slot empty', 'aria-hidden': 'true', style: '--s:74px' }));
    grid.replaceChildren(...cells);
    const pbtn = (label: string, to: number, cur = false, aria?: string): HTMLButtonElement => {
      const b = h('button', { type: 'button', class: `inv-pg${cur ? ' cur' : ''}`, 'aria-current': cur ? 'page' : undefined, 'aria-label': aria ?? `Página ${label}`, disabled: to < 0 || to >= pages || undefined }, label);
      b.addEventListener('click', () => {
        page = to;
        update();
      });
      return b;
    };
    pager.replaceChildren(pbtn('«', 0, false, 'Primeira'), pbtn('‹', page - 1, false, 'Anterior'), ...Array.from({ length: pages }, (_, i) => pbtn(String(i + 1), i, i === page)), pbtn('›', page + 1, false, 'Próxima'), pbtn('»', pages - 1, false, 'Última'));
  }

  function renderRight(): void {
    const it = selected();
    actions.replaceChildren();
    if (!it) {
      detail.replaceChildren(
        h('div.inv-empty', {}, img('runes/loot_bag.png', ''), h('p', {}, 'Selecione um equipamento para ver atributos, comparação e ações.'), h('p.v17-muted', {}, 'Baús chegam a cada andar concluído (chance de 30% + 5 p.p. por andar sem baú). Abra-os na Câmara do Saque.')),
      );
      sell.value.textContent = '—';
      return;
    }
    const eqSlot = equippedSlotOf(it.id);
    const target = compareTarget(it);
    const stats = itemStats(it);
    const tStats = target ? itemStats(target) : {};
    const power = itemPower(it);
    const dPower = target ? power - itemPower(target) : power;
    const lockBtn = h('button', { type: 'button', class: 'inv-lock', 'aria-pressed': String(it.locked), 'aria-label': it.locked ? 'Destravar' : 'Travar', html: LOCK_SVG });
    lockBtn.addEventListener('click', () => run(rpg.toggleLock(it.id)));
    const need = requiredLevel(it);
    const lvl = heroLevel(engine, viewHero);
    const head = h(
      'div.inv-dhead',
      {},
      itemSlot(it, { size: 108 }),
      h(
        'div.inv-dtitle',
        {},
        h('div', { class: 'inv-dname v17-rtext', 'data-rarity': it.rarity }, it.name),
        h('span', { class: 'v17-chip inv-dr', 'data-rarity': it.rarity }, RARITIES[it.rarity].name),
        h('div', {}, weaponTypeLabel(it)),
        h('div', { class: lvl < need ? 'down' : '' }, `Nv. necessário: ${need}`),
      ),
      lockBtn,
    );
    const rows: Node[] = [];
    rows.push(h('div.inv-power-row', {}, img('icons/stat_atk.png', ''), h('span', {}, 'Poder: '), h('b', {}, fmt(power)), h('span', { class: `delta ${dPower >= 0 ? 'up' : 'down'}` }, `${dPower >= 0 ? '▲' : '▼'} ${signed(dPower)}`)));
    const base = Object.entries(it.base) as [ItemStat, number][];
    for (const [k, v] of base) rows.push(statRow(STAT_ICON[k] ?? null, ITEM_STAT_LABELS[k], statText(k, v)));
    rows.push(h('div.inv-ilvl', {}, `Nível do item ${it.itemLevel} · Qualidade ${fmt(it.quality * 100)}%`));
    if (it.affixes.length) {
      rows.push(h('div.v17-sep'));
      for (const a of it.affixes) {
        const d = a.value - (tStats[a.stat] ?? 0);
        rows.push(
          h(
            'div.inv-affix',
            {},
            h('span.dia', { 'aria-hidden': 'true' }, '◆'),
            h('span', {}, `${statText(a.stat, a.value)} de ${ITEM_STAT_LABELS[a.stat]}`),
            target ? h('span', { class: `delta ${d >= 0 ? 'up' : 'down'}` }, `${d >= 0 ? '▲' : '▼'} ${ITEM_STAT_UNIT[a.stat] === 'flat' ? signed(d) : signed(d * 100, fmt1) + (ITEM_STAT_UNIT[a.stat] === 'pp' ? ' p.p.' : '%')}`) : null,
          ),
        );
      }
    }
    if (it.sockets) {
      rows.push(h('div.inv-sockets-h', {}, img('runes/gem_purple.png', ''), `Engastes (0 / ${it.sockets})`));
      for (let i = 0; i < it.sockets; i++) rows.push(h('div.inv-socket', {}, h('span.hole', { 'aria-hidden': 'true' }), 'Engaste vazio — sem efeito até as gemas existirem'));
    }
    // comparison
    const cmp = h('div.inv-compare', {});
    if (eqSlot) cmp.append(h('p.v17-muted', {}, `Equipado em ${SLOT_NAMES[eqSlot]}.`));
    else if (target) {
      const dd = (k: ItemStat): number => (stats[k] ?? 0) - (tStats[k] ?? 0);
      const off = engine.build.offense;
      const line = (label: string, v: number, unit: 'flat' | 'pct' = 'flat') =>
        h('div.inv-cline', {}, h('span', {}, `${label}:`), h('b', { class: v >= 0 ? 'up' : 'down' }, `${v >= 0 ? '▲' : '▼'} ${unit === 'flat' ? signed(v) : signed(v * 100, fmt1) + ' p.p.'}`));
      cmp.append(
        h('div.inv-cleft', {}, itemSlot(target, { size: 62 }), h('div', {}, h('div.v17-muted', {}, 'Equipado:'), h('div', { class: 'v17-rtext', 'data-rarity': target.rarity }, target.name), h('div', { class: 'v17-rtext', 'data-rarity': target.rarity }, `${RARITIES[target.rarity].name} • Nv. ${target.itemLevel}`))),
        h('div.inv-cswap', { 'aria-hidden': 'true' }, '⇄'),
        h('div.inv-cright', {}, line('Poder', dPower), line(off === 'magicPower' ? 'Poder mág.' : 'Ataque', dd(off)), line('Vida', dd('maxHp')), line('Defesa', dd('defense')), line('Crítico', dd('critChance'), 'pct')),
      );
    } else cmp.append(h('p.v17-muted', {}, `Nenhum item equipado em ${slotsFor(it.category).map((s) => SLOT_NAMES[s]).join(' / ')}.`));
    detail.replaceChildren(head, h('div.inv-dstats', {}, ...rows), sectionHead('Comparação com o Equipado', true), cmp);
    sell.value.textContent = fmt(Math.round(sellValue(it) * (1 + engine.build.extras.sellPct)));

    // actions
    const inBag = st().inventory.some((i) => i.id === it.id);
    const inStash = st().stash.some((i) => i.id === it.id);
    const canAct = editable();
    const equipBtn = eqSlot
      ? button('Remover', 'green', { icon: 'items/sword_fire', disabled: !canAct, onClick: () => run(rpg.unequip(eqSlot)) })
      : button('Equipar', 'green', { icon: 'items/sword_fire', disabled: !canAct || !inBag, onClick: () => run(rpg.equip(it.id, slotsFor(it.category)[compareIndex % slotsFor(it.category).length])) });
    const pairs = slotsFor(it.category).length > 1;
    const compareBtn = button(pairs ? `Comparar (${compareIndex % 2 === 0 ? 'E' : 'D'})` : 'Comparar', 'blue', {
      icon: 'icons/stat_def.png',
      disabled: !pairs || !!eqSlot,
      title: pairs ? 'Alterna a comparação entre o espaço esquerdo e o direito' : 'Só há um espaço para esta peça',
      onClick: () => {
        compareIndex++;
        update();
      },
    });
    const lock = button(it.locked ? 'Destravar' : 'Travar', 'gold', { icon: 'runes/node_lock.webp', onClick: () => run(rpg.toggleLock(it.id)) });
    const sellB = button('Vender', 'red', {
      icon: 'icons/gold.png',
      disabled: !inBag || it.locked,
      onClick: async () => {
        if (needsConfirmation([it]) && !(await ctx.confirm('Vender item', `Vender ${it.name} (${RARITIES[it.rarity].name}) por ${fmt(sellValue(it))} de ouro?`, 'Vender'))) return;
        run(rpg.sell([it.id]));
        selectedId = null;
        update();
      },
    });
    const dis = button('Desmontar', 'red', {
      icon: 'icons/essence.png',
      disabled: !inBag || it.locked,
      onClick: async () => {
        if (needsConfirmation([it]) && !(await ctx.confirm('Desmontar item', `Desmontar ${it.name} em Essência Arcana? O item será destruído.`, 'Desmontar'))) return;
        run(rpg.disassemble([it.id]));
        selectedId = null;
        update();
      },
    });
    const move = h('button', { type: 'button', class: 'v17-btn red square', 'aria-label': inStash ? 'Levar ao inventário' : 'Guardar no depósito', title: inStash ? 'Levar ao inventário' : 'Guardar no depósito', disabled: !(inBag || inStash) || undefined, html: TRASH_SVG });
    move.addEventListener('click', () => run(rpg.transfer(it.id, inStash ? 'inventory' : 'stash')));
    const fav = h('button', { type: 'button', class: 'v17-btn gold square', 'aria-pressed': String(it.favorite), 'aria-label': it.favorite ? 'Desfavoritar' : 'Favoritar', title: 'Favorito' }, it.favorite ? '★' : '☆');
    fav.addEventListener('click', () => run(rpg.toggleFavorite(it.id)));
    actions.append(h('div.row', {}, equipBtn, compareBtn, lock), h('div.row', {}, sellB, dis, fav, move));
    if (!canAct) actions.append(h('p.v17-muted.inv-ro', {}, heroLocked(engine, viewHero) ?? 'Troque para o herói ativo para equipar.'));
  }

  function renderBottom(): void {
    gold.value.textContent = fmt(engine.state.wallet.gold);
    essence.value.textContent = fmt(st().essence);
  }

  // ---------------------------------------------------------------- events
  srcInv.addEventListener('click', () => {
    source = 'inventory';
    page = 0;
    update();
  });
  srcStash.addEventListener('click', () => {
    source = 'stash';
    page = 0;
    update();
  });
  sortSel.value = sort;
  sortSel.addEventListener('change', () => {
    sort = sortSel.value as typeof sort;
    update();
  });
  searchIn.addEventListener('input', () => {
    search = searchIn.value;
    page = 0;
    renderMid();
  });

  let lastSig = '';
  function update(): void {
    // Avoid rebuilding while nothing changed (the manager also refreshes every second).
    const sig = JSON.stringify([viewHero, selectedId, source, page, [...filter], sort, search, archFilter, compareIndex, st().updatedAt, st().inventory.length, st().stash.length, engine.state.hero.level, engine.state.wallet.gold, st().essence, mpane]);
    if (sig === lastSig) return;
    lastSig = sig;
    renderLeft();
    renderMid();
    renderRight();
    renderBottom();
    if (!root.querySelector('.mshow')) setPane(mpane);
  }
  setPane(mpane);
  return { root, update };
}

export const inventoryScreen: ScreenDef = {
  id: 'inventory',
  title: 'Inventário do Herói',
  help: [
    '13 espaços de equipamento por herói; capa, cinto e relíquia ficam bloqueados nesta versão.',
    'Inventário compartilhado de 60 espaços e depósito de 200. Nenhuma peça fica em dois heróis.',
    'Armas de duas mãos ocupam também a mão secundária. O sprite de batalha não muda com a arma.',
    'Itens travados não podem ser vendidos nem desmontados. Raros ou melhores pedem confirmação.',
    'Desmontar dá Essência Arcana (1/2/4/8/16/32/64 por raridade).',
  ],
  build: buildInventory,
};

// Re-export used by the Status screen.
export { meter, pp };
