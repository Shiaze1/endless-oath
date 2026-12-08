import type { Appearance } from '../characters/Appearance';
import { heroAppearance } from '../characters/heroAppearance';
import { STAT_LABELS, type StatKey, type Stats } from '../characters/Stats';
import { CLASS_PREVIEWS, getClass } from '../classes/classData';
import type { GameEngine } from '../core/GameEngine';
import { enemiesRequired, getRegionForFloor } from '../dungeon/Dungeon';
import { BOSS_FLOOR_INTERVAL, FUTURE_REGION_NAMES, REGIONS } from '../dungeon/dungeonData';
import { RARITIES } from '../equipment/rarities';
import { xpToNextLevel } from '../progression/Experience';
import { iconImg, type IconName } from '../rendering/icons';
import { context2d, createCanvas } from '../rendering/pixelGrid';
import { CHARACTER_FRAME, getCharacterSilhouette, getCharacterSprite } from '../rendering/sprites';
import { Bindings, escapeHtml, tip } from './dom';

export type MenuId = 'character' | 'equipment' | 'inventory' | 'skills' | 'classes' | 'dungeon' | 'stats' | 'prestige';

/** Optional settings exposed to the menus by the bootstrap (keeps UI decoupled from rendering). */
export interface AmbientSettingHook {
  levels: ReadonlyArray<{ id: string; label: string }>;
  get(): string;
  set(id: string): void;
}
export const uiHooks: { ambient?: AmbientSettingHook } = {};

export interface MenuView {
  el: HTMLElement;
  update?(): void;
}

export interface MenuDefinition {
  id: MenuId;
  title: string;
  icon: IconName;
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

/** Character drawn large on a small stone plinth, for menus. */
function characterPortrait(appearance: Appearance, scale: number, silhouette?: string): HTMLCanvasElement {
  const pad = 2;
  const canvas = createCanvas(CHARACTER_FRAME.width + pad * 2, CHARACTER_FRAME.height + pad * 2 + 2);
  const ctx = context2d(canvas);
  ctx.fillStyle = '#00000055';
  ctx.fillRect(pad + 3, canvas.height - 3, CHARACTER_FRAME.width - 6, 2);
  const img = silhouette ? getCharacterSilhouette(appearance, silhouette) : getCharacterSprite(appearance).normal;
  ctx.drawImage(img, pad, pad);
  canvas.className = 'portrait';
  canvas.style.width = `${canvas.width * scale}px`;
  canvas.style.height = `${canvas.height * scale}px`;
  return canvas;
}

function bar(kind: string, bind: string, labelBind: string): string {
  return `<div class="px-bar ${kind}"><div class="fill" data-bind="${bind}"></div><span data-bind="${labelBind}"></span></div>`;
}

function statRows(): string {
  return VISIBLE_STATS.map(
    (k) => `<li ${tip(STAT_LABELS[k], STAT_HELP[k])}><span>${STAT_LABELS[k]}</span><b data-bind="stat-${k}"></b></li>`,
  ).join('');
}

function updateStats(b: Bindings, stats: Stats): void {
  for (const k of VISIBLE_STATS) b.text(`stat-${k}`, formatStat(k, stats));
}

// ---------------------------------------------------------------- Personagem
function buildCharacter(engine: GameEngine): MenuView {
  const { hero } = engine.state;
  const cls = getClass(hero.classId);
  const el = section('menu-character', `
    <div class="hero-card">
      <div class="portrait-slot"></div>
      <div class="hero-info">
        <div class="hero-name">${escapeHtml(cls.name)} <small>Nível <b data-bind="level"></b></small></div>
        <div class="hero-spec">${escapeHtml(cls.specialty)}</div>
        <label>Vida</label>${bar('hp', 'hp-fill', 'hp-text')}
        <label>Experiência</label>${bar('xp', 'xp-fill', 'xp-text')}
        <div class="points" ${tip('Pontos de atributo', 'Distribuição manual de atributos chega na Fase 2.\nHoje cada nível concede aumentos automáticos.')}>
          Pontos disponíveis: <b>0</b>
        </div>
      </div>
    </div>
    <h3>Atributos</h3>
    <ul class="kv two-col">${statRows()}</ul>`);
  el.querySelector('.portrait-slot')?.append(characterPortrait(heroAppearance(hero), 4));
  const b = new Bindings(el);
  return {
    el,
    update() {
      const h = engine.state.hero;
      const c = h.combatant;
      const need = xpToNextLevel(h.level);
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
    <p class="note">O visual atual é o equipamento inicial do Guerreiro. Itens equipados alterarão a aparência do personagem por camadas (arma, capacete, armadura, escudo).</p>
    <h3>Bônus de equipamentos</h3>
    <ul class="kv"><li><span>Atributos adicionais</span><b>Nenhum</b></li></ul>`);
  el.querySelector('.doll-center')?.append(characterPortrait(heroAppearance(engine.state.hero), 5));
  return { el };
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
function buildSkills(engine: GameEngine): MenuView {
  const cls = getClass(engine.state.hero.classId);
  const rows = cls.plannedSkills
    .map(
      (name) => `<li class="locked" ${tip(name, `Habilidade do ${cls.name}.\n${LOCK_NOTE['phase4']}`)}>
        <span class="skill-icon">${iconImg('skills', 24, '', '#3d3049')}${iconImg('lock', 16, 'lock-badge')}</span>
        <span class="skill-name">${escapeHtml(name)}</span><span class="tag">Bloqueada</span></li>`,
    )
    .join('');
  const el = section('menu-skills', `
    <ul class="row-list">
      <li ${tip('Ataque Básico', 'Ataque automático com multiplicador 100%.\nUsado sempre que o intervalo de ataque permite.')}>
        <span class="skill-icon">${iconImg('slot_weapon', 24)}</span>
        <span class="skill-name">Ataque Básico</span><span class="tag ok">Ativa</span></li>
      ${rows}
    </ul>`);
  return { el };
}

// ------------------------------------------------------------------- Classes
function buildClasses(engine: GameEngine): MenuView {
  const active = getClass(engine.state.hero.classId);
  const el = section('menu-classes', `<div class="class-grid"></div>`);
  const grid = el.querySelector('.class-grid');
  const activeCard = section('class-card active', `
    <div class="portrait-slot"></div><div class="class-name">${escapeHtml(active.name)}</div>
    <div class="class-spec">${escapeHtml(active.specialty)}</div><span class="tag ok">Ativa</span>`);
  activeCard.querySelector('.portrait-slot')?.append(characterPortrait(active.appearance, 3));
  grid?.append(activeCard);
  for (const preview of CLASS_PREVIEWS) {
    const card = section('class-card locked', `
      <div class="portrait-slot">${iconImg('lock', 16, 'lock-badge')}</div><div class="class-name">${escapeHtml(preview.name)}</div>
      <div class="class-spec">${escapeHtml(preview.specialty)}</div><span class="tag">Bloqueada</span>`);
    card.setAttribute('data-tip-title', preview.name);
    card.setAttribute('data-tip', `${preview.unlockHint}\nHabilidades: ${preview.plannedSkills.join(', ')}.\n${LOCK_NOTE['phase4']}`);
    card.tabIndex = 0;
    card.querySelector('.portrait-slot')?.prepend(characterPortrait(preview.appearance, 3, '#0b0710'));
    grid?.append(card);
  }
  return { el };
}

// ------------------------------------------------------------------ Masmorra
function buildDungeon(engine: GameEngine): MenuView {
  const regions = [
    ...REGIONS.map((r) => `<li ${tip(r.name, `A partir do andar ${r.startFloor}.`)}>${iconImg('dungeon', 16)}<span>${escapeHtml(r.name)}</span><span class="tag ok">Andar ${r.startFloor}+</span></li>`),
    ...FUTURE_REGION_NAMES.map((n) => `<li class="locked" ${tip(n, `Região futura.\n${LOCK_NOTE['phase5']}`)}>${iconImg('lock', 16)}<span>${escapeHtml(n)}</span><span class="tag">Bloqueada</span></li>`),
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
    <h3 ${tip('Ambiente', 'Fauna, partículas, clima e luz decorativos.\nNão afeta combate nem recompensas.')}>Ambiente</h3><div class="opt-row" data-ambient></div>`);
  const ambient = uiHooks.ambient;
  const row = el.querySelector<HTMLElement>('[data-ambient]');
  if (ambient && row) {
    for (const level of ambient.levels) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.textContent = level.label;
      btn.dataset['value'] = level.id;
      btn.classList.toggle('active', ambient.get() === level.id);
      btn.addEventListener('click', () => {
        ambient.set(level.id);
        row.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === btn));
      });
      row.append(btn);
    }
  }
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
  { id: 'character', title: 'Personagem', icon: 'character', build: buildCharacter },
  { id: 'equipment', title: 'Equipamentos', icon: 'equipment', build: buildEquipment },
  { id: 'inventory', title: 'Inventário', icon: 'inventory', build: buildInventory },
  { id: 'skills', title: 'Habilidades', icon: 'skills', build: buildSkills },
  { id: 'classes', title: 'Classes', icon: 'classes', build: buildClasses },
  { id: 'dungeon', title: 'Masmorra', icon: 'dungeon', build: buildDungeon },
  { id: 'stats', title: 'Estatísticas', icon: 'stats', build: buildStats },
  { id: 'prestige', title: 'Prestígio', icon: 'prestige', build: buildPrestige },
];
