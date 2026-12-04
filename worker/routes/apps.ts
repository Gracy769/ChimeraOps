import { Hono } from 'hono';
import type { AppEnv } from '../env.ts';
import {
  dispatchIntegration,
  dispatchUsesCredentials,
  integrationStatus,
  PROVIDERS,
} from '../integrations/index.ts';
import type { IntegrationProvider } from '../integrations/types.ts';
import { readBody } from '../lib/http.ts';
import { adminDenied } from '../lib/auth.ts';
import { sensitiveRateLimitMiddleware } from '../lib/rateLimit.ts';
import { saveDispatchReceipt } from '../services/db.ts';

const app = new Hono<AppEnv>();

app.get('/api/integrations/status', (c) =>
  c.json({ ...integrationStatus(c.env ?? {}), admin: { configured: Boolean(c.env?.ADMIN_TOKEN?.trim()) } })
);

app.post('/api/apps/dispatch', sensitiveRateLimitMiddleware, async (c) => {
  const body = await readBody(c);
  const provider = body.provider as IntegrationProvider | undefined;
  const title = typeof body.title === 'string' ? body.title.trim() : '';

  if (!provider || !PROVIDERS.includes(provider) || !title) {
    return c.json({ error: 'A valid provider and a title are required for dispatch.' }, 400);
  }

  const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
  if (dispatchUsesCredentials(provider, c.env ?? {}, str(body.webhookUrl))) {
    const denied = adminDenied(c);
    if (denied) return denied;
  }
  // Resolve fetch at call time so tests can inject a mock via globalThis.fetch.
  const result = await dispatchIntegration(
    provider,
    {
      title,
      summary: str(body.summary),
      codeSnippet: str(body.codeSnippet),
      target: str(body.target),
      webhookUrl: str(body.webhookUrl),
    },
    c.env ?? {},
    (input, init) => globalThis.fetch(input, init)
  );

  const receipt = {
    ...result,
    dispatchId: `DSP-${globalThis.crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    target: str(body.target)?.trim() || null,
    timestamp: new Date().toISOString(),
  };
  const owner = c.req.header('x-chimera-client')?.trim() ?? '';
  if (c.env?.DB && /^[A-Za-z0-9_-]{16,64}$/.test(owner)) {
    try {
      await saveDispatchReceipt(c.env.DB, owner, receipt);
    } catch {
      // Persistence must not change the delivery result.
    }
  }
  return c.json(receipt, result.status === 'failed' ? 502 : 200);
});

export default app;
