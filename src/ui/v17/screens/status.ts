import { computeBuild, type HeroBuild, type StatSource } from '../../../rpg/heroBuild';
import { skillArt } from '../../../rpg/visual/nodeArt';
import { HERO_CLASS_NAMES, HERO_NAMES, HERO_TITLES, ITEM_STAT_LABELS, itemPower, itemStats, RARITIES, type HeroId, type ItemStat, type SlotId } from '../../../rpg/items';
import { LEVEL_CAP, recommendedLevel } from '../../../rpg/balance';
import { actOf, difficultyById, PRESTIGE_FLOOR, prestigeStatBonus } from '../../../rpg/portals';
import { SKILLS, skillAtRank } from '../../../rpg/skills';
import { talentBonuses } from '../../../rpg/talents';
import { xpToNextLevel } from '../../../progression/Experience';
import { heroEquipmentPanel } from '../heroPanel';
import { HERO_ART, heroBuildInput, heroLevel } from '../heroes';
import { fmt, fmt1, h, img, itemSlot, meter, panel, pct, pp } from '../kit';
import type { ScreenContext, ScreenDef, ScreenView } from '../ScreenManager';
import { STAT_ICON, statText } from './inventory';
import './status.css';

/**
 * Status do Herói (art 07). Every number is the live build of the selected
 * hero. The art's "Resistências" and "Bônus Situacionais" panels describe
 * systems the game does not have; their places show where the attributes come
 * from and the weapon + skills, instead of invented values.
 */
type Tab = 'geral' | 'detalhes' | 'equipamento' | 'habilidades' | 'historico';
const TABS: ReadonlyArray<[Tab, string, string]> = [
  ['geral', 'Status Geral', 'icons/stat_def.png'],
  ['detalhes', 'Detalhes', 'icons/stat_troops.png'],
  ['equipamento', 'Bônus do Equipamento', 'icons/stat_shield.png'],
  ['habilidades', 'Habilidades', 'icons/stat_atk.png'],
  ['historico', 'Histórico', 'icons/stat_cdr.png'],
];
const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const SLOT_NAMES: Record<SlotId, string> = {
  helmet: 'Elmo', armor: 'Armadura', gloves: 'Luvas', boots: 'Botas', amulet: 'Amuleto', earring1: 'Brinco (E)', earring2: 'Brinco (D)',
  bracelet1: 'Bracelete (E)', bracelet2: 'Bracelete (D)', ring1: 'Anel (E)', ring2: 'Anel (D)', mainhand: 'Arma principal', offhand: 'Arma secundária',
};

/** Value of a stat in the hero's own unit. */
type StatKey = keyof HeroBuild['stats'] | keyof HeroBuild['extras'];
const valueOf = (b: HeroBuild, k: StatKey): number => (k in b.stats ? b.stats[k as keyof HeroBuild['stats']] : b.extras[k as keyof HeroBuild['extras']]);

/** Change brought by the equipment (items + weapon archetype), measured against the same hero with nothing equipped. */
function impact(b: HeroBuild, bare: HeroBuild, k: StatKey, kind: 'rel' | 'pp'): { text: string; v: number } {
  const a = valueOf(b, k);
  const z = valueOf(bare, k);
  if (kind === 'pp') return { v: a - z, text: `${a - z >= 0 ? '+' : '−'}${fmt1(Math.abs(a - z) * 100)} p.p.` };
  const r = z > 0 ? a / z - 1 : 0;
  return { v: r, text: `${r >= 0 ? '+' : '−'}${fmt1(Math.abs(r) * 100)}%` };
}

/** Origin of a source line. */
function category(s: StatSource, archetype: string | undefined): string {
  if (s.source === 'Base da classe' || s.source.startsWith('Crescimento')) return 'Classe e nível';
  if (s.source === 'Pontos de atributo' || s.source === 'Runas' || s.source === 'Talentos' || s.source === 'Prestígio') return s.source;
  if (s.source === archetype || s.source === 'Arquétipo') return 'Arquétipo';
  return 'Equipamento';
}
const srcText = (s: Pick<StatSource, 'value' | 'unit'>): string =>
  s.unit === 'flat' ? `${s.value >= 0 ? '+' : '−'}${fmt(Math.abs(s.value))}` : s.unit === 'pp' ? `${s.value >= 0 ? '+' : '−'}${fmt1(Math.abs(s.value) * 100)} p.p.` : `${s.value >= 0 ? '+' : '−'}${fmt1(Math.abs(s.value) * 100)}%`;

function fmtTime(sec: number): string {
  const s = Math.floor(sec);
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  return hh ? `${fmt(hh)} h ${mm} min` : `${mm} min ${s % 60} s`;
}

function buildStatus(ctx: ScreenContext): ScreenView {
  const { engine } = ctx;
  let hero: HeroId = engine.state.rpg.activeHero;
  let tab: Tab = 'geral';

  const root = h('div.v17-status', {});
  const mtabs = h('div.v17-mtabs', { role: 'tablist' });

  const left = heroEquipmentPanel({
    ctx,
    mpane: 'hero',
    cls: 'st-left',
    getHero: () => hero,
    setHero: (hid) => {
      hero = hid;
      update(true);
    },
    onItem: (item) => ctx.toast(`${item.name} (${RARITIES[item.rarity].name}, poder ${fmt(itemPower(item))}). Troque no Inventário.`),
    onEmpty: (label) => ctx.toast(`${label}: vazio. Equipe itens no Inventário.`),
  });
  const leftWrap = h('div', { class: 'st-leftwrap', 'data-mpane': 'hero' }, left.root);

  // ---------------------------------------------------------------- tabs
  const tabRow = h('div', { class: 'st-tabs', role: 'tablist', 'aria-label': 'Seções do status', 'data-mpane': 'status' });
  const tabBtns = new Map<Tab, HTMLButtonElement>();
  for (const [id, label, icon] of TABS) {
    const b = h('button', { type: 'button', class: 'st-tab', role: 'tab' }, img(icon, ''), h('span', {}, label));
    b.addEventListener('click', () => {
      tab = id;
      update(true);
    });
    tabBtns.set(id, b);
    tabRow.append(b);
  }

  // ---------------------------------------------------------------- header card
  const head = h('div', { class: 'st-head', 'data-mpane': 'status' });
  const content = h('div', { class: 'st-content', 'data-mpane': 'status' });

  // ---------------------------------------------------------------- bottom
  const prestigeP = panel({ title: 'Nível de Prestígio', cls: 'st-bot st-prestige', attrs: { 'data-mpane': 'more' } });
  const mapP = panel({ title: 'Mapa Atual', cls: 'st-bot st-map', attrs: { 'data-mpane': 'more' } });
  const impactP = panel({ title: 'Impacto do Equipamento', cls: 'st-bot st-impact', attrs: { 'data-mpane': 'more' } });

  for (const [id, label] of [['hero', 'Herói'], ['status', 'Status'], ['more', 'Prestígio e Mapa']] as const) {
    const b = h('button', { type: 'button', class: 'v17-tab', 'data-p': id, role: 'tab' }, label);
    b.addEventListener('click', () => setPane(id));
    mtabs.append(b);
  }
  const setPane = (id: string): void => {
    for (const el of root.querySelectorAll<HTMLElement>('[data-mpane]')) el.classList.toggle('mshow', el.dataset['mpane'] === id);
    for (const b of mtabs.querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset['p'] === id));
  };
  root.append(mtabs, leftWrap, tabRow, head, content, prestigeP.root, mapP.root, impactP.root);

  // ---------------------------------------------------------------- pieces
  const box = (title: string, cls: string, ...rows: Node[]): HTMLElement => {
    const p = panel({ title, cls: `st-box ${cls}` });
    p.body.append(...rows);
    return p.root;
  };
  const row = (icon: string | null, label: string, value: string, extra?: { text: string; cls?: string; title?: string }, title?: string): HTMLElement =>
    h(
      'div',
      { class: 'st-row', title: title ?? '' },
      icon ? img(icon, '') : h('span.st-noicon'),
      h('span.l', {}, label),
      h('b.v', {}, value),
      extra ? h('span', { class: `d ${extra.cls ?? ''}`, title: extra.title ?? '' }, extra.text) : null,
    );
  const eqDelta = (d: { text: string; v: number }) => ({ text: `(${d.text})`, cls: d.v > 0 ? 'up' : d.v < 0 ? 'down' : 'zero', title: 'Diferença trazida pelos equipamentos (itens e arquétipo da arma)' });

  function renderHeader(b: HeroBuild): void {
    const lvl = heroLevel(engine, hero);
    const xp = hero === engine.state.rpg.activeHero ? engine.state.hero.xp : engine.state.rpg.heroes[hero].xp;
    const maxed = lvl >= LEVEL_CAP;
    const need = xpToNextLevel(lvl);
    const s = b.stats;
    const big = (icon: string, label: string, value: string, cls = '', title = '') =>
      h('div', { class: `st-big ${cls}`, title }, img(icon, ''), h('div', {}, h('span', {}, label), h('b', {}, value)));
    head.replaceChildren(
      h('span', { class: 'v17-corner tl', 'aria-hidden': 'true' }),
      h('span', { class: 'v17-corner tr', 'aria-hidden': 'true' }),
      h('span', { class: 'v17-corner bl', 'aria-hidden': 'true' }),
      h('span', { class: 'v17-corner br', 'aria-hidden': 'true' }),
      h('div.st-portrait', {}, img(HERO_ART[hero].portrait, HERO_NAMES[hero])),
      h('div.st-name', {}, h('b', {}, HERO_NAMES[hero].toUpperCase()), h('i', {}, HERO_TITLES[hero])),
      h('div.st-class', {}, img('icons/stat_atk.png', ''), `Classe: ${HERO_CLASS_NAMES[hero]}`),
      h('div.st-level', {}, h('div.st-lvlshield', { 'aria-hidden': 'true' }, img('runes/emblem_combate.png', '')), h('div', {}, h('span', {}, 'Nível'), h('b', {}, String(lvl), h('small', {}, `/${LEVEL_CAP}`)))),
      h(
        'div.st-xp',
        {},
        h('div.st-xphead', {}, h('span', {}, 'EXP'), h('b', {}, maxed ? 'Nível máximo' : `${fmt(xp)} / ${fmt(need)}`)),
        meter(maxed ? 1 : xp / need, '', 'st-xpbar'),
      ),
      h('div', { class: `st-xpmax${maxed ? ' on' : ''}`, title: maxed ? 'Nível máximo atingido' : `Faltam ${fmt(need - xp)} de EXP para o nível ${lvl + 1}` }, maxed ? 'EXP MÁX' : `Nv. ${lvl + 1}`),
      h(
        'div.st-bigs',
        {},
        big('icons/stat_atk.png', 'DPS', fmt(b.expectedDps), 'dps', 'Dano esperado por segundo (ataques + habilidades), contra alvo sem defesa'),
        big('icons/stat_hp.png', 'Vida', fmt(s.maxHp)),
        big(b.offense === 'magicPower' ? 'icons/stat_skill.png' : 'icons/stat_atk.png', b.offense === 'magicPower' ? 'Poder mágico' : 'Ataque', fmt(s[b.offense])),
        big('icons/stat_def.png', 'Defesa', fmt(s.defense)),
      ),
    );
  }

  function originBox(b: HeroBuild): HTMLElement {
    const cats = ['Classe e nível', 'Pontos de atributo', 'Equipamento', 'Arquétipo', 'Runas', 'Talentos', 'Prestígio'];
    const cols = ['maxHp', b.offense, 'defense'] as const;
    const sum = new Map<string, Map<string, { flat: number; pct: number }>>();
    for (const k of cols) {
      for (const s of b.sources[k] ?? []) {
        const c = category(s, b.archetype?.name);
        const m = sum.get(c) ?? new Map();
        const v = m.get(k) ?? { flat: 0, pct: 0 };
        if (s.unit === 'flat') v.flat += s.value;
        else v.pct += s.value;
        m.set(k, v);
        sum.set(c, m);
      }
    }
    const cell = (c: string, k: string): string => {
      const v = sum.get(c)?.get(k);
      if (!v) return '—';
      return v.flat ? `+${fmt(v.flat)}` : `+${fmt1(v.pct * 100)}%`;
    };
    return box(
      'Origem dos Atributos',
      'st-origin',
      h('div.st-ogrid', {},
        h('span.oh', {}, ''), h('span.oh', {}, 'Vida'), h('span.oh', {}, b.offense === 'magicPower' ? 'Poder' : 'Ataque'), h('span.oh', {}, 'Defesa'),
        ...cats.filter((c) => sum.has(c)).flatMap((c) => [h('span.ol', {}, c), ...cols.map((k) => h('span.ov', {}, cell(c, k)))]),
      ),
    );
  }

  function skillsBox(b: HeroBuild): HTMLElement {
    const a = b.archetype;
    const rows: Node[] = [
      h('div.st-archline', { title: a?.effect ?? '' }, img('icons/stat_troops.png', ''), h('b', {}, a ? a.name : 'Sem arma'), h('span', {}, a ? `dano ×${fmt1(a.damageCoef)} · vel. ×${fmt1(a.speedCoef)}` : 'ataque básico ×1,0')),
    ];
    if (!b.skills.length) rows.push(h('div.st-empty', {}, 'Nenhuma habilidade aprendida. Abra os Talentos.'));
    for (const s of b.skills) {
      const { cooldown } = skillAtRank(s.def, s.rank, s.coefBonus);
      rows.push(
        h('div', { class: 'st-skill', title: s.def.description }, img(skillArt(s.def), ''), h('span.l', {}, s.def.name), h('span.r', {}, `R${s.rank}`), h('b.v', {}, `${fmt1(cooldown * (1 - b.extras.cdr))} s`), h('span.m', {}, `${s.def.mana} mana`)),
      );
    }
    return box('Arma e Habilidades', 'st-skills', ...rows);
  }

  function renderGeral(b: HeroBuild, bare: HeroBuild): void {
    const s = b.stats;
    const e = b.extras;
    const off = b.offense;
    content.replaceChildren(
      box(
        'Status Principais',
        'st-main',
        row('icons/stat_hp.png', 'Vida', fmt(s.maxHp), eqDelta(impact(b, bare, 'maxHp', 'rel'))),
        row(off === 'magicPower' ? 'icons/stat_skill.png' : 'icons/stat_atk.png', off === 'magicPower' ? 'Poder mágico' : 'Ataque', fmt(s[off]), eqDelta(impact(b, bare, off, 'rel'))),
        row('icons/stat_def.png', 'Defesa', fmt(s.defense), eqDelta(impact(b, bare, 'defense', 'rel'))),
        row('icons/stat_shield.png', 'Defesa mágica', fmt(s.magicDefense), eqDelta(impact(b, bare, 'magicDefense', 'rel'))),
        row('icons/stat_crit.png', 'Chance de Crítico', pct(s.critChance), eqDelta(impact(b, bare, 'critChance', 'pp'))),
        row('icons/stat_critdmg.png', 'Dano Crítico', pct(s.critMultiplier), eqDelta(impact(b, bare, 'critMultiplier', 'pp'))),
        row('icons/stat_aspd.png', 'Velocidade de Ataque', `${fmt1(s.attackSpeed)} /s`, eqDelta(impact(b, bare, 'attackSpeed', 'rel'))),
        row('icons/stat_lifesteal.png', 'Roubo de Vida', pct(e.lifesteal), eqDelta(impact(b, bare, 'lifesteal', 'pp'))),
      ),
      box(
        'Dano e Habilidades',
        'st-dmg',
        row('icons/stat_skill.png', 'Poder de Habilidade', `+${pct(e.skillPowerPct)}`, undefined, 'Talentos e arquétipo'),
        row('icons/stat_aoe.png', 'Dano de Habilidades', `+${pct(e.skillDamagePct)}`, undefined, 'Arquétipo da arma'),
        row('icons/stat_boss.png', 'Dano contra Chefes', `+${pct(e.bossDamagePct)}`),
        row('icons/stat_troops.png', 'Multiplicador da Arma', `×${fmt1(b.damageCoef)}`, undefined, 'Dano do ataque básico do arquétipo'),
        row('icons/stat_cdr.png', 'Redução de Recarga', pct(e.cdr)),
        row('icons/stat_cost.png', 'Mana Máxima', fmt(s.maxMana)),
        row('icons/stat_regen.png', 'Regeneração de Mana', `${fmt1(e.manaRegen)} /s`),
      ),
      box(
        'Sustentação e Defesa',
        'st-sust',
        row('icons/stat_lifesteal.png', 'Roubo de Vida', pct(e.lifesteal)),
        row('icons/stat_ls_eff.png', 'Esquiva', pct(s.dodgeChance)),
        row('icons/stat_shield.png', 'Barreira (Arquétipo)', `+${pct(e.barrierPct)}`, undefined, 'Escudo extra concedido pelo arquétipo'),
        row('icons/stat_shield_dur.png', 'Redução de Dano de Chefes', pct(e.bossReductionPct), undefined, 'Runas de Chefes (máx. 50%)'),
        row('icons/stat_heal.png', 'Vida Máxima', fmt(s.maxHp)),
        row('icons/stat_def.png', 'Defesa Física', fmt(s.defense)),
        row('icons/stat_shield_regen.png', 'Defesa Mágica', fmt(s.magicDefense)),
      ),
      originBox(b),
      skillsBox(b),
      box(
        'Estatísticas Gerais',
        'st-gen',
        row('icons/stat_ls_eff.png', 'Esquiva', pct(s.dodgeChance)),
        row('icons/stat_aspd.png', 'Velocidade de Movimento', fmt1(s.moveSpeed)),
        row('icons/stat_elite.png', 'Ganho de EXP', `+${pct(e.xpPct)}`),
        row('icons/gold.png', 'Ganho de Ouro', `+${pct(e.goldPct)}`),
        row('icons/stat_pen.png', 'Chance de Baú', `+${pp(e.chestPct)}`),
        row('icons/essence.png', 'Ganho de Essência', `+${pct(e.essencePct)}`),
        row('icons/gold.png', 'Valor de Venda', `+${pct(e.sellPct)}`),
      ),
    );
  }

  function renderDetalhes(b: HeroBuild): void {
    const keys: ReadonlyArray<[StatKey, string, string, (v: number) => string]> = [
      ['maxHp', 'Vida', 'icons/stat_hp.png', fmt],
      [b.offense, b.offense === 'magicPower' ? 'Poder mágico' : 'Ataque', 'icons/stat_atk.png', fmt],
      ['defense', 'Defesa', 'icons/stat_def.png', fmt],
      ['magicDefense', 'Defesa mágica', 'icons/stat_shield.png', fmt],
      ['critChance', 'Chance de Crítico', 'icons/stat_crit.png', (v) => pct(v)],
      ['critMultiplier', 'Dano Crítico', 'icons/stat_critdmg.png', (v) => pct(v)],
      ['attackSpeed', 'Velocidade de Ataque', 'icons/stat_aspd.png', (v) => `${fmt1(v)} /s`],
      ['dodgeChance', 'Esquiva', 'icons/stat_ls_eff.png', (v) => pct(v)],
      ['lifesteal', 'Roubo de Vida', 'icons/stat_lifesteal.png', (v) => pct(v)],
      ['cdr', 'Redução de Recarga', 'icons/stat_cdr.png', (v) => pct(v)],
      ['manaRegen', 'Regeneração de Mana', 'icons/stat_regen.png', (v) => `${fmt1(v)} /s`],
      ['bossDamagePct', 'Dano contra Chefes', 'icons/stat_boss.png', (v) => `+${pct(v)}`],
    ];
    content.replaceChildren(
      h(
        'div.st-details',
        {},
        ...keys.map(([k, label, icon, f]) => {
          const list = b.sources[k] ?? [];
          return h(
            'div.st-dcard',
            {},
            h('div.st-dhead', {}, img(icon, ''), h('span', {}, label), h('b', {}, f(valueOf(b, k)))),
            h('div.st-dlist', {}, ...(list.length ? list.map((s) => h('div.st-dline', {}, h('span', {}, s.source), h('b', {}, srcText(s)))) : [h('div.st-empty', {}, 'Sem bônus')])),
          );
        }),
      ),
      h('div.st-foot', {}, 'Bônus em % se aplicam sobre a soma dos valores fixos. Limites: crítico 75%, esquiva 40%, roubo de vida 20%, recarga 40%.'),
    );
  }

  function renderEquipamento(b: HeroBuild, bare: HeroBuild): void {
    const eq = engine.state.rpg.heroes[hero].equipment;
    const slots = Object.keys(SLOT_NAMES) as SlotId[];
    const items = slots.map((sl) => [sl, eq[sl]] as const);
    content.replaceChildren(
      h(
        'div.st-eqlist',
        {},
        ...items.map(([sl, it]) =>
          h(
            'div', { class: `st-eq${it ? '' : ' empty'}` },
            itemSlot(it ?? null, { size: 54 }),
            h(
              'div.st-eqtext', {},
              h('div.st-eqslot', {}, SLOT_NAMES[sl]),
              it ? h('div', { class: 'st-eqname v17-rtext', 'data-rarity': it.rarity }, it.name) : h('div.st-eqname', {}, 'Vazio'),
              it
                ? h('div.st-eqstats', {}, ...(Object.entries(itemStats(it)) as [ItemStat, number][]).map(([k, v]) => h('span', {}, img(STAT_ICON[k] ?? 'icons/stat_atk.png', ''), `${statText(k, v)} ${ITEM_STAT_LABELS[k]}`)))
                : null,
            ),
            it ? h('div.st-eqpow', {}, h('span', {}, 'Poder'), h('b', {}, fmt(itemPower(it)))) : null,
          ),
        ),
      ),
      h('div.st-foot', {}, `Arquétipo ativo: ${b.archetype ? `${b.archetype.name} — ${b.archetype.effect}` : 'nenhum (sem arma)'} · DPS sem equipamento: ${fmt(bare.expectedDps)} → com equipamento: ${fmt(b.expectedDps)}`),
    );
  }

  function renderHabilidades(b: HeroBuild): void {
    const active = new Map(b.skills.map((s) => [s.def.id, s]));
    const learnedIds = new Set(talentBonuses(hero, engine.state.rpg.heroes[hero].talents).skills.filter((x) => x.rank > 0).map((x) => x.id));
    content.replaceChildren(
      h(
        'div.st-skillcards',
        {},
        ...SKILLS.filter((d) => d.hero === hero).map((d) => {
          const s = active.get(d.id);
          const learned = !!s || learnedIds.has(d.id);
          const at = skillAtRank(d, Math.max(1, s?.rank ?? 1), s?.coefBonus ?? 0);
          return h(
            'div', { class: `st-scard${s ? ' on' : learned ? '' : ' off'}` },
            img(skillArt(d), ''),
            h(
              'div', {},
              h('div.st-sname', {}, d.name, s ? h('span.st-srank', {}, `Rank ${s.rank}`) : h('span', { class: 'st-srank off' }, learned ? 'Fora da barra' : 'Não aprendida')),
              h('div.st-sdesc', {}, d.description),
              h('div.st-smeta', {}, `Recarga ${fmt1(at.cooldown * (1 - b.extras.cdr))} s · ${d.mana} mana · potência ×${fmt1(at.coefMult)}`),
            ),
          );
        }),
      ),
      h('div.st-foot', {}, 'Habilidades são aprendidas nos Talentos do herói. Até 5 ficam ativas na barra; a recarga já inclui a Redução de Recarga.'),
    );
  }

  function renderHistorico(): void {
    const st = engine.state.statistics;
    const rpg = engine.state.rpg;
    const opened = rpg.loot.opened;
    const totalOpened = Object.values(opened).reduce((a, n) => a + n, 0);
    const tile = (icon: string, label: string, value: string) => h('div.st-htile', {}, img(icon, ''), h('span', {}, label), h('b', {}, value));
    content.replaceChildren(
      h(
        'div.st-hist',
        {},
        tile('icons/stat_troops.png', 'Inimigos derrotados', fmt(st.enemiesDefeated)),
        tile('icons/stat_hp.png', 'Derrotas', fmt(st.deaths)),
        tile('icons/gold.png', 'Ouro obtido', fmt(st.totalGoldEarned)),
        tile('icons/stat_elite.png', 'EXP obtida', fmt(st.totalXpEarned)),
        tile('icons/stat_cdr.png', 'Tempo de jogo', fmtTime(st.playTimeSeconds)),
        tile('icons/mk_star.png', 'Recorde de andar', fmt(rpg.record)),
        tile('icons/mk_crown.png', 'Andar mais alto alcançado', fmt(engine.state.dungeon.highestFloor)),
        tile('runes/emblem_prestigio.png', 'Prestígios', fmt(rpg.prestige)),
        tile('rpg/chests/common/closed', 'Baús abertos', fmt(totalOpened)),
      ),
      h('div.st-opened', {}, ...(Object.keys(RARITIES) as (keyof typeof RARITIES)[]).map((r) => h('div', { class: 'st-oc', title: RARITIES[r].name }, img(`rpg/chests/${r}/closed`, ''), h('b', { style: `color:${RARITIES[r].color}` }, fmt(opened[r] ?? 0))))),
      h('div.st-foot', {}, 'Totais da conta desde o início da jornada.'),
    );
  }

  function renderBottom(b: HeroBuild, bare: HeroBuild): void {
    const rpg = engine.state.rpg;
    const p = rpg.prestige;
    const bonus = prestigeStatBonus(p);
    const done = Math.min(PRESTIGE_FLOOR, rpg.record);
    prestigeP.body.replaceChildren(
      h('div.st-pemblem', { 'aria-hidden': 'true' }, h('span', {}, ROMAN[p] ?? String(p))),
      h('div.st-ptitle', {}, p ? `Prestígio ${ROMAN[p] ?? p} (Nv. ${p})` : 'Sem prestígio (Nv. 0)'),
      meter(done / PRESTIGE_FLOOR, '', 'st-pbar'),
      h('div.st-pprog', {}, `Progresso: andar ${fmt(done)} / ${fmt(PRESTIGE_FLOOR)}`),
      h(
        'div.st-pbonus', {},
        h('span', {}, 'Bônus ativo:'),
        h('span', {}, img('icons/stat_atk.png', ''), `+${pct(bonus)} Ataque`),
        h('span', {}, img('icons/stat_def.png', ''), `+${pct(bonus)} Defesa`),
        h('span', {}, img('icons/stat_hp.png', ''), `+${pct(bonus)} Vida`),
      ),
    );
    const floor = engine.state.dungeon.floor;
    const act = actOf(floor);
    const diff = difficultyById(rpg.portal.difficulty);
    const rec = recommendedLevel(floor);
    const goMap = h('button', { type: 'button', class: 'st-mapbtn', 'aria-label': 'Abrir Portais', title: 'Abrir Portais do Infinito' }, img(`scenes/act_${act.index}.webp`, ''), h('span.st-mapzoom', { 'aria-hidden': 'true' }));
    goMap.addEventListener('click', () => ctx.open('portals'));
    mapP.body.replaceChildren(
      goMap,
      h(
        'div.st-mapinfo', {},
        h('b', {}, act.name),
        h('span', {}, `Ato ${act.index} – Andar ${floor}`),
        h('span', {}, img('icons/mk_boss.png', ''), 'Dificuldade: ', h('em', {}, diff.name)),
        h('span', {}, `Nível recomendado: ${rec}`),
      ),
    );
    const tiles: ReadonlyArray<[string, string, StatKey, 'rel' | 'pp']> = [
      ['icons/stat_atk.png', b.offense === 'magicPower' ? 'Poder' : 'Ataque', b.offense, 'rel'],
      ['icons/stat_def.png', 'Defesa', 'defense', 'rel'],
      ['icons/stat_hp.png', 'Vida', 'maxHp', 'rel'],
      ['icons/stat_crit.png', 'Chance de Crítico', 'critChance', 'pp'],
      ['icons/stat_critdmg.png', 'Dano Crítico', 'critMultiplier', 'pp'],
      ['icons/stat_aspd.png', 'Vel. de Ataque', 'attackSpeed', 'rel'],
    ];
    impactP.body.replaceChildren(
      ...tiles.map(([icon, label, k, kind]) => {
        const d = impact(b, bare, k, kind);
        return h('div', { class: `st-itile${d.v > 0 ? ' up' : ''}`, title: 'Comparado ao mesmo herói sem nenhum equipamento' }, img(icon, ''), h('b', {}, d.text), h('span', {}, label));
      }),
    );
  }

  let lastSig = '';
  function update(force = false): void {
    const rpg = engine.state.rpg;
    const sig = JSON.stringify([
      hero, tab, rpg.activeHero, engine.state.hero.level, engine.state.hero.xp, engine.state.hero.attributes, rpg.heroes[hero], rpg.runes, rpg.prestige,
      rpg.portal.difficulty, engine.state.dungeon.floor, tab === 'historico' ? [engine.state.statistics.enemiesDefeated, rpg.loot.opened, rpg.record] : 0,
    ]);
    if (!force && sig === lastSig) return;
    lastSig = sig;
    const b = computeBuild(heroBuildInput(engine, hero));
    const bare = computeBuild({ ...heroBuildInput(engine, hero), equipment: {} });
    ctx.setTitle(hero === rpg.activeHero ? 'Status do Herói' : `Status de ${HERO_NAMES[hero]}`);
    for (const [id, btn] of tabBtns) btn.setAttribute('aria-selected', String(id === tab));
    left.render();
    renderHeader(b);
    content.dataset['tab'] = tab;
    if (tab === 'geral') renderGeral(b, bare);
    else if (tab === 'detalhes') renderDetalhes(b);
    else if (tab === 'equipamento') renderEquipamento(b, bare);
    else if (tab === 'habilidades') renderHabilidades(b);
    else renderHistorico();
    renderBottom(b, bare);
  }

  setPane('status');
  return { root, update: () => update() };
}

export const statusScreen: ScreenDef = {
  id: 'status',
  title: 'Status do Herói',
  help: [
    'Todos os valores são do herói selecionado, calculados com equipamento, runas, talentos, pontos de atributo e prestígio.',
    'Os números entre parênteses e o "Impacto do Equipamento" comparam com o mesmo herói sem nenhum equipamento (itens e arquétipo da arma).',
    '"Detalhes" mostra de onde vem cada atributo. "Bônus do Equipamento" lista os itens equipados.',
    'O DPS é o dano esperado por segundo contra um alvo sem defesa, somando ataques e habilidades (limitadas por recarga e mana).',
    `Nível máximo: ${LEVEL_CAP}. O prestígio abre depois do andar ${PRESTIGE_FLOOR} e dá +2% de Ataque, Defesa e Vida por nível.`,
  ],
  build: buildStatus,
};
