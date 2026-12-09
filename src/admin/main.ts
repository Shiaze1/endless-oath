import './admin.css';
import { STAT_LABELS } from '../characters/Stats';
import { api, type ApiResult } from '../online/client';
import type { PlayerDetail, PlayerSummary } from '../online/protocol';
import { ATTRIBUTE_KEYS } from '../progression/Attributes';
import { applyFields, fieldsOf, freePointsFor, type EditableFields } from './editState';

/**
 * Admin panel (/admin). Talks only to /api/admin/*; the session token lives in
 * sessionStorage (closed tab = signed out). Reset and delete ask the separate
 * RESET_PASSWORD every time.
 */
const TOKEN_KEY = 'ed.admin';
const root = document.querySelector<HTMLElement>('#admin')!;
const $ = <T extends HTMLElement = HTMLElement>(sel: string, from: ParentNode = root): T => from.querySelector<T>(sel)!;

let token: string | null = sessionStorage.getItem(TOKEN_KEY);
let players: PlayerSummary[] = [];
let sortKey: keyof PlayerSummary = 'lastSeenAt';
let sortDir = -1;
let current: PlayerDetail | null = null;

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const num = (n: number): string => Math.floor(n).toLocaleString('pt-BR');
const when = (t: number): string => (t ? new Date(t).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
function duration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

function setSignedIn(on: boolean): void {
  root.querySelectorAll<HTMLElement>('[data-when]').forEach((el) => (el.hidden = (el.dataset['when'] === 'in') !== on));
  if (on) void loadList();
  else $<HTMLInputElement>('[data-login] input').focus();
}

async function call<T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  const res = await api<T>(method, path, body, token);
  if (!res.ok && res.status === 401 && path !== '/api/admin/login') {
    token = null;
    sessionStorage.removeItem(TOKEN_KEY);
    setSignedIn(false);
    $('[data-login-error]').textContent = 'Sessão do painel expirada. Entre de novo.';
  }
  return res;
}

const message = (res: ApiResult<unknown>): string => {
  if (res.ok) return '';
  if (res.status === 0) return 'Sem conexão com o servidor.';
  const details = res.error?.details?.length ? ` (${res.error.details.join('; ')})` : '';
  return (res.error?.message ?? `Erro ${res.status}.`) + details;
};

// ------------------------------------------------------------------ login
$('[data-login]').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $<HTMLInputElement>('[data-login] input');
  void call<{ token: string }>('POST', '/api/admin/login', { password: input.value }).then((res) => {
    if (!res.ok) {
      $('[data-login-error]').textContent = message(res);
      return;
    }
    token = res.data.token;
    sessionStorage.setItem(TOKEN_KEY, token);
    input.value = '';
    $('[data-login-error]').textContent = '';
    setSignedIn(true);
  });
});
$('[data-logout]').addEventListener('click', () => {
  token = null;
  sessionStorage.removeItem(TOKEN_KEY);
  current = null;
  $('[data-detail]').hidden = true;
  setSignedIn(false);
});

// ------------------------------------------------------------------ list
async function loadList(): Promise<void> {
  const q = $<HTMLInputElement>('[data-search]').value.trim();
  const res = await call<{ players: PlayerSummary[]; total: number }>('GET', `/api/admin/players${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  if (!res.ok) {
    $('[data-rows]').innerHTML = `<tr><td colspan="8" class="adm-error">${esc(message(res))}</td></tr>`;
    return;
  }
  players = res.data.players;
  $('[data-count]').textContent = `${res.data.total} jogador${res.data.total === 1 ? '' : 'es'}`;
  renderRows();
}

function renderRows(): void {
  const rows = [...players].sort((a, b) => {
    const x = a[sortKey];
    const y = b[sortKey];
    return (typeof x === 'string' ? x.localeCompare(String(y), 'pt-BR') : Number(x) - Number(y)) * sortDir;
  });
  root.querySelectorAll<HTMLElement>('th[data-sort]').forEach((th) => th.setAttribute('aria-sort', th.dataset['sort'] === sortKey ? (sortDir > 0 ? 'ascending' : 'descending') : 'none'));
  $('[data-rows]').innerHTML = rows.length
    ? rows
        .map(
          (p) => `<tr data-id="${p.id}" tabindex="0" class="${current?.id === p.id ? 'sel' : ''}">
            <td><b>${esc(p.username)}</b></td><td>${p.level}</td><td>${p.floor} / ${p.highestFloor}</td><td>${num(p.gold)}</td>
            <td>${num(p.enemiesDefeated)}</td><td>${num(p.deaths)}</td><td>${duration(p.playTimeSeconds)}</td><td>${when(p.lastSeenAt)}</td></tr>`,
        )
        .join('')
    : '<tr><td colspan="8" class="adm-muted">Nenhum jogador ainda.</td></tr>';
}

root.querySelectorAll<HTMLElement>('th[data-sort]').forEach((th) =>
  th.addEventListener('click', () => {
    const key = th.dataset['sort'] as keyof PlayerSummary;
    sortDir = key === sortKey ? -sortDir : key === 'username' ? 1 : -1;
    sortKey = key;
    renderRows();
  }),
);
let searchTimer = 0;
$('[data-search]').addEventListener('input', () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => void loadList(), 250);
});
$('[data-refresh]').addEventListener('click', () => void loadList());
$('[data-rows]').addEventListener('click', (e) => {
  const tr = (e.target as HTMLElement).closest<HTMLElement>('tr[data-id]');
  if (tr) void openPlayer(tr.dataset['id']!);
});
$('[data-rows]').addEventListener('keydown', (e) => {
  const tr = (e.target as HTMLElement).closest<HTMLElement>('tr[data-id]');
  if (tr && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    void openPlayer(tr.dataset['id']!);
  }
});

// ------------------------------------------------------------------ detail
const FIELD_LABELS: ReadonlyArray<[keyof Omit<EditableFields, 'allocated'>, string, string]> = [
  ['level', 'Nível', 'progresso'],
  ['xp', 'Experiência', 'progresso'],
  ['gold', 'Ouro', 'progresso'],
  ['hp', 'Vida atual', 'progresso'],
  ['unspent', 'Pontos livres', 'progresso'],
  ['floor', 'Andar atual', 'masmorra'],
  ['highestFloor', 'Maior andar (recorde)', 'masmorra'],
  ['killsOnFloor', 'Inimigos derrotados no andar', 'masmorra'],
  ['enemiesDefeated', 'Abates (total)', 'estatisticas'],
  ['deaths', 'Mortes', 'estatisticas'],
  ['totalGoldEarned', 'Ouro ganho (total)', 'estatisticas'],
  ['totalXpEarned', 'XP ganha (total)', 'estatisticas'],
  ['playTimeSeconds', 'Tempo de jogo (s)', 'estatisticas'],
];

async function openPlayer(id: string): Promise<void> {
  const res = await call<PlayerDetail>('GET', `/api/admin/players/${id}`);
  if (!res.ok) {
    alert(message(res));
    return;
  }
  current = res.data;
  renderDetail();
  renderRows();
}

function numberInput(name: string, value: number, step = '1'): string {
  return `<input type="number" name="${name}" value="${value}" min="0" step="${step}" inputmode="numeric" />`;
}

function renderDetail(note = ''): void {
  const p = current;
  const box = $('[data-detail]');
  if (!p) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const state = p.save?.state ?? null;
  const f = state ? fieldsOf(state) : null;
  const group = (g: string): string =>
    FIELD_LABELS.filter(([, , grp]) => grp === g)
      .map(([k, label]) => `<label>${label}${numberInput(k, f![k])}</label>`)
      .join('');
  box.innerHTML = `
    <div class="adm-detail-head">
      <h2>${esc(p.username)}</h2>
      <button type="button" data-close aria-label="Fechar">✕</button>
    </div>
    <p class="adm-muted">Id ${p.id} · conta criada em ${when(p.createdAt)} · último save ${when(p.savedAt)} · versão ${esc(p.gameVersion || '—')} · revisão ${p.revision} (admin ${p.adminRevision})</p>
    <form data-edit>
      <fieldset><legend>Conta</legend>
        <label>Apelido<input name="username" value="${esc(p.username)}" maxlength="20" /></label>
        <label>Nova senha do jogador<input name="newPassword" type="password" autocomplete="new-password" placeholder="deixe vazio para manter" /></label>
      </fieldset>
      ${
        f
          ? `<fieldset><legend>Progresso</legend><div class="adm-grid">${group('progresso')}</div>
              <p class="adm-muted">Mudar o nível recalcula os atributos do herói pela fórmula do jogo. <button type="button" data-fill-points>Dar os pontos do nível</button></p></fieldset>
            <fieldset><legend>Pontos de atributo distribuídos</legend><div class="adm-grid">${ATTRIBUTE_KEYS.map((k) => `<label>${STAT_LABELS[k]}${numberInput(`attr.${k}`, f.allocated[k])}</label>`).join('')}</div></fieldset>
            <fieldset><legend>Masmorra</legend><div class="adm-grid">${group('masmorra')}</div></fieldset>
            <fieldset><legend>Estatísticas</legend><div class="adm-grid">${group('estatisticas')}</div></fieldset>
            <details><summary>Editar tudo (JSON do save)</summary>
              <p class="adm-muted">O estado completo. Se você mexer aqui, use "Salvar JSON": ele substitui o save inteiro (validado pelo servidor).</p>
              <textarea data-json spellcheck="false" rows="16">${esc(JSON.stringify(state, null, 2))}</textarea>
              <div class="adm-row"><button type="button" data-save-json>Salvar JSON</button></div>
            </details>`
          : '<p class="adm-muted">Este jogador ainda não enviou nenhum save.</p>'
      }
      <p class="adm-error" role="alert" data-edit-error></p>
      <p class="adm-ok" role="status" data-edit-ok>${esc(note)}</p>
      <div class="adm-row">
        <button type="submit" class="primary">Salvar alterações</button>
        <button type="button" class="danger" data-reset>Redefinir progresso…</button>
        <button type="button" class="danger" data-delete>Excluir jogador…</button>
      </div>
    </form>`;
  $('[data-close]', box).addEventListener('click', () => {
    current = null;
    renderDetail();
    renderRows();
  });
  const form = $<HTMLFormElement>('[data-edit]', box);
  form.querySelector('[data-fill-points]')?.addEventListener('click', () => {
    const fields = readFields(form, f!);
    (form.elements.namedItem('unspent') as HTMLInputElement).value = String(freePointsFor(fields.level, fields.allocated));
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const body: Record<string, unknown> = {};
    const username = (form.elements.namedItem('username') as HTMLInputElement).value.trim();
    const newPassword = (form.elements.namedItem('newPassword') as HTMLInputElement).value;
    if (username !== p.username) body['username'] = username;
    if (newPassword) body['newPassword'] = newPassword;
    if (state && f) {
      const fields = readFields(form, f);
      if (JSON.stringify(fields) !== JSON.stringify(f)) body['state'] = applyFields(state, fields);
    }
    void submitEdit(body);
  });
  form.querySelector('[data-save-json]')?.addEventListener('click', () => {
    let parsed: unknown;
    try {
      parsed = JSON.parse($<HTMLTextAreaElement>('[data-json]', box).value);
    } catch (err) {
      $('[data-edit-error]', box).textContent = `JSON inválido: ${(err as Error).message}`;
      return;
    }
    void submitEdit({ state: parsed });
  });
  $('[data-reset]', box).addEventListener('click', () =>
    danger('Redefinir progresso', `Volta ${p.username} ao começo: nível 1, andar 1, sem ouro, atributos e estatísticas zerados. A conta e a senha continuam. O jogo do jogador recebe a mudança na próxima sincronização.`, 'reset'),
  );
  $('[data-delete]', box).addEventListener('click', () =>
    danger('Excluir jogador', `Apaga a conta ${p.username} e todo o progresso no servidor. Não pode ser desfeito.`, 'delete'),
  );
}

function readFields(form: HTMLFormElement, base: EditableFields): EditableFields {
  const val = (name: string, fallback: number): number => {
    const el = form.elements.namedItem(name) as HTMLInputElement | null;
    const n = el ? Number(el.value) : fallback;
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };
  const out: EditableFields = { ...base, allocated: { ...base.allocated } };
  for (const [k] of FIELD_LABELS) out[k] = val(k, base[k]);
  for (const k of ATTRIBUTE_KEYS) out.allocated[k] = Math.floor(val(`attr.${k}`, base.allocated[k]));
  for (const k of ['level', 'floor', 'highestFloor', 'killsOnFloor', 'unspent', 'enemiesDefeated', 'deaths'] as const) out[k] = Math.floor(out[k]);
  out.level = Math.max(1, out.level);
  out.floor = Math.max(1, out.floor);
  out.highestFloor = Math.max(out.floor, out.highestFloor);
  return out;
}

async function submitEdit(body: Record<string, unknown>): Promise<void> {
  if (!current) return;
  const box = $('[data-detail]');
  if (!Object.keys(body).length) {
    $('[data-edit-error]', box).textContent = 'Nada mudou.';
    return;
  }
  const res = await call<PlayerDetail & { changed: string[] }>('PUT', `/api/admin/players/${current.id}`, body);
  if (!res.ok) {
    $('[data-edit-error]', box).textContent = message(res);
    return;
  }
  current = res.data;
  renderDetail(`Salvo: ${res.data.changed.join(', ') || 'nada'}.`);
  await loadList();
}

// ------------------------------------------------------------------ reset / delete
function danger(title: string, text: string, action: 'reset' | 'delete'): void {
  const dlg = $<HTMLDialogElement>('[data-danger]');
  const form = $<HTMLFormElement>('[data-danger-form]');
  const input = $<HTMLInputElement>('input', form);
  $('[data-danger-title]').textContent = title;
  $('[data-danger-text]').textContent = text;
  $('[data-danger-error]').textContent = '';
  input.value = '';
  const confirmBtn = $<HTMLButtonElement>('[data-danger-confirm]');
  confirmBtn.textContent = action === 'reset' ? 'Redefinir' : 'Excluir';
  const onSubmit = (e: SubmitEvent): void => {
    e.preventDefault();
    if (!current) return;
    confirmBtn.disabled = true;
    void call<PlayerDetail>('POST', `/api/admin/players/${current.id}/${action}`, { resetPassword: input.value }).then(async (res) => {
      confirmBtn.disabled = false;
      if (!res.ok) {
        $('[data-danger-error]').textContent = message(res);
        return;
      }
      cleanup();
      dlg.close();
      if (action === 'delete') {
        current = null;
        renderDetail();
      } else {
        current = res.data;
        renderDetail('Progresso redefinido.');
      }
      await loadList();
    });
  };
  const cleanup = (): void => form.removeEventListener('submit', onSubmit);
  form.addEventListener('submit', onSubmit);
  $('[data-danger-cancel]').onclick = () => {
    cleanup();
    dlg.close();
  };
  dlg.addEventListener('close', cleanup, { once: true });
  dlg.showModal();
  input.focus();
}

setSignedIn(!!token);
