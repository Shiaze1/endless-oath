import { DurableObject } from 'cloudflare:workers';
import { GameService, fail, type Result } from './service';
import { SqlRepo } from './sqlRepo';

/**
 * Endless Oath Worker. Static files (the game and /admin) are served by the
 * assets layer; only /api/* reaches this code (see wrangler.jsonc). All data
 * lives in one Durable Object with SQLite storage ("GameStore"), which needs
 * no database to be created in the dashboard.
 *
 * Secrets (Cloudflare → Worker → Settings → Variables and Secrets):
 *   ADMIN_PASSWORD  enters the admin panel
 *   RESET_PASSWORD  asked again for every reset/delete of a player
 */
export interface Env {
  GAME: DurableObjectNamespace<GameStore>;
  ASSETS: Fetcher;
  ADMIN_PASSWORD?: string;
  RESET_PASSWORD?: string;
}

const MAX_BODY = 128 * 1024;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const stub = env.GAME.get(env.GAME.idFromName('global'));
    return stub.fetch(request);
  },
} satisfies ExportedHandler<Env>;

export class GameStore extends DurableObject<Env> {
  private readonly service: GameService;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.service = new GameService(new SqlRepo(ctx.storage.sql), {
      adminPassword: env.ADMIN_PASSWORD,
      resetPassword: env.RESET_PASSWORD,
    });
  }

  override async fetch(request: Request): Promise<Response> {
    try {
      return json(await this.route(request));
    } catch (err) {
      console.error('[api]', err);
      return json(fail(500, 'invalid', 'Erro no servidor.'));
    }
  }

  private async route(request: Request): Promise<Result> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '');
    const method = request.method;
    const token = bearer(request);
    const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
    const s = this.service;

    if (method === 'POST' && path === '/api/auth/register') return s.register(await body(request), ip);
    if (method === 'POST' && path === '/api/auth/login') return s.login(await body(request), ip);
    if (method === 'POST' && path === '/api/auth/logout') return s.logout(token);
    if (method === 'GET' && path === '/api/me') return s.me(token);
    if (method === 'PUT' && path === '/api/save') return s.save(token, await body(request));

    if (method === 'POST' && path === '/api/admin/login') return s.adminLogin(await body(request), ip);
    if (method === 'GET' && path === '/api/admin/players') return s.adminList(token, url.searchParams.get('q') ?? '');
    const m = /^\/api\/admin\/players\/([0-9a-f-]{36})(\/reset|\/delete)?$/.exec(path);
    if (m) {
      const id = m[1]!;
      if (method === 'GET' && !m[2]) return s.adminGet(token, id);
      if (method === 'PUT' && !m[2]) return s.adminUpdate(token, id, await body(request));
      if (method === 'POST' && m[2] === '/reset') return s.adminReset(token, id, await body(request), ip);
      if (method === 'POST' && m[2] === '/delete') return s.adminDelete(token, id, await body(request), ip);
    }
    return fail(404, 'not-found', 'Rota inexistente.');
  }
}

function bearer(request: Request): string | null {
  const h = request.headers.get('Authorization') ?? '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() || null : null;
}

async function body(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function json(result: Result): Response {
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
