import { HERO_NAMES, type HeroId } from '../../../rpg/items';
import { talentArt } from '../../../rpg/visual/nodeArt';
import { skillAtRank, skillDef } from '../../../rpg/skills';
import { ACTIVE_SKILL_SLOTS } from '../../../rpg/state';
import {
  BRANCHES,
  canRankUp,
  describeEffect,
  levelForRow,
  NODES,
  startingSkillNode,
  talentBonuses,
  talentPointsForLevel,
  talentPointsSpent,
  type TalentNode,
  type TalentRanks,
} from '../../../rpg/talents';
import { ARROW_SVG, button, CHECK_SVG, CYCLE_SVG, fmt, fmt1, fmt2, h, img, LOCK_SVG, meter, panel, sectionHead } from '../kit';
import { HERO_ART, HERO_BLURB, HERO_ROLE, heroLevel, heroLocked, heroTabs } from '../heroes';
import type { ScreenContext, ScreenDef, ScreenView } from '../ScreenManager';
import './talents.css';

/** Column order on screen (the art shows Nyra as Sombras · Precisão · Caça). */
const DISPLAY_ORDER: Record<HeroId, number[]> = { warrior: [0, 1, 2], mage: [0, 1, 2], archer: [1, 0, 2] };
/** Node centres inside a column (column width 288), per row/col of the talent layout. */
const COL_X = [66, 156, 246];
const ROW_Y = [262, 362, 460, 557, 652];
const KIND_LABEL: Record<TalentNode['kind'], string> = { root: 'Raiz', passive: 'Passivo', enhancement: 'Aprimoramento', synergy: 'Sinergia', apex: 'Ápice' };
const SVGNS = 'http://www.w3.org/2000/svg';

function buildTalents(ctx: ScreenContext): ScreenView {
  const { engine, rpg } = ctx;
  let hero: HeroId = engine.state.rpg.activeHero;
  let selected = startingSkillNode(hero);
  let pending: TalentRanks = {};

  const root = h('div.v17-talents', {});
  const mtabs = h('div.v17-mtabs', { role: 'tablist' });

  // ---------------------------------------------------------------- left: hero
  const left = panel({ title: 'Herói Selecionado', cls: 'tl-left', attrs: { 'data-mpane': 'hero' } });
  const tabsHost = h('div.tl-tabs', {});
  const portrait = h('div.tl-portrait', {});
  const plaque = h('div.tl-plaque', {});
  const role = h('div.tl-role', {});
  const blurb = h('p.tl-blurb', {});
  const pFree = h('b', {});
  const pUnlocked = h('b', {});
  const pProgress = h('b', {});
  const pNext = h('div.tl-next', {});
  const pMeter = h('div.tl-meter', {});
  left.body.append(
    tabsHost,
    portrait,
    plaque,
    role,
    blurb,
    sectionHead('Pontos e Progresso', true),
    h('div.tl-prow', {}, img('runes/pre_trophy.png', ''), h('span', {}, 'Pontos de talento (livres):'), pFree),
    h('div.tl-prow', {}, img('runes/pre_star.png', ''), h('span', {}, 'Talentos desbloqueados:'), pUnlocked),
    h('div.tl-prow', {}, img('runes/pre_laurel.png', ''), h('span', {}, 'Progresso da árvore:'), pProgress),
    pMeter,
    pNext,
  );

  // ---------------------------------------------------------------- middle: 3 branches
  const mid = panel({ flat: true, cls: 'tl-mid', attrs: { 'data-mpane': 'tree' } });
  const cols = h('div.tl-cols', {});
  mid.body.append(cols);

  // ---------------------------------------------------------------- right: details
  const right = panel({ cls: 'tl-right', attrs: { 'data-mpane': 'detail' } });
  const detail = h('div.tl-detail', {});
  right.body.append(detail);

  // ---------------------------------------------------------------- bottom bar
  const freeBig = h('b', {});
  const confirmBtn = button('Confirmar Talentos', 'green', { icon: CHECK_SVG, size: 'big' });
  const undoBtn = button('Desfazer', 'dark', { size: 'sm', title: 'Descartar os pontos ainda não confirmados' });
  const respecBtn = button('Redistribuir Talentos', 'blue', { icon: CYCLE_SVG, size: 'big' });
  const bottom = h(
    'div.tl-bottom',
    {},
    h('div.tl-freebox', {}, img('runes/pre_star.png', ''), h('span', {}, 'Pontos de talento:'), freeBig),
    confirmBtn,
    undoBtn,
    respecBtn,
  );

  for (const [id, label] of [['hero', 'Herói'], ['tree', 'Árvore'], ['detail', 'Detalhes']] as const) {
    const b = h('button', { type: 'button', class: 'v17-tab', 'data-p': id, role: 'tab' }, label);
    b.addEventListener('click', () => setPane(id));
    mtabs.append(b);
  }
  const setPane = (id: string): void => {
    for (const el of root.querySelectorAll<HTMLElement>('[data-mpane]')) el.classList.toggle('mshow', el.dataset['mpane'] === id);
    for (const b of mtabs.querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset['p'] === id));
  };
  root.append(mtabs, left.root, mid.root, right.root, bottom);

  // ---------------------------------------------------------------- state helpers
  const hs = () => engine.state.rpg.heroes[hero];
  const level = () => heroLevel(engine, hero);
  const editable = () => hero === engine.state.rpg.activeHero && !heroLocked(engine, hero);
  const combined = (): TalentRanks => {
    const out: TalentRanks = { ...hs().talents };
    for (const [id, r] of Object.entries(pending)) out[id] = (out[id] ?? 0) + r;
    return out;
  };
  const pendingCount = () => Object.values(pending).reduce((s, r) => s + r, 0);
  const free = () => talentPointsForLevel(level()) - talentPointsSpent(hero, combined());

  const add = (id: string): void => {
    if (!editable()) {
      ctx.toast(heroLocked(engine, hero) ?? `Somente o herói ativo distribui talentos. ${HERO_NAMES[engine.state.rpg.activeHero]} está ativo.`, true);
      return;
    }
    const ok = canRankUp(hero, combined(), id, level());
    if (!ok.ok) {
      ctx.toast(ok.reason, true);
      return;
    }
    pending = { ...pending, [id]: (pending[id] ?? 0) + 1 };
    update(true);
  };
  /** Removing a pending rank must not orphan a node that depends on it. */
  const removable = (id: string): boolean => {
    if (!(pending[id] ?? 0)) return false;
    const c = combined();
    if ((c[id] ?? 0) > 1) return true;
    return !NODES[hero].some((n) => {
      if (!(c[n.id] ?? 0) || !n.requires.includes(id)) return false;
      return n.requiresAny ? !n.requires.some((r) => r !== id && (c[r] ?? 0) > 0) : true;
    });
  };
  const remove = (id: string): void => {
    if (!removable(id)) return;
    const next = { ...pending, [id]: pending[id]! - 1 };
    if (!next[id]) delete next[id];
    pending = next;
    update(true);
  };

  confirmBtn.addEventListener('click', () => {
    const order = NODES[hero].filter((n) => pending[n.id]).sort((a, b) => a.row - b.row);
    let applied = 0;
    for (const n of order) {
      for (let i = 0; i < (pending[n.id] ?? 0); i++) {
        const r = rpg.talentUp(n.id);
        if (!r.ok) {
          ctx.toast(r.reason, true);
          pending = {};
          update(true);
          return;
        }
        applied++;
      }
    }
    pending = {};
    ctx.toast(`${applied} ponto${applied === 1 ? '' : 's'} de talento confirmado${applied === 1 ? '' : 's'}.`);
    update(true);
  });
  undoBtn.addEventListener('click', () => {
    pending = {};
    update(true);
  });
  respecBtn.addEventListener('click', async () => {
    if (!editable()) return;
    const cost = rpg.talentRespecCost();
    const ok = await ctx.confirm('Redistribuir Talentos', `Devolver todos os pontos de ${HERO_NAMES[hero]} por ${fmt(cost)} de ouro? A habilidade inicial continua aprendida e as recargas seguem correndo.`, 'Redistribuir', 'blue');
    if (!ok) return;
    pending = {};
    const r = rpg.talentRespec();
    if (!r.ok) ctx.toast(r.reason, true);
    update(true);
  });

  // ---------------------------------------------------------------- columns
  let nodeEls = new Map<string, HTMLButtonElement>();
  let linkEls: Array<{ el: SVGPathElement; a: string; b: string }> = [];
  function buildColumns(): void {
    cols.replaceChildren();
    nodeEls = new Map();
    linkEls = [];
    for (const bi of DISPLAY_ORDER[hero]) {
      const br = BRANCHES[hero][bi]!;
      const nodes = NODES[hero].filter((n) => n.branch === bi);
      const col = h('section', { class: 'tl-col', style: `--bc:${br.color}`, 'aria-label': `Ramo ${br.name}` });
      const arch = br.art
        ? h('div.tl-arch', {}, img(br.art + '.webp', ''))
        : h('div.tl-arch.drawn', {}, h('div.tl-arch-glow', {}), img(br.emblem + '.png', '', 'tl-arch-emblem'));
      col.append(arch, h('div.tl-ribbon', {}, h('span', {}, br.name.toUpperCase())), h('p.tl-tagline', {}, br.tagline));
      const svg = document.createElementNS(SVGNS, 'svg');
      svg.setAttribute('class', 'tl-links');
      svg.setAttribute('width', '288');
      svg.setAttribute('height', '720');
      svg.setAttribute('aria-hidden', 'true');
      col.append(svg);
      const pos = (n: TalentNode) => ({ x: COL_X[n.col]!, y: ROW_Y[n.row]! });
      for (const n of nodes) {
        for (const r of n.requires) {
          const p = NODES[hero].find((x) => x.id === r)!;
          const a = pos(p);
          const b = pos(n);
          const path = document.createElementNS(SVGNS, 'path');
          const midY = n.kind === 'apex' ? b.y - 46 : (a.y + b.y) / 2;
          path.setAttribute('d', a.x === b.x ? `M${a.x} ${a.y + 30}V${b.y - 28}` : `M${a.x} ${a.y + 30}V${midY}H${b.x}V${b.y - 28}`);
          svg.append(path);
          linkEls.push({ el: path, a: r, b: n.id });
        }
      }
      for (const n of nodes) {
        const p = pos(n);
        const el = h(
          'button',
          { type: 'button', class: `tl-node k-${n.kind}`, style: `left:${p.x}px;top:${p.y}px`, 'data-id': n.id },
          img(talentArt(n), ''),
          h('span.tl-rank', {}),
        );
        el.addEventListener('click', () => {
          selected = n.id;
          update(true);
          if (ctx.mobile()) setPane('detail');
        });
        el.addEventListener('dblclick', () => add(n.id));
        el.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          remove(n.id);
        });
        el.addEventListener('keydown', (e) => {
          if (e.key === '+' || e.key === '=') add(n.id);
          else if (e.key === '-') remove(n.id);
        });
        nodeEls.set(n.id, el);
        col.append(el);
      }
      cols.append(col);
    }
  }

  // ---------------------------------------------------------------- render
  function renderLeft(): void {
    tabsHost.replaceChildren(
      heroTabs(engine, hero, (id) => {
        if (id === hero) return;
        hero = id;
        selected = startingSkillNode(hero);
        pending = {};
        buildColumns();
        update(true);
      }),
    );
    const art = HERO_ART[hero];
    portrait.replaceChildren(img(art.bust, `Retrato de ${HERO_NAMES[hero]}`), h('span.tl-portrait-frame', { 'aria-hidden': 'true' }));
    portrait.classList.toggle('pending', !art.full);
    plaque.replaceChildren(img('icons/stat_atk.png', ''), h('div', {}, h('b', {}, HERO_NAMES[hero].toUpperCase()), h('span', {}, `Nível ${level()}`)));
    role.replaceChildren(h('b', {}, 'Função:'), img('icons/stat_atk.png', ''), HERO_ROLE[hero]);
    blurb.textContent = HERO_BLURB[hero];
    ctx.setTitle(`Talentos de ${HERO_NAMES[hero]}`);
  }

  function renderStats(): void {
    const c = combined();
    const total = NODES[hero].reduce((s, n) => s + n.ranks, 0);
    const ranks = NODES[hero].reduce((s, n) => s + (c[n.id] ?? 0), 0);
    const unlocked = NODES[hero].filter((n) => (c[n.id] ?? 0) > 0).length;
    const f = free();
    pFree.textContent = String(f);
    freeBig.textContent = String(f);
    pUnlocked.textContent = `${unlocked} / ${NODES[hero].length}`;
    pProgress.textContent = `${Math.round((ranks / total) * 100)}%`;
    pMeter.replaceChildren(meter(ranks / total));
    const lv = level();
    const nextLv = lv >= 101 ? null : lv + (lv % 2 === 0 ? 1 : 2);
    const earned = talentPointsForLevel(lv);
    pNext.textContent = nextLv ? `Pontos ganhos até agora: ${earned} de 60 · próximo ponto no nível ${Math.min(101, nextLv)}.` : `Todos os 60 pontos ganhos.`;
    const pc = pendingCount();
    confirmBtn.disabled = !pc || !editable();
    confirmBtn.querySelector('span:last-child')!.textContent = pc ? `Confirmar Talentos (${pc})` : 'Confirmar Talentos';
    undoBtn.hidden = !pc;
    const respecFree = Object.entries(hs().talents).every(([id, r]) => id === startingSkillNode(hero) && r === 1);
    respecBtn.disabled = !editable() || respecFree;
    respecBtn.title = `Custo: ${fmt(rpg.talentRespecCost())} de ouro`;
  }

  function renderNodes(): void {
    const c = combined();
    const lv = level();
    for (const n of NODES[hero]) {
      const el = nodeEls.get(n.id);
      if (!el) continue;
      const r = c[n.id] ?? 0;
      const p = pending[n.id] ?? 0;
      const can = editable() && canRankUp(hero, c, n.id, lv).ok;
      const levelLocked = lv < levelForRow(n.row);
      el.classList.toggle('on', r > 0);
      el.classList.toggle('max', r >= n.ranks);
      el.classList.toggle('avail', can);
      el.classList.toggle('pend', p > 0);
      el.classList.toggle('sel', n.id === selected);
      el.classList.toggle('lvlock', levelLocked);
      el.setAttribute('aria-pressed', String(n.id === selected));
      el.setAttribute('aria-label', `${n.name}, ${KIND_LABEL[n.kind]}, ${r}/${n.ranks}${levelLocked ? `, requer nível ${levelForRow(n.row)}` : ''}`);
      el.querySelector('.tl-rank')!.textContent = `${r}/${n.ranks}`;
    }
    for (const l of linkEls) l.el.setAttribute('class', (c[l.a] ?? 0) > 0 && (c[l.b] ?? 0) > 0 ? 'on' : '');
  }

  function renderDetail(): void {
    const n = NODES[hero].find((x) => x.id === selected) ?? NODES[hero][0]!;
    const br = BRANCHES[hero][n.branch]!;
    const c = combined();
    const r = c[n.id] ?? 0;
    const committed = hs().talents[n.id] ?? 0;
    const lv = level();
    const isSkill = n.effect.type === 'skill';
    const check = canRankUp(hero, c, n.id, lv);
    const pips = h('div.tl-pips', { 'aria-label': `Nível ${r} de ${n.ranks}` });
    for (let i = 0; i < n.ranks; i++) pips.append(h('span', { class: i < committed ? 'on' : i < r ? 'pend' : '' }));
    pips.append(h('span.tl-pips-max', {}, `(Máx. ${n.ranks})`));
    const effects: Node[] = [];
    if (n.effect.type === 'skill') {
      const skillId = n.effect.skill;
      const def = skillDef(skillId);
      const bonus = talentBonuses(hero, c).skills.find((s) => s.id === skillId)?.coefBonus ?? 0;
      if (def) {
        const now = skillAtRank(def, Math.max(1, r), bonus);
        const next = skillAtRank(def, Math.min(n.ranks, r + 1), bonus);
        effects.push(
          h('div.tl-eff', {}, `◆ ${def.description}`),
          h('div.tl-eff', {}, `◆ Potência: ×${fmt2(now.coefMult)}${r >= 1 && r < n.ranks ? ` (→ ×${fmt2(next.coefMult)})` : ''}`),
          h('div.tl-eff', {}, `◆ Recarga: ${fmt1(now.cooldown)} s${r >= 1 && r < n.ranks ? ` (→ ${fmt1(next.cooldown)} s)` : ''} · Mana: ${def.mana}`),
        );
      }
    } else {
      effects.push(h('div.tl-eff', {}, `◆ Atual: ${r ? describeEffect(n.effect, r) : 'nenhum'}`));
      if (r < n.ranks) effects.push(h('div.tl-eff', {}, `◆ Próximo: ${describeEffect(n.effect, r + 1)}`));
    }
    const req = (ok: boolean, text: string) => h('div', { class: `tl-req ${ok ? 'ok' : 'no'}` }, h('span', { html: ok ? CHECK_SVG : LOCK_SVG, 'aria-hidden': 'true' }), text);
    const reqs: Node[] = [req(lv >= levelForRow(n.row), `Nível do herói ${levelForRow(n.row)} (atual: ${lv})`)];
    for (const q of n.requires) {
      const qn = NODES[hero].find((x) => x.id === q)!;
      reqs.push(req((c[q] ?? 0) > 0, `${BRANCHES[hero][qn.branch]!.name}: ${qn.name} (Nv. ${c[q] ?? 0}/${qn.ranks})${n.requiresAny ? ' — basta um' : ''}`));
    }
    reqs.push(req(free() > 0 || r >= n.ranks, `1 ponto de talento por nível (livres: ${free()})`));

    const actions = h(
      'div.tl-actions',
      {},
      button('Aprender +1', 'green', { icon: ARROW_SVG, disabled: !check.ok || !editable(), onClick: () => add(n.id) }),
      button('Remover −1', 'dark', { disabled: !removable(n.id), onClick: () => remove(n.id), title: 'Só pontos ainda não confirmados' }),
    );
    let order: Node | null = null;
    if (isSkill && committed > 0 && n.effect.type === 'skill' && editable()) {
      const learned = talentBonuses(hero, hs().talents).skills.map((s) => s.id);
      const current = [...hs().skillSlots.filter((id) => learned.includes(id)), ...learned.filter((id) => !hs().skillSlots.includes(id))].slice(0, ACTIVE_SKILL_SLOTS);
      const idx = current.indexOf(n.effect.skill);
      const move = (d: number) => {
        const next = [...current];
        const j = idx + d;
        if (idx < 0 || j < 0 || j >= next.length) return;
        [next[idx], next[j]] = [next[j]!, next[idx]!];
        const res = rpg.setSkillSlots(next);
        if (!res.ok) ctx.toast(res.reason, true);
        update(true);
      };
      order = h(
        'div.tl-order',
        {},
        h('span', {}, idx >= 0 ? `Prioridade de uso: ${idx + 1}º de ${current.length}` : `Fora das ${ACTIVE_SKILL_SLOTS} habilidades ativas`),
        button('▲', 'dark', { size: 'sm', disabled: idx <= 0, onClick: () => move(-1), title: 'Usar antes' }),
        button('▼', 'dark', { size: 'sm', disabled: idx < 0 || idx >= current.length - 1, onClick: () => move(1), title: 'Usar depois' }),
      );
    }
    detail.replaceChildren(
      h(
        'div.tl-dhead',
        {},
        h('div', { class: `tl-node big k-${n.kind}${r ? ' on' : ''}`, style: `--bc:${br.color}`, 'aria-hidden': 'true' }, img(talentArt(n), '')),
        h(
          'div',
          {},
          h('div.tl-dname', {}, n.name),
          h('div.tl-chips', {}, h('span', { class: 'tl-chip', style: `--bc:${br.color}` }, `Talento (${br.name})`), h('span.tl-chip.kind', {}, isSkill ? 'Ativo' : KIND_LABEL[n.kind])),
          h('div.tl-dlevel', {}, `Nível: ${r} / ${n.ranks}${r >= n.ranks ? ' (Máx.)' : ''}`),
        ),
      ),
      h('p.tl-desc', {}, isSkill && n.effect.type === 'skill' ? skillDef(n.effect.skill)?.description ?? '' : describeEffect(n.effect, 1) + ' por nível.'),
      sectionHead('Nível do Talento', true),
      pips,
      sectionHead(`Efeitos (no Nv. ${Math.max(r, 1)})`, true),
      ...effects,
      sectionHead('Custos e Requisitos', true),
      ...reqs,
      ...(order ? [order] : []),
      actions,
      ...(editable() ? [] : [h('p.tl-readonly', {}, heroLocked(engine, hero) ?? `Visualização: somente o herói ativo (${HERO_NAMES[engine.state.rpg.activeHero]}) distribui pontos.`)]),
    );
    right.root.style.setProperty('--bc', br.color);
  }

  let lastSig = '';
  function update(force = false): void {
    const sig = JSON.stringify([hero, selected, pending, hs().talents, hs().skillSlots, level(), engine.state.rpg.activeHero, hs().unlocked]);
    if (!force && sig === lastSig) return;
    lastSig = sig;
    renderLeft();
    renderStats();
    renderNodes();
    renderDetail();
  }

  buildColumns();
  setPane('tree');
  return { root, update: () => update() };
}

export const talentsScreen: ScreenDef = {
  id: 'talents',
  title: 'Talentos',
  help: [
    'Cada herói tem sua própria árvore de talentos, com três ramos. A Árvore de Runas é outra coisa: ela é da conta.',
    'Pontos: 1 a cada 2 níveis e +2 nos níveis 20, 40, 60, 80 e 100 — 60 pontos no nível 101.',
    'Linhas exigem nível do herói: 1, 10, 25, 50 e 75. Cada nó exige o anterior; o ápice exige uma das sinergias.',
    'Clique para ver, clique duplo ou "Aprender +1" para marcar um ponto. Os pontos marcados só valem depois de "Confirmar Talentos". Clique direito ou "Remover −1" desfaz um ponto não confirmado.',
    'Habilidades ativas são lançadas sozinhas, na ordem de prioridade (até 5). Ajuste a ordem no painel da habilidade.',
    'Redistribuir devolve todos os pontos por ouro (80 × orçamento do nível). A arma não muda o sprite do herói.',
  ],
  build: buildTalents,
};
