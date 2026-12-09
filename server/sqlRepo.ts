import type { PlayerRow, Repo, SessionRow } from './service';

/** `Repo` on the Durable Object's SQLite storage. */
export class SqlRepo implements Repo {
  constructor(private readonly sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      username_key TEXT NOT NULL UNIQUE,
      pass_hash TEXT NOT NULL,
      pass_salt TEXT NOT NULL,
      pass_iter INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      last_seen_at INTEGER NOT NULL,
      saved_at INTEGER NOT NULL,
      game_version TEXT NOT NULL,
      revision INTEGER NOT NULL,
      admin_revision INTEGER NOT NULL,
      save_json TEXT,
      level INTEGER NOT NULL,
      floor INTEGER NOT NULL,
      highest_floor INTEGER NOT NULL,
      gold REAL NOT NULL,
      enemies_defeated INTEGER NOT NULL,
      deaths INTEGER NOT NULL,
      play_time_seconds REAL NOT NULL
    )`);
    sql.exec(`CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      player_id TEXT,
      expires_at INTEGER NOT NULL
    )`);
    sql.exec('CREATE INDEX IF NOT EXISTS sessions_player ON sessions (player_id)');
  }

  getPlayer(id: string): PlayerRow | null {
    return this.one('SELECT * FROM players WHERE id = ?', id);
  }

  getPlayerByKey(key: string): PlayerRow | null {
    return this.one('SELECT * FROM players WHERE username_key = ?', key);
  }

  listPlayers(): PlayerRow[] {
    return this.sql
      .exec('SELECT * FROM players ORDER BY last_seen_at DESC')
      .toArray()
      .map((r) => toPlayer(r as Record<string, SqlStorageValue>));
  }

  insertPlayer(p: PlayerRow): void {
    this.sql.exec(
      `INSERT INTO players (id, username, username_key, pass_hash, pass_salt, pass_iter, created_at, last_seen_at, saved_at,
        game_version, revision, admin_revision, save_json, level, floor, highest_floor, gold, enemies_defeated, deaths, play_time_seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...values(p),
    );
  }

  updatePlayer(p: PlayerRow): void {
    const [id, ...rest] = values(p);
    this.sql.exec(
      `UPDATE players SET username = ?, username_key = ?, pass_hash = ?, pass_salt = ?, pass_iter = ?, created_at = ?, last_seen_at = ?,
        saved_at = ?, game_version = ?, revision = ?, admin_revision = ?, save_json = ?, level = ?, floor = ?, highest_floor = ?, gold = ?,
        enemies_defeated = ?, deaths = ?, play_time_seconds = ? WHERE id = ?`,
      ...rest,
      id,
    );
  }

  deletePlayer(id: string): void {
    this.sql.exec('DELETE FROM players WHERE id = ?', id);
  }

  putSession(s: SessionRow): void {
    this.sql.exec('INSERT INTO sessions (token_hash, kind, player_id, expires_at) VALUES (?, ?, ?, ?)', s.tokenHash, s.kind, s.playerId, s.expiresAt);
  }

  getSession(tokenHash: string): SessionRow | null {
    const r = this.sql.exec('SELECT * FROM sessions WHERE token_hash = ?', tokenHash).toArray()[0];
    if (!r) return null;
    return { tokenHash: String(r['token_hash']), kind: r['kind'] === 'admin' ? 'admin' : 'player', playerId: r['player_id'] === null ? null : String(r['player_id']), expiresAt: Number(r['expires_at']) };
  }

  deleteSession(tokenHash: string): void {
    this.sql.exec('DELETE FROM sessions WHERE token_hash = ?', tokenHash);
  }

  deleteSessionsFor(playerId: string): void {
    this.sql.exec('DELETE FROM sessions WHERE player_id = ?', playerId);
  }

  purgeSessions(now: number): void {
    this.sql.exec('DELETE FROM sessions WHERE expires_at <= ?', now);
  }

  private one(query: string, ...args: SqlStorageValue[]): PlayerRow | null {
    const r = this.sql.exec(query, ...args).toArray()[0];
    return r ? toPlayer(r as Record<string, SqlStorageValue>) : null;
  }
}

function values(p: PlayerRow): SqlStorageValue[] {
  return [
    p.id,
    p.username,
    p.usernameKey,
    p.passHash,
    p.passSalt,
    p.passIter,
    p.createdAt,
    p.lastSeenAt,
    p.savedAt,
    p.gameVersion,
    p.revision,
    p.adminRevision,
    p.saveJson,
    p.level,
    p.floor,
    p.highestFloor,
    p.gold,
    p.enemiesDefeated,
    p.deaths,
    p.playTimeSeconds,
  ];
}

function toPlayer(r: Record<string, SqlStorageValue>): PlayerRow {
  return {
    id: String(r['id']),
    username: String(r['username']),
    usernameKey: String(r['username_key']),
    passHash: String(r['pass_hash']),
    passSalt: String(r['pass_salt']),
    passIter: Number(r['pass_iter']),
    createdAt: Number(r['created_at']),
    lastSeenAt: Number(r['last_seen_at']),
    savedAt: Number(r['saved_at']),
    gameVersion: String(r['game_version']),
    revision: Number(r['revision']),
    adminRevision: Number(r['admin_revision']),
    saveJson: r['save_json'] === null ? null : String(r['save_json']),
    level: Number(r['level']),
    floor: Number(r['floor']),
    highestFloor: Number(r['highest_floor']),
    gold: Number(r['gold']),
    enemiesDefeated: Number(r['enemies_defeated']),
    deaths: Number(r['deaths']),
    playTimeSeconds: Number(r['play_time_seconds']),
  };
}
