import { CATEGORY_NAMES, RARITIES, RARITY_IDS, rarityAt, type Item, type Rarity } from '../../../rpg/items';
import {
  CHEST_STORAGE,
  CHEST_TIERS,
  chestChance,
  chestCounts,
  chestRarityTable,
  chestTierForFloor,
  bossBonusTier,
  PITY_EPIC,
  PITY_LEGENDARY,
} from '../../../rpg/loot';
import { difficultyById } from '../../../rpg/portals';
import { freeSlots, INVENTORY_SIZE } from '../../../rpg/state';
import { asset, button, CHECK_SVG, fmt, h, img, itemIcon, LOCK_SVG, panel, pct, sectionHead } from '../kit';
import type { ScreenContext, ScreenDef, ScreenView } from '../ScreenManager';
import './loot.css';

/** The five painted cards on chest_stage.webp (624×332): centre and tilt. */
const CARDS: ReadonlyArray<[number, number, number]> = [
  [121, 118, -14], [201, 52, -8], [331, 40, 4], [454, 60, 10], [526, 118, 16],
];
const SKIP_KEY = 'ed.v17.skipChestAnim';
const RANGE = (i: number): string => {
  const t = CHEST_TIERS[i]!;
  const next = CHEST_TIERS[i + 1];
  return next ? `Andar ${t.unlockFloor} – ${next.unlockFloor - 1}` : `Andar ${t.unlockFloor}+`;
};

function buildLoot(ctx: ScreenContext): ScreenView {
  const { engine, rpg } = ctx;
  let filter: Rarity | null = null;
  let revealed: Item[] = [];
  let openedCount = 0;
  let animating = false;
  let skipAnim = (() => {
    try {
      return localStorage.getItem(SKIP_KEY) === '1';
    } catch {
      return false;
    }
  })();

  const root = h('div.v17-loot', {});
  const mtabs = h('div.v17-mtabs', { role: 'tablist' });

  // ---------------------------------------------------------------- tier progression
  const tiers = h('div', { class: 'lt-tiers', 'data-mpane': 'open' });
  const important = h(
    'div', { class: 'lt-important', 'data-mpane': 'open' },
    h('span.lt-warn', { 'aria-hidden': 'true' }, '!'),
    h('span', {}, h('b', {}, 'IMPORTANTE: '), 'baús de raridade elevada (', h('i.r2', {}, 'Raro'), ', ', h('i.r3', {}, 'Épico'), ', ', h('i.r4', {}, 'Lendário'), ', ', h('i.r5', {}, 'Mítico'), ' e ', h('i.r6', {}, 'Ancestral'), ') continuam raros mesmo depois de desbloqueados: o andar só libera a chance.'),
  );

  // ---------------------------------------------------------------- left: floor rewards
  const left = panel({ title: 'Recompensas do Andar', left: true, icon: 'rpg/chests/common/closed', cls: 'lt-left', attrs: { 'data-mpane': 'info' } });
  const leftBody = h('div.lt-lbody', {});
  left.body.append(leftBody);

  // ---------------------------------------------------------------- centre: opening stage
  const stagePanel = panel({ cls: 'lt-stage', attrs: { 'data-mpane': 'open' } });
  const scene = h('div.lt-scene', {}, img('scenes/chest_stage.webp', '', 'lt-sceneimg'));
  const cards: HTMLElement[] = CARDS.map(([x, y, r]) => h('div', { class: 'lt-card', style: `left:${x}px;top:${y}px;--rot:${r}deg` }));
  scene.append(...cards);
  const sceneMsg = h('div.lt-msg', { role: 'status', 'aria-live': 'polite' });
  // V1.8: baú da raridade aberta, fechado → aberto, com clarão procedural (pulável)
  const fxClosed = img('rpg/chests/common/closed', '', 'lt-fx-closed');
  const fxOpen = img('rpg/chests/common/open', '', 'lt-fx-open');
  const chestFx = h('div', { class: 'lt-chestfx', hidden: true, 'aria-hidden': 'true' }, h('div.lt-fx-burst', {}), fxClosed, fxOpen);
  scene.append(chestFx, sceneMsg);
  stagePanel.body.append(h('div.lt-ribbon', {}, h('span', {}, 'Abertura do Baú')), scene);

  const possible = panel({ title: 'Recompensas Possíveis (por raridade)', left: true, icon: 'icons/stat_atk.png', cls: 'lt-possible', attrs: { 'data-mpane': 'info' } });
  const possibleRow = h('div.lt-prow', {});
  possible.body.append(possibleRow);

  // ---------------------------------------------------------------- chances
  const chances = panel({ title: 'Chances de Baú', left: true, icon: 'icons/stat_crit.png', cls: 'lt-chances', attrs: { 'data-mpane': 'info' } });
  const chancesBody = h('div.lt-cbody', {});
  chances.body.append(chancesBody);
  const bonus = panel({ title: 'Bônus de Saque', left: true, icon: 'runes/pre_star.png', cls: 'lt-bonus', attrs: { 'data-mpane': 'info' } });
  const bonusBody = h('div.lt-bbody', {});
  bonus.body.append(bonusBody);

  // ---------------------------------------------------------------- chest inventory
  const inv = panel({ cls: 'lt-inv', attrs: { 'data-mpane': 'open' } });
  const invCount = h('span.lt-invcount', {});
  const sortSel = h('select', { class: 'v17-select', 'aria-label': 'Ordenar baús' }, h('option', { value: 'rarity' }, 'Raridade'), h('option', { value: 'old' }, 'Mais antigos'));
  const invGrid = h('div.lt-grid', { role: 'listbox', 'aria-label': 'Baús por raridade' });
  const invList = h('div.lt-list', {});
  const openSel = button('Abrir Selecionados', 'gold', { icon: 'rpg/chests/rare/closed' });
  const openAll = button('Abrir Todos', 'red', { icon: 'rpg/chests/legendary/closed' });
  inv.body.append(
    h('div.lt-invhead', {}, img('rpg/chests/legendary/closed', ''), h('div', {}, h('b', {}, 'Inventário de Baús '), invCount, h('span', {}, 'Os baús guardam o conteúdo sorteado quando foram ganhos.'))),
    h('div.lt-invtools', {}, h('span', {}, 'Ordenar por:'), sortSel),
    invGrid,
    invList,
    h('div.lt-invacts', {}, openSel, openAll),
  );

  // ---------------------------------------------------------------- bottom bar
  const avail = h('b', {});
  const open1 = button('Abrir Baú (1)', 'red', { icon: 'rpg/chests/rare/closed', size: 'big' });
  const open10 = button('Abrir x10', 'blue', { icon: 'rpg/chests/epic/closed' });
  const skip = h('input', { type: 'checkbox', checked: skipAnim ? true : undefined, 'aria-label': 'Pular animação' });
  const bottom = h(
    'div', { class: 'lt-bottom', 'data-mpane': 'open' },
    h('div.lt-avail', {}, img('rpg/chests/common/closed', ''), h('span', {}, 'Baús Disponíveis:'), avail),
    open1,
    open10,
    h('label.lt-skip', {}, skip, h('span', {}, 'Pular Animação')),
  );

  for (const [id, label] of [['open', 'Abrir'], ['info', 'Chances']] as const) {
    const b = h('button', { type: 'button', class: 'v17-tab', 'data-p': id, role: 'tab' }, label);
    b.addEventListener('click', () => setPane(id));
    mtabs.append(b);
  }
  const setPane = (id: string): void => {
    for (const el of root.querySelectorAll<HTMLElement>('[data-mpane]')) el.classList.toggle('mshow', el.dataset['mpane'] === id);
    for (const b of mtabs.querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset['p'] === id));
  };
  root.append(mtabs, tiers, important, left.root, stagePanel.root, possible.root, chances.root, bonus.root, inv.root, bottom);

  // ---------------------------------------------------------------- state helpers
  const loot = () => engine.state.rpg.loot;
  const completed = () => Math.max(0, engine.state.dungeon.highestFloor - 1);
  const queueFor = (count: number): string[] | undefined => {
    if (!filter) return undefined;
    return loot().chests.filter((c) => c.rarity === filter).slice(0, count).map((c) => c.id);
  };

  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  async function doOpen(count: number, ids?: string[]): Promise<void> {
    if (animating) return;
    const chosen = ids ?? queueFor(count);
    const toOpen = chosen ? loot().chests.filter((c) => chosen.includes(c.id)) : loot().chests.slice(0, count);
    const top = toOpen.reduce<Rarity | null>((best, c) => (!best || RARITIES[c.rarity].index > RARITIES[best].index ? c.rarity : best), null);
    const r = rpg.openChests(count, chosen);
    if (!r.ok) {
      ctx.toast(r.reason, true);
      return;
    }
    const items = r.items ?? [];
    openedCount = items.length;
    revealed = [...items].sort((a, b) => RARITIES[b.rarity].index - RARITIES[a.rarity].index || b.itemLevel - a.itemLevel);
    if (!skipAnim && !reducedMotion()) {
      animating = true;
      cards.forEach((c) => c.classList.remove('flip'));
      const rar = top ?? 'common';
      fxClosed.src = asset(`rpg/chests/${rar}/closed`);
      fxOpen.src = asset(`rpg/chests/${rar}/open`);
      chestFx.style.setProperty('--glow', RARITIES[rar].color);
      chestFx.className = 'lt-chestfx shake';
      chestFx.hidden = false;
      await new Promise((res) => setTimeout(res, 620));
      chestFx.className = 'lt-chestfx opened';
      await new Promise((res) => setTimeout(res, 520));
      chestFx.hidden = true;
      chestFx.className = 'lt-chestfx';
      animating = false;
    }
    renderCards(true);
    ctx.toast(r.message ?? 'Baú aberto.');
    update(true);
  }
  open1.addEventListener('click', () => void doOpen(1));
  open10.addEventListener('click', () => void doOpen(10));
  openSel.addEventListener('click', () => {
    if (!filter) {
      ctx.toast('Escolha uma raridade na grade de baús.', true);
      return;
    }
    const n = chestCounts(loot())[filter];
    void doOpen(n, loot().chests.filter((c) => c.rarity === filter).map((c) => c.id));
  });
  openAll.addEventListener('click', async () => {
    const n = loot().chests.length;
    if (!n) return;
    const ok = await ctx.confirm('Abrir todos', `Abrir ${n} baú(s)? Os que não couberem no inventário (${freeSlots(engine.state.rpg)} espaços livres) ficam fechados.`, 'Abrir', 'red');
    if (ok) void doOpen(n);
  });
  skip.addEventListener('change', () => {
    skipAnim = skip.checked;
    try {
      localStorage.setItem(SKIP_KEY, skipAnim ? '1' : '0');
    } catch {
      /* storage blocked: the choice lasts for this session */
    }
  });
  sortSel.addEventListener('change', () => update(true));

  // ---------------------------------------------------------------- render
  function renderTiers(): void {
    const top = chestTierForFloor(completed());
    tiers.replaceChildren(
      h('div.lt-tintro', {}, h('div.lt-ttitle', {}, img('icons/mk_star.png', ''), h('b', {}, 'Progressão de Baús por Andar do Mapa')), h('p', {}, 'Conquiste novos andares para liberar a chance de baús de maior raridade.')),
      ...CHEST_TIERS.flatMap((t, i) => {
        const r = RARITIES[t.rarity];
        const node = h(
          'div',
          { class: `lt-tier${i === top ? ' cur' : ''}${i > top ? ' locked' : ''}`, style: `--r:${r.color}`, title: i > top ? `Chance liberada ao concluir o andar ${t.unlockFloor}` : `Liberado · peso ${t.weight}` },
          img(`rpg/chests/${t.rarity}/closed`, ''),
          h('b', {}, r.chestName),
          h('span', {}, RANGE(i)),
        );
        if (i > top) node.append(h('i', { class: 'lt-tlock', html: LOCK_SVG, 'aria-hidden': 'true' }));
        return i ? [h('span.lt-chev', { 'aria-hidden': 'true' }, '»'), node] : [node];
      }),
    );
  }

  function renderLeft(): void {
    const l = loot();
    const fr = engine.state.dungeon.highestFloor;
    const diff = difficultyById(engine.state.rpg.portal.difficulty);
    const chance = chestChance(l.chestMisses, engine.build.extras.chestPct + diff.chestBonus);
    const top = chestTierForFloor(completed());
    const nextBoss = Math.ceil(fr / 10) * 10;
    const milestones = CHEST_TIERS.map((t, i) => ({ t, i })).filter(({ i }) => i > top).slice(0, 3);
    const tile = (icon: string, value: string, title: string) => h('div', { class: 'lt-tile', title }, img(icon, ''), h('b', {}, value));
    leftBody.replaceChildren(
      h('div.lt-floor', {}, img('scenes/floor_banner.webp', '', 'lt-floorimg'), h('div.lt-floorplaque', {}, h('span', {}, 'Andar Atual'), h('b', {}, `Andar ${fr}`))),
      sectionHead('Situação do Saque', true),
      h(
        'div.lt-tiles', {},
        tile('rpg/chests/common/closed', pct(chance, 0), 'Chance de baú ao concluir o próximo andar (30% + 5 p.p. por andar sem baú, máx. 75%)'),
        tile('icons/mk_star.png', String(l.chestMisses), 'Andares seguidos sem baú'),
        tile('rpg/chests/epic/closed', String(Math.max(0, PITY_EPIC - l.pityEpic)), `Baús até um Épico ou melhor garantido (proteção a cada ${PITY_EPIC})`),
        tile('rpg/chests/legendary/closed', String(Math.max(0, PITY_LEGENDARY - l.pityLegendary)), `Baús até um Lendário ou melhor garantido (proteção a cada ${PITY_LEGENDARY})`),
      ),
      sectionHead('Próximos Marcos de Desbloqueio', true),
      h(
        'div.lt-miles', {},
        h('div.lt-mile', {}, h('span.lt-dia', { 'aria-hidden': 'true' }), h('b', {}, `Andar ${nextBoss}`), h('span', {}, `Chefe: baú bônus da 1ª vitória (${RARITIES[rarityAt(bossBonusTier(nextBoss))].chestName})`), img(`rpg/chests/${rarityAt(bossBonusTier(nextBoss))}/closed`, '')),
        ...milestones.map(({ t }) => h('div.lt-mile', {}, h('span.lt-dia', { 'aria-hidden': 'true' }), h('b', {}, `Andar ${t.unlockFloor}`), h('span', {}, `Libera a chance de Baú ${RARITIES[t.rarity].chestName} (não garante)`), img(`rpg/chests/${t.rarity}/closed`, ''))),
      ),
    );
  }

  function renderPossible(): void {
    possibleRow.replaceChildren(
      ...CHEST_TIERS.map((t) => {
        const r = RARITIES[t.rarity];
        const n = t.items[0] === t.items[1] ? `${t.items[0]} item` : `${t.items[0]}–${t.items[1]} itens`;
        return h(
          'div', { class: 'lt-pcol', style: `--r:${r.color}` },
          h('div.lt-phead', {}, r.chestName),
          img(`rpg/chests/${t.rarity}/closed`, ''),
          h('p', {}, n, h('br'), `mín. ${RARITIES[rarityAt(t.minItemTier)].name}`),
        );
      }),
    );
  }

  function renderChances(): void {
    const fr = completed();
    const top = chestTierForFloor(fr);
    const table = chestRarityTable(Math.max(1, fr));
    const topR = RARITIES[rarityAt(top)];
    chancesBody.replaceChildren(
      h('div.lt-status', {}, h('div.lt-sh', {}, h('span', { html: LOCK_SVG, class: 'lt-ico', 'aria-hidden': 'true' }), 'Status de Desbloqueio'), h('div.lt-sline', {}, h('span', { html: CHECK_SVG, class: 'lt-ico', 'aria-hidden': 'true' }), h('span', {}, h('b', { style: `color:${topR.color}` }, `Baú ${topR.chestName}: `), `liberado (${RANGE(top)})`))),
      h(
        'div.lt-table', {},
        h('div.lt-sh', {}, 'Chances de Aparecimento', h('small', {}, ' (por baú obtido)')),
        ...RARITY_IDS.map((r, i) => h('div', { class: `lt-trow${table[i]! > 0 ? '' : ' off'}`, style: `--r:${RARITIES[r].color}` }, h('span.lt-tdot', { 'aria-hidden': 'true' }), h('span', {}, RARITIES[r].chestName), h('b', {}, table[i]! > 0 ? pct(table[i]!, 2) : 'bloqueado'))),
      ),
      h('div.lt-note', {}, h('span.lt-ni', { 'aria-hidden': 'true' }, 'i'), h('span', {}, 'Mesmo desbloqueados, os baús Raros ou melhores mantêm chance pequena. A progressão libera a chance, mas não garante.')),
    );
  }

  function renderBonus(): void {
    const diff = difficultyById(engine.state.rpg.portal.difficulty);
    const runes = engine.build.extras.chestPct;
    bonusBody.replaceChildren(
      h('div.lt-bline', {}, h('span.lt-plus', {}, '+'), `Runas de Saque: +${pct(runes)} de chance relativa de baú (máx. 25%).`),
      h('div.lt-bline', {}, h('span.lt-plus', {}, '+'), `Dificuldade ${diff.name}: +${pct(diff.chestBonus)} de chance de baú.`),
      h('div.lt-bline', {}, h('span.lt-plus', {}, '+'), `Proteção: Épico+ a cada ${PITY_EPIC} baús e Lendário+ a cada ${PITY_LEGENDARY}.`),
    );
  }

  function renderInv(): void {
    const l = loot();
    const counts = chestCounts(l);
    invCount.textContent = `(${l.chests.length} / ${CHEST_STORAGE})`;
    const order = sortSel.value === 'old' ? [...RARITY_IDS].sort((a, b) => (l.chests.findIndex((c) => c.rarity === a) + 999 * +!counts[a]) - (l.chests.findIndex((c) => c.rarity === b) + 999 * +!counts[b])) : [...RARITY_IDS];
    const cells: HTMLElement[] = order.map((r) => {
      const n = counts[r];
      const on = filter === r;
      const b = h(
        'button',
        { type: 'button', role: 'option', class: `lt-cell${n ? '' : ' empty'}${on ? ' on' : ''}`, 'aria-selected': String(on), style: `--r:${RARITIES[r].color}`, title: `${n} baú(s) ${RARITIES[r].chestName}`, disabled: n ? undefined : true },
        img(`rpg/chests/${r}/closed`, ''),
        h('b', {}, `x${n}`),
      );
      b.addEventListener('click', () => {
        filter = on ? null : r;
        update(true);
      });
      return b;
    });
    // locked shelf slots, as in the art (storage grows with the counter, not with purchases)
    for (let i = cells.length; i < 16; i++) cells.push(h('div', { class: 'lt-cell slot', 'aria-hidden': 'true' }, h('span', { html: LOCK_SVG })));
    invGrid.replaceChildren(...cells);
    const free = freeSlots(engine.state.rpg);
    invList.replaceChildren(
      h('div', {}, `Selecionado: ${filter ? `Baú ${RARITIES[filter].chestName} (${counts[filter]})` : 'nenhum — abre os mais antigos primeiro'}`),
      h('div', { class: free < 8 ? 'down' : '' }, `Espaço no inventário: ${free} / ${INVENTORY_SIZE}`),
      h('div.v17-muted', {}, `Abertos até hoje: ${fmt(Object.values(l.opened).reduce((a, b) => a + b, 0))}`),
    );
    openSel.disabled = !filter;
    openAll.disabled = !l.chests.length;
  }

  function renderCards(flip = false): void {
    cards.forEach((c, i) => {
      const it = revealed[i];
      c.replaceChildren();
      if (it) {
        c.dataset['rarity'] = it.rarity;
        c.append(img(itemIcon(it), ''), h('span.lt-clv', {}, String(it.itemLevel)));
        c.title = `${it.name} — ${RARITIES[it.rarity].name}, ${CATEGORY_NAMES[it.category]}, nível ${it.itemLevel}`;
        c.setAttribute('aria-label', c.title);
        if (flip) {
          c.classList.remove('flip');
          void c.offsetWidth;
          c.classList.add('flip');
        }
      } else {
        delete c.dataset['rarity'];
        c.append(h('span.lt-q', { 'aria-hidden': 'true' }, '?'));
        c.title = 'Conteúdo do próximo baú';
        c.setAttribute('aria-label', 'Carta oculta');
      }
    });
    sceneMsg.replaceChildren();
    if (openedCount) {
      const more = openedCount - Math.min(openedCount, cards.length);
      sceneMsg.append(h('b', {}, `${openedCount} ${openedCount === 1 ? 'item recebido' : 'itens recebidos'}${more ? ` (+${more} no inventário)` : ''}`), button('Ver no Inventário', 'gold', { size: 'sm', onClick: () => ctx.open('inventory') }));
    } else if (!loot().chests.length) {
      sceneMsg.append(h('b', {}, 'Nenhum baú guardado. Conclua andares para ganhar baús.'));
    }
  }

  function renderBottom(): void {
    const n = loot().chests.length;
    const f = filter ? chestCounts(loot())[filter] : n;
    avail.textContent = String(n);
    open1.disabled = !f;
    open10.disabled = !f;
    open1.querySelector('span:last-child')!.textContent = filter ? `Abrir ${RARITIES[filter].chestName} (1)` : 'Abrir Baú (1)';
    open10.querySelector('span:last-child')!.textContent = `Abrir x${Math.min(10, Math.max(1, f))}`;
  }

  let lastSig = '';
  function update(force = false): void {
    const l = loot();
    const sig = JSON.stringify([l.chests.length, l.chestMisses, l.pityEpic, l.pityLegendary, filter, engine.state.dungeon.highestFloor, engine.state.rpg.inventory.length, engine.state.rpg.portal.difficulty, sortSel.value]);
    if (!force && sig === lastSig) return;
    lastSig = sig;
    if (filter && !chestCounts(l)[filter]) filter = null;
    renderTiers();
    renderLeft();
    renderPossible();
    renderChances();
    renderBonus();
    renderInv();
    renderBottom();
    if (!animating) renderCards();
  }

  setPane('open');
  return { root, update: () => update() };
}

export const lootScreen: ScreenDef = {
  id: 'loot',
  title: 'Câmara do Saque',
  subtitle: 'Abra os baús conquistados nos andares do mapa',
  help: [
    'Cada andar concluído tem 30% de chance de baú, +5 p.p. a cada andar seguido sem baú (máx. 75%). Runas de Saque e a dificuldade aumentam a chance.',
    'O andar libera a chance de raridades maiores (Incomum no 11, Raro no 26, Épico no 51, Lendário no 76, Mítico no 101, Ancestral no 126), mas baús raros continuam raros.',
    `Proteção: um Épico ou melhor a cada ${PITY_EPIC} baús sem ele, e um Lendário ou melhor a cada ${PITY_LEGENDARY}.`,
    'Cada chefe dá um baú bônus na primeira vitória por dificuldade.',
    'O conteúdo de cada baú é sorteado quando ele é ganho: abrir 1 ou 10, com ou sem animação, dá o mesmo resultado. Os baús que não couberem no inventário ficam fechados.',
    `Até ${CHEST_STORAGE} baús guardados. Clique numa raridade na grade para abrir só aquela.`,
  ],
  build: buildLoot,
};
