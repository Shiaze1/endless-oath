import { recommendedLevel } from '../../../rpg/balance';
import { RARITIES, rarityAt } from '../../../rpg/items';
import { bossBonusTier, chestChance, chestRarityTable, chestTierForFloor } from '../../../rpg/loot';
import {
  actPage,
  acts,
  canTravel,
  DIFFICULTIES,
  difficultyById,
  difficultyUnlocked,
  PAGE_SIZE,
  pageOf,
  PRESTIGE_FLOOR,
  prestigeAvailable,
  prestigeStatBonus,
  type Act,
  type PortalFloor,
} from '../../../rpg/portals';
import { planFloor } from '../../../dungeon/horde';
import { button, CHECK_SVG, CYCLE_SVG, h, img, LOCK_SVG, meter, pct, sectionHead } from '../kit';
import type { ScreenContext, ScreenDef, ScreenView } from '../ScreenManager';
import './portals.css';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
/** Where the art paints the ten floor medallions on portal_map_act1 (1290×512); DOM markers cover them. */
const MARKERS: ReadonlyArray<[number, number]> = [
  [105, 285], [206, 328], [317, 303], [383, 233], [506, 232], [590, 153], [743, 152], [856, 205], [590, 313], [780, 330],
];

function buildPortals(ctx: ScreenContext): ScreenView {
  const { engine, rpg } = ctx;
  const frontier = () => engine.state.dungeon.highestFloor;
  const current = () => engine.state.dungeon.floor;
  let actIdx = acts(frontier()).findIndex((a) => current() >= a.minFloor && (a.maxFloor === null || current() <= a.maxFloor));
  if (actIdx < 0) actIdx = 0;
  let page = pageOf(acts(frontier())[actIdx]!, current());
  let selected = current();

  const root = h('div.v17-portals', {});
  const mtabs = h('div.v17-mtabs', { role: 'tablist' });

  // ---------------------------------------------------------------- top strip
  const intro = h(
    'div', { class: 'pt-intro', 'data-mpane': 'map' },
    img('scenes/portal_arch.webp', '', 'pt-arch'),
    h('div', {}, h('h3', {}, 'O Infinito se Abre'), h('p', {}, 'Percorra os atos, volte a andares já conquistados e prepare-se para os portais mais profundos.')),
  );
  const diffRow = h('div.pt-diffs', { role: 'radiogroup', 'aria-label': 'Dificuldade' });
  const diffBox = h('div', { class: 'pt-diffbox', 'data-mpane': 'map' }, h('div.pt-diffhead', {}, 'Dificuldade (Prestígio)'), diffRow);
  const prestigeNum = h('span', {});
  const prestigeInfo = h('div.pt-pinfo', {});
  const prestigeBtn = button('Modo Prestígio', 'red', { title: '' });
  const prestigeBox = h('div', { class: 'pt-prestige', 'data-mpane': 'map' }, h('div.pt-pemblem', {}, prestigeNum), prestigeInfo, prestigeBtn);

  // ---------------------------------------------------------------- act tabs
  const actRow = h('div.pt-acts', { role: 'tablist', 'aria-label': 'Atos' });
  const actPrev = h('button', { type: 'button', class: 'pt-arrow l', 'aria-label': 'Ato anterior' });
  const actNext = h('button', { type: 'button', class: 'pt-arrow r', 'aria-label': 'Próximo ato' });
  const actBar = h('div', { class: 'pt-actbar', 'data-mpane': 'map' }, actPrev, actRow, actNext);

  // ---------------------------------------------------------------- map
  const mapImg = img('scenes/portal_map_act1.webp', '', 'pt-mapimg');
  const scroll = h('div.pt-scroll', {});
  const progress = h('div.pt-progress', {});
  const portalLabel = h('button', { type: 'button', class: 'pt-portal-label' });
  const markers = h('div.pt-markers', {});
  const planned = h('div.pt-planned', { hidden: true });
  const pager = h('div.pt-pager', { role: 'group', 'aria-label': 'Páginas de 10 andares' });
  const map = h('div', { class: 'pt-map', 'data-mpane': 'map' }, mapImg, planned, scroll, progress, portalLabel, markers, pager);
  const legendItem = (icon: string, t: string, s: string) => h('div.pt-li', {}, img(icon, ''), h('div', {}, h('b', {}, t), h('span', {}, s)));
  const legend = h(
    'div', { class: 'pt-legend', 'data-mpane': 'map' },
    h('div.pt-ltitle', {}, 'Legenda dos Andares'),
    h(
      'div.pt-litems', {},
      legendItem('icons/mk_done.png', 'Concluído', '(pode voltar)'),
      legendItem('icons/mk_star.png', 'Fronteira', '(andar atual da campanha)'),
      legendItem('icons/mk_crown.png', 'Você está aqui', '(andar em combate)'),
      legendItem('icons/mk_boss.png', 'Chefe', '(a cada 10 andares)'),
      legendItem('icons/mk_portal.png', 'Próximo Ato', '(portal da região)'),
      legendItem('icons/mk_lock.png', 'Futuro', '(bloqueado)'),
    ),
  );

  // ---------------------------------------------------------------- right: floor
  const side = h('aside', { class: 'pt-side v17-panel', 'data-mpane': 'floor', 'aria-label': 'Andar selecionado' });
  const sideBody = h('div.pt-sidebody', {});
  const modeAdvance = button('Avançar', 'dark', { size: 'sm', title: 'Ao concluir um andar, segue para o próximo' });
  const modeRepeat = button('Repetir', 'dark', { size: 'sm', icon: CYCLE_SVG, title: 'Ao concluir um andar, joga o mesmo de novo' });
  const travelBtn = h('button', { type: 'button', class: 'pt-big green' }, img('scenes/portal_arch.webp', ''), h('span', {}, 'Viajar'));
  const frontierBtn = h('button', { type: 'button', class: 'pt-big blue' }, h('span', { html: CYCLE_SVG, class: 'pt-ico', 'aria-hidden': 'true' }), h('span', {}, 'Fronteira'));
  const chestsBtn = h('button', { type: 'button', class: 'pt-big brown' }, img('rpg/chests/rare/closed', ''), h('span', {}, 'Ver baús'));
  side.append(
    h('span', { class: 'v17-corner tl', 'aria-hidden': 'true' }),
    h('span', { class: 'v17-corner tr', 'aria-hidden': 'true' }),
    h('span', { class: 'v17-corner bl', 'aria-hidden': 'true' }),
    h('span', { class: 'v17-corner br', 'aria-hidden': 'true' }),
    sideBody,
    h('div.pt-modes', {}, h('span', {}, 'Ao concluir:'), modeAdvance, modeRepeat),
    h('div.pt-bigs', {}, travelBtn, frontierBtn, chestsBtn),
  );

  for (const [id, label] of [['map', 'Mapa'], ['floor', 'Andar']] as const) {
    const b = h('button', { type: 'button', class: 'v17-tab', 'data-p': id, role: 'tab' }, label);
    b.addEventListener('click', () => setPane(id));
    mtabs.append(b);
  }
  const setPane = (id: string): void => {
    for (const el of root.querySelectorAll<HTMLElement>('[data-mpane]')) el.classList.toggle('mshow', el.dataset['mpane'] === id);
    for (const b of mtabs.querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset['p'] === id));
  };
  root.append(mtabs, intro, diffBox, prestigeBox, actBar, map, legend, side);

  // ---------------------------------------------------------------- actions
  const run = (r: { ok: boolean; reason?: string }, okText?: string): void => {
    if (!r.ok) ctx.toast(r.reason ?? 'Indisponível.', true);
    else if (okText) ctx.toast(okText);
    update(true);
  };
  actPrev.addEventListener('click', () => selectAct(actIdx - 1));
  actNext.addEventListener('click', () => selectAct(actIdx + 1));
  modeAdvance.addEventListener('click', () => run(rpg.setMode('advance'), 'Modo: avançar ao concluir.'));
  modeRepeat.addEventListener('click', () => run(rpg.setMode('repeat'), 'Modo: repetir o andar.'));
  travelBtn.addEventListener('click', () => run(rpg.travel(selected), `Viajando para o andar ${selected}.`));
  frontierBtn.addEventListener('click', () => {
    const r = rpg.returnToFrontier();
    if (r.ok) {
      selected = frontier();
      const list = acts(frontier());
      actIdx = Math.max(0, list.findIndex((a) => selected >= a.minFloor && (a.maxFloor === null || selected <= a.maxFloor)));
      page = pageOf(list[actIdx]!, selected);
    }
    run(r, `De volta à fronteira: andar ${frontier()}.`);
  });
  chestsBtn.addEventListener('click', () => ctx.open('loot'));
  prestigeBtn.addEventListener('click', () => {
    const p = prestigeAvailable(engine.state.rpg.record);
    ctx.toast(p.ok ? 'O prestígio estará disponível quando a campanha até o andar 600 estiver pronta.' : p.reason, !p.ok);
  });

  function selectAct(i: number): void {
    const list = acts(frontier());
    if (i < 0 || i >= list.length) return;
    actIdx = i;
    const a = list[i]!;
    page = selected >= a.minFloor && (a.maxFloor === null || selected <= a.maxFloor) ? pageOf(a, selected) : 0;
    update(true);
  }

  // ---------------------------------------------------------------- render
  function renderTop(): void {
    const prestige = engine.state.rpg.prestige;
    const curDiff = engine.state.rpg.portal.difficulty;
    diffRow.replaceChildren(
      ...DIFFICULTIES.map((d) => {
        const open = difficultyUnlocked(d, prestige);
        const b = h(
          'button',
          {
            type: 'button',
            role: 'radio',
            class: `pt-diff d${d.level}`,
            'aria-checked': String(d.id === curDiff),
            'aria-disabled': open ? undefined : 'true',
            title: open ? `${d.name}: vida ×${d.hp}, ataque ×${d.attack}, recompensas ×${d.reward}` : `${d.name} exige ${d.level} prestígio(s). Inimigos: vida ×${d.hp}, ataque ×${d.attack}; recompensas ×${d.reward}, baús +${pct(d.chestBonus)}.`,
          },
          h('b', {}, d.name),
          h('span', {}, open ? `(${d.id})` : `(${d.id}+)`),
        );
        if (!open) b.append(h('i', { class: 'pt-dlock', html: LOCK_SVG, 'aria-hidden': 'true' }));
        b.addEventListener('click', () => ctx.toast(open ? `Dificuldade ${d.name} ativa.` : `${d.name} abre com ${d.level} prestígio(s), depois do andar ${PRESTIGE_FLOOR}.`, !open));
        return b;
      }),
    );
    prestigeNum.textContent = String(prestige);
    const bonus = prestigeStatBonus(prestige);
    const d = difficultyById(curDiff);
    prestigeInfo.replaceChildren(
      h('div.pt-ptitle', {}, `Prestígio Atual: P${prestige}`),
      h('div.pt-psub', {}, 'Bônus do Prestígio:'),
      h('div', {}, `◆ +${pct(bonus)} de Ataque, Vida e Defesa`),
      h('div', {}, `◆ Recompensas ×${d.reward} · Baús +${pct(d.chestBonus)}`),
      h('div', {}, `◆ Primeiro prestígio: andar ${PRESTIGE_FLOOR}`),
    );
    const pa = prestigeAvailable(engine.state.rpg.record);
    prestigeBtn.setAttribute('aria-disabled', pa.ok ? 'false' : 'true');
    prestigeBtn.classList.toggle('off', !pa.ok);
    prestigeBtn.title = pa.ok ? 'Prestígio' : pa.reason;
  }

  function renderActs(list: Act[]): void {
    actRow.replaceChildren(
      ...list.map((a, i) => {
        const reached = frontier() >= a.minFloor;
        const b = h(
          'button',
          { type: 'button', role: 'tab', class: `pt-act${reached ? '' : ' far'}${a.status === 'planned' ? ' planned' : ''}`, 'aria-selected': String(i === actIdx), title: `${a.name}: andares ${a.minFloor}–${a.maxFloor ?? '∞'}${a.status === 'planned' ? ' (mapa em produção)' : ''}` },
          img(`scenes/act_${a.index}.webp`, ''),
          h('span', {}, h('b', {}, `Ato ${ROMAN[i]}`), a.name),
        );
        if (!reached) b.append(h('i', { class: 'pt-alock', html: LOCK_SVG, 'aria-hidden': 'true' }));
        b.addEventListener('click', () => selectAct(i));
        return b;
      }),
    );
    actPrev.disabled = actIdx <= 0;
    actNext.disabled = actIdx >= list.length - 1;
  }

  function markerIcon(f: PortalFloor): string {
    if (f.current) return 'icons/mk_crown.png';
    if (f.status === 'locked') return 'icons/mk_lock.png';
    if (f.boss) return 'icons/mk_boss.png';
    return f.status === 'completed' ? 'icons/mk_done.png' : 'icons/mk_star.png';
  }

  function renderMap(a: Act): void {
    map.classList.toggle('is-planned', a.status === 'planned');
    planned.hidden = a.status !== 'planned';
    if (a.status === 'planned') planned.replaceChildren(h('b', {}, 'Mapa em produção'), h('span', {}, `Os andares ${a.minFloor}–${a.maxFloor ?? '…'} já podem ser jogados com o cenário da Floresta Amazônica enquanto a arte de ${a.name} não fica pronta.`));
    scroll.replaceChildren(h('b', {}, `Ato ${ROMAN[a.index - 1]}`), h('span', {}, a.name));
    const total = (a.maxFloor ?? a.lastFloor) - a.minFloor + 1;
    const done = Math.max(0, Math.min(total, frontier() - a.minFloor));
    progress.replaceChildren(h('div', {}, `Progresso do Ato ${ROMAN[a.index - 1]}`), meter(done / total, `${done} / ${a.maxFloor ? total : '∞'}`, 'green'), img('rpg/chests/rare/closed', '', 'pt-pchest'));
    const next = acts(frontier())[a.index];
    portalLabel.replaceChildren(h('b', {}, next ? 'Portal do Próximo Ato' : 'Portal do Infinito'), h('span', {}, next ? `${next.name} · andar ${next.minFloor}` : 'Abre com o prestígio'));
    portalLabel.onclick = next ? () => selectAct(a.index) : () => ctx.toast('O Portal do Infinito abre com o prestígio.');
    const floors = actPage(a, page, frontier(), current());
    markers.replaceChildren(
      ...floors.map((f, i) => {
        const [x, y] = MARKERS[i]!;
        const m = h(
          'button',
          {
            type: 'button',
            class: `pt-mk s-${f.status}${f.boss ? ' boss' : ''}${f.current ? ' cur' : ''}${f.floor === selected ? ' sel' : ''}`,
            style: `left:${x}px;top:${y}px`,
            'aria-label': `Andar ${f.floor}${f.boss ? ', chefe' : ''} — ${f.status === 'completed' ? 'concluído' : f.status === 'frontier' ? 'fronteira' : 'bloqueado'}${f.current ? ', você está aqui' : ''}`,
            'aria-pressed': String(f.floor === selected),
          },
          h('span.pt-medal', {}, img(markerIcon(f), '')),
          h('span.pt-flabel', {}, `[${a.index}-${f.floor}]`),
        );
        m.addEventListener('click', () => {
          selected = f.floor;
          update(true);
          if (ctx.mobile()) setPane('floor');
        });
        m.addEventListener('dblclick', () => {
          if (f.status !== 'locked') run(rpg.travel(f.floor), `Viajando para o andar ${f.floor}.`);
        });
        return m;
      }),
    );
    // hide the painted medallions the page does not use (short last page)
    for (let i = floors.length; i < MARKERS.length; i++) {
      const [x, y] = MARKERS[i]!;
      markers.append(h('span', { class: 'pt-mk ghost', style: `left:${x}px;top:${y}px`, 'aria-hidden': 'true' }, h('span.pt-medal', {}), h('span.pt-flabel', {}, '—')));
    }
    pager.replaceChildren(
      ...Array.from({ length: a.pages }, (_, p) => {
        const s = a.minFloor + p * PAGE_SIZE;
        const e = Math.min(a.lastFloor, s + PAGE_SIZE - 1);
        const b = h('button', { type: 'button', class: `pt-page${p === page ? ' on' : ''}${s > frontier() ? ' far' : ''}`, 'aria-pressed': String(p === page), title: `Andares ${s}–${e}` }, `${s}–${e}`);
        b.addEventListener('click', () => {
          page = p;
          update(true);
        });
        return b;
      }),
    );
  }

  function renderSide(a: Act): void {
    const f = selected;
    const fr = frontier();
    const status = f < fr ? 'Concluído' : f === fr ? 'Fronteira' : 'Bloqueado';
    const rec = recommendedLevel(f);
    const lvl = engine.state.hero.level;
    const tier = chestTierForFloor(f);
    const table = chestRarityTable(f);
    const loot = engine.state.rpg.loot;
    const diff = difficultyById(engine.state.rpg.portal.difficulty);
    const chance = chestChance(loot.chestMisses, engine.build.extras.chestPct + diff.chestBonus);
    const boss = f % 10 === 0;
    const bonusKey = `${diff.id}:${f}`;
    const bonusTaken = loot.bossBonus.includes(bonusKey);
    const can = canTravel(f, fr);
    const rewardTile = (icon: string, text: string, title: string) => h('div', { class: 'pt-rw', title }, img(icon, ''), h('b', {}, text));
    sideBody.replaceChildren(
      h('div.pt-shead', {}, `Ato ${ROMAN[a.index - 1]} – ${a.name}`),
      h('div.pt-sfloor', {}, h('b', {}, `[${a.index}-${f}]`), boss ? ' Andar do Chefe' : ` Andar ${f}`),
      h('div', { class: `pt-preview${a.status === 'planned' ? ' planned' : ''}` }, img('scenes/floor_preview_act1.webp', '')),
      h('div.pt-row', {}, h('span', { class: `pt-sico ${f < fr ? 'ok' : ''}`, html: f <= fr ? CHECK_SVG : LOCK_SVG, 'aria-hidden': 'true' }), h('span', {}, 'Status do Andar:'), h('b', { class: `pt-status s-${status}` }, status)),
      h('div.pt-row', {}, img('icons/stat_atk.png', ''), h('span', {}, 'Nível Recomendado:'), h('b', {}, String(rec))),
      h('div.pt-row', {}, img('icons/stat_hp.png', ''), h('span', {}, 'Seu Nível:'), h('b', { class: lvl >= rec ? 'up' : 'down' }, `${lvl} (${lvl >= rec ? '▲' : '▼'} ${Math.abs(lvl - rec)})`)),
      h('div.pt-row', {}, img(`rpg/chests/${rarityAt(tier)}/closed`, ''), h('span', {}, 'Baú máximo:'), h('b', { style: `color:${RARITIES[rarityAt(tier)].color}` }, RARITIES[rarityAt(tier)].name)),
      sectionHead('Recompensas do Andar', true),
      h(
        'div.pt-rewards', {},
        rewardTile('rpg/chests/common/closed', pct(chance, 0), 'Chance de baú ao concluir este andar agora (sobe 5 p.p. a cada andar sem baú)'),
        ...table.map((p, i) => (p > 0 && i > 0 ? rewardTile(`rpg/chests/${rarityAt(i)}/closed`, pct(p, p < 0.1 ? 1 : 0), `Se sair baú: ${pct(p, 1)} de ser ${RARITIES[rarityAt(i)].name}`) : null)).filter((x) => x !== null).slice(0, 4),
      ),
      sectionHead('Detalhes', true),
      h('div.pt-obj', {}, h('span', { class: 'pt-sico ok', html: CHECK_SVG }), `${planFloor(f).total} inimigos em ${planFloor(f).waves.length} ondas · ${Math.round(planFloor(f).limit)} s${boss ? ' — a última onda é o chefe (vida ×4)' : ''}`),
      boss
        ? h('div.pt-obj', {}, h('span', { class: `pt-sico ${bonusTaken ? 'ok' : ''}`, html: bonusTaken ? CHECK_SVG : LOCK_SVG }), `Baú bônus da 1ª vitória (${RARITIES[rarityAt(bossBonusTier(f))].name}, ${diff.name}): ${bonusTaken ? 'já recebido' : 'disponível'}`)
        : h('div.pt-obj', {}, h('span', { class: 'pt-sico', html: LOCK_SVG }), `Próximo chefe: andar ${Math.ceil(f / 10) * 10}`),
      h('div.pt-obj', {}, h('span', { class: 'pt-sico ok', html: CHECK_SVG }), f < fr ? 'Pode voltar quando quiser (recorde não muda).' : f === fr ? 'Andar da campanha: conclua para avançar.' : `Alcance o andar ${f} para liberar.`),
    );
    travelBtn.disabled = !can.ok || f === current();
    travelBtn.title = !can.ok ? can.reason : f === current() ? 'Você já está neste andar.' : `Viajar para o andar ${f}`;
    frontierBtn.disabled = current() === fr;
    frontierBtn.title = current() === fr ? 'Você já está na fronteira.' : `Voltar ao andar ${fr}`;
    const mode = engine.state.rpg.portal.mode;
    modeAdvance.setAttribute('aria-pressed', String(mode === 'advance'));
    modeRepeat.setAttribute('aria-pressed', String(mode === 'repeat'));
    chestsBtn.querySelector('span')!.textContent = `Ver baús (${loot.chests.length})`;
  }

  let lastSig = '';
  function update(force = false): void {
    const sig = JSON.stringify([actIdx, page, selected, frontier(), current(), engine.state.rpg.portal, engine.state.rpg.prestige, engine.state.hero.level, engine.state.rpg.loot.chests.length, engine.state.rpg.loot.chestMisses, engine.state.rpg.loot.bossBonus.length]);
    if (!force && sig === lastSig) return;
    lastSig = sig;
    const list = acts(frontier());
    const a = list[actIdx]!;
    page = Math.min(page, a.pages - 1);
    renderTop();
    renderActs(list);
    renderMap(a);
    renderSide(a);
  }

  setPane('map');
  return { root, update: () => update() };
}

export const portalsScreen: ScreenDef = {
  id: 'portals',
  title: 'Portais do Infinito',
  help: [
    'Os portais seguem os 7 atos (biomas) da campanha. Cada página do mapa mostra 10 andares.',
    'Você pode viajar para qualquer andar já alcançado. Andares anteriores não mudam o recorde nem dão pontos de runa de novo.',
    '"Ao concluir": Avançar segue para o próximo andar; Repetir joga o mesmo andar de novo (bom para coletar baús).',
    '"Fronteira" volta ao andar mais alto alcançado.',
    `As dificuldades (Tormento, Pesadelo, Abissal, Infernal, Eterno) abrem com o prestígio, depois do andar ${PRESTIGE_FLOOR}.`,
    'Só a Floresta Amazônica tem mapa pronto; os outros atos mostram o aviso de produção, mas seus andares já existem.',
  ],
  build: buildPortals,
};
