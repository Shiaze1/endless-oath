import { CATEGORY_NAMES, itemPower, RARITIES, RARITY_IDS, rarityAt, type Item, type Rarity } from '../../../rpg/items';
import { checkSynthesis, SYNTHESIS_INPUTS, SYNTHESIS_MAX_SPREAD, SYNTHESIS_UNLOCK_FLOOR, synthesisCost, synthesisPreview } from '../../../rpg/synthesis';
import { button, CYCLE_SVG, fmt, h, img, itemSlot, LOCK_SVG, panel, rarityChip, sectionHead } from '../kit';
import type { ScreenContext, ScreenDef, ScreenView } from '../ScreenManager';
import './cube.css';

/** The ten cube modes of the art. Only Síntese has rules (spec §5); the rest stay visibly locked. */
const MODES: ReadonlyArray<{ id: string; name: string; icon: string }> = [
  { id: 'sintese', name: 'Síntese', icon: 'icons/triquetra.png' },
  { id: 'alquimia', name: 'Alquimia', icon: 'runes/ess_potion.png' },
  { id: 'corrosao', name: 'Corrosão', icon: 'runes/boss_skull.png' },
  { id: 'criacao', name: 'Criação', icon: 'runes/cmb_gauntlet.png' },
  { id: 'decoracao', name: 'Decoração', icon: 'runes/pre_laurel.png' },
  { id: 'gravacao', name: 'Gravação', icon: 'runes/loot_key.png' },
  { id: 'inscricao', name: 'Inscrição', icon: 'runes/pre_book.png' },
  { id: 'remocao', name: 'Remoção', icon: 'runes/boss_blood.png' },
  { id: 'oferenda', name: 'Oferenda', icon: 'runes/pre_trophy.png' },
  { id: 'sintonizacao', name: 'Sintonização', icon: 'runes/ess_vortex.png' },
];
/** Cell centres inside cube_stage.webp (1040×447). */
const CELL_X = [319, 421, 523];
const CELL_Y = [118, 221, 323];

function buildCube(ctx: ScreenContext): ScreenView {
  const { engine, rpg } = ctx;
  let rarity: Rarity = 'common';
  let lvFrom = 1;
  let lvTo = 11;
  let placed: (Item | null)[] = Array(SYNTHESIS_INPUTS).fill(null);
  let result: Item | null = null;
  let rangeTouched = false;

  const root = h('div.v17-cube', {});
  const mtabs = h('div.v17-mtabs', { role: 'tablist' });

  // ---------------------------------------------------------------- left: modes
  const nav = h('nav', { class: 'cb-nav v17-panel', 'aria-label': 'Modos do Cubo', 'data-mpane': 'cube' });
  nav.append(h('div.cb-icon', {}, img('scenes/cube_icon.webp', 'Cubo Arcano')));
  for (const m of MODES) {
    const on = m.id === 'sintese';
    const b = h('button', { type: 'button', class: `cb-mode${on ? ' on' : ''}`, 'aria-current': on ? 'page' : undefined, 'aria-disabled': on ? undefined : 'true', title: on ? m.name : `${m.name}: em breve (sem regras definidas ainda)` }, img(m.icon, ''), h('span', {}, m.name));
    if (!on) {
      b.append(h('span', { class: 'cb-lock', html: LOCK_SVG, 'aria-hidden': 'true' }));
      b.addEventListener('click', () => ctx.toast(`${m.name} ainda não existe: só a Síntese tem regras nesta versão.`));
    }
    nav.append(b);
  }

  // ---------------------------------------------------------------- top strip + filters
  const strip = h(
    'div', { class: 'cb-strip', 'data-mpane': 'cube' },
    img('icons/triquetra.png', ''),
    h('h3', {}, 'Síntese'),
    h('p', {}, `Funda ${SYNTHESIS_INPUTS} itens da mesma raridade, com até ${SYNTHESIS_MAX_SPREAD} níveis de diferença, para obter 1 item da raridade seguinte.`),
  );
  const chips = h('div.cb-chips', { role: 'radiogroup', 'aria-label': 'Grau (raridade)' });
  const fromSel = h('select', { class: 'v17-select', 'aria-label': 'Nível mínimo' });
  const toSel = h('select', { class: 'v17-select', 'aria-label': 'Nível máximo' });
  const filters = h(
    'div', { class: 'cb-filters', 'data-mpane': 'cube' },
    h('span.cb-flabel', {}, 'Grau (Raridade):'),
    chips,
    h('span.cb-sep', { 'aria-hidden': 'true' }),
    h('span.cb-flabel', {}, 'Faixa de Nível:'),
    fromSel,
    h('span', { 'aria-hidden': 'true' }, '–'),
    toSel,
  );

  // ---------------------------------------------------------------- stage
  const stage = h('div', { class: 'cb-stage', 'data-mpane': 'cube' }, img('scenes/cube_stage.webp', '', 'cb-scene'));
  const cells: HTMLElement[] = [];
  for (let i = 0; i < SYNTHESIS_INPUTS; i++) {
    const c = h('div', { class: 'cb-cell', style: `left:${CELL_X[i % 3]}px;top:${CELL_Y[Math.floor(i / 3)]}px` });
    cells.push(c);
    stage.append(c);
  }
  const resultBox = h('div.cb-result', {});
  const resultLabel = h('div.cb-result-label', {}, 'Item Resultante');
  stage.append(resultBox, resultLabel);
  const lockOverlay = h('div.cb-locked', { hidden: true });
  stage.append(lockOverlay);

  // ---------------------------------------------------------------- cost + actions
  const costEss = h('b', {});
  const costGold = h('b', {});
  const cost = h(
    'div', { class: 'cb-cost', 'data-mpane': 'cube' },
    h('span', {}, 'Custo de Síntese:'),
    h('span.cb-c', {}, img('icons/essence.png', ''), 'Essência Arcana:', costEss),
    h('span.cb-c', {}, img('icons/gold.png', ''), 'Ouro:', costGold),
  );
  const clearBtn = button('Limpar Tudo', 'dark', { icon: CYCLE_SVG });
  const synthBtn = button('Sintetizar', 'green', { icon: 'icons/triquetra.png', size: 'big' });
  const previewBtn = button('Pré-visualizar', 'dark', { icon: 'runes/exp_spyglass.png' });
  const actions = h('div', { class: 'cb-actions', 'data-mpane': 'cube' }, clearBtn, synthBtn, previewBtn);
  const griffins = [img('scenes/cube_gryphon_l.png', '', 'cb-gryph l'), img('scenes/cube_gryphon_r.png', '', 'cb-gryph r')];

  // ---------------------------------------------------------------- right: info
  const info = panel({ cls: 'cb-info', attrs: { 'data-mpane': 'info' } });
  const status = h('div.cb-status', { role: 'status' });
  const bullet = (t: string) => h('li', {}, t);
  info.body.append(
    h('div.cb-ih', {}, img('runes/pre_book.png', ''), h('span', {}, 'O que é?')),
    h('p', {}, `A Síntese funde ${SYNTHESIS_INPUTS} equipamentos da mesma raridade para gerar 1 equipamento da raridade imediatamente superior, com atributos sorteados de novo.`),
    h('div.cb-ih', {}, img('runes/exp_signpost.png', ''), h('span', {}, 'Requisitos')),
    h(
      'ul', {},
      bullet(`Exatamente ${SYNTHESIS_INPUTS} itens do inventário.`),
      bullet('Todos da mesma raridade (Comum a Mítico).'),
      bullet(`Diferença máxima de ${SYNTHESIS_MAX_SPREAD} níveis entre o menor e o maior.`),
      bullet('Nenhum item equipado ou protegido (cadeado).'),
      bullet(`Disponível a partir do andar ${SYNTHESIS_UNLOCK_FLOOR}.`),
    ),
    h('div.cb-ih', {}, img('runes/pre_star.png', ''), h('span', {}, 'Resultado')),
    h(
      'ul', {},
      bullet('1 item da raridade seguinte (ex.: 9 Raros → 1 Épico).'),
      bullet('Nível do item = média dos 9 níveis, arredondada para baixo.'),
      bullet('Tipo sorteado entre os tipos colocados; o herói acompanha um item desse tipo.'),
    ),
    status,
  );
  const tip = h('div.cb-tip', {}, h('span.cb-tip-i', { 'aria-hidden': 'true' }, '!'), h('span', {}, `Dica: ${SYNTHESIS_INPUTS} itens da mesma raridade e faixa de nível geram 1 item superior. O sorteio usa a sequência do saque, então recarregar não muda o resultado.`));

  for (const [id, label] of [['cube', 'Cubo'], ['info', 'Regras']] as const) {
    const b = h('button', { type: 'button', class: 'v17-tab', 'data-p': id, role: 'tab' }, label);
    b.addEventListener('click', () => setPane(id));
    mtabs.append(b);
  }
  const setPane = (id: string): void => {
    for (const el of root.querySelectorAll<HTMLElement>('[data-mpane]')) el.classList.toggle('mshow', el.dataset['mpane'] === id);
    for (const b of mtabs.querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset['p'] === id));
  };
  root.append(mtabs, nav, strip, filters, stage, cost, actions, ...griffins, info.root, tip);

  // ---------------------------------------------------------------- data helpers
  const st = () => engine.state.rpg;
  const items = () => placed.filter((i): i is Item => !!i);
  const placedIds = () => new Set(items().map((i) => i.id));
  const pool = (r: Rarity = rarity) => st().inventory.filter((i) => i.rarity === r && RARITIES[r].index < 6);
  const eligible = () => {
    const used = placedIds();
    return pool().filter((i) => !i.locked && !used.has(i.id) && i.itemLevel >= lvFrom && i.itemLevel <= lvTo);
  };
  const unlocked = () => engine.state.dungeon.highestFloor >= SYNTHESIS_UNLOCK_FLOOR;

  /** Picks the 10-level window holding the most items of the rarity (lowest first on ties). */
  const defaultRange = (): void => {
    const lv = pool().filter((i) => !i.locked).map((i) => i.itemLevel).sort((a, b) => a - b);
    if (!lv.length) {
      lvFrom = 1;
      lvTo = 1 + SYNTHESIS_MAX_SPREAD;
      return;
    }
    let best = lv[0]!;
    let bestN = 0;
    for (const start of lv) {
      const n = lv.filter((l) => l >= start && l <= start + SYNTHESIS_MAX_SPREAD).length;
      if (n > bestN) {
        bestN = n;
        best = start;
      }
    }
    lvFrom = best;
    lvTo = Math.min(101, best + SYNTHESIS_MAX_SPREAD);
  };

  const place = (it: Item): boolean => {
    const k = placed.indexOf(null);
    if (k < 0) return false;
    if (items().length && items()[0]!.rarity !== it.rarity) return false;
    placed[k] = it;
    result = null;
    return true;
  };
  const autofill = (): number => {
    let added = 0;
    const cur = items();
    let cands = eligible().sort((a, b) => a.itemLevel - b.itemLevel || itemPower(a) - itemPower(b));
    if (cur.length) {
      const lo = Math.max(...cur.map((i) => i.itemLevel)) - SYNTHESIS_MAX_SPREAD;
      const hi = Math.min(...cur.map((i) => i.itemLevel)) + SYNTHESIS_MAX_SPREAD;
      cands = cands.filter((i) => i.itemLevel >= lo && i.itemLevel <= hi);
    } else if (cands.length) {
      const lo = cands[0]!.itemLevel;
      cands = cands.filter((i) => i.itemLevel <= lo + SYNTHESIS_MAX_SPREAD);
    }
    // weakest first, so the best pieces are kept
    cands.sort((a, b) => itemPower(a) - itemPower(b));
    for (const it of cands) {
      if (placed.indexOf(null) < 0) break;
      if (place(it)) added++;
    }
    return added;
  };

  // ---------------------------------------------------------------- picker dialog
  const openPicker = (): void => {
    if (!unlocked()) return;
    const p = panel({ title: `Escolher itens — ${RARITIES[rarity].name} (Nv. ${lvFrom}–${lvTo})` });
    const grid = h('div.cb-pgrid', { role: 'listbox', 'aria-multiselectable': 'true' });
    const count = h('span.cb-pcount', {});
    const close = (): void => {
      wrap.remove();
      update(true);
    };
    const fill = (): void => {
      grid.replaceChildren();
      const used = placedIds();
      const list = pool()
        .filter((i) => i.itemLevel >= lvFrom && i.itemLevel <= lvTo)
        .sort((a, b) => a.itemLevel - b.itemLevel || itemPower(a) - itemPower(b));
      if (!list.length) grid.append(h('p.v17-muted', {}, `Nenhum item ${RARITIES[rarity].name.toLowerCase()} entre os níveis ${lvFrom} e ${lvTo} no inventário.`));
      for (const it of list) {
        const sel = used.has(it.id);
        grid.append(
          itemSlot(it, {
            size: 70,
            selected: sel,
            badge: String(it.itemLevel),
            locked: it.locked,
            title: `${it.name} — ${CATEGORY_NAMES[it.category]}, nível ${it.itemLevel}, poder ${fmt(itemPower(it))}${it.locked ? ' (protegido)' : ''}`,
            onClick: () => {
              if (it.locked) {
                ctx.toast('Item protegido: destrave no inventário para usar na síntese.', true);
                return;
              }
              if (sel) placed = placed.map((x) => (x?.id === it.id ? null : x));
              else if (!place(it)) ctx.toast('Os 9 espaços estão ocupados.', true);
              fill();
            },
          }),
        );
      }
      count.textContent = `${items().length} / ${SYNTHESIS_INPUTS} escolhidos`;
    };
    p.body.append(
      grid,
      h(
        'div.acts', {},
        count,
        button('Preencher automaticamente', 'gold', { onClick: () => { autofill(); fill(); } }),
        button('Concluir', 'green', { onClick: close }),
      ),
    );
    const wrap = h('div', { class: 'v17-dialog cb-picker', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Escolher itens' }, p.root);
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    });
    ctx.stage.append(wrap);
    fill();
    (grid.querySelector('button') as HTMLButtonElement | null)?.focus();
  };

  // ---------------------------------------------------------------- events
  fromSel.addEventListener('change', () => {
    lvFrom = Number(fromSel.value);
    if (lvTo < lvFrom) lvTo = lvFrom;
    rangeTouched = true;
    update(true);
  });
  toSel.addEventListener('change', () => {
    lvTo = Number(toSel.value);
    if (lvFrom > lvTo) lvFrom = lvTo;
    rangeTouched = true;
    update(true);
  });
  clearBtn.addEventListener('click', () => {
    placed = Array(SYNTHESIS_INPUTS).fill(null);
    result = null;
    update(true);
  });
  previewBtn.addEventListener('click', () => {
    const its = items();
    const pv = synthesisPreview(its);
    const check = checkSynthesis(its, rpg.synthesisEnv());
    if (!pv) {
      ctx.toast(`Escolha itens primeiro: ${RARITIES[rarity].name} → ${RARITIES[rarityAt(RARITIES[rarity].index + 1)].name}.`);
      return;
    }
    const lvl = Math.floor(its.reduce((s, i) => s + i.itemLevel, 0) / its.length);
    void ctx.confirm(
      'Pré-visualização',
      `Resultado: 1 item ${pv.rarityName}, nível ${lvl}${its.length < SYNTHESIS_INPUTS ? ' (com os itens atuais)' : ''}. Tipo sorteado entre: ${pv.categories.join(', ')}. Atributos sorteados ao sintetizar.${check.ok ? '' : ` Ainda falta: ${check.reason}`}`,
      'Fechar',
      'gold',
    );
  });
  synthBtn.addEventListener('click', async () => {
    const its = items();
    const check = checkSynthesis(its, rpg.synthesisEnv());
    if (!check.ok) {
      ctx.toast(check.reason, true);
      return;
    }
    const valuable = its.filter((i) => i.favorite);
    if (valuable.length) {
      const ok = await ctx.confirm('Itens favoritos', `${valuable.length} item(ns) favorito(s) serão consumidos. Continuar?`, 'Sintetizar', 'green');
      if (!ok) return;
    }
    const r = rpg.synthesize(its.map((i) => i.id));
    if (!r.ok) {
      ctx.toast(r.reason, true);
      return;
    }
    placed = Array(SYNTHESIS_INPUTS).fill(null);
    result = r.item ?? null;
    ctx.toast(r.message ?? 'Síntese concluída.');
    update(true);
  });

  // ---------------------------------------------------------------- render
  function renderChips(): void {
    chips.replaceChildren();
    for (const r of RARITY_IDS) {
      const n = pool(r).length;
      const c = rarityChip(r, r === rarity, () => {
        if (r === rarity) return;
        rarity = r;
        placed = Array(SYNTHESIS_INPUTS).fill(null);
        result = null;
        rangeTouched = false;
        update(true);
      });
      c.setAttribute('role', 'radio');
      c.setAttribute('aria-checked', String(r === rarity));
      c.title = r === 'ancestral' ? 'Ancestral é a raridade máxima: não pode ser sintetizada.' : `${n} no inventário`;
      if (r === 'ancestral') c.disabled = true;
      chips.append(c);
    }
  }
  function renderRange(): void {
    if (!rangeTouched) defaultRange();
    const opts = (sel: HTMLSelectElement, v: number) => {
      sel.replaceChildren(...Array.from({ length: 101 }, (_, i) => h('option', { value: String(i + 1), selected: i + 1 === v ? true : undefined }, String(i + 1))));
      sel.value = String(v);
    };
    opts(fromSel, lvFrom);
    opts(toSel, lvTo);
  }
  function renderCells(): void {
    placed.forEach((it, i) => {
      const c = cells[i]!;
      if (it) {
        c.replaceChildren(
          itemSlot(it, {
            size: 84,
            badge: String(it.itemLevel),
            title: `${it.name}, nível ${it.itemLevel} — clique para retirar`,
            onClick: () => {
              placed[i] = null;
              update(true);
            },
          }),
        );
      } else {
        // the scene already paints the "+" cell; this is the accessible hit area over it
        c.replaceChildren(h('button', { type: 'button', class: 'cb-add', 'aria-label': `Espaço ${i + 1} vazio — escolher item`, onclick: openPicker }));
      }
    });
  }
  function renderResult(): void {
    const its = items();
    if (result) {
      resultBox.replaceChildren(itemSlot(result, { size: 122, badge: String(result.itemLevel), title: `${result.name} (novo)` }));
      resultBox.dataset['rarity'] = result.rarity;
      resultLabel.textContent = result.name;
      resultBox.classList.add('done');
      return;
    }
    resultBox.classList.remove('done');
    const next = rarityAt(RARITIES[rarity].index + 1);
    resultBox.dataset['rarity'] = its.length ? next : '';
    resultBox.replaceChildren(h('span.cb-q', { 'aria-hidden': 'true' }, '?'), its.length ? h('span.cb-rname', {}, RARITIES[next].name) : '');
    resultLabel.textContent = 'Item Resultante';
  }
  function renderCost(): void {
    const its = items();
    const tier = RARITIES[rarity].index;
    const lvl = its.length ? Math.floor(its.reduce((s, i) => s + i.itemLevel, 0) / its.length) : Math.floor((lvFrom + lvTo) / 2);
    const c = synthesisCost(tier, lvl, engine.build.extras.synthGoldPct);
    costEss.textContent = fmt(c.essence);
    costGold.textContent = fmt(c.gold);
    costEss.className = st().essence >= c.essence ? '' : 'down';
    costGold.className = engine.state.wallet.gold >= c.gold ? 'up' : 'down';
    const check = checkSynthesis(its, rpg.synthesisEnv());
    synthBtn.disabled = !check.ok;
    synthBtn.title = check.ok ? `Sintetizar ${SYNTHESIS_INPUTS} itens ${RARITIES[rarity].name}` : check.reason;
    clearBtn.disabled = !its.length;
    const avail = eligible().length;
    status.replaceChildren(
      sectionHead('Situação', true),
      h('p', { class: check.ok ? 'up' : '' }, check.ok ? 'Pronto para sintetizar.' : check.reason),
      h('p.v17-muted', {}, `${its.length}/${SYNTHESIS_INPUTS} colocados · ${avail} disponíveis na faixa · Essência: ${fmt(st().essence)}`),
    );
  }
  function renderLock(): void {
    const locked = !unlocked();
    lockOverlay.hidden = !locked;
    if (locked) lockOverlay.replaceChildren(h('span', { html: LOCK_SVG, 'aria-hidden': 'true' }), h('b', {}, `O Cubo Arcano abre ao alcançar o andar ${SYNTHESIS_UNLOCK_FLOOR}.`), h('span', {}, `Andar atual: ${engine.state.dungeon.highestFloor}`));
  }

  let lastSig = '';
  function update(force = false): void {
    // drop placed items that left the inventory (sold elsewhere, locked…)
    const inv = new Map(st().inventory.map((i) => [i.id, i]));
    placed = placed.map((p) => (p && inv.get(p.id) && !inv.get(p.id)!.locked ? inv.get(p.id)! : null));
    const sig = JSON.stringify([rarity, lvFrom, lvTo, placed.map((p) => p?.id ?? 0), result?.id, st().inventory.length, st().essence, engine.state.wallet.gold > 0 ? Math.floor(Math.log10(engine.state.wallet.gold + 1) * 20) : 0, unlocked()]);
    if (!force && sig === lastSig) return;
    lastSig = sig;
    renderChips();
    renderRange();
    renderCells();
    renderResult();
    renderCost();
    renderLock();
  }

  // start on the lowest rarity that can actually fill a synthesis
  rarity = RARITY_IDS.slice(0, 6).find((r) => pool(r).filter((i) => !i.locked).length >= SYNTHESIS_INPUTS) ?? 'common';
  setPane('cube');
  return { root, update: () => update() };
}

export const cubeScreen: ScreenDef = {
  id: 'cube',
  title: 'Cubo Arcano',
  subtitle: 'Sistema de Criação e Transmutação Arcana',
  help: [
    `Síntese: ${SYNTHESIS_INPUTS} equipamentos da mesma raridade (Comum a Mítico), com até ${SYNTHESIS_MAX_SPREAD} níveis de diferença, viram 1 da raridade seguinte.`,
    'O nível do resultado é a média dos níveis (para baixo). O tipo é sorteado entre os tipos colocados e o herói acompanha um item desse tipo.',
    'Custo: Essência Arcana 3 × 2^grau e ouro proporcional ao nível. As runas do ramo Essência reduzem o ouro (até 30%).',
    'Itens equipados ou com cadeado não entram. Itens favoritos pedem confirmação.',
    'Clique num espaço "+" para escolher itens, ou use "Preencher automaticamente" na janela de escolha (usa os mais fracos primeiro).',
    'Os outros modos do cubo aparecem bloqueados até terem regras definidas.',
  ],
  build: buildCube,
};

