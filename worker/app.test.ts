import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createApp } from './app.ts';
import type { Env, KVLike } from './env.ts';
import { checkRateLimit, resetRateLimitMemory } from './lib/rateLimit.ts';

const demoEnv: Env = { DEMO_MODE: 'true', RATE_LIMIT_PER_MIN: '5' };

function post(app: ReturnType<typeof createApp>, path: string, body: unknown, env: Env, ip = '1.1.1.1') {
  return app.request(
    path,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
      body: JSON.stringify(body),
    },
    env
  );
}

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

beforeEach(() => resetRateLimitMemory());

test('GET /api/health reports demo mode without a key', async () => {
  const res = await createApp().request('/api/health', {}, {});
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, service: 'chimeraops-warroom', demoMode: true });
});

test('health reports live mode when a key is configured', async () => {
  const res = await createApp().request('/api/health', {}, { GEMINI_API_KEY: 'real-key' });
  assert.equal(((await res.json()) as { demoMode: boolean }).demoMode, false);
});

test('chat returns 400 when the message is missing', async () => {
  const res = await post(createApp(), '/api/warroom/chat', {}, demoEnv);
  assert.equal(res.status, 400);
});

test('analyze and diagnose validate required fields', async () => {
  const app = createApp();
  assert.equal((await post(app, '/api/warroom/analyze', {}, demoEnv)).status, 400);
  assert.equal((await post(app, '/api/warroom/diagnose', {}, demoEnv, '2.2.2.2')).status, 400);
});

test('dispatch requires provider and title', async () => {
  const res = await post(createApp(), '/api/apps/dispatch', { provider: 'slack' }, demoEnv);
  assert.equal(res.status, 400);
});

test('hermes install rejects non-allowlisted URLs', async () => {
  const res = await post(createApp(), '/api/hermes/install', { urlOrSlug: 'https://evil.example.com/x' }, demoEnv);
  assert.equal(res.status, 400);
});

test('rate limiter returns 429 JSON after the limit', async () => {
  const app = createApp();
  for (let i = 0; i < 5; i++) {
    const ok = await post(app, '/api/warroom/chat', { message: 'hi' }, demoEnv);
    assert.equal(ok.status, 200);
  }
  const blocked = await post(app, '/api/warroom/chat', { message: 'hi' }, demoEnv);
  assert.equal(blocked.status, 429);
  const body = (await blocked.json()) as { error: string };
  assert.match(body.error, /Rate limit exceeded \(5 requests\/min\)/);

  // other clients are unaffected
  const other = await post(app, '/api/warroom/chat', { message: 'hi' }, demoEnv, '9.9.9.9');
  assert.equal(other.status, 200);
});

test('KV-backed limiter shares state and expires old entries', async () => {
  const kv = memoryKv();
  const env: Env = { RATE_LIMIT_PER_MIN: '5', KV: kv };
  const t0 = 1_000_000;
  for (let i = 0; i < 5; i++) {
    assert.equal((await checkRateLimit(env, 'ip', t0 + i)).allowed, true);
  }
  assert.equal((await checkRateLimit(env, 'ip', t0 + 10)).allowed, false);
  assert.ok(kv.store.has('rl:ip'));
  assert.equal((await checkRateLimit(env, 'ip', t0 + 61_000)).allowed, true);
});

test('limiter falls back to memory when KV throws', async () => {
  const broken: KVLike = {
    async get() {
      throw new Error('kv down');
    },
    async put() {
      throw new Error('kv down');
    },
  };
  const env: Env = { RATE_LIMIT_PER_MIN: '5', KV: broken };
  for (let i = 0; i < 5; i++) {
    assert.equal((await checkRateLimit(env, 'ip2', i + 1)).allowed, true);
  }
  assert.equal((await checkRateLimit(env, 'ip2', 10)).allowed, false);
});

test('execute-stream validates empty prompts via an SSE error event', async () => {
  const res = await post(createApp(), '/api/warroom/execute-stream', { prompt: '  ' }, demoEnv);
  assert.match(res.headers.get('content-type') ?? '', /text\/event-stream/);
  const text = await res.text();
  assert.match(text, /^event: error\ndata: \{"error":"Enter a prompt/);
});

test('execute-stream streams demo events with the SSE wire format', async () => {
  const res = await post(createApp(), '/api/warroom/execute-stream', { prompt: 'hello' }, demoEnv);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /text\/event-stream/);
  assert.match(res.headers.get('cache-control') ?? '', /no-cache/);
  const text = await res.text();
  const events = text.split('\n\n').filter(Boolean);
  for (const block of events) {
    assert.match(block, /^event: [a-z_]+\ndata: \{.*\}$/s);
  }
  const names = events.map((b) => b.split('\n')[0].slice(7));
  assert.equal(names[0], 'mode');
  assert.match(events[0], /"label":"RECORDED REPLAY"/);
  assert.equal(names[1], 'route');
  assert.equal(names.at(-1), 'deliverable');
  assert.ok(names.includes('node_done'));
});

test('unknown API paths return JSON 404', async () => {
  const res = await createApp().request('/api/nope', {}, {});
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'Not found' });
});

test('non-API paths are delegated to the ASSETS binding', async () => {
  const env: Env = {
    ASSETS: { fetch: async () => new Response('<html>spa</html>', { status: 200 }) },
  };
  const res = await createApp().request('/some/route', {}, env);
  assert.equal(await res.text(), '<html>spa</html>');
});
