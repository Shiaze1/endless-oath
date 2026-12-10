import { STAT_LABELS, type StatKey, type Stats } from '../characters/Stats';
import type { GameEngine } from '../core/GameEngine';
import { enemiesRequired, getRegionForFloor } from '../dungeon/Dungeon';
import { BOSS_FLOOR_INTERVAL } from '../dungeon/dungeonData';
import { WORLD_REGIONS } from '../dungeon/worldMap';
import { RARITIES } from '../equipment/rarities';
import { allocateAttributes, ATTRIBUTES, formatAttributeBonus, type AttributeKey } from '../progression/Attributes';
import { xpToNextLevel } from '../progression/Experience';
import { iconImg, type IconName } from '../rendering/icons';
import { Bindings, escapeHtml, tip } from './dom';
import { isPlayableHero } from '../rpg/heroBuild';
import { SKILLS } from '../rpg/skills';
import { HERO_CLASS_NAMES, HERO_IDS, HERO_NAMES, HERO_TITLES } from '../rpg/items';
import { HERO_ART, HERO_ROLE } from './v17/heroes';
import { asset } from './v17/kit';

export type MenuId = 'character' | 'equipment' | 'inventory' | 'skills' | 'classes' | 'dungeon' | 'stats' | 'prestige' | 'hall' | 'settings' | 'offline';

export interface MenuView {
  el: HTMLElement;
  update?(): void;
}

export interface MenuDefinition {
  id: MenuId;
  title: string;
  icon: IconName;
  /** Optional SVG icon (V1.6 set in /assets/ui/icones), preferred over `icon`. */
  iconSvg?: string;
  build(engine: GameEngine): MenuView;
}

const LOCK_NOTE: Record<string, string> = {
  phase3: 'Disponível na Fase 3 — Equipamentos.',
  phase4: 'Disponível na Fase 4 — Classes e habilidades.',
  phase5: 'Disponível na Fase 5 — Masmorra e conteúdo.',
  phase6: 'Disponível na Fase 6 — Sistemas avançados.',
};

const STAT_HELP: Record<StatKey, string> = {
  maxHp: 'Dano total que o personagem suporta antes de ser derrotado.',
  maxMana: 'Recurso consumido pelas habilidades ativas (Fase 4).',
  attack: 'Base do dano físico de ataques e habilidades.',
  magicPower: 'Base do dano mágico (Mago).',
  defense: 'Reduz dano físico: dano × 100 / (100 + defesa).',
  magicDefense: 'Reduz dano mágico recebido.',
  attackSpeed: 'Ataques básicos por segundo.',
  critChance: 'Chance de um ataque causar dano crítico (máx. 75%).',
  critMultiplier: 'Multiplicador aplicado ao dano em acertos críticos.',
  dodgeChance: 'Chance de evitar completamente um ataque (máx. 75%).',
  moveSpeed: 'Velocidade de deslocamento, quando aplicável.',
};

const VISIBLE_STATS: readonly StatKey[] = [
  'maxHp', 'maxMana', 'attack', 'magicPower', 'defense', 'magicDefense',
  'attackSpeed', 'critChance', 'critMultiplier', 'dodgeChance',
];

export function formatNumber(n: number): string {
  return Math.floor(n).toLocaleString('pt-BR');
}

export function formatStat(key: StatKey, stats: Stats): string {
  const v = stats[key];
  switch (key) {
    case 'critChance':
    case 'dodgeChance':
      return `${(v * 100).toFixed(1)}%`;
    case 'critMultiplier':
      return `${Math.round(v * 100)}%`;
    case 'attackSpeed':
      return `${v.toFixed(2)}/s`;
    default:
      return formatNumber(Math.round(v));
  }
}

function formatDuration(seconds: number): string {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}min` : `${m}min ${s % 60}s`;
}

function section(className: string, html: string): HTMLElement {
  const el = document.createElement('div');
  el.className = className;
  el.innerHTML = html;
  return el;
}

function bar(kind: string, bind: string, labelBind: string): string {
  return `<div class="px-bar ${kind}"><div class="fill" data-bind="${bind}"></div><span data-bind="${labelBind}"></span></div>`;
}

function statRows(): string {
  return VISIBLE_STATS.map(
    (k) => `<li ${tip(STAT_LABELS[k], STAT_HELP[k])}><span>${STAT_LABELS[k]}</span><b data-bind="stat-${k}"></b></li>`,
  ).join('');
}

/** Called after points are invested (the bootstrap saves the game). */
export const characterHooks: { onAttributesChanged?: () => void } = {};

function allocRows(): string {
  return ATTRIBUTES.map(
    (d) => `<li data-alloc="${d.key}" ${tip(d.label, `${formatAttributeBonus(d.key, 1)} por ponto.`)}>
      <span class="ed-alloc-name">${escapeHtml(d.label)} <small class="ed-muted">${formatAttributeBonus(d.key, 1)}/pt</small></span>
      <span class="ed-muted" data-bind="alloc-total-${d.key}"></span>
      <button type="button" class="opt-btn ed-step" data-step="-1" aria-label="Remover ponto de ${escapeHtml(d.label)}">−</button>
      <b class="ed-alloc-pending" data-bind="alloc-${d.key}">0</b>
      <button type="button" class="opt-btn ed-step" data-step="1" aria-label="Adicionar ponto em ${escapeHtml(d.label)}">+</button>
    </li>`,
  ).join('');
}

function updateStats(b: Bindings, stats: Stats): void {
  for (const k of VISIBLE_STATS) b.text(`stat-${k}`, formatStat(k, stats));
}

// ---------------------------------------------------------------- Personagem
function buildCharacter(engine: GameEngine): MenuView {
  const el = section('menu-character', `
    <div class="hero-card">
      <div class="portrait-slot"></div>
      <div class="hero-info">
        <div class="hero-name"><span data-bind="hero-name"></span> <small>Nível <b data-bind="level"></b></small></div>
        <div class="hero-spec" data-bind="hero-spec"></div>
        <label>Vida</label>${bar('hp', 'hp-fill', 'hp-text')}
        <label>Experiência</label>${bar('xp', 'xp-fill', 'xp-text')}
        <div class="points" ${tip('Pontos de atributo', 'Cada nível concede 3 pontos para distribuir.\nO crescimento automático por nível continua.')}>
          Pontos disponíveis: <b data-bind="points"></b>
        </div>
      </div>
    </div>
    <h3 data-section="distribute" tabindex="-1">Distribuir pontos</h3>
    <p class="note">Escolha onde investir e confirme. A distribuição é definitiva nesta versão (não há redistribuição).</p>
    <ul class="row-list compact ed-alloc">${allocRows()}</ul>
    <div class="opt-row ed-alloc-actions">
      <button type="button" class="opt-btn" data-alloc-confirm disabled>Confirmar</button>
      <button type="button" class="opt-btn" data-alloc-cancel disabled>Cancelar</button>
      <span class="ed-muted" data-bind="alloc-msg" role="status" aria-live="polite"></span>
    </div>
    <h3 data-section="attributes" tabindex="-1">Atributos</h3>
    <ul class="kv two-col">${statRows()}</ul>`);
  const b = new Bindings(el);
  const portrait = el.querySelector<HTMLElement>('.portrait-slot')!;
  let shownHero = '';
  const syncHero = (): void => {
    const id = engine.state.rpg.activeHero;
    if (id === shownHero) return;
    shownHero = id;
    b.text('hero-name', HERO_NAMES[id]);
    b.text('hero-spec', `${HERO_CLASS_NAMES[id]} · ${HERO_ROLE[id]}`);
    portrait.innerHTML = `<img class="hero-portrait-img" src="${asset(HERO_ART[id].portrait)}" alt="" width="96" height="96">`;
  };
  syncHero();

  // Pending distribution: only applied (atomically) on confirmation.
  const pending: Partial<Record<AttributeKey, number>> = {};
  const pendingTotal = (): number => Object.values(pending).reduce((a, n) => a + (n ?? 0), 0);
  const confirmBtn = el.querySelector<HTMLButtonElement>('[data-alloc-confirm]');
  const cancelBtn = el.querySelector<HTMLButtonElement>('[data-alloc-cancel]');
  let message = '';
  const renderAlloc = (): void => {
    const h = engine.state.hero;
    const left = h.attributes.unspent - pendingTotal();
    b.text('points', pendingTotal() ? `${formatNumber(left)} (+${pendingTotal()} pendentes)` : formatNumber(h.attributes.unspent));
    for (const def of ATTRIBUTES) {
      const p = pending[def.key] ?? 0;
      const invested = h.attributes.allocated[def.key] ?? 0;
      b.text(`alloc-${def.key}`, p ? `+${p}` : '0');
      b.text(`alloc-total-${def.key}`, invested ? `${invested} pts (${formatAttributeBonus(def.key, invested)})` : '—');
      const row = el.querySelector<HTMLElement>(`[data-alloc="${def.key}"]`);
      row?.querySelector<HTMLButtonElement>('[data-step="-1"]')?.toggleAttribute('disabled', p <= 0);
      row?.querySelector<HTMLButtonElement>('[data-step="1"]')?.toggleAttribute('disabled', left <= 0);
    }
    const total = pendingTotal();
    if (confirmBtn) {
      confirmBtn.disabled = total === 0;
      confirmBtn.textContent = total ? `Confirmar ${total} ${total === 1 ? 'ponto' : 'pontos'}` : 'Confirmar';
    }
    if (cancelBtn) cancelBtn.disabled = total === 0;
    b.text('alloc-msg', message);
  };
  el.querySelector('.ed-alloc')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-step]');
    const key = btn?.closest<HTMLElement>('[data-alloc]')?.dataset['alloc'] as AttributeKey | undefined;
    if (!btn || !key) return;
    const step = Number(btn.dataset['step']);
    const left = engine.state.hero.attributes.unspent - pendingTotal();
    const next = (pending[key] ?? 0) + step;
    if (next < 0 || (step > 0 && left <= 0)) return;
    pending[key] = next;
    message = '';
    renderAlloc();
  });
  cancelBtn?.addEventListener('click', () => {
    for (const k of Object.keys(pending) as AttributeKey[]) delete pending[k];
    message = 'Distribuição cancelada.';
    renderAlloc();
  });
  confirmBtn?.addEventListener('click', () => {
    const result = allocateAttributes(engine.state, { ...pending });
    if (result.ok) {
      for (const k of Object.keys(pending) as AttributeKey[]) delete pending[k];
      message = `${result.spent} ${result.spent === 1 ? 'ponto investido' : 'pontos investidos'}.`;
      characterHooks.onAttributesChanged?.();
    } else {
      message = result.error;
    }
    renderAlloc();
  });

  return {
    el,
    update() {
      const h = engine.state.hero;
      const c = h.combatant;
      const need = xpToNextLevel(h.level);
      syncHero();
      renderAlloc();
      b.text('level', String(h.level));
      b.width('hp-fill', c.hp / c.stats.maxHp);
      b.text('hp-text', `${formatNumber(c.hp)} / ${formatNumber(c.stats.maxHp)}`);
      b.width('xp-fill', h.xp / need);
      b.text('xp-text', `${formatNumber(h.xp)} / ${formatNumber(need)}`);
      updateStats(b, c.stats);
    },
  };
}

// ------------------------------------------------------------- Equipamentos
const EQUIP_SLOTS: ReadonlyArray<{ id: string; name: string; icon: IconName; area: string }> = [
  { id: 'helmet', name: 'Capacete', icon: 'slot_helmet', area: 'helmet' },
  { id: 'amulet', name: 'Amuleto', icon: 'slot_amulet', area: 'amulet' },
  { id: 'weapon', name: 'Arma', icon: 'slot_weapon', area: 'weapon' },
  { id: 'armor', name: 'Armadura', icon: 'equipment', area: 'armor' },
  { id: 'gloves', name: 'Luvas', icon: 'slot_gloves', area: 'gloves' },
  { id: 'ring', name: 'Anel', icon: 'slot_ring', area: 'ring' },
  { id: 'boots', name: 'Botas', icon: 'slot_boots', area: 'boots' },
];

function buildEquipment(engine: GameEngine): MenuView {
  const slots = EQUIP_SLOTS.map(
    (s) => `<div class="item-slot empty" style="grid-area:${s.area}" ${tip(s.name, `Vazio.\n${LOCK_NOTE['phase3']}`)}>
      ${iconImg(s.icon, 24, 'ghost', '#3d3049')}</div>`,
  ).join('');
  const el = section('menu-equipment', `
    <div class="paper-doll">${slots}<div class="doll-center" style="grid-area:hero"></div></div>
    <p class="note">Equipamentos não mudam o sprite de combate do herói. O inventário completo fica em Inventário do Herói.</p>
    <h3>Bônus de equipamentos</h3>
    <ul class="kv"><li><span>Atributos adicionais</span><b>Nenhum</b></li></ul>`);
  const center = el.querySelector<HTMLElement>('.doll-center')!;
  const sync = (): void => {
    const id = engine.state.rpg.activeHero;
    const art = HERO_ART[id].full ?? HERO_ART[id].portrait;
    if (center.dataset['hero'] === id) return;
    center.dataset['hero'] = id;
    center.innerHTML = `<img class="hero-doll-img" src="${asset(art)}" alt="${escapeHtml(HERO_NAMES[id])}">`;
  };
  sync();
  return { el, update: sync };
}

// --------------------------------------------------------------- Inventário
const INVENTORY_SIZE = 32;

function buildInventory(): MenuView {
  const filters = RARITIES.map(
    (r) => `<span class="rarity-chip" style="--rarity:${r.color}" ${tip(r.name, `Raridade ${r.tier} de 7.\nChance inicial de obtenção: ${(r.dropChance * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%.`, r.color)}>${escapeHtml(r.name)}</span>`,
  ).join('');
  const cells = Array.from({ length: INVENTORY_SIZE }, () => '<div class="item-slot empty"></div>').join('');
  const el = section('menu-inventory', `
    <div class="rarity-row">${filters}</div>
    <div class="inv-grid" ${tip('Inventário vazio', `Itens aparecerão aqui com ícone, raridade, nível, atributos e comparação.\n${LOCK_NOTE['phase3']}`)}>${cells}</div>
    <div class="inv-footer"><span>0 / ${INVENTORY_SIZE}</span><span>${iconImg('coin', 16)} Venda e ordenação na Fase 3</span></div>`);
  return { el };
}

// --------------------------------------------------------------- Habilidades
/** Skills of the hero in the field: the ones in use come from the build (talents + skill slots). */
function buildSkills(engine: GameEngine): MenuView {
  const el = section('menu-skills', '<ul class="row-list"></ul><p class="note">Habilidades se aprendem e se equipam em Talentos.</p>');
  const list = el.querySelector<HTMLElement>('.row-list')!;
  let sig = '';
  const render = (): void => {
    const hero = engine.state.rpg.activeHero;
    const inUse = new Set(engine.build.skills.map((s) => s.def.id));
    const next = `${hero}|${[...inUse].join()}`;
    if (next === sig) return;
    sig = next;
    const rows = SKILLS.filter((s) => s.hero === hero).map((s) => {
      const on = inUse.has(s.id);
      return `<li class="${on ? '' : 'locked'}" ${tip(s.name, on ? 'Em uso nesta luta.' : 'Aprenda o talento e coloque a habilidade num espaço em Talentos.')}>
        <span class="skill-icon">${iconImg('skills', 24, '', on ? undefined : '#3d3049')}</span>
        <span class="skill-name">${escapeHtml(s.name)}</span><span class="tag${on ? ' ok' : ''}">${on ? 'Em uso' : 'Talentos'}</span></li>`;
    });
    list.innerHTML = `<li ${tip('Ataque Básico', 'Ataque automático com multiplicador 100%.\nUsado sempre que o intervalo de ataque permite.')}>
        <span class="skill-icon">${iconImg('slot_weapon', 24)}</span>
        <span class="skill-name">Ataque Básico</span><span class="tag ok">Ativa</span></li>${rows.join('')}`;
  };
  render();
  return { el, update: render };
}

// ------------------------------------------------------------------- Heróis
/** V1.8: choose the hero in the field. Dárion and Nyra are playable; Selene waits for her combat sheet. */
function buildClasses(engine: GameEngine): MenuView {
  const el = section('menu-classes', `<p class="ed-muted class-note">Cada herói guarda o próprio nível, pontos de atributo, equipamento e talentos. Andar, recorde, ouro, baús, runas e prestígio são da conta. Trocar recomeça a luta do andar atual.</p><div class="class-grid"></div>`);
  const grid = el.querySelector<HTMLElement>('.class-grid')!;
  let sig = '';
  const render = (): void => {
    const { rpg, hero } = engine.state;
    const next = `${rpg.activeHero}|${hero.level}|${HERO_IDS.map((h) => `${rpg.heroes[h].unlocked}${rpg.heroes[h].level}`).join()}`;
    if (next === sig) return;
    sig = next;
    grid.replaceChildren();
    for (const id of HERO_IDS) {
      const active = id === rpg.activeHero;
      const playable = isPlayableHero(id) && rpg.heroes[id].unlocked;
      const level = active ? hero.level : rpg.heroes[id].joined ? rpg.heroes[id].level : null;
      const card = section(`class-card${active ? ' active' : ''}${playable ? '' : ' locked'}`, `
        <div class="portrait-slot"><img src="${asset(HERO_ART[id].portrait)}" alt="" width="72" height="72"></div>
        <div class="class-name">${escapeHtml(HERO_NAMES[id])}</div>
        <div class="class-spec">${escapeHtml(HERO_CLASS_NAMES[id])} · ${escapeHtml(HERO_TITLES[id])}</div>
        <div class="class-spec ed-muted">${level === null ? (playable ? 'Entra no nível do herói em campo' : '') : `Nível ${level}`}</div>`);
      if (active) card.insertAdjacentHTML('beforeend', '<span class="tag ok">Em campo</span>');
      else if (playable) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'opt-btn class-play';
        b.textContent = `Jogar com ${HERO_NAMES[id]}`;
        b.addEventListener('click', () => {
          const r = engine.switchHero(id);
          if (!r.ok) b.title = r.reason;
          render();
        });
        card.append(b);
      } else {
        card.insertAdjacentHTML('beforeend', '<span class="tag">Bloqueada</span>');
        card.setAttribute('data-tip-title', HERO_NAMES[id]);
        card.setAttribute('data-tip', 'Selene: prancha de combate em revisão visual (prévia com ?hero=selene). Entra quando for aprovada.');
        card.tabIndex = 0;
      }
      grid.append(card);
    }
  };
  render();
  return { el, update: render };
}

// ------------------------------------------------------------------ Masmorra
function buildDungeon(engine: GameEngine): MenuView {
  const regions = [
    ...WORLD_REGIONS.map((r) => {
      const range = r.maxFloor === null ? `${r.minFloor}+` : `${r.minFloor}–${r.maxFloor}`;
      return r.status === 'available'
        ? `<li ${tip(r.name, `Mapa ${r.index}: andares ${range}.\nArte e ambiente completos.`)}>${iconImg('dungeon', 16)}<span>${escapeHtml(r.name)}</span><span class="tag ok">Andares ${range}</span></li>`
        : `<li class="locked" ${tip(r.name, `Mapa ${r.index}: andares ${range}.\nArte e mapa em produção. Até lá, o progresso continua no cenário atual.`)}>${iconImg('lock', 16)}<span>${escapeHtml(r.name)}</span><span class="tag">Em produção</span></li>`;
    }),
  ].join('');
  const el = section('menu-dungeon', `
    <ul class="kv">
      <li><span>Andar atual</span><b data-bind="floor"></b></li>
      <li><span>Recorde</span><b data-bind="record"></b></li>
      <li><span>Região</span><b data-bind="region"></b></li>
      <li><span>Progresso do andar</span><b data-bind="progress"></b></li>
      <li ${tip('Próximo marco', `Chefes a cada ${BOSS_FLOOR_INTERVAL} andares (proposta inicial).\n${LOCK_NOTE['phase5']}`)}><span>Próximo chefe</span><b data-bind="boss"></b></li>
    </ul>
    <h3>Regiões</h3><ul class="row-list compact">${regions}</ul>
    <p class="note">A qualidade do ambiente fica em Configurações.</p>`);
  const b = new Bindings(el);
  return {
    el,
    update() {
      const d = engine.state.dungeon;
      b.text('floor', String(d.floor));
      b.text('record', String(d.highestFloor));
      b.text('region', getRegionForFloor(d.floor).name);
      b.text('progress', `${d.killsOnFloor} / ${enemiesRequired(d.floor)} inimigos`);
      b.text('boss', `Andar ${Math.ceil(d.floor / BOSS_FLOOR_INTERVAL) * BOSS_FLOOR_INTERVAL}`);
    },
  };
}

// -------------------------------------------------------------- Estatísticas
function buildStats(engine: GameEngine): MenuView {
  const rows: ReadonlyArray<[string, string]> = [
    ['Inimigos derrotados', 'kills'],
    ['Mortes', 'deaths'],
    ['Ouro total obtido', 'gold'],
    ['Experiência total', 'xp'],
    ['Maior andar', 'record'],
    ['Tempo de jogo', 'time'],
  ];
  const el = section('menu-stats', `<ul class="kv">${rows.map(([l, k]) => `<li><span>${l}</span><b data-bind="${k}"></b></li>`).join('')}</ul>`);
  const b = new Bindings(el);
  return {
    el,
    update() {
      const s = engine.state.statistics;
      b.text('kills', formatNumber(s.enemiesDefeated));
      b.text('deaths', formatNumber(s.deaths));
      b.text('gold', formatNumber(s.totalGoldEarned));
      b.text('xp', formatNumber(s.totalXpEarned));
      b.text('record', String(engine.state.dungeon.highestFloor));
      b.text('time', formatDuration(s.playTimeSeconds));
    },
  };
}

// ------------------------------------------------------------------ Prestígio
function buildPrestige(): MenuView {
  const el = section('menu-prestige', `
    <div class="locked-hero">${iconImg('prestige', 48, '', '#3d3049')}${iconImg('lock', 24, 'lock-badge')}</div>
    <p>Reinicie parte da progressão em troca de uma moeda especial e melhorias permanentes.</p>
    <ul class="kv">
      <li><span>Condições</span><b>A definir</b></li>
      <li><span>Moeda especial</span><b>—</b></li>
      <li><span>Melhorias permanentes</span><b>—</b></li>
    </ul>
    <p class="note">${LOCK_NOTE['phase6']} As regras de reset serão documentadas antes da implementação.</p>`);
  return { el };
}

export const MENUS: readonly MenuDefinition[] = [
  { id: 'character', title: 'Personagem', icon: 'character', iconSvg: 'personagem', build: buildCharacter },
  { id: 'equipment', title: 'Equipamentos', icon: 'equipment', iconSvg: 'equipamento', build: buildEquipment },
  { id: 'inventory', title: 'Inventário', icon: 'inventory', iconSvg: 'inventario', build: buildInventory },
  { id: 'skills', title: 'Habilidades', icon: 'skills', iconSvg: 'habilidades', build: buildSkills },
  { id: 'classes', title: 'Heróis', icon: 'classes', build: buildClasses },
  { id: 'dungeon', title: 'Masmorra', icon: 'dungeon', iconSvg: 'masmorra', build: buildDungeon },
  { id: 'stats', title: 'Estatísticas', icon: 'stats', build: buildStats },
  { id: 'prestige', title: 'Prestígio', icon: 'prestige', build: buildPrestige },
];
