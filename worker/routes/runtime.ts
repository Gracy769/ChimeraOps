import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../env.ts';
import { INCIDENTS, PRODUCTION_ENDPOINTS } from '../../src/warroom/incidents.ts';
import { executeEndpointProbeLive } from '../../src/warroom/warRoomEngine.ts';
import type { EndpointId, IncidentId } from '../../src/warroom/types.ts';
import { createNeonBranch, deleteNeonBranch } from '../integrations/neon.ts';
import { runInE2bSandbox, type SandboxLanguage } from '../integrations/e2b.ts';
import { getAIProvider, isDemoModeEnabled } from '../lib/gemini.ts';
import { readBody } from '../lib/http.ts';
import { adminDenied, requireAdminWhenConfigured } from '../lib/auth.ts';
import {
  checkRateLimit,
  getClientIp,
  rateLimitMiddleware,
  sensitiveRateLimitMiddleware,
} from '../lib/rateLimit.ts';
import * as db from '../services/db.ts';
import { SemanticCache } from '../services/semanticCache.ts';
import demoTarget from './demoTarget.ts';

const app = new Hono<AppEnv>();
const hostFetch = (input: string, init?: RequestInit) => globalThis.fetch(input, init);

/** Own-property check, so keys like "constructor" or "__proto__" are not accepted. */
function isIncidentId(id: unknown): id is IncidentId {
  return typeof id === 'string' && Object.hasOwn(INCIDENTS, id);
}

/** Opaque per-browser id used to separate visitors in D1. Not authentication. */
function clientId(c: Context<AppEnv>): string | null {
  const id = c.req.header('x-chimera-client')?.trim() ?? '';
  return /^[A-Za-z0-9_-]{16,64}$/.test(id) ? id : null;
}

/** What is real, per capability. Booleans and labels only, never secret values. */
app.get('/api/runtime/status', (c) => {
  const env = c.env ?? {};
  return c.json({
    ai: { provider: getAIProvider(env) },
    gemini: { mode: isDemoModeEnabled(env) ? 'recorded_replay' : 'live' },
    cache: { kind: new SemanticCache(env.KV).kind, persistent: Boolean(env.KV) },
    d1: { configured: Boolean(env.DB) },
    e2b: { configured: Boolean(env.E2B_API_KEY), secret: 'E2B_API_KEY' },
    neon: {
      configured: Boolean(env.NEON_API_KEY && env.NEON_PROJECT_ID),
      secret: 'NEON_API_KEY, NEON_PROJECT_ID',
    },
    admin: { configured: Boolean(env.ADMIN_TOKEN?.trim()), header: 'x-admin-token' },
    probes: { target: env.PROBE_BASE_URL ? 'custom' : 'self-hosted-demo' },
  });
});

app.get('/api/cache/stats', async (c) => {
  const cache = new SemanticCache(c.env?.KV);
  const stats = await cache.stats();
  return c.json({
    kind: cache.kind,
    persistent: Boolean(c.env?.KV),
    embeddings: false,
    note: 'Exact match over a normalized prompt. Not an embedding based semantic cache.',
    ...stats,
  });
});

const e2bGate = requireAdminWhenConfigured((env) => Boolean(env.E2B_API_KEY));
const neonGate = requireAdminWhenConfigured((env) => Boolean(env.NEON_API_KEY && env.NEON_PROJECT_ID));

app.post('/api/sandbox/run', sensitiveRateLimitMiddleware, e2bGate, async (c) => {
  const body = await readBody(c);
  const code = typeof body.code === 'string' ? body.code : '';
  if (!code.trim() || code.length > 10_000) {
    return c.json({ error: 'Provide code to run (1 to 10000 characters).' }, 400);
  }
  const language: SandboxLanguage =
    body.language === 'python' || body.language === 'node' ? body.language : 'bash';
  const result = await runInE2bSandbox(
    { apiKey: c.env?.E2B_API_KEY },
    { code, language, timeoutSec: Number(body.timeoutSec) || undefined },
    hostFetch
  );
  return c.json(result, result.status === 'failed' ? 502 : 200);
});

app.post('/api/db/branch', sensitiveRateLimitMiddleware, neonGate, async (c) => {
  const body = await readBody(c);
  const result = await createNeonBranch(
    { apiKey: c.env?.NEON_API_KEY, projectId: c.env?.NEON_PROJECT_ID },
    {
      name: typeof body.name === 'string' ? body.name : undefined,
      parentId: typeof body.parentId === 'string' ? body.parentId : undefined,
    },
    hostFetch
  );
  return c.json(result, result.status === 'failed' ? 502 : 200);
});

app.delete('/api/db/branch/:id', sensitiveRateLimitMiddleware, neonGate, async (c) => {
  const result = await deleteNeonBranch(
    { apiKey: c.env?.NEON_API_KEY, projectId: c.env?.NEON_PROJECT_ID },
    c.req.param('id'),
    hostFetch
  );
  return c.json(result, result.status === 'failed' ? 502 : 200);
});

app.post('/api/probe', rateLimitMiddleware, async (c) => {
  const env = c.env ?? {};
  const body = await readBody(c);
  const incidentId = body.incidentId as IncidentId;
  if (!isIncidentId(incidentId)) {
    return c.json({ error: 'A valid incidentId is required.' }, 400);
  }
  const patched = body.patched === true;
  const allIds = PRODUCTION_ENDPOINTS.map((e) => e.id);
  const requested: EndpointId[] = Array.isArray(body.endpointIds)
    ? (body.endpointIds.filter((id: unknown) => allIds.includes(id as EndpointId)) as EndpointId[])
    : allIds;
  if (requested.length === 0) {
    return c.json({ error: 'endpointIds must include at least one known endpoint id.' }, 400);
  }

  const custom = env.PROBE_BASE_URL?.trim();
  // Probes against a configured external service send fixed POSTs (for example reserve and
  // session). That is a write-capable action against a real service, so it needs the admin token.
  if (custom) {
    const denied = adminDenied(c);
    if (denied) return denied;
    // Use the low sensitive bucket for write-capable probes of a real service.
    const limited = await checkRateLimit(env, getClientIp(c), Date.now(), 'sensitive');
    if (!limited.allowed) {
      return c.json(
        { error: `Rate limit exceeded (${limited.limit} requests/min). Wait a few seconds and retry.` },
        429
      );
    }
  }
  const baseUrl = custom || 'http://demo-target.internal/api/demo-target';
  // Without PROBE_BASE_URL the Worker calls its own demo handlers in process. This avoids a
  // subrequest to its own hostname, which Workers can reject.
  const fetchImpl = custom
    ? hostFetch
    : (url: string, init?: RequestInit) => Promise.resolve(demoTarget.fetch(new Request(url, init), env));

  const results = await Promise.all(
    requested.map((id) => executeEndpointProbeLive(incidentId, patched, id, { baseUrl, fetchImpl }))
  );

  const owner = clientId(c);
  if (env.DB && owner) {
    try {
      await db.saveIncidentRun(env.DB, owner, {
        id: `RUN-${globalThis.crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        incidentId,
        patched,
        allHealthy: results.every((r) => r.ok),
        probes: results,
        createdAt: new Date().toISOString(),
      });
    } catch {
      // Persistence must not fail the probe.
    }
  }
  return c.json({ target: custom ? 'custom' : 'self-hosted-demo', results });
});

app.route('/', demoTarget);

// ── D1 persistence (needs the DB binding and an x-chimera-client header) ────────────────────────
function requireDb(c: Context<AppEnv>) {
  const database = c.env?.DB;
  const owner = clientId(c);
  if (!database) return { error: c.json({ configured: false, error: 'D1 is not bound (see wrangler.jsonc).' }, 503) } as const;
  if (!owner) return { error: c.json({ error: 'Missing or invalid x-chimera-client header.' }, 400) } as const;
  return { database, owner } as const;
}

app.get('/api/conversations', async (c) => {
  const r = requireDb(c);
  if ('error' in r) return r.error;
  return c.json({ configured: true, conversations: await db.listConversations(r.database, r.owner) });
});

app.put('/api/conversations/:id', rateLimitMiddleware, async (c) => {
  const r = requireDb(c);
  if ('error' in r) return r.error;
  const body = await readBody(c);
  const id = c.req.param('id');
  if (!id || id.length > 120 || typeof body.title !== 'string') {
    return c.json({ error: 'A conversation id and title are required.' }, 400);
  }
  const messages = Array.isArray(body.messages)
    ? body.messages
        .filter((m: any) => m && typeof m.body === 'string')
        .map((m: any, i: number) => ({
          id: String(m.id ?? i),
          role: String(m.role ?? m.agent ?? 'user'),
          handle: typeof m.handle === 'string' ? m.handle : undefined,
          body: m.body,
          timestamp: typeof m.timestamp === 'string' ? m.timestamp : undefined,
        }))
    : [];
  const serializedWork =
    body.work && typeof body.work === 'object' && !Array.isArray(body.work)
      ? JSON.stringify(body.work)
      : null;
  await db.saveConversation(r.database, r.owner, {
    id,
    title: body.title,
    incidentId: isIncidentId(body.incidentId) ? body.incidentId : null,
    kind: body.kind === 'real' || body.kind === 'incident' ? body.kind : null,
    workId: typeof body.workId === 'string' ? body.workId.slice(0, 120) : null,
    work: serializedWork && serializedWork.length <= 100_000 ? body.work : null,
    status: typeof body.status === 'string' ? body.status : 'active',
    updatedAt: new Date().toISOString(),
    messages,
  });
  return c.json({ saved: true });
});

app.delete('/api/conversations/:id', rateLimitMiddleware, async (c) => {
  const r = requireDb(c);
  if ('error' in r) return r.error;
  await db.deleteConversation(r.database, r.owner, c.req.param('id'));
  return c.json({ deleted: true });
});

app.get('/api/incidents/runs', async (c) => {
  const r = requireDb(c);
  if ('error' in r) return r.error;
  return c.json({ configured: true, runs: await db.listIncidentRuns(r.database, r.owner) });
});

app.get('/api/dispatch/receipts', async (c) => {
  const r = requireDb(c);
  if ('error' in r) return r.error;
  return c.json({ configured: true, receipts: await db.listDispatchReceipts(r.database, r.owner) });
});

export default app;
