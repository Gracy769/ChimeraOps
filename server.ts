import 'dotenv/config';
import { createServer } from 'node:http';
import { getRequestListener } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { createApp } from './worker/app.ts';
import type { Env } from './worker/env.ts';
import { isDemoModeEnabled } from './worker/lib/gemini.ts';

/**
 * Thin local entry. All API logic lives in worker/ (shared with the Cloudflare Worker).
 * Dev: API via Hono + Vite middleware for the client. Production preview: API + static dist/.
 */
const env = process.env as unknown as Env;
const api = createApp();

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isDev = process.env.NODE_ENV !== 'production';

  let handler: (req: Request) => Response | Promise<Response>;
  let vite: import('vite').ViteDevServer | undefined;

  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    handler = (req) => api.fetch(req, env);
  } else {
    const web = new Hono();
    web.route('/', api);
    web.use('*', serveStatic({ root: './dist' }));
    web.get('*', serveStatic({ path: './dist/index.html' }));
    handler = (req) => web.fetch(req, env);
  }

  const apiListener = getRequestListener(handler);
  const server = createServer((req, res) => {
    if (vite && !(req.url ?? '').startsWith('/api/')) {
      vite.middlewares(req, res, () => {
        res.statusCode = 404;
        res.end('Not found');
      });
      return;
    }
    void apiListener(req, res);
  });

  server.listen(port, '0.0.0.0', () => {
    console.log(
      `ChimeraOps War Room listening on http://0.0.0.0:${port} (DEMO_MODE=${isDemoModeEnabled(env)})`
    );
  });
}

startServer();
