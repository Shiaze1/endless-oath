import { describe, expect, it } from 'vitest';
import { createInitialState, GameEngine } from '../src/core/GameEngine';
import { checkPassword, checkUsername, usernameKey, type AuthResponse, type ErrorResponse, type PlayerDetail } from '../src/online/protocol';
import { GameService, type PlayerRow, type Repo, type SessionRow } from '../server/service';

class MemoryRepo implements Repo {
  players = new Map<string, PlayerRow>();
  sessions = new Map<string, SessionRow>();
  getPlayer(id: string) {
    const p = this.players.get(id);
    return p ? { ...p } : null;
  }
  getPlayerByKey(key: string) {
    for (const p of this.players.values()) if (p.usernameKey === key) return { ...p };
    return null;
  }
  listPlayers() {
    return [...this.players.values()].map((p) => ({ ...p }));
  }
  insertPlayer(row: PlayerRow) {
    if (this.getPlayerByKey(row.usernameKey)) throw new Error('UNIQUE');
    this.players.set(row.id, { ...row });
  }
  updatePlayer(row: PlayerRow) {
    this.players.set(row.id, { ...row });
  }
  deletePlayer(id: string) {
    this.players.delete(id);
  }
  putSession(s: SessionRow) {
    this.sessions.set(s.tokenHash, s);
  }
  getSession(h: string) {
    return this.sessions.get(h) ?? null;
  }
  deleteSession(h: string) {
    this.sessions.delete(h);
  }
  deleteSessionsFor(id: string) {
    for (const [k, s] of this.sessions) if (s.playerId === id) this.sessions.delete(k);
  }
  purgeSessions(now: number) {
    for (const [k, s] of this.sessions) if (s.expiresAt <= now) this.sessions.delete(k);
  }
}

const ADMIN = 'admin-secreto';
const RESET = 'reset-secreto';

function setup(now = { t: 1_700_000_000_000 }) {
  const repo = new MemoryRepo();
  const service = new GameService(repo, { adminPassword: ADMIN, resetPassword: RESET }, () => now.t);
  return { repo, service, now };
}

function played(seconds: number) {
  const engine = new GameEngine(createInitialState(42));
  engine.simulate(seconds);
  return engine.state;
}

async function adminToken(service: GameService): Promise<string> {
  const r = await service.adminLogin({ password: ADMIN }, 'ip');
  expect(r.status).toBe(200);
  return (r.body as { token: string }).token;
}

describe('Online — rules', () => {
  it('validates usernames and passwords', () => {
    expect(checkUsername('Nyra_01')).toBeNull();
    expect(checkUsername('ab')).toMatch(/3 a 20/);
    expect(checkUsername('com espaço')).toMatch(/letras/);
    expect(checkPassword('12345')).toMatch(/pelo menos 6/);
    expect(checkPassword('123456')).toBeNull();
    expect(usernameKey('  Dárion ')).toBe(usernameKey('dÁRION'));
  });
});

describe('Online — accounts and saves', () => {
  it('registers with the current progress, logs in and refuses wrong passwords', async () => {
    const { service } = setup();
    const state = played(600);
    const reg = await service.register({ username: 'Nyra', password: 'segredo1', state, settings: { compact: true } }, 'ip');
    expect(reg.status).toBe(201);
    const auth = reg.body as AuthResponse;
    expect(auth.save?.state.hero.level).toBe(state.hero.level);
    expect(auth.save?.settings).toEqual({ compact: true });

    expect((await service.register({ username: 'nyra', password: 'outra123' }, 'ip')).status).toBe(409);
    expect((await service.login({ username: 'NYRA', password: 'errada99' }, 'ip')).status).toBe(401);
    const login = await service.login({ username: 'NYRA', password: 'segredo1' }, 'ip');
    expect(login.status).toBe(200);
    expect((login.body as AuthResponse).player.username).toBe('Nyra');
  });

  it('rate-limits repeated wrong logins', async () => {
    const { service } = setup();
    await service.register({ username: 'Selene', password: 'segredo1' }, 'ip');
    for (let i = 0; i < 10; i++) await service.login({ username: 'Selene', password: 'x'.repeat(8) }, 'ip');
    expect((await service.login({ username: 'Selene', password: 'segredo1' }, 'ip')).status).toBe(429);
  });

  it('stores valid saves, rejects invalid ones and requires a session', async () => {
    const { service } = setup();
    const { token } = (await service.register({ username: 'Darion', password: 'segredo1' }, 'ip')).body as AuthResponse;
    const state = played(300);
    const saved = await service.save(token, { state, settings: {}, gameVersion: '0.4.0', adminRevision: 0 });
    expect(saved.status).toBe(200);
    const bad = await service.save(token, { state: { ...state, hero: { ...state.hero, level: -3 } }, settings: {}, gameVersion: '0.4.0', adminRevision: 0 });
    expect(bad.status).toBe(400);
    expect((bad.body as ErrorResponse).details?.length).toBeGreaterThan(0);
    expect((await service.save('token-falso', { state, settings: {}, gameVersion: '', adminRevision: 0 })).status).toBe(401);
    const me = (await service.me(token)).body as { save: { state: { hero: { level: number } } } };
    expect(me.save.state.hero.level).toBe(state.hero.level);
  });
});

describe('Online — admin panel', () => {
  it('needs the admin password and lists every player with a summary', async () => {
    const { service } = setup();
    await service.register({ username: 'Nyra', password: 'segredo1', state: played(900) }, 'ip');
    await service.register({ username: 'Selene', password: 'segredo1' }, 'ip');
    expect((await service.adminLogin({ password: 'errada' }, 'ip')).status).toBe(401);
    expect((await service.adminList('nada', '')).status).toBe(401);
    const token = await adminToken(service);
    const list = (await service.adminList(token, '')).body as { players: { username: string; level: number }[] };
    expect(list.players.map((p) => p.username).sort()).toEqual(['Nyra', 'Selene']);
    expect(list.players.find((p) => p.username === 'Nyra')!.level).toBeGreaterThan(1);
    const filtered = (await service.adminList(token, 'sel')).body as { players: unknown[] };
    expect(filtered.players).toHaveLength(1);
  });

  it('edits anything; the game is told and adopts the change on its next sync', async () => {
    const { service } = setup();
    const { token, player } = (await service.register({ username: 'Nyra', password: 'segredo1', state: played(300) }, 'ip')).body as AuthResponse;
    const admin = await adminToken(service);
    const detail = (await service.adminGet(admin, player.id)).body as PlayerDetail;
    const edited = structuredClone(detail.save!.state);
    edited.wallet.gold = 99_999;
    const upd = await service.adminUpdate(admin, player.id, { username: 'NyraSombria', state: edited });
    expect(upd.status).toBe(200);
    expect((upd.body as PlayerDetail).gold).toBe(99_999);

    // the player's next save (still on adminRevision 0) is refused with the new save
    const sync = await service.save(token, { state: played(400), settings: {}, gameVersion: '0.4.0', adminRevision: 0 });
    expect(sync.status).toBe(409);
    const err = sync.body as ErrorResponse;
    expect(err.error).toBe('admin-changed');
    expect(err.save?.state.wallet.gold).toBe(99_999);
    expect(err.save?.adminRevision).toBe(1);
    // after adopting it, saves work again
    expect((await service.save(token, { state: err.save!.state, settings: {}, gameVersion: '0.4.0', adminRevision: 1 })).status).toBe(200);
    // invalid edits are refused with the reasons
    const broken = structuredClone(edited);
    broken.dungeon.highestFloor = 0;
    expect((await service.adminUpdate(admin, player.id, { state: broken })).status).toBe(400);
  });

  it('changing a password ends the player sessions', async () => {
    const { service } = setup();
    const { token, player } = (await service.register({ username: 'Nyra', password: 'segredo1' }, 'ip')).body as AuthResponse;
    const admin = await adminToken(service);
    expect((await service.adminUpdate(admin, player.id, { newPassword: 'nova-senha' })).status).toBe(200);
    expect((await service.me(token)).status).toBe(401);
    expect((await service.login({ username: 'Nyra', password: 'nova-senha' }, 'ip')).status).toBe(200);
  });

  it('reset and delete require the separate reset password', async () => {
    const { service } = setup();
    const { token, player } = (await service.register({ username: 'Nyra', password: 'segredo1', state: played(900) }, 'ip')).body as AuthResponse;
    const admin = await adminToken(service);
    expect((await service.adminReset(admin, player.id, { resetPassword: ADMIN }, 'ip')).status).toBe(403);
    const reset = await service.adminReset(admin, player.id, { resetPassword: RESET }, 'ip');
    expect(reset.status).toBe(200);
    const after = reset.body as PlayerDetail;
    expect([after.level, after.floor, after.highestFloor, after.gold, after.username]).toEqual([1, 1, 1, 0, 'Nyra']);
    expect((await service.save(token, { state: played(10), settings: {}, gameVersion: '', adminRevision: 0 })).status).toBe(409);

    expect((await service.adminDelete(admin, player.id, { resetPassword: 'x' }, 'ip')).status).toBe(403);
    expect((await service.adminDelete(admin, player.id, { resetPassword: RESET }, 'ip')).status).toBe(200);
    expect((await service.me(token)).status).toBe(401);
    expect((await service.adminGet(admin, player.id)).status).toBe(404);
  });

  it('without secrets the panel stays closed', async () => {
    const service = new GameService(new MemoryRepo(), {});
    expect((await service.adminLogin({ password: '' }, 'ip')).status).toBe(503);
  });
});
