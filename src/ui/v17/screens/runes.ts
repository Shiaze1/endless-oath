import {
  canRuneUp,
  RUNE_BONUS_LABELS,
  RUNE_BRANCHES,
  RUNE_EMBLEM_POS,
  RUNE_KIND_INFO,
  RUNE_NODES,
  RUNE_ROOT,
  RUNE_TOTAL_COST,
  runeBonuses,
  runeBranch,
  runeNode,
  runePointsEarned,
  runePointsSpent,
  runeRespecCost,
  BIOME_MILESTONES,
  RUNE_POINTS_PER_RECORDS,
  type RuneBonus,
  type RuneNode,
} from '../../../rpg/runes';
import { runeArt } from '../../../rpg/visual/nodeArt';
import { ARROW_SVG, button, CHECK_SVG, CYCLE_SVG, fmt, h, img, LOCK_SVG, note, panel, pct, resource, sectionHead } from '../kit';
import { DESIGN_H, DESIGN_W, type ScreenContext, type ScreenDef, type ScreenView } from '../ScreenManager';
import './runes.css';

/** Body origin on the stage: art coordinates − this = tree coordinates. */
const OX = 12;
const OY = 108;
const ROOT = { x: 708, y: 478 };
const SVGNS = 'http://www.w3.org/2000/svg';

/** Arcane circle behind the root (drawn, not cropped: the art's circle is covered by links). */
const CIRCLE_SVG = (() => {
  const ticks: string[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r1 = 150;
    const r2 = i % 4 ? 158 : 166;
    ticks.push(`M${180 + Math.cos(a) * r1} ${180 + Math.sin(a) * r1}L${180 + Math.cos(a) * r2} ${180 + Math.sin(a) * r2}`);
  }
  const glyphs: string[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.13;
    const x = 180 + Math.cos(a) * 128;
    const y = 180 + Math.sin(a) * 128;
    glyphs.push(`<path transform="translate(${x} ${y}) rotate(${(a * 180) / Math.PI + 90})" d="M-5 -7L0 7M0 -7L5 7M-5 0H5"/>`);
  }
  return `<svg class="circle" viewBox="0 0 360 360"><g fill="none" stroke="#b0303a" stroke-width="2"><circle cx="180" cy="180" r="172"/><circle cx="180" cy="180" r="148"/><circle cx="180" cy="180" r="110" stroke-dasharray="3 6"/><path d="${ticks.join('')}"/><path d="M180 12L326 264H34Z M180 348L34 96H326Z" stroke="#7a2230" stroke-width="1.5"/></g><g fill="none" stroke="#d06048" stroke-width="1.6">${glyphs.join('')}</g></svg>`;
})();

const BONUS_ICON: Record<RuneBonus, string> = {
  xpPct: 'runes/exp_book.png', goldPct: 'icons/gold.png', attackPct: 'icons/stat_atk.png', hpPct: 'icons/stat_hp.png', defPct: 'icons/stat_def.png',
  chestPct: 'runes/loot_chest.png', essencePct: 'icons/essence.png', sellPct: 'runes/loot_coins.png', synthGoldPct: 'runes/ess_hourglass.png',
  bossDmgPct: 'icons/stat_boss.png', bossDrPct: 'runes/boss_blood.png',
};

function buildRunes(ctx: ScreenContext): ScreenView {
  const { engine, rpg } = ctx;
  let selectedId = 'rune.combate.0';
  let mode: 'detail' | 'list' = 'detail';
  let zoom = 1;
  let pan = { x: -OX, y: -OY };
  let query = '';

  const root = h('div.v17-runes', {});
  // ---------------------------------------------------------------- tree area
  const viewport = h('div', { class: 'rn-viewport', 'data-mpane': 'tree' });
  const world = h('div', { class: 'rn-world', style: `width:${DESIGN_W}px;height:${DESIGN_H}px` });
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('class', 'rn-links');
  svg.setAttribute('width', String(DESIGN_W));
  svg.setAttribute('height', String(DESIGN_H));
  svg.setAttribute('aria-hidden', 'true');
  const rootEl = h('div', { class: 'rn-root', style: `left:${ROOT.x}px;top:${ROOT.y}px`, title: 'Raiz da Árvore de Runas (sempre ativa)' }, img('runes/root.webp', ''));
  world.append(
    h('div.rn-bg', { 'aria-hidden': 'true', html: CIRCLE_SVG }, img('runes/statue_l.webp', '', 'statue-l'), img('runes/castle.webp', '', 'castle')),
    svg,
    rootEl,
  );
  const nodeEls = new Map<string, HTMLButtonElement>();
  const labelEls = new Map<string, HTMLElement>();
  for (const b of RUNE_BRANCHES) {
    const [x, y] = RUNE_EMBLEM_POS[b.id]!;
    const lbl = h('div', { class: `rn-branch${b.locked ? ' locked' : ''}`, style: `left:${x}px;top:${y}px;--bc:${b.color}`, title: b.locked ?? `${b.name}: ${b.theme}` }, img(b.emblem + '.png', ''), h('span', {}, b.name.toUpperCase()));
    labelEls.set(b.id, lbl);
    world.append(lbl);
  }
  for (const n of RUNE_NODES) {
    const b = runeBranch(n.branch)!;
    const el = h('button', { type: 'button', class: `rn-node k-${n.kind}`, style: `left:${n.x}px;top:${n.y}px;--bc:${b.color}`, 'data-id': n.id }, img(runeArt(n), ''), h('span.rn-rank', {}));
    el.addEventListener('click', () => {
      selectedId = n.id;
      mode = 'detail';
      update();
      if (ctx.mobile()) setPane('detail');
    });
    el.addEventListener('dblclick', () => run(rpg.runeUp(n.id)));
    el.addEventListener('keydown', (e) => onNodeKey(e, n));
    nodeEls.set(n.id, el);
    world.append(el);
  }
  // links
  const linkEls: Array<{ el: SVGPathElement; from: string; to: string }> = [];
  const diamonds: Array<{ el: SVGImageElement; to: string }> = [];
  for (const n of RUNE_NODES) {
    for (const r of n.requires) {
      const p = r === RUNE_ROOT ? ROOT : runeNode(r)!;
      const path = document.createElementNS(SVGNS, 'path');
      const midX = (p.x + n.x) / 2;
      const d = r === RUNE_ROOT ? `M${p.x} ${p.y} L${n.x} ${n.y}` : Math.abs(p.y - n.y) < 8 || Math.abs(p.x - n.x) < 8 ? `M${p.x} ${p.y} L${n.x} ${n.y}` : `M${p.x} ${p.y} H${midX} V${n.y} H${n.x}`;
      path.setAttribute('d', d);
      path.style.setProperty('--bc', runeBranch(n.branch)!.color);
      svg.append(path);
      linkEls.push({ el: path, from: r, to: n.id });
      if (r === RUNE_ROOT) {
        const t = 0.42;
        const di = document.createElementNS(SVGNS, 'image');
        di.setAttribute('href', '/assets/ui/v17/runes/diamond.png');
        di.setAttribute('width', '30');
        di.setAttribute('height', '30');
        di.setAttribute('x', String(p.x + (n.x - p.x) * t - 15));
        di.setAttribute('y', String(p.y + (n.y - p.y) * t - 15));
        svg.append(di);
        diamonds.push({ el: di, to: n.id });
      }
    }
  }
  viewport.append(world);

  // top controls (resources, search, zoom)
  const gold = resource('icons/gold.png', 'Ouro', '0');
  const points = resource('runes/gem_purple.png', 'Pontos de runa', '0');
  const search = h('input', { class: 'v17-input', type: 'search', placeholder: 'Buscar…', 'aria-label': 'Buscar runa' });
  const zoomIn = button('+', 'dark', { size: 'sm', title: 'Aproximar' });
  const zoomOut = button('−', 'dark', { size: 'sm', title: 'Afastar' });
  const zoomReset = button('100%', 'dark', { size: 'sm', title: 'Enquadrar' });
  const top = h('div', { class: 'rn-top', 'data-mpane': 'tree' }, gold.root, points.root);
  const tools = h('div', { class: 'rn-tools', 'data-mpane': 'tree' }, search, h('div.rn-zoom', {}, zoomIn, zoomReset, zoomOut));

  // bottom stats
  const statFree = h('b', {});
  const statSpent = h('b', {});
  const statNodes = h('b', {});
  const respecCost = h('span', {});
  const respec = button('Redefinir Árvore', 'red', { size: 'sm', icon: CYCLE_SVG });
  respec.append(respecCost);
  const stats = h(
    'div',
    { class: 'rn-stats', 'data-mpane': 'tree' },
    h('div', {}, img('runes/pre_laurel.png', ''), 'Pontos de Runas (disponíveis): ', statFree),
    h('div', {}, img('runes/pre_star.png', ''), 'Total de Pontos Investidos: ', statSpent),
    h('div', {}, img('runes/exp_book.png', ''), 'Nós Desbloqueados: ', statNodes),
    respec,
  );

  // ---------------------------------------------------------------- right panel
  const right = panel({ title: 'Detalhes da Runa', left: true, icon: 'runes/pre_banner.png', cls: 'rn-right', attrs: { 'data-mpane': 'detail' } });
  const detail = h('div.rn-detail', {});
  right.body.append(detail);

  // ---------------------------------------------------------------- footer
  const listBtn = button('Lista de Bônus', 'blue', { icon: 'runes/exp_book.png' });
  const evolveFooter = button('Evoluir Runa', 'green', { icon: ARROW_SVG });
  const footer = h('div', { class: 'rn-footer' }, note('A Árvore de Runas é vinculada à conta e aplica bônus permanentes a todos os seus heróis. Não há reinício de temporada.'), evolveFooter, listBtn);

  const mtabs = h('div.v17-mtabs', { role: 'tablist' });
  let mpane = 'tree';
  const setPane = (id: string): void => {
    mpane = id;
    for (const el of root.querySelectorAll<HTMLElement>('[data-mpane]')) el.classList.toggle('mshow', el.dataset['mpane'] === id);
    for (const b of mtabs.querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset['p'] === id));
  };
  for (const [id, label] of [['tree', 'Árvore'], ['detail', 'Detalhes']] as const) {
    const b = h('button', { type: 'button', class: 'v17-tab', 'data-p': id, role: 'tab' }, label);
    b.addEventListener('click', () => setPane(id));
    mtabs.append(b);
  }
  root.append(mtabs, viewport, top, tools, stats, right.root, footer);

  // ---------------------------------------------------------------- behaviour
  const st = () => engine.state.rpg;
  const run = (r: { ok: boolean; reason?: string; message?: string }): void => {
    if (!r.ok) ctx.toast(r.reason ?? 'Indisponível.', true);
    else if (r.message) ctx.toast(r.message);
  };
  const applyView = (): void => {
    world.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`;
    zoomReset.querySelector('span')!.textContent = `${Math.round(zoom * 100)}%`;
  };
  const setZoom = (z: number, cx = viewport.clientWidth / 2, cy = viewport.clientHeight / 2): void => {
    const nz = Math.max(0.6, Math.min(2.2, z));
    // keep the point under (cx, cy) fixed
    pan.x = cx - ((cx - pan.x) * nz) / zoom;
    pan.y = cy - ((cy - pan.y) * nz) / zoom;
    zoom = nz;
    applyView();
  };
  zoomIn.addEventListener('click', () => setZoom(zoom * 1.2));
  zoomOut.addEventListener('click', () => setZoom(zoom / 1.2));
  zoomReset.addEventListener('click', () => {
    zoom = 1;
    pan = { x: -OX, y: -OY };
    if (ctx.mobile()) fitMobile();
    applyView();
  });
  viewport.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const r = viewport.getBoundingClientRect();
      const scale = r.width / viewport.offsetWidth || 1;
      setZoom(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), (e.clientX - r.left) / scale, (e.clientY - r.top) / scale);
    },
    { passive: false },
  );
  let drag: { x: number; y: number; px: number; py: number; moved: boolean } | null = null;
  viewport.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('.rn-node')) return;
    drag = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y, moved: false };
    viewport.setPointerCapture(e.pointerId);
  });
  viewport.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const r = viewport.getBoundingClientRect();
    const scale = r.width / viewport.offsetWidth || 1;
    pan.x = drag.px + (e.clientX - drag.x) / scale;
    pan.y = drag.py + (e.clientY - drag.y) / scale;
    drag.moved = true;
    applyView();
  });
  viewport.addEventListener('pointerup', () => (drag = null));
  viewport.addEventListener('pointercancel', () => (drag = null));
  const centerOn = (n: RuneNode): void => {
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    pan.x = vw / 2 - n.x * zoom;
    pan.y = vh / 2 - n.y * zoom;
    applyView();
    nodeEls.get(n.id)?.focus();
  };
  const fitMobile = (): void => {
    // fit the tree's bounding box (art 130..1240 × 130..760) into the viewport
    const vw = viewport.clientWidth || 360;
    const vh = viewport.clientHeight || 300;
    zoom = Math.min(vw / 1120, vh / 640);
    pan = { x: (vw - 1110 * zoom) / 2 - 130 * zoom, y: (vh - 630 * zoom) / 2 - 130 * zoom };
  };
  search.addEventListener('input', () => {
    query = search.value.trim().toLowerCase();
    update();
    const first = RUNE_NODES.find((n) => matches(n));
    if (query && first) {
      selectedId = first.id;
      update();
    }
  });
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = RUNE_NODES.find((n) => matches(n));
      if (first) centerOn(first);
    }
  });
  const matches = (n: RuneNode): boolean =>
    !query || n.name.toLowerCase().includes(query) || n.bonuses.some((b) => RUNE_BONUS_LABELS[b].toLowerCase().includes(query)) || runeBranch(n.branch)!.name.toLowerCase().includes(query);

  /** Arrow keys move to the nearest node in that direction. */
  function onNodeKey(e: KeyboardEvent, n: RuneNode): void {
    const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (e.key === 'Enter' || e.key === ' ') {
      if (e.key === ' ') e.preventDefault();
      return;
    }
    if (e.key === '+' || e.key === 'e') {
      run(rpg.runeUp(n.id));
      return;
    }
    const d = dirs[e.key];
    if (!d) return;
    e.preventDefault();
    let best: RuneNode | null = null;
    let bestScore = Infinity;
    for (const o of RUNE_NODES) {
      if (o.id === n.id) continue;
      const dx = o.x - n.x;
      const dy = o.y - n.y;
      const along = dx * d[0] + dy * d[1];
      if (along <= 4) continue;
      const across = Math.abs(dx * d[1]) + Math.abs(dy * d[0]);
      const score = along + across * 2.2;
      if (score < bestScore) {
        bestScore = score;
        best = o;
      }
    }
    if (best) {
      selectedId = best.id;
      update();
      nodeEls.get(best.id)?.focus();
    }
  }

  respec.addEventListener('click', async () => {
    const cost = runeRespecCost(st().record);
    const ok = await ctx.confirm('Redefinir Árvore', cost ? `Devolver todos os pontos de runa por ${fmt(cost)} de ouro? Nenhum ponto é perdido.` : 'Devolver todos os pontos de runa? É gratuito até o recorde chegar ao andar 25.', 'Redefinir');
    if (ok) run(rpg.runeRespec());
  });
  listBtn.addEventListener('click', () => {
    mode = mode === 'list' ? 'detail' : 'list';
    update();
    if (ctx.mobile()) setPane('detail');
  });
  evolveFooter.addEventListener('click', () => run(rpg.runeUp(selectedId)));

  // ---------------------------------------------------------------- render
  function renderDetail(): void {
    const ranks = st().runes;
    if (mode === 'list') {
      right.head!.querySelector('span')!.textContent = 'Bônus da Conta';
      const totals = runeBonuses(ranks);
      const rows: Node[] = [];
      for (const [k, label] of Object.entries(RUNE_BONUS_LABELS) as [RuneBonus, string][]) {
        const sources = RUNE_NODES.filter((n) => (ranks[n.id] ?? 0) > 0 && n.bonuses.includes(k));
        rows.push(
          h('div', { class: `rn-bonus${totals[k] ? '' : ' zero'}` }, img(BONUS_ICON[k], ''), h('span', {}, label), h('b', {}, `+${pct(totals[k])}`)),
          ...sources.map((n) => h('div.rn-bsrc', {}, `${n.name} (${ranks[n.id]}/${RUNE_KIND_INFO[n.kind].ranks})`, h('span', {}, `+${pct(RUNE_KIND_INFO[n.kind].perRank * (ranks[n.id] ?? 0))}`))),
        );
      }
      detail.replaceChildren(h('p.v17-muted', {}, 'Total por categoria e fonte. Saque limitado a +25% relativo na chance de baú; desconto de síntese limitado a 30%.'), h('div.rn-blist', {}, ...rows));
      return;
    }
    right.head!.querySelector('span')!.textContent = 'Detalhes da Runa';
    const n = runeNode(selectedId)!;
    const b = runeBranch(n.branch)!;
    const info = RUNE_KIND_INFO[n.kind];
    const r = ranks[n.id] ?? 0;
    const check = canRuneUp(ranks, n.id, st().record);
    const free = runePointsEarned(st().record) - runePointsSpent(ranks);
    const parentsOk = n.requires.every((q) => q === RUNE_ROOT || (ranks[q] ?? 0) > 0);
    const bonusText = (rank: number) => n.bonuses.map((k) => `${RUNE_BONUS_LABELS[k]}: +${pct(info.perRank * rank)}`).join(' · ');
    const req = (ok: boolean, text: string) => h('div', { class: `rn-req ${ok ? 'ok' : 'no'}` }, h('span', { html: ok ? CHECK_SVG : LOCK_SVG, 'aria-hidden': 'true' }), text);
    const evolve = button('Evoluir', 'green', { icon: ARROW_SVG, disabled: !check.ok, onClick: () => run(rpg.runeUp(n.id)) });
    const locate = button('Localizar na Árvore', 'gold', { icon: 'runes/exp_spyglass.png', onClick: () => centerOn(n) });
    detail.replaceChildren(
      h(
        'div.rn-dhead',
        {},
        h('div', { class: `rn-node big k-${n.kind}${r ? ' on' : ''}${b.locked ? ' locked' : ''}`, style: `--bc:${b.color}`, 'aria-hidden': 'true' }, img(runeArt(n), '')),
        h('div', {}, h('div.rn-dname', {}, n.name), h('span', { class: 'rn-chip', style: `--bc:${b.color}` }, img(b.emblem + '.png', ''), b.name), h('div.rn-dlevel', {}, `${info.label} · Nível: ${r} / ${info.ranks}`)),
      ),
      h('p.rn-desc', {}, n.description),
      sectionHead('Bônus Permanente da Conta', true),
      h('div.rn-line', {}, img(BONUS_ICON[n.bonuses[0]!], ''), h('span', {}, r ? bonusText(r) : 'Nenhum (não evoluída)'), h('span.v17-muted', {}, `(+${pct(info.perRank)} por nível)`)),
      sectionHead(r < info.ranks ? `Próximo Nível (${r + 1} / ${info.ranks})` : 'Nível Máximo', true),
      h('div.rn-line', {}, h('span', { class: 'rn-tri', 'aria-hidden': 'true' }, '▶'), h('span', {}, r < info.ranks ? bonusText(r + 1) : 'Esta runa está completa.')),
      sectionHead('Custo de Evolução', true),
      h('div.rn-line', {}, img('runes/gem_purple.png', ''), h('span', {}, 'Pontos de runa:'), h('b', { class: free >= info.cost ? 'up' : 'down' }, `${info.cost} (livres: ${free})`)),
      sectionHead('Requisitos', true),
      req(!b.locked, b.locked ? b.locked : `Ramo ${b.name} disponível`),
      req(parentsOk, n.requires[0] === RUNE_ROOT ? 'Ligada à raiz da árvore' : `Nó anterior: ${n.requires.map((q) => runeNode(q)!.name).join(n.kind === 'notable' ? ' e ' : ', ')}`),
      req(free >= info.cost, `Pontos de runa disponíveis: ${free}`),
      h('div.rn-actions', {}, evolve, locate),
    );
  }

  let lastSig = '';
  function update(): void {
    const ranks = st().runes;
    gold.value.textContent = fmt(engine.state.wallet.gold);
    const earned = runePointsEarned(st().record);
    const spent = runePointsSpent(ranks);
    points.value.textContent = String(earned - spent);
    const sig = JSON.stringify([ranks, selectedId, mode, query, st().record, engine.state.wallet.gold >= runeRespecCost(st().record)]);
    if (sig === lastSig) return;
    lastSig = sig;
    statFree.textContent = String(earned - spent);
    statSpent.textContent = String(spent);
    statNodes.textContent = `${RUNE_NODES.filter((n) => (ranks[n.id] ?? 0) > 0).length} / ${RUNE_NODES.length}`;
    const cost = runeRespecCost(st().record);
    respecCost.textContent = cost ? ` (${fmt(cost)})` : ' (grátis)';
    respec.disabled = !Object.keys(ranks).length;
    for (const n of RUNE_NODES) {
      const el = nodeEls.get(n.id)!;
      const r = ranks[n.id] ?? 0;
      const b = runeBranch(n.branch)!;
      const can = canRuneUp(ranks, n.id, st().record).ok;
      el.classList.toggle('on', r > 0);
      el.classList.toggle('locked', !!b.locked);
      el.classList.toggle('avail', can);
      el.classList.toggle('sel', n.id === selectedId);
      el.classList.toggle('dim', !matches(n));
      el.setAttribute('aria-label', `${n.name} — ${b.name}, ${r}/${RUNE_KIND_INFO[n.kind].ranks}${b.locked ? ', bloqueada' : ''}`);
      el.setAttribute('aria-pressed', String(n.id === selectedId));
      el.querySelector('.rn-rank')!.textContent = b.locked ? '' : `${r}/${RUNE_KIND_INFO[n.kind].ranks}`;
      let lock = el.querySelector('.rn-lock');
      if (b.locked && !lock) el.append(img('runes/node_lock.webp', '', 'rn-lock'));
      else if (!b.locked && lock) lock.remove();
      lock = null;
    }
    for (const l of linkEls) {
      const on = (l.from === RUNE_ROOT || (ranks[l.from] ?? 0) > 0) && (ranks[l.to] ?? 0) > 0;
      const locked = !!runeBranch(runeNode(l.to)!.branch)!.locked;
      l.el.setAttribute('class', on ? 'on' : locked ? 'locked' : '');
    }
    for (const d of diamonds) d.el.style.opacity = (ranks[d.to] ?? 0) > 0 ? '1' : '0.55';
    renderDetail();
  }

  setPane(mpane);
  requestAnimationFrame(() => {
    if (ctx.mobile()) {
      // phones: start readable (tap targets ≈ 30px) around the root; "%" refits the whole tree
      zoom = 0.55;
      centerOn({ x: ROOT.x, y: ROOT.y - 40 } as RuneNode);
    }
    applyView();
  });
  return { root, update };
}

export const runesScreen: ScreenDef = {
  id: 'runes',
  title: 'Árvore de Runas',
  subtitle: 'Sistema de Progressão da Conta',
  help: [
    'Árvore permanente da conta, separada dos talentos: vale para todos os heróis e não reinicia.',
    `Pontos: 1 a cada ${RUNE_POINTS_PER_RECORDS} andares de recorde (até o 600) e +3 no primeiro fim de cada bioma (${BIOME_MILESTONES.join(', ')}).`,
    'Entrada 1 ponto; menores 3 níveis (1 ponto cada); maiores 2 níveis (2 pontos cada); notável 3 pontos e exige as duas maiores.',
    `Total para completar os 5 ramos abertos: ${RUNE_TOTAL_COST / 7 * 5} pontos. Prestígio e Ambiente abrem com seus sistemas.`,
    'Redefinir é grátis até o recorde chegar ao andar 25; depois custa ouro. Nenhum ponto é perdido.',
    'Arraste para mover, use a roda ou os botões para zoom, setas do teclado para navegar entre runas e Enter na busca para localizar.',
  ],
  build: buildRunes,
};
