import type { GameState } from '../core/GameState';
import type { SaveSettings } from '../save/settings';
import type { StorageLike } from '../save/SaveManager';
import type { AuthResponse, ErrorResponse, MeResponse, SaveRequest, SaveResponse, ServerSave } from './protocol';

/**
 * Game side of the online accounts. Everything here is optional: without a
 * network or a server the game keeps playing on the local save, and syncing
 * resumes on its own when the server answers again.
 */
export const ACCOUNT_KEY = 'ed.account';
/** Set when the player chose to play without an account (the welcome screen stays closed). */
export const GUEST_KEY = 'ed.account.guest';
/** One-shot message shown after a reload (e.g. "updated by the administrator"). */
export const NOTICE_KEY = 'ed.notice';

const TIMEOUT_MS = 6000;

export interface StoredAccount {
  token: string;
  playerId: string;
  username: string;
  /** adminRevision of the server save this browser adopted last. */
  adminRevision: number;
}

export type ApiResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; error: ErrorResponse | null };

export async function api<T>(method: string, path: string, body?: unknown, token?: string | null, keepalive = false): Promise<ApiResult<T>> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const init: RequestInit = { method, headers, signal: ctrl.signal, keepalive };
    if (body !== undefined) init.body = JSON.stringify(body);
    const res = await fetch(path, init);
    const data = (await res.json().catch(() => null)) as unknown;
    if (res.ok) return { ok: true, status: res.status, data: data as T };
    return { ok: false, status: res.status, error: (data as ErrorResponse | null) ?? null };
  } catch {
    return { ok: false, status: 0, error: null };
  } finally {
    clearTimeout(timer);
  }
}

export function readAccount(storage: StorageLike | null): StoredAccount | null {
  try {
    const raw = storage?.getItem(ACCOUNT_KEY);
    if (!raw) return null;
    const a = JSON.parse(raw) as Partial<StoredAccount>;
    if (typeof a.token !== 'string' || typeof a.playerId !== 'string' || typeof a.username !== 'string') return null;
    return { token: a.token, playerId: a.playerId, username: a.username, adminRevision: typeof a.adminRevision === 'number' ? a.adminRevision : 0 };
  } catch {
    return null;
  }
}

export function writeAccount(storage: StorageLike | null, account: StoredAccount | null): void {
  try {
    if (account) storage?.setItem(ACCOUNT_KEY, JSON.stringify(account));
    else storage?.removeItem(ACCOUNT_KEY);
  } catch {
    /* storage blocked: the account lives only for this page */
  }
}

export type SyncState = 'guest' | 'online' | 'offline' | 'expired';

export interface BootDecision {
  /** Server save to play instead of the local one (admin change or newer save from another device). */
  adopt: ServerSave | null;
  /** Why it is adopted: an administrator changed it, or another device saved later. */
  reason: 'admin' | 'newer' | null;
  state: SyncState;
}

/** Asks the server which save to play; never blocks longer than the request timeout. */
export async function resolveAtBoot(storage: StorageLike | null, localSavedAt: number | null): Promise<BootDecision> {
  const account = readAccount(storage);
  if (!account) return { adopt: null, reason: null, state: 'guest' };
  const res = await api<MeResponse>('GET', '/api/me', undefined, account.token);
  if (!res.ok) {
    if (res.status === 401) {
      writeAccount(storage, null);
      return { adopt: null, reason: null, state: 'expired' };
    }
    return { adopt: null, reason: null, state: 'offline' };
  }
  const save = res.data.save;
  if (res.data.player.username !== account.username) writeAccount(storage, { ...account, username: res.data.player.username });
  if (!save) return { adopt: null, reason: null, state: 'online' };
  if (save.adminRevision !== account.adminRevision) return { adopt: save, reason: 'admin', state: 'online' };
  const newer = localSavedAt === null || save.savedAt > localSavedAt + 1000;
  return { adopt: newer ? save : null, reason: newer ? 'newer' : null, state: 'online' };
}

/**
 * Sends the save to the account. Throttled; `force` (page hidden/closing)
 * sends at once with keepalive. An admin change answers 409 with the save to
 * adopt; an expired session signs the browser out (local progress stays).
 */
export class OnlineSync {
  state: SyncState;
  lastSyncAt = 0;
  lastError = '';
  private inFlight = false;

  constructor(
    private readonly storage: StorageLike | null,
    initial: SyncState,
    private readonly version: string,
    private readonly hooks: { onAdminChanged(save: ServerSave): void; onExpired(): void },
    private readonly minGapMs = 30_000,
  ) {
    this.state = initial;
  }

  account(): StoredAccount | null {
    return readAccount(this.storage);
  }

  async push(state: GameState, settings: SaveSettings, force = false): Promise<void> {
    const account = this.account();
    if (!account || this.inFlight) return;
    const now = Date.now();
    if (!force && now - this.lastSyncAt < this.minGapMs) return;
    this.inFlight = true;
    this.lastSyncAt = now;
    const body: SaveRequest = { state, settings, gameVersion: this.version, adminRevision: account.adminRevision };
    const res = await api<SaveResponse>('PUT', '/api/save', body, account.token, force);
    this.inFlight = false;
    if (res.ok) {
      this.state = 'online';
      this.lastError = '';
      return;
    }
    if (res.status === 409 && res.error?.error === 'admin-changed' && res.error.save) {
      this.hooks.onAdminChanged(res.error.save);
      return;
    }
    if (res.status === 401) {
      writeAccount(this.storage, null);
      this.state = 'expired';
      this.hooks.onExpired();
      return;
    }
    this.state = res.status === 0 ? 'offline' : this.state;
    this.lastError = res.error?.message ?? 'Servidor indisponível.';
  }

  /** Stores the account returned by login/register. */
  signIn(auth: AuthResponse): void {
    writeAccount(this.storage, { token: auth.token, playerId: auth.player.id, username: auth.player.username, adminRevision: auth.save?.adminRevision ?? 0 });
    this.state = 'online';
  }

  async signOut(): Promise<void> {
    const account = this.account();
    if (account) await api('POST', '/api/auth/logout', {}, account.token);
    writeAccount(this.storage, null);
    this.state = 'guest';
  }

  /** Remembers the admin revision once its save was written locally. */
  adopted(save: ServerSave): void {
    const account = this.account();
    if (account) writeAccount(this.storage, { ...account, adminRevision: save.adminRevision });
  }
}
