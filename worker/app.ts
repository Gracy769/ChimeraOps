import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import type { AppEnv } from './env.ts';
import apps from './routes/apps.ts';
import health from './routes/health.ts';
import hermes from './routes/hermes.ts';
import runtime from './routes/runtime.ts';
import warroom from './routes/warroom.ts';

export const SECURITY_HEADERS: Parameters<typeof secureHeaders>[0] = {
  contentSecurityPolicy: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    fontSrc: ["'self'", 'https://fonts.gstatic.com'],
    imgSrc: ["'self'", 'data:', 'blob:'],
    connectSrc: ["'self'"],
    frameAncestors: ["'none'"],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
  },
  xContentTypeOptions: 'nosniff',
  xFrameOptions: 'DENY',
  referrerPolicy: 'strict-origin-when-cross-origin',
  strictTransportSecurity: 'max-age=15552000; includeSubDomains',
};

/** Runtime-agnostic Hono app: runs on Cloudflare Workers and on Node (see server.ts). */
export function createApp(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  // Security headers on every Worker response. Static assets are covered by public/_headers.
  app.use('*', secureHeaders(SECURITY_HEADERS));

  // The API is same-origin only: no CORS headers are sent, and browser requests that change state
  // from a foreign Origin are refused (blocks cross-site form/fetch abuse of the admin token flow).
  app.use('/api/*', async (c, next) => {
    const origin = c.req.header('origin');
    const method = c.req.method;
    if (origin && method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      const allowed = new Set([
        new URL(c.req.url).origin,
        ...(c.env?.ALLOWED_ORIGINS ?? '')
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean),
      ]);
      if (!allowed.has(origin)) {
        return c.json({ error: 'Cross-origin request refused.' }, 403);
      }
    }
    await next();
  });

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
