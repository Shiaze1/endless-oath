import type { GameState } from '../core/GameState';
import { migrateState } from './migrations';
import { validateGameState } from './validateState';

/**
 * Local save (Phase 2). One versioned envelope per slot in localStorage:
 *
 *   { format, schemaVersion, savedAt, gameVersion, payload: { state, settings } }
 *
 * `state` carries the full GameState (RNG state, journeySeed, record...).
 * Before each write the previous valid save is copied to the backup key, so
 * a corrupted or half-written main save falls back to the last good one.
 * Storage failures (quota, private mode, blocked storage) never break the game:
 * they are reported through `status()`.
 */
export const SAVE_FORMAT = 'endless-oath-save';
export const SAVE_SCHEMA_VERSION = 1;
/** Internal keys keep the stable `ed.` prefix (see docs/BRAND.md). */
export const SAVE_KEY = 'ed.save';
export const BACKUP_KEY = 'ed.save.backup';
/** Unreadable main save kept aside (never deleted automatically) for manual recovery. */
export const CORRUPT_KEY = 'ed.save.corrupt';

import type { SaveSettings } from './settings';
export type { SaveSettings } from './settings';

export interface SaveEnvelope {
  format: typeof SAVE_FORMAT;
  schemaVersion: number;
  /** Epoch milliseconds of the write. */
  savedAt: number;
  gameVersion: string;
  payload: { state: GameState; settings: SaveSettings };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type LoadSource = 'main' | 'backup' | 'none';

export interface LoadResult {
  state: GameState | null;
  settings: SaveSettings;
  savedAt: number | null;
  source: LoadSource;
  /** Human-readable notes (corruption, migration, storage problems). */
  notes: string[];
}

export type SaveResult = { ok: true; savedAt: number } | { ok: false; error: string };

/** Safe accessor: returns null when storage is blocked (some privacy modes throw on access). */
export function browserStorage(): StorageLike | null {
  try {
    const s = window.localStorage;
    const probe = '__ed_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Parses and checks one stored envelope. Returns the migrated state or the reason it was rejected. */
export function readEnvelope(raw: string | null): { ok: true; envelope: SaveEnvelope; migratedFrom: number | null } | { ok: false; error: string } {
  if (raw === null) return { ok: false, error: 'vazio' };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'JSON corrompido' };
  }
  if (!isObj(data) || data['format'] !== SAVE_FORMAT) return { ok: false, error: 'formato desconhecido' };
  const schema = data['schemaVersion'];
  if (typeof schema !== 'number' || !Number.isInteger(schema) || schema < 1) return { ok: false, error: 'versão de esquema inválida' };
  if (schema > SAVE_SCHEMA_VERSION) return { ok: false, error: `save de uma versão mais nova (esquema ${schema})` };
  const savedAt = data['savedAt'];
  if (typeof savedAt !== 'number' || !Number.isFinite(savedAt) || savedAt <= 0) return { ok: false, error: 'data inválida' };
  const payload = data['payload'];
  if (!isObj(payload)) return { ok: false, error: 'conteúdo ausente' };
  const migration = migrateState(payload['state']);
  const problems = validateGameState(migration.state);
  if (problems.length) return { ok: false, error: `estado inválido: ${problems.slice(0, 3).join('; ')}` };
  const settings = isObj(payload['settings']) ? sanitizeSettings(payload['settings']) : {};
  return {
    ok: true,
    envelope: {
      format: SAVE_FORMAT,
      schemaVersion: SAVE_SCHEMA_VERSION,
      savedAt,
      gameVersion: typeof data['gameVersion'] === 'string' ? data['gameVersion'] : '?',
      payload: { state: migration.state as GameState, settings },
    },
    migratedFrom: migration.steps > 0 ? migration.from : null,
  };
}

function sanitizeSettings(s: Record<string, unknown>): SaveSettings {
  const out: SaveSettings = {};
  if (typeof s['ambientQuality'] === 'string') out.ambientQuality = s['ambientQuality'];
  if (typeof s['compact'] === 'boolean') out.compact = s['compact'];
  return out;
}

export class SaveManager {
  private lastSavedAt: number | null = null;
  private lastError: string | null = null;
  private loadNote: string | null = null;
  /** Load notes (backup restored, migration) stay visible for a while after loading. */
  private loadNoteUntil = 0;

  constructor(
    private readonly storage: StorageLike | null,
    private readonly gameVersion: string,
    private readonly now: () => number = () => Date.now(),
  ) {}

  get available(): boolean {
    return this.storage !== null;
  }

  load(): LoadResult {
    if (!this.storage) return { state: null, settings: {}, savedAt: null, source: 'none', notes: ['Armazenamento local bloqueado: o progresso não será salvo.'] };
    const notes: string[] = [];
    const main = readEnvelope(this.safeGet(SAVE_KEY));
    if (main.ok) {
      if (main.migratedFrom !== null) notes.push(`Save migrado da versão ${main.migratedFrom}.`);
      return this.loaded(main.envelope, 'main', notes);
    }
    const hadMain = main.error !== 'vazio';
    if (hadMain) {
      notes.push(`Save principal ignorado (${main.error}).`);
      try {
        const raw = this.storage.getItem(SAVE_KEY);
        if (raw !== null) this.storage.setItem(CORRUPT_KEY, raw);
      } catch {
        /* quota: the copy is best effort */
      }
    }
    const backup = readEnvelope(this.safeGet(BACKUP_KEY));
    if (backup.ok) {
      notes.push('Backup restaurado.');
      return this.loaded(backup.envelope, 'backup', notes);
    }
    if (hadMain) notes.push('Nenhum backup válido: novo jogo iniciado; uma cópia do save danificado foi guardada à parte.');
    this.setLoadNote(notes);
    return { state: null, settings: {}, savedAt: null, source: 'none', notes };
  }

  private loaded(envelope: SaveEnvelope, source: LoadSource, notes: string[]): LoadResult {
    this.lastSavedAt = envelope.savedAt;
    this.setLoadNote(notes);
    return { state: envelope.payload.state, settings: envelope.payload.settings, savedAt: envelope.savedAt, source, notes };
  }

  /** Writes the state (the previous valid save becomes the backup). */
  save(state: GameState, settings: SaveSettings = {}): SaveResult {
    if (!this.storage) return this.fail('armazenamento local bloqueado');
    const problems = validateGameState(state);
    if (problems.length) return this.fail(`estado inválido não foi salvo (${problems[0]})`);
    const savedAt = this.now();
    const envelope: SaveEnvelope = { format: SAVE_FORMAT, schemaVersion: SAVE_SCHEMA_VERSION, savedAt, gameVersion: this.gameVersion, payload: { state, settings } };
    let json: string;
    try {
      json = JSON.stringify(envelope);
    } catch {
      return this.fail('falha ao serializar');
    }
    try {
      const previous = this.storage.getItem(SAVE_KEY);
      if (previous !== null && readEnvelope(previous).ok) this.storage.setItem(BACKUP_KEY, previous);
      this.storage.setItem(SAVE_KEY, json);
    } catch (e) {
      const quota = e instanceof DOMException && (e.name === 'QuotaExceededError' || e.code === 22);
      return this.fail(quota ? 'espaço de armazenamento esgotado' : 'armazenamento indisponível');
    }
    this.lastSavedAt = savedAt;
    this.lastError = null;
    return { ok: true, savedAt };
  }

  /** Deletes main save and backup. */
  clear(): void {
    if (!this.storage) return;
    try {
      this.storage.removeItem(SAVE_KEY);
      this.storage.removeItem(BACKUP_KEY);
    } catch {
      /* storage blocked: nothing to remove */
    }
    this.lastSavedAt = null;
  }

  get savedAt(): number | null {
    return this.lastSavedAt;
  }

  /** Short status line for the footer/settings. */
  status(): string {
    if (!this.storage) return 'Save local indisponível neste navegador';
    if (this.lastError) return `Falha ao salvar: ${this.lastError}`;
    if (this.loadNote && this.now() < this.loadNoteUntil) return this.loadNote;
    if (this.lastSavedAt === null) return 'Save local: ainda não salvo';
    const secs = Math.max(0, Math.round((this.now() - this.lastSavedAt) / 1000));
    return secs < 5 ? 'Salvo agora' : secs < 60 ? `Salvo há ${secs} s` : `Salvo há ${Math.floor(secs / 60)} min`;
  }

  private setLoadNote(notes: string[]): void {
    this.loadNote = notes.join(' ') || null;
    this.loadNoteUntil = this.now() + 60_000;
  }

  private fail(error: string): SaveResult {
    this.lastError = error;
    return { ok: false, error };
  }

  private safeGet(key: string): string | null {
    try {
      return this.storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
}
