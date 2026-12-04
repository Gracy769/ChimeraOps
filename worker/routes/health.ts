import { Hono } from 'hono';
import type { AppEnv } from '../env.ts';
import { isDemoModeEnabled } from '../lib/gemini.ts';

const app = new Hono<AppEnv>();


app.get('/api/health', (c) => {
  const env = c.env;
  return c.json({
    ok: true,
    service: 'chimeraops-warroom',
    demoMode: isDemoModeEnabled(env),
  });
});
export default app;
