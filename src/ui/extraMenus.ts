import type { GameEngine } from '../core/GameEngine';
import { RANKS, rankForRecord } from '../progression/Ranks';
import { formatDuration, type OfflineSummary } from '../save/offline';
import { Bindings, escapeHtml, tip } from './dom';
import type { MenuDefinition, MenuView } from './menus';

/** Settings exposed by the bootstrap; the UI never reaches into rendering or storage directly. */
export interface SettingsHooks {
  ambient?: { levels: ReadonlyArray<{ id: string; label: string }>; get(): string; set(id: string): void };
  compact?: { get(): boolean; set(on: boolean): void };
  save?: { status(): string; saveNow(): void; reset(): void };
  account?: { status(): string; signedIn(): boolean; open(): void; signOut(): void };
}
export const settingsHooks: SettingsHooks = {};

/** Result of the last offline run, shown once in the "offline" window. */
export const offlineReport: { summary: OfflineSummary | null } = { summary: null };

const number = (n: number): string => Math.floor(n).toLocaleString('pt-BR');

function section(className: string, html: string): HTMLElement {
  const el = document.createElement('div');
  el.className = className;
  el.innerHTML = html;
  return el;
}

// ------------------------------------------------------- Salão dos Imortais
const HALL_CATEGORIES: ReadonlyArray<[string, string]> = [
  ['Jornada Infinita', 'Maior andar alcançado.'],
  ['Poder Absoluto', 'Fórmula auditável a definir.'],
  ['Caçadores de Chefes', 'Vitórias válidas contra chefes (Fase 5).'],
  ['Renascimento', 'Progresso de prestígio (Fase 6).'],
  ['Colecionadores', 'Descobertas únicas.'],
  ['Mestres de Classe', 'Classificação por classe.'],
  ['Temporada', 'Ranking sazonal com datas definidas.'],
];

function buildHall(engine: GameEngine): MenuView {
  const gallery = RANKS.map(
    (r, i) => `<figure class="ed-badge" data-rank-index="${i}">
      <img src="/${r.emblem}" alt="Emblema ${escapeHtml(r.name)}" loading="lazy">
      <figcaption><strong>${escapeHtml(r.name)}</strong><small>Andar ${number(r.minFloor)}+</small></figcaption></figure>`,
  ).join('');
  const categories = HALL_CATEGORIES.map(
    ([name, body]) => `<li class="locked" ${tip(name, `${body}\nRequer servidor com validação de progresso (Fase 7).`)}><span>${escapeHtml(name)}</span><span class="tag">Em desenvolvimento</span></li>`,
  ).join('');
  const el = section('menu-hall', `
    <div class="ed-hall-me">
      <img data-hall-emblem alt="">
      <div>
        <div class="ed-label">Sua patente</div>
        <strong class="ed-hall-rank" data-bind="rank"></strong>
        <div class="ed-muted">Maior andar alcançado: <b data-bind="record"></b></div>
        <div class="ed-meter gold" data-meter="rank"><span></span><b data-bind="progress"></b></div>
        <div class="ed-muted" data-bind="next"></div>
      </div>
    </div>
    <p class="note">Patentes são cosméticas e permanentes: dependem do maior andar já alcançado, não caem ao morrer e não dão bônus de combate.</p>
    <h3>Galeria de patentes</h3>
    <div class="ed-gallery">${gallery}</div>
    <h3>Categorias do Salão</h3>
    <p class="note">Ranking online em desenvolvimento. Nenhum jogador, posição ou recorde global é exibido até existir validação no servidor.</p>
    <ul class="row-list compact">${categories}</ul>`);
  const b = new Bindings(el);
  const emblem = el.querySelector<HTMLImageElement>('[data-hall-emblem]');
  const rankMeter = el.querySelector<HTMLElement>('[data-meter="rank"]');
  const badges = Array.from(el.querySelectorAll<HTMLElement>('[data-rank-index]'));
  return {
    el,
    update() {
      const record = engine.state.dungeon.highestFloor;
      const p = rankForRecord(record);
      b.text('rank', p.rank.name);
      b.text('record', number(record));
      b.text('progress', p.next ? `${Math.floor(p.progress * 100)}%` : 'Máxima');
      b.text('next', p.next ? `Próxima: ${p.next.name} no andar ${number(p.next.minFloor)} (faltam ${number(p.remaining)} andares).` : 'Patente máxima alcançada.');
      if (emblem && !emblem.src.endsWith(p.rank.emblem)) {
        emblem.src = `/${p.rank.emblem}`;
        emblem.alt = `Emblema ${p.rank.name}`;
      }
      rankMeter?.style.setProperty('--value', `${p.progress * 100}%`);
      for (const badge of badges) {
        const i = Number(badge.dataset['rankIndex']);
        badge.classList.toggle('locked', i > p.index);
        badge.classList.toggle('current', i === p.index);
      }
    },
  };
}

// ------------------------------------------------------------- Configurações
function buildSettings(): MenuView {
  const el = section('menu-settings', `
    <h3 ${tip('Qualidade do ambiente', 'Fauna, partículas, clima e luz decorativos.\nNão afeta combate nem recompensas.')}>Qualidade do ambiente</h3>
    <div class="opt-row" data-ambient></div>
    <h3>Interface</h3>
    <div class="opt-row"><button type="button" class="opt-btn" data-compact-opt aria-pressed="false">Modo compacto</button></div>
    <p class="note">O modo compacto mostra só a área de combate, a barra de recursos e os menus.</p>
    <h3>Conta</h3>
    <p class="ed-muted" data-bind="account"></p>
    <div class="opt-row"><button type="button" class="opt-btn" data-account-open>Entrar ou criar conta</button><button type="button" class="opt-btn" data-account-out hidden>Sair da conta</button></div>
    <p class="note">Com conta, o progresso também fica salvo no servidor e pode ser jogado em outro aparelho.</p>
    <h3>Save local</h3>
    <p class="ed-muted" data-bind="save"></p>
    <div class="opt-row"><button type="button" class="opt-btn" data-save-now ${settingsHooks.save ? '' : 'disabled'}>Salvar agora</button><button type="button" class="opt-btn danger" data-save-reset ${settingsHooks.save ? '' : 'disabled'}>Apagar save e recomeçar</button></div>
    <p class="note">${settingsHooks.save ? 'O jogo salva automaticamente neste navegador (a cada 15 s, ao subir de nível ou de andar e ao fechar a página). Saves locais não valem para ranking.' : 'O save local está indisponível neste navegador (armazenamento bloqueado).'}</p>`);
  const ambientRow = el.querySelector<HTMLElement>('[data-ambient]');
  const ambient = settingsHooks.ambient;
  if (ambient && ambientRow) {
    for (const level of ambient.levels) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.textContent = level.label;
      btn.dataset['value'] = level.id;
      btn.setAttribute('aria-pressed', String(ambient.get() === level.id));
      btn.addEventListener('click', () => {
        ambient.set(level.id);
        ambientRow.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === btn)));
      });
      ambientRow.append(btn);
    }
  }
  const compactBtn = el.querySelector<HTMLButtonElement>('[data-compact-opt]');
  compactBtn?.addEventListener('click', () => settingsHooks.compact?.set(!settingsHooks.compact.get()));
  const accountOpen = el.querySelector<HTMLButtonElement>('[data-account-open]');
  const accountOut = el.querySelector<HTMLButtonElement>('[data-account-out]');
  if (!settingsHooks.account) accountOpen?.setAttribute('disabled', '');
  accountOpen?.addEventListener('click', () => settingsHooks.account?.open());
  accountOut?.addEventListener('click', () => {
    if (window.confirm('Sair da conta? O progresso continua neste navegador, mas deixa de ser enviado ao servidor.')) settingsHooks.account?.signOut();
  });
  el.querySelector('[data-save-now]')?.addEventListener('click', () => settingsHooks.save?.saveNow());
  el.querySelector('[data-save-reset]')?.addEventListener('click', () => {
    const text = settingsHooks.account?.signedIn()
      ? 'Apagar o progresso e recomeçar do andar 1? Isso vale também para a sua conta no servidor e não pode ser desfeito.'
      : 'Apagar o save local e recomeçar do andar 1? Esta ação não pode ser desfeita.';
    if (window.confirm(text)) settingsHooks.save?.reset();
  });
  const b = new Bindings(el);
  return {
    el,
    update() {
      compactBtn?.setAttribute('aria-pressed', String(settingsHooks.compact?.get() ?? false));
      b.text('save', settingsHooks.save?.status() ?? 'Save local indisponível.');
      b.text('account', settingsHooks.account?.status() ?? 'Contas indisponíveis.');
      const signed = settingsHooks.account?.signedIn() ?? false;
      if (accountOpen) accountOpen.hidden = signed;
      if (accountOut) accountOut.hidden = !signed;
    },
  };
}

// --------------------------------------------------------- Progresso offline
function buildOffline(): MenuView {
  const s = offlineReport.summary;
  const row = (label: string, value: string) => `<li><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></li>`;
  const el = section('menu-offline', s
    ? `<p>Enquanto você esteve fora por <b>${escapeHtml(formatDuration(s.seconds))}</b>${s.capped ? ' (limite de 8 h)' : ''}, o herói continuou lutando em velocidade normal (1×).</p>
      <ul class="kv">
        ${row('Inimigos derrotados', number(s.enemiesDefeated))}
        ${row('Ouro obtido', number(s.gold))}
        ${row('Experiência', number(s.xp))}
        ${row('Níveis ganhos', number(s.levelsGained))}
        ${row('Pontos de atributo', number(s.attributePoints))}
        ${row('Novo recorde', s.recordAfter > s.recordBefore ? `Andar ${number(s.recordAfter)}` : '—')}
        ${row('Nova patente', s.newRank ?? '—')}
        ${row('Derrotas', number(s.deaths))}
      </ul>
      <p class="note">O progresso offline usa o mesmo motor do jogo, é calculado uma única vez e já está salvo.${s.attributePoints > 0 ? ' Distribua os novos pontos em Personagem.' : ''}</p>
      ${s.attributePoints > 0 ? '<div class="opt-row"><button type="button" class="opt-btn" data-open="character">Distribuir pontos</button></div>' : ''}`
    : '<p>Nenhum progresso offline pendente.</p>');
  return { el };
}

export const EXTRA_MENUS: readonly MenuDefinition[] = [
  { id: 'offline', title: 'Enquanto você esteve fora', icon: 'stats', iconSvg: 'jogo', build: buildOffline },
  { id: 'hall', title: 'Salão dos Imortais', icon: 'prestige', iconSvg: 'salao', build: buildHall },
  { id: 'settings', title: 'Configurações', icon: 'stats', iconSvg: 'configuracoes', build: buildSettings },
];
