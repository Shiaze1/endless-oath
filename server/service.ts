import { createInitialState } from '../src/core/GameEngine';
import type { GameState } from '../src/core/GameState';
import {
  checkPassword,
  checkUsername,
  MAX_SAVE_BYTES,
  usernameKey,
  type AccountInfo,
  type AdminUpdateRequest,
  type ErrorCode,
  type ErrorResponse,
  type PlayerDetail,
  type PlayerSummary,
  type ServerSave,
} from '../src/online/protocol';
import { migrateState } from '../src/save/migrations';
import type { SaveSettings } from '../src/save/settings';
import { validateGameState } from '../src/save/validateState';
import { hashPassword, newPasswordHash, PASSWORD_ITERATIONS, randomHex, safeEqual, sha256Hex } from './password';

/**
 * Business rules of the online accounts and the admin panel. Storage is
 * behind `Repo` (SQLite in the Durable Object, a Map in the tests), so all
 * of this runs and is tested without Cloudflare.
 */

export interface PlayerRow {
  id: string;
  username: string;
  usernameKey: string;
  passHash: string;
  passSalt: string;
  passIter: number;
  createdAt: number;
  lastSeenAt: number;
  savedAt: number;
  gameVersion: string;
  revision: number;
  adminRevision: number;
  /** JSON of { state, settings } or null before the first save. */
  saveJson: string | null;
  level: number;
  floor: number;
  highestFloor: number;
  gold: number;
  enemiesDefeated: number;
  deaths: number;
  playTimeSeconds: number;
}

export interface SessionRow {
  tokenHash: string;
  kind: 'player' | 'admin';
  playerId: string | null;
  expiresAt: number;
}

export interface Repo {
  getPlayer(id: string): PlayerRow | null;
  getPlayerByKey(key: string): PlayerRow | null;
  listPlayers(): PlayerRow[];
  insertPlayer(row: PlayerRow): void;
  updatePlayer(row: PlayerRow): void;
  deletePlayer(id: string): void;
  putSession(row: SessionRow): void;
  getSession(tokenHash: string): SessionRow | null;
  deleteSession(tokenHash: string): void;
  deleteSessionsFor(playerId: string): void;
  purgeSessions(now: number): void;
}

export interface ServiceConfig {
  adminPassword?: string | undefined;
  resetPassword?: string | undefined;
}

export interface Result {
  status: number;
  body: unknown;
}

const PLAYER_SESSION_MS = 60 * 24 * 3600 * 1000;
const ADMIN_SESSION_MS = 12 * 3600 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const LIMITS = { login: 10, admin: 8, register: 20, reset: 8 } as const;

const ok = (body: unknown, status = 200): Result => ({ status, body });
export function fail(status: number, error: ErrorCode, message: string, extra: Partial<ErrorResponse> = {}): Result {
  return { status, body: { error, message, ...extra } satisfies ErrorResponse };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export function sanitizeSettings(v: unknown): SaveSettings {
  const out: SaveSettings = {};
  if (!isObj(v)) return out;
  if (typeof v['ambientQuality'] === 'string' && v['ambientQuality'].length <= 20) out.ambientQuality = v['ambientQuality'];
  if (typeof v['compact'] === 'boolean') out.compact = v['compact'];
  return out;
}

/** Migrates and validates a state coming from a client or the admin editor. */
export function parseState(raw: unknown): { state: GameState } | { errors: string[] } {
  if (!isObj(raw)) return { errors: ['estado ausente'] };
  const migrated = migrateState(raw);
  const errors = validateGameState(migrated.state);
  return errors.length ? { errors } : { state: migrated.state as GameState };
}

function applySummary(row: PlayerRow, state: GameState): void {
  row.level = state.hero.level;
  row.floor = state.dungeon.floor;
  row.highestFloor = state.dungeon.highestFloor;
  row.gold = state.wallet.gold;
  row.enemiesDefeated = state.statistics.enemiesDefeated;
  row.deaths = state.statistics.deaths;
  row.playTimeSeconds = state.statistics.playTimeSeconds;
}

export function summaryOf(row: PlayerRow): PlayerSummary {
  return {
    id: row.id,
    username: row.username,
    createdAt: row.createdAt,
    lastSeenAt: row.lastSeenAt,
    savedAt: row.savedAt,
    gameVersion: row.gameVersion,
    level: row.level,
    floor: row.floor,
    highestFloor: row.highestFloor,
    gold: row.gold,
    enemiesDefeated: row.enemiesDefeated,
    deaths: row.deaths,
    playTimeSeconds: row.playTimeSeconds,
    revision: row.revision,
    adminRevision: row.adminRevision,
  };
}

function saveOf(row: PlayerRow): ServerSave | null {
  if (!row.saveJson) return null;
  const data = JSON.parse(row.saveJson) as { state: GameState; settings: SaveSettings };
  return { state: data.state, settings: data.settings, savedAt: row.savedAt, gameVersion: row.gameVersion, revision: row.revision, adminRevision: row.adminRevision };
}

const account = (row: PlayerRow): AccountInfo => ({ id: row.id, username: row.username });

export class GameService {
  private readonly attempts = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly repo: Repo,
    private readonly config: ServiceConfig,
    private readonly now: () => number = Date.now,
  ) {}

  // ---------------------------------------------------------------- rate limit

  private limited(key: string, max: number): boolean {
    const a = this.attempts.get(key);
    return !!a && a.resetAt > this.now() && a.count >= max;
  }

  private countAttempt(key: string): void {
    const t = this.now();
    const a = this.attempts.get(key);
    if (!a || a.resetAt <= t) this.attempts.set(key, { count: 1, resetAt: t + WINDOW_MS });
    else a.count++;
    if (this.attempts.size > 5000) for (const [k, v] of this.attempts) if (v.resetAt <= t) this.attempts.delete(k);
  }

  // ---------------------------------------------------------------- sessions

  private async openSession(kind: SessionRow['kind'], playerId: string | null): Promise<string> {
    const token = randomHex(32);
    const ttl = kind === 'admin' ? ADMIN_SESSION_MS : PLAYER_SESSION_MS;
    this.repo.purgeSessions(this.now());
    this.repo.putSession({ tokenHash: await sha256Hex(token), kind, playerId, expiresAt: this.now() + ttl });
    return token;
  }

  private async session(token: string | null, kind: SessionRow['kind']): Promise<SessionRow | null> {
    if (!token) return null;
    const s = this.repo.getSession(await sha256Hex(token));
    if (!s || s.kind !== kind || s.expiresAt <= this.now()) return null;
    return s;
  }

  private async playerFromToken(token: string | null): Promise<PlayerRow | null> {
    const s = await this.session(token, 'player');
    return s?.playerId ? this.repo.getPlayer(s.playerId) : null;
  }

  // ---------------------------------------------------------------- players

  async register(body: unknown, ip: string): Promise<Result> {
    if (!isObj(body)) return fail(400, 'invalid', 'Pedido inválido.');
    const rateKey = `register:${ip}`;
    if (this.limited(rateKey, LIMITS.register)) return fail(429, 'rate-limited', 'Muitas contas criadas daqui. Tente mais tarde.');
    const nameError = checkUsername(body['username']) ?? checkPassword(body['password']);
    if (nameError) return fail(400, 'invalid', nameError);
    const username = (body['username'] as string).trim();
    const key = usernameKey(username);
    if (this.repo.getPlayerByKey(key)) return fail(409, 'taken', 'Esse apelido já está em uso.');

    // The progress played before creating the account becomes the account's first save.
    let initial: { state: GameState; settings: SaveSettings } | null = null;
    if (body['state'] !== undefined && body['state'] !== null) {
      if (JSON.stringify(body['state']).length > MAX_SAVE_BYTES) return fail(413, 'too-large', 'Save grande demais.');
      const parsed = parseState(body['state']);
      if ('state' in parsed) initial = { state: parsed.state, settings: sanitizeSettings(body['settings']) };
    }
    const pw = await newPasswordHash(body['password'] as string);
    const t = this.now();
    const row: PlayerRow = {
      id: crypto.randomUUID(),
      username,
      usernameKey: key,
      passHash: pw.hash,
      passSalt: pw.salt,
      passIter: pw.iterations,
      createdAt: t,
      lastSeenAt: t,
      savedAt: initial ? t : 0,
      gameVersion: typeof body['gameVersion'] === 'string' ? body['gameVersion'].slice(0, 20) : '',
      revision: initial ? 1 : 0,
      adminRevision: 0,
      saveJson: initial ? JSON.stringify(initial) : null,
      level: 1,
      floor: 1,
      highestFloor: 1,
      gold: 0,
      enemiesDefeated: 0,
      deaths: 0,
      playTimeSeconds: 0,
    };
    if (initial) applySummary(row, initial.state);
    this.repo.insertPlayer(row);
    this.countAttempt(rateKey);
    return ok({ token: await this.openSession('player', row.id), player: account(row), save: saveOf(row) }, 201);
  }

  async login(body: unknown, ip: string): Promise<Result> {
    if (!isObj(body) || typeof body['username'] !== 'string' || typeof body['password'] !== 'string') return fail(400, 'invalid', 'Informe apelido e senha.');
    const key = usernameKey(body['username']);
    const rateKey = `login:${ip}:${key}`;
    if (this.limited(rateKey, LIMITS.login)) return fail(429, 'rate-limited', 'Muitas tentativas. Espere alguns minutos.');
    const row = this.repo.getPlayerByKey(key);
    const password = body['password'];
    const valid = row ? await safeEqual(await hashPassword(password, row.passSalt, row.passIter), row.passHash) : false;
    if (!row || !valid) {
      this.countAttempt(rateKey);
      return fail(401, 'unauthorized', 'Apelido ou senha incorretos.');
    }
    if (row.passIter !== PASSWORD_ITERATIONS) {
      const pw = await newPasswordHash(password);
      row.passHash = pw.hash;
      row.passSalt = pw.salt;
      row.passIter = pw.iterations;
    }
    row.lastSeenAt = this.now();
    this.repo.updatePlayer(row);
    return ok({ token: await this.openSession('player', row.id), player: account(row), save: saveOf(row) });
  }

  async logout(token: string | null): Promise<Result> {
    if (token) this.repo.deleteSession(await sha256Hex(token));
    return ok({ ok: true });
  }

  async me(token: string | null): Promise<Result> {
    const row = await this.playerFromToken(token);
    if (!row) return fail(401, 'unauthorized', 'Sessão expirada. Entre de novo.');
    row.lastSeenAt = this.now();
    this.repo.updatePlayer(row);
    return ok({ player: account(row), save: saveOf(row) });
  }

  async save(token: string | null, body: unknown): Promise<Result> {
    const row = await this.playerFromToken(token);
    if (!row) return fail(401, 'unauthorized', 'Sessão expirada. Entre de novo.');
    if (!isObj(body)) return fail(400, 'invalid', 'Pedido inválido.');
    if (body['adminRevision'] !== row.adminRevision) {
      return fail(409, 'admin-changed', 'Seu progresso foi alterado pelo administrador.', { save: saveOf(row) });
    }
    if (JSON.stringify(body['state'] ?? null).length > MAX_SAVE_BYTES) return fail(413, 'too-large', 'Save grande demais.');
    const parsed = parseState(body['state']);
    if ('errors' in parsed) return fail(400, 'invalid', 'Save inválido.', { details: parsed.errors.slice(0, 20) });
    const t = this.now();
    row.saveJson = JSON.stringify({ state: parsed.state, settings: sanitizeSettings(body['settings']) });
    row.savedAt = t;
    row.lastSeenAt = t;
    row.revision++;
    row.gameVersion = typeof body['gameVersion'] === 'string' ? body['gameVersion'].slice(0, 20) : row.gameVersion;
    applySummary(row, parsed.state);
    this.repo.updatePlayer(row);
    return ok({ revision: row.revision, savedAt: t });
  }

  // ---------------------------------------------------------------- admin

  private configured(): Result | null {
    return this.config.adminPassword ? null : fail(503, 'not-configured', 'Painel sem senha: cadastre ADMIN_PASSWORD no Cloudflare.');
  }

  async adminLogin(body: unknown, ip: string): Promise<Result> {
    const missing = this.configured();
    if (missing) return missing;
    const rateKey = `admin:${ip}`;
    if (this.limited(rateKey, LIMITS.admin)) return fail(429, 'rate-limited', 'Muitas tentativas. Espere 15 minutos.');
    const password = isObj(body) && typeof body['password'] === 'string' ? body['password'] : '';
    if (!(await safeEqual(password, this.config.adminPassword!))) {
      this.countAttempt(rateKey);
      return fail(401, 'unauthorized', 'Senha de administrador incorreta.');
    }
    return ok({ token: await this.openSession('admin', null) });
  }

  private async admin(token: string | null): Promise<Result | null> {
    const missing = this.configured();
    if (missing) return missing;
    return (await this.session(token, 'admin')) ? null : fail(401, 'unauthorized', 'Entre no painel de novo.');
  }

  async adminList(token: string | null, query: string): Promise<Result> {
    const denied = await this.admin(token);
    if (denied) return denied;
    const q = usernameKey(query);
    const rows = this.repo.listPlayers().filter((r) => !q || r.usernameKey.includes(q) || r.id.startsWith(q));
    return ok({ players: rows.map(summaryOf), total: rows.length });
  }

  async adminGet(token: string | null, id: string): Promise<Result> {
    const denied = await this.admin(token);
    if (denied) return denied;
    const row = this.repo.getPlayer(id);
    if (!row) return fail(404, 'not-found', 'Jogador não encontrado.');
    return ok({ ...summaryOf(row), save: saveOf(row) } satisfies PlayerDetail);
  }

  async adminUpdate(token: string | null, id: string, body: unknown): Promise<Result> {
    const denied = await this.admin(token);
    if (denied) return denied;
    const row = this.repo.getPlayer(id);
    if (!row) return fail(404, 'not-found', 'Jogador não encontrado.');
    if (!isObj(body)) return fail(400, 'invalid', 'Pedido inválido.');
    const req = body as AdminUpdateRequest;
    const changed: string[] = [];
    if (req.username !== undefined && req.username.trim() !== row.username) {
      const err = checkUsername(req.username);
      if (err) return fail(400, 'invalid', err);
      const key = usernameKey(req.username);
      const other = this.repo.getPlayerByKey(key);
      if (other && other.id !== row.id) return fail(409, 'taken', 'Esse apelido já está em uso.');
      row.username = req.username.trim();
      row.usernameKey = key;
      changed.push('apelido');
    }
    if (req.newPassword !== undefined && req.newPassword !== '') {
      const err = checkPassword(req.newPassword);
      if (err) return fail(400, 'invalid', err);
      const pw = await newPasswordHash(req.newPassword);
      row.passHash = pw.hash;
      row.passSalt = pw.salt;
      row.passIter = pw.iterations;
      this.repo.deleteSessionsFor(row.id);
      changed.push('senha');
    }
    if (req.state !== undefined) {
      if (JSON.stringify(req.state).length > MAX_SAVE_BYTES) return fail(413, 'too-large', 'Save grande demais.');
      const parsed = parseState(req.state);
      if ('errors' in parsed) return fail(400, 'invalid', 'O estado editado não é válido.', { details: parsed.errors.slice(0, 30) });
      const settings = req.settings !== undefined ? sanitizeSettings(req.settings) : (saveOf(row)?.settings ?? {});
      this.writeAdminSave(row, parsed.state, settings);
      changed.push('progresso');
    }
    this.repo.updatePlayer(row);
    return ok({ ...summaryOf(row), save: saveOf(row), changed });
  }

  private async danger(token: string | null, body: unknown, ip: string): Promise<Result | null> {
    const denied = await this.admin(token);
    if (denied) return denied;
    if (!this.config.resetPassword) return fail(503, 'not-configured', 'Cadastre RESET_PASSWORD no Cloudflare para redefinir ou excluir.');
    const rateKey = `reset:${ip}`;
    if (this.limited(rateKey, LIMITS.reset)) return fail(429, 'rate-limited', 'Muitas tentativas. Espere 15 minutos.');
    const given = isObj(body) && typeof body['resetPassword'] === 'string' ? body['resetPassword'] : '';
    if (!(await safeEqual(given, this.config.resetPassword))) {
      this.countAttempt(rateKey);
      return fail(403, 'forbidden', 'Senha de redefinição incorreta.');
    }
    return null;
  }

  /** Back to a brand-new game (level 1, floor 1, no gold); the account and password stay. */
  async adminReset(token: string | null, id: string, body: unknown, ip: string): Promise<Result> {
    const denied = await this.danger(token, body, ip);
    if (denied) return denied;
    const row = this.repo.getPlayer(id);
    if (!row) return fail(404, 'not-found', 'Jogador não encontrado.');
    this.writeAdminSave(row, createInitialState(), {});
    this.repo.updatePlayer(row);
    return ok({ ...summaryOf(row), save: saveOf(row) });
  }

  async adminDelete(token: string | null, id: string, body: unknown, ip: string): Promise<Result> {
    const denied = await this.danger(token, body, ip);
    if (denied) return denied;
    const row = this.repo.getPlayer(id);
    if (!row) return fail(404, 'not-found', 'Jogador não encontrado.');
    this.repo.deleteSessionsFor(id);
    this.repo.deletePlayer(id);
    return ok({ deleted: id });
  }

  private writeAdminSave(row: PlayerRow, state: GameState, settings: SaveSettings): void {
    const t = this.now();
    row.saveJson = JSON.stringify({ state, settings });
    row.savedAt = t;
    row.revision++;
    row.adminRevision++;
    applySummary(row, state);
  }
}
