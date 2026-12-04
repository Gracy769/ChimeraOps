import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { AppEnv } from './env.ts';
import apps from './routes/apps.ts';
import health from './routes/health.ts';
import hermes from './routes/hermes.ts';
import runtime from './routes/runtime.ts';
import warroom from './routes/warroom.ts';

/** Runtime-agnostic Hono app: runs on Cloudflare Workers and on Node (see server.ts). */
export function createApp(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  // Cap request bodies at 1 MB, enforced on the streamed length (not only Content-Length).
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: 1_000_000,
      onError: (c) => c.json({ error: 'Request body too large (1 MB max).' }, 413),
    })
  );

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
    // Never echo internal error text to the client. Log it server-side only.
    console.error('Unhandled worker error:', err);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}

export const app = createApp();
