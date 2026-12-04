import { Hono } from 'hono';
import type { AppEnv } from './env.ts';
import apps from './routes/apps.ts';
import health from './routes/health.ts';
import hermes from './routes/hermes.ts';
import runtime from './routes/runtime.ts';
import warroom from './routes/warroom.ts';

/** Runtime-agnostic Hono app: runs on Cloudflare Workers and on Node (see server.ts). */
export function createApp(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use('/api/*', async (c, next) => {
    // Cap request bodies at 1 MB, matching the previous Express limit.
    const declared = Number(c.req.header('content-length') ?? 0);
    if (declared > 1_000_000) {
      return c.json({ error: 'Request body too large (1 MB max).' }, 413);
    }
    await next();
  });

  app.route('/', health);
  app.route('/', hermes);
  app.route('/', warroom);
  app.route('/', apps);
  app.route('/', runtime);

  app.notFound(async (c) => {
    if (c.req.path.startsWith('/api/')) {
      return c.json({ error: 'Not found' }, 404);
    }
    // Static assets with SPA fallback are normally served by the ASSETS binding before the
    // Worker runs; this covers `run_worker_first` setups and local previews.
    if (c.env?.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return c.text('Not found', 404);
  });

  app.onError((err, c) => {
    const message = err instanceof Error ? err.message : 'Internal error';
    return c.json({ error: message }, 500);
  });

  return app;
}

export const app = createApp();
