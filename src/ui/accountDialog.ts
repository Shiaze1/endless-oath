import { checkPassword, checkUsername, type AuthResponse } from '../online/protocol';
import { api } from '../online/client';
import { escapeHtml } from './dom';

/**
 * "Entrar / Criar conta" window. Returns the server answer on success; the
 * caller decides what to do with the save (adopt it or upload the local one).
 */
export interface AccountDialogOptions {
  /** Current local progress, sent with "Criar conta" so it becomes the account's first save. */
  localSave(): { state: unknown; settings: unknown; gameVersion: string };
  onSuccess(auth: AuthResponse, mode: 'login' | 'register'): void;
  /** Shown only on the welcome screen. */
  onGuest?: () => void;
  welcome?: boolean;
}

export function openAccountDialog(opts: AccountDialogOptions): void {
  document.querySelector('.ed-account-overlay')?.remove();
  const previous = document.activeElement as HTMLElement | null;
  const overlay = document.createElement('div');
  overlay.className = 'ed-account-overlay';
  overlay.innerHTML = `
    <form class="ed-account-card" role="dialog" aria-modal="true" aria-labelledby="ed-account-title" novalidate>
      <strong id="ed-account-title">${opts.welcome ? 'Bem-vindo ao Endless Oath' : 'Sua conta'}</strong>
      <p class="ed-account-lead">${opts.welcome ? 'Entre ou crie uma conta para guardar seu progresso no servidor e jogar em qualquer aparelho.' : 'Entre ou crie uma conta para guardar seu progresso no servidor.'}</p>
      <div class="ed-account-tabs" role="tablist">
        <button type="button" role="tab" data-mode="login" aria-selected="true">Entrar</button>
        <button type="button" role="tab" data-mode="register" aria-selected="false">Criar conta</button>
      </div>
      <label>Apelido<input name="username" autocomplete="username" maxlength="20" required /></label>
      <label>Senha<input name="password" type="password" autocomplete="current-password" maxlength="72" required /></label>
      <label data-confirm hidden>Confirmar senha<input name="confirm" type="password" autocomplete="new-password" maxlength="72" /></label>
      <p class="ed-account-note" data-register-note hidden>O progresso deste navegador vira o progresso inicial da conta.</p>
      <p class="ed-account-error" role="alert" aria-live="assertive"></p>
      <div class="ed-account-actions">
        <button type="submit" class="opt-btn primary" data-submit>Entrar</button>
        ${opts.welcome ? '<button type="button" class="opt-btn" data-guest>Jogar sem conta</button>' : '<button type="button" class="opt-btn" data-close>Cancelar</button>'}
      </div>
      ${opts.welcome ? '<p class="ed-account-note">Sem conta, o progresso fica só neste navegador. Você pode entrar depois em Configurações.</p>' : ''}
    </form>`;
  document.body.append(overlay);

  const form = overlay.querySelector('form')!;
  const user = form.querySelector<HTMLInputElement>('input[name=username]')!;
  const pass = form.querySelector<HTMLInputElement>('input[name=password]')!;
  const confirm = form.querySelector<HTMLInputElement>('input[name=confirm]')!;
  const error = form.querySelector<HTMLElement>('.ed-account-error')!;
  const submit = form.querySelector<HTMLButtonElement>('[data-submit]')!;
  let mode: 'login' | 'register' = 'login';

  const setMode = (m: 'login' | 'register'): void => {
    mode = m;
    form.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset['mode'] === m)));
    form.querySelector<HTMLElement>('[data-confirm]')!.hidden = m === 'login';
    form.querySelector<HTMLElement>('[data-register-note]')!.hidden = m === 'login';
    pass.autocomplete = m === 'login' ? 'current-password' : 'new-password';
    submit.textContent = m === 'login' ? 'Entrar' : 'Criar conta';
    error.textContent = '';
  };
  const close = (): void => {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    previous?.focus?.();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && !opts.welcome) close();
  };
  document.addEventListener('keydown', onKey);
  form.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset['mode'] as 'login' | 'register')));
  form.querySelector('[data-close]')?.addEventListener('click', close);
  form.querySelector('[data-guest]')?.addEventListener('click', () => {
    close();
    opts.onGuest?.();
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const problem =
      mode === 'register'
        ? (checkUsername(user.value) ?? checkPassword(pass.value) ?? (pass.value !== confirm.value ? 'As senhas não conferem.' : null))
        : !user.value.trim() || !pass.value
          ? 'Informe apelido e senha.'
          : null;
    if (problem) {
      error.textContent = problem;
      return;
    }
    submit.disabled = true;
    error.textContent = '';
    const body = mode === 'register' ? { username: user.value.trim(), password: pass.value, ...opts.localSave() } : { username: user.value.trim(), password: pass.value };
    void api<AuthResponse>('POST', mode === 'register' ? '/api/auth/register' : '/api/auth/login', body).then((res) => {
      submit.disabled = false;
      if (!res.ok) {
        error.textContent = res.error?.message ?? (res.status === 0 ? 'Sem conexão com o servidor. Tente de novo.' : 'Não foi possível entrar agora.');
        return;
      }
      close();
      opts.onSuccess(res.data, mode);
    });
  });
  user.focus();
}

/** Small one-shot message card (e.g. after an admin change), closes on click or after a few seconds. */
export function showNotice(text: string, ms = 7000): void {
  const el = document.createElement('div');
  el.className = 'ed-notice';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${escapeHtml(text)}</span>`;
  el.addEventListener('click', () => el.remove());
  document.body.append(el);
  window.setTimeout(() => el.remove(), ms);
}
