import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createApp } from './app.ts';
import type { Env, KVLike } from './env.ts';
import { resetRateLimitMemory } from './lib/rateLimit.ts';
import { createFakeD1 } from './services/fakeD1.ts';
import { buildCacheKey, resetSemanticCacheMemory, SemanticCache } from './services/semanticCache.ts';
import { executeEndpointProbeLive } from '../src/warroom/warRoomEngine.ts';
import type { EndpointId, IncidentId } from '../src/warroom/types.ts';

beforeEach(() => {
  resetRateLimitMemory();
  resetSemanticCacheMemory();
});

const CLIENT = 'client-aaaaaaaaaaaaaaaa';
let ipCounter = 0;
const post = (app: ReturnType<typeof createApp>, path: string, body: unknown, env: Env, extra: Record<string, string> = {}) =>
  app.request(
    path,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': `9.9.9.${++ipCounter}`, ...extra },
      body: JSON.stringify(body),
    },
    env
  );

function memoryKv(): KVLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    async get(k) {
      return store.get(k) ?? null;
    },
    async put(k, v) {
      store.set(k, v);
    },
  };
}

// ── endpoint probes against the real demo target handlers ─────────────────────────────────────
const probeVia = (id: IncidentId, patched: boolean, endpoint: EndpointId) => {
  const app = createApp();
  return executeEndpointProbeLive(id, patched, endpoint, {
    baseUrl: 'http://t.internal/api/demo-target',
    fetchImpl: (url, init) => Promise.resolve(app.fetch(new Request(url, init), {})),
  });
};

test('INC-0304 really throws a TypeError until patched', async () => {
  const bad = await probeVia('checkout-tax-crash', false, 'checkout-charge');
  assert.equal(bad.ok, false);
  assert.equal(bad.httpStatus, 500);
  assert.equal(bad.source, 'live');
  assert.match(bad.errorTitle ?? '', /TypeError.*regionRate/);
  const good = await probeVia('checkout-tax-crash', true, 'checkout-charge');
  assert.equal(good.ok, true);
  assert.match(good.responseJson, /"taxRateApplied": 0.08/);
});

test('INC-0419 exhausts the pool when connections leak', async () => {
  const bad = await probeVia('neon-pool-leak', false, 'orders-reserve');
  assert.equal(bad.httpStatus, 503);
  assert.match(bad.responseJson, /"checkedOut": 20/);
  assert.equal((await probeVia('neon-pool-leak', true, 'orders-reserve')).ok, true);
});

test('INC-0512 serves a stale price until the cache key is fixed', async () => {
  const bad = await probeVia('redis-cache-poison', false, 'pricing-quote');
  assert.equal(bad.httpStatus, 409);
  assert.match(bad.responseJson, /"cachedUsd": 420/);
  const good = await probeVia('redis-cache-poison', true, 'pricing-quote');
  assert.equal(good.ok, true);
  assert.match(good.responseJson, /"quotedUsd": 294/);
});

test('other incidents leave unrelated endpoints healthy', async () => {
  assert.equal((await probeVia('neon-pool-leak', false, 'checkout-charge')).ok, true);
  assert.equal((await probeVia('checkout-tax-crash', false, 'auth-session')).ok, true);
  assert.equal((await probeVia('checkout-tax-crash', false, 'catalog-search')).ok, true);
});

test('live probe reports exactly what the injected fetch returns, and network errors', async () => {
  const seen: string[] = [];
  const r = await executeEndpointProbeLive('checkout-tax-crash', false, 'catalog-search', {
    baseUrl: 'https://prod.example.com/',
    fetchImpl: async (url, init) => {
      seen.push(`${init?.method} ${url}`);
      return new Response('{"x":1}', { status: 418 });
    },
  });
  assert.deepEqual(seen, ['GET https://prod.example.com/api/catalog/search?q=gateway']);
  assert.equal(r.httpStatus, 418);
  assert.equal(r.ok, false);

  const down = await executeEndpointProbeLive('checkout-tax-crash', false, 'auth-session', {
    baseUrl: 'https://x',
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  assert.equal(down.httpStatus, 0);
  assert.match(down.errorTitle ?? '', /ECONNREFUSED/);
});

test('POST /api/probe returns live results and persists a run when D1 is bound', async () => {
  const DB = createFakeD1();
  const env: Env = { DB };
  const res = await post(createApp(), '/api/probe', { incidentId: 'checkout-tax-crash', patched: false }, env, {
    'x-chimera-client': CLIENT,
  });
  const body = (await res.json()) as { target: string; results: Array<{ ok: boolean; source: string }> };
  assert.equal(body.target, 'self-hosted-demo');
  assert.equal(body.results.length, 5);
  assert.ok(body.results.every((r) => r.source === 'live'));
  assert.equal(body.results.filter((r) => !r.ok).length, 1);

  const runs = await createApp().request('/api/incidents/runs', { headers: { 'x-chimera-client': CLIENT } }, env);
  const j = (await runs.json()) as { runs: Array<{ allHealthy: boolean }> };
  assert.equal(j.runs.length, 1);
  assert.equal(j.runs[0].allHealthy, false);
});

test('POST /api/probe uses PROBE_BASE_URL through global fetch when set', async () => {
  const original = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (u: string) => {
    urls.push(String(u));
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
  try {
    const res = await post(createApp(), '/api/probe', { incidentId: 'neon-pool-leak', endpointIds: ['auth-session'] }, {
      PROBE_BASE_URL: 'https://svc.example.com',
      ADMIN_TOKEN: 'tok',
    }, { 'x-admin-token': 'tok' });
    assert.equal(((await res.json()) as { target: string }).target, 'custom');
    assert.deepEqual(urls, ['https://svc.example.com/api/auth/session']);
  } finally {
    globalThis.fetch = original;
  }
});

test('POST /api/probe rejects unknown incidents', async () => {
  assert.equal((await post(createApp(), '/api/probe', { incidentId: 'nope' }, {})).status, 400);
});

// ── sandbox, branch, status ───────────────────────────────────────────────────────────────────
test('sandbox and branch routes say not configured instead of faking success', async () => {
  const app = createApp();
  const sbx = await post(app, '/api/sandbox/run', { code: 'echo hi' }, {});
  assert.equal(((await sbx.json()) as { status: string }).status, 'not_configured');
  const br = await post(app, '/api/db/branch', { name: 'x' }, {});
  assert.equal(((await br.json()) as { status: string }).status, 'not_configured');
  assert.equal((await post(app, '/api/sandbox/run', {}, {})).status, 400);
});

const configured: Env = { E2B_API_KEY: 'e', NEON_API_KEY: 'n', NEON_PROJECT_ID: 'p', GITHUB_TOKEN: 't', GITHUB_ALLOWED_REPOS: 'a/b' };

test('credential routes fail closed when ADMIN_TOKEN is unset', async () => {
  const app = createApp();
  for (const [path, body] of [
    ['/api/sandbox/run', { code: 'echo hi' }],
    ['/api/db/branch', { name: 'x' }],
    ['/api/apps/dispatch', { provider: 'github', title: 't', target: 'a/b' }],
  ] as const) {
    const res = await post(app, path, body, configured, { 'x-admin-token': 'anything' });
    assert.equal(res.status, 403, path);
    assert.equal(((await res.json()) as any).status, 'admin_not_configured');
  }
});

test('credential routes reject missing or wrong tokens and accept the right one', async () => {
  const env: Env = { ...configured, ADMIN_TOKEN: 'secret-token' };
  const app = createApp();
  const none = await post(app, '/api/sandbox/run', { code: 'echo hi' }, env);
  assert.equal(none.status, 401);
  assert.equal(((await none.json()) as any).status, 'unauthorized');
  assert.equal((await post(app, '/api/db/branch', {}, env, { 'x-admin-token': 'nope' })).status, 401);
  assert.equal((await post(app, '/api/apps/dispatch', { provider: 'linear', title: 't' }, { ...env, LINEAR_API_KEY: 'l' })).status, 401);

  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{}', { status: 500 })) as typeof fetch;
  try {
    const bearer = await post(app, '/api/db/branch', {}, env, { authorization: 'Bearer secret-token' });
    assert.notEqual(bearer.status, 401);
    assert.notEqual(bearer.status, 403);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('sensitive routes use a separate, lower rate limit', async () => {
  const env: Env = { ...configured, ADMIN_TOKEN: 't', SENSITIVE_RATE_LIMIT_PER_MIN: '2' };
  const app = createApp();
  const ip = { 'cf-connecting-ip': '7.7.7.7', 'x-admin-token': 't' };
  const codes: number[] = [];
  for (let i = 0; i < 3; i++) codes.push((await post(app, '/api/sandbox/run', {}, env, ip)).status);
  assert.deepEqual(codes, [400, 400, 429]);
  // The default bucket for other routes is unaffected.
  assert.equal((await post(app, '/api/probe', { incidentId: 'nope' }, env, ip)).status, 400);
});

test('request bodies over 1 MB are rejected even without Content-Length', async () => {
  const big = JSON.stringify({ code: 'x'.repeat(1_100_000) });
  const stream = new ReadableStream({
    start(ctl) {
      ctl.enqueue(new TextEncoder().encode(big));
      ctl.close();
    },
  });
  const res = await createApp().request(
    '/api/sandbox/run',
    { method: 'POST', body: stream, headers: { 'content-type': 'application/json', 'transfer-encoding': 'chunked' }, duplex: 'half' } as RequestInit,
    {}
  );
  assert.equal(res.status, 413);
});

test('hermes marketplace refresh is rate limited', async () => {
  const app = createApp();
  const env: Env = { RATE_LIMIT_PER_MIN: '5' };
  const codes: number[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('[]', { status: 500 })) as typeof fetch;
  try {
    for (let i = 0; i < 7; i++) {
      const res = await app.request('/api/hermes/marketplace?refresh=1', { headers: { 'cf-connecting-ip': '6.6.6.6' } }, env);
      codes.push(res.status);
    }
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.ok(codes.includes(429));
});

test('runtime status reports honest modes', async () => {
  const off = (await (await createApp().request('/api/runtime/status', {}, {})).json()) as any;
  assert.equal(off.gemini.mode, 'recorded_replay');
  assert.equal(off.e2b.configured, false);
  assert.equal(off.d1.configured, false);
  assert.equal(off.cache.kind, 'memory-normalized-prompt');
  const on = (await (
    await createApp().request('/api/runtime/status', {}, { GEMINI_API_KEY: 'k', E2B_API_KEY: 'e', KV: memoryKv(), DB: createFakeD1() })
  ).json()) as any;
  assert.equal(on.gemini.mode, 'live');
  assert.equal(on.e2b.configured, true);
  assert.equal(on.cache.kind, 'kv-normalized-prompt');
  assert.ok(!JSON.stringify(on).includes('"e"'));
});

// ── D1 routes ─────────────────────────────────────────────────────────────────────────────────
test('conversation routes need D1 and a client id, then persist', async () => {
  const app = createApp();
  assert.equal((await app.request('/api/conversations', {}, {})).status, 503);
  const env: Env = { DB: createFakeD1() };
  assert.equal((await app.request('/api/conversations', {}, env)).status, 400);

  const put = await app.request(
    '/api/conversations/c-1',
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json', 'x-chimera-client': CLIENT },
      body: JSON.stringify({ title: 'T', messages: [{ id: 'a', agent: 'user', body: 'hello' }] }),
    },
    env
  );
  assert.equal(put.status, 200);
  const list = (await (await app.request('/api/conversations', { headers: { 'x-chimera-client': CLIENT } }, env)).json()) as any;
  assert.equal(list.conversations[0].messages[0].body, 'hello');
  const other = (await (await app.request('/api/conversations', { headers: { 'x-chimera-client': 'client-bbbbbbbbbbbbbbbb' } }, env)).json()) as any;
  assert.deepEqual(other.conversations, []);
});

test('dispatch stores a receipt in D1 when bound', async () => {
  const env: Env = { DB: createFakeD1() };
  const res = await post(createApp(), '/api/apps/dispatch', { provider: 'slack', title: 't' }, env, { 'x-chimera-client': CLIENT });
  const receipt = (await res.json()) as { dispatchId: string; status: string };
  assert.equal(receipt.status, 'not_configured');
  const r = (await (await createApp().request('/api/dispatch/receipts', { headers: { 'x-chimera-client': CLIENT } }, env)).json()) as any;
  assert.equal(r.receipts[0].dispatchId, receipt.dispatchId);
});

// ── cache wiring on the live path ─────────────────────────────────────────────────────────────
test('chat: second identical live request is a cache hit with no model call', async () => {
  const kv = memoryKv();
  const env: Env = { GEMINI_API_KEY: 'real-key', KV: kv };
  const body = { message: 'Why is checkout failing?' };
  // Seed what a live call would have stored, so the test needs no network.
  const cache = new SemanticCache(kv);
  const key = await buildCacheKey({
    prompt: `chat|||${body.message}`,
    extra: { affectedFile: null, livePatched: false },
  });
  await cache.store(key, body.message, [{ event: 'chat', payload: { reply: 'cached reply', assignedAgent: 'investigator', dispatchNote: '' } }]);

  const res = await post(createApp(), '/api/warroom/chat', { message: 'why is checkout failing' }, env);
  const j = (await res.json()) as { reply: string; cached: boolean; mode: string };
  assert.equal(j.cached, true);
  assert.equal(j.reply, 'cached reply');
  assert.equal(j.mode, 'live');

  const stats = (await (await createApp().request('/api/cache/stats', {}, env)).json()) as any;
  assert.equal(stats.hits, 1);
  assert.equal(stats.embeddings, false);
});

test('execute-stream replays cached events with a cache_hit event on the live path', async () => {
  const kv = memoryKv();
  const env: Env = { GEMINI_API_KEY: 'real-key', KV: kv };
  const key = await buildCacheKey({ prompt: 'build a thing', depthMode: 'fast', extra: { history: [], optimizer: null } });
  await new SemanticCache(kv).store(key, 'build a thing', [
    { event: 'route', payload: { route: { workflow: 'trivial' } } },
    { event: 'deliverable', payload: { finalOutput: 'done' } },
  ]);
  const res = await post(createApp(), '/api/warroom/execute-stream', { prompt: 'Build a thing!', depthMode: 'fast' }, env);
  const text = await res.text();
  const names = text.split('\n\n').filter(Boolean).map((b) => b.split('\n')[0].slice(7));
  assert.deepEqual(names, ['mode', 'cache_hit', 'route', 'deliverable']);
  assert.match(text, /"semantic":false/);
});

test('recorded replay results are never written to the cache', async () => {
  const kv = memoryKv();
  const res = await post(createApp(), '/api/warroom/execute-stream', { prompt: 'hello' }, { DEMO_MODE: 'true', KV: kv });
  await res.text();
  assert.equal([...kv.store.keys()].filter((k) => k.startsWith('sc:v1:')).length, 0);
});
