import type { GameState } from '../core/GameState';
import type { SaveSettings } from '../save/settings';

/**
 * Online accounts (shared by the game client, the Worker and the admin panel).
 *
 * The local save stays the source of truth while playing; when the player is
 * signed in it is also sent to the server. The server keeps one save per
 * account. An admin edit or reset bumps `adminRevision`: the next sync from
 * the game is refused with `admin-changed` and the client adopts the server
 * save, so edits made in the panel always reach the player.
 */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 72;
/** Largest save body accepted (V1.7: full inventory + stash + 200 chests ≈ 150 KB). */
export const MAX_SAVE_BYTES = 512 * 1024;

const USERNAME_RE = /^[\p{L}\p{N}_.-]+$/u;

/** Readable problem with a username, or null when it is valid. */
export function checkUsername(name: unknown): string | null {
  if (typeof name !== 'string') return 'Informe um apelido.';
  const n = name.trim();
  if (n.length < USERNAME_MIN || n.length > USERNAME_MAX) return `O apelido deve ter de ${USERNAME_MIN} a ${USERNAME_MAX} caracteres.`;
  if (!USERNAME_RE.test(n)) return 'Use só letras, números, ponto, hífen e sublinhado no apelido.';
  return null;
}

export function checkPassword(password: unknown): string | null {
  if (typeof password !== 'string') return 'Informe uma senha.';
  if (password.length < PASSWORD_MIN) return `A senha deve ter pelo menos ${PASSWORD_MIN} caracteres.`;
  if (password.length > PASSWORD_MAX) return `A senha deve ter no máximo ${PASSWORD_MAX} caracteres.`;
  return null;
}

/** Usernames are unique ignoring case and surrounding spaces. */
export function usernameKey(name: string): string {
  return name.trim().normalize('NFC').toLocaleLowerCase('pt-BR');
}

export interface ServerSave {
  state: GameState;
  settings: SaveSettings;
  savedAt: number;
  gameVersion: string;
  revision: number;
  adminRevision: number;
}

export interface AccountInfo {
  id: string;
  username: string;
}

export interface AuthResponse {
  token: string;
  player: AccountInfo;
  save: ServerSave | null;
}

export interface MeResponse {
  player: AccountInfo;
  save: ServerSave | null;
}

export interface SaveRequest {
  state: unknown;
  settings: SaveSettings;
  gameVersion: string;
  /** adminRevision the client last adopted; a different server value means an admin change. */
  adminRevision: number;
}

export interface SaveResponse {
  revision: number;
  savedAt: number;
}

export type ErrorCode =
  | 'invalid'
  | 'unauthorized'
  | 'forbidden'
  | 'not-found'
  | 'taken'
  | 'rate-limited'
  | 'admin-changed'
  | 'not-configured'
  | 'too-large';

export interface ErrorResponse {
  error: ErrorCode;
  message: string;
  /** Present with `admin-changed`: the save the client must adopt. */
  save?: ServerSave | null;
  details?: string[];
}

/** One row of the admin list. */
export interface PlayerSummary {
  id: string;
  username: string;
  createdAt: number;
  lastSeenAt: number;
  savedAt: number;
  gameVersion: string;
  level: number;
  floor: number;
  highestFloor: number;
  gold: number;
  enemiesDefeated: number;
  deaths: number;
  playTimeSeconds: number;
  revision: number;
  adminRevision: number;
}

export interface PlayerDetail extends PlayerSummary {
  save: ServerSave | null;
}

export interface AdminUpdateRequest {
  username?: string;
  /** New password for the player (their sessions are ended). */
  newPassword?: string;
  /** Full replacement state (validated like any save). */
  state?: unknown;
  settings?: SaveSettings;
}

export interface AdminDangerRequest {
  /** RESET_PASSWORD, asked again for every reset/delete. */
  resetPassword: string;
}
