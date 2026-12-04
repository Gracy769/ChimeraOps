import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { createApp } from './app.ts';
import type { Env } from './env.ts';
import { readCapped, runInE2bSandbox, MAX_STREAM_BYTES } from './integrations/e2b.ts';
import { createGithubPullRequest } from './integrations/github.ts';
import type { FetchLike } from './integrations/types.ts';
import { fetchSkillMarkdownWithSafeRedirect } from './lib/hermes.ts';
import { resetRateLimitMemory } from './lib/rateLimit.ts';
import { setSseHeartbeatMsForTests } from './routes/warroom.ts';
import { createFakeD1 } from './services/fakeD1.ts';
import { buildCacheKey, resetSemanticCacheMemory } from './services/semanticCache.ts';
import { executeEndpointProbeLive } from '../src/warroom/warRoomEngine.ts';

beforeEach(() => {
  resetRateLimitMemory();
  resetSemanticCacheMemory();
});

const CLIENT = 'client-aaaaaaaaaaaaaaaa';
let ip = 0;
const post = (path: string, body: unknown, env: Env, extra: Record<string, string> = {}) =>
  createApp().request(
    path,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': `8.8.8.${++ip}`, ...extra },
      body: JSON.stringify(body),
    },
    env
  );

// 2: E2B output cap enforced while reading
test('e2b: readCapped cancels the stream once the cap is exceeded', async () => {
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      controller.enqueue(new Uint8Array(1000));
    },
    cancel() {
      cancelled = true;
    },
  });
  const r = await readCapped(new Response(stream), 5000);
  assert.equal(r.exceeded, true);
  assert.equal(cancelled, true);
});

test('e2b: an oversized output stream fails the run and still kills the sandbox', async () => {
  let deleted = false;
  const fetchImpl: FetchLike = async (url, init) => {
    if (init?.method === 'POST' && url.endsWith('/sandboxes')) {
      return new Response(JSON.stringify({ sandboxID: 's1' }), { status: 201 });
    }
    if (url.includes('process.Process/Start')) {
      return new Response(new Uint8Array(MAX_STREAM_BYTES + 10) as unknown as BodyInit, { status: 200 });
    }
    if (init?.method === 'DELETE') {
      deleted = true;
      return new Response(null, { status: 204 });
    }
    return new Response('{}', { status: 404 });
  };
  const res = await runInE2bSandbox({ apiKey: 'k' }, { code: 'yes' }, fetchImpl);
  assert.equal(res.status, 'failed');
  assert.match(res.detail, /exceeded/);
  assert.equal(deleted, true);
});

// 3: GitHub is artifact only and says so
test('github: PR body and detail label the dispatch as artifact only', async () => {
  const bodies: any[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    if (init?.body) bodies.push(JSON.parse(String(init.body)));
    if (url.endsWith('/repos/a/b')) return new Response('{"default_branch":"main"}');
    if (url.includes('/git/ref/')) return new Response('{"object":{"sha":"x"}}');
    if (url.endsWith('/pulls')) return new Response('{"html_url":"https://github.com/a/b/pull/1","number":1}', { status: 201 });
    return new Response('{}', { status: 201 });
  };
  const r = await createGithubPullRequest(
    { token: 't', allowedRepos: 'a/b' },
    { title: 't', summary: 's', codeSnippet: 'diff', target: 'a/b' },
    fetchImpl
  );
  assert.equal(r.status, 'delivered');
  assert.match(r.detail ?? '', /Artifact only/);
  assert.match(bodies.at(-1).body, /Artifact only/);
  assert.match(bodies.at(-1).body, /git apply/);
});

// 4 + 11: probe gating and validation
test('probe: a custom PROBE_BASE_URL needs the admin token', async () => {
  const realFetch = globalThis.fetch;
  const hits: string[] = [];
  globalThis.fetch = (async (url: string) => {
    hits.push(String(url));
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
  try {
    const body = { incidentId: 'checkout-tax-crash', patched: false };
    const base = { PROBE_BASE_URL: 'https://svc.example.com' };
    assert.equal((await post('/api/probe', body, base)).status, 403);
    assert.equal((await post('/api/probe', body, { ...base, ADMIN_TOKEN: 'secret' })).status, 401);
    assert.equal(hits.length, 0);
    const ok = await post('/api/probe', body, { ...base, ADMIN_TOKEN: 'secret' }, { 'x-admin-token': 'secret' });
    assert.equal(ok.status, 200);
    assert.ok(hits.length > 0);
    // The built-in demo target stays open.
    assert.equal((await post('/api/probe', body, {})).status, 200);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('probe: empty or unknown endpointIds is a 400, and prototype keys are not incident ids', async () => {
  const id = 'checkout-tax-crash';
  assert.equal((await post('/api/probe', { incidentId: id, endpointIds: [] }, {})).status, 400);
  assert.equal((await post('/api/probe', { incidentId: id, endpointIds: ['nope'] }, {})).status, 400);
  assert.equal((await post('/api/probe', { incidentId: 'constructor' }, {})).status, 400);
});

// 8: probe timeout
test('probe: a hanging target is aborted by the timeout', async () => {
  const r = await executeEndpointProbeLive('checkout-tax-crash', false, 'checkout-reserve' as never, {
    baseUrl: 'http://hang.internal',
    timeoutMs: 20,
    fetchImpl: (_url, init) =>
      new Promise((_res, rej) => {
        // AbortSignal.timeout timers are unref'd, so keep the event loop alive for the test.
        const keepAlive = setTimeout(() => undefined, 1000);
        init?.signal?.addEventListener('abort', () => {
          clearTimeout(keepAlive);
          rej(new Error('aborted'));
        });
      }),
  });
  assert.equal(r.ok, false);
  assert.equal(r.httpStatus, 0);
});

// 9: generic 500
test('error handler returns a generic 500 and does not leak the message', async () => {
  const app = createApp();
  app.get('/api/boom', () => {
    throw new Error('db password is hunter2');
  });
  const log = console.error;
  console.error = () => undefined;
  try {
    const res = await app.request('/api/boom');
    assert.equal(res.status, 500);
    const text = await res.text();
    assert.ok(!text.includes('hunter2'));
  } finally {
    console.error = log;
  }
});

// 10: redirect hop keeps the timeout signal
test('hermes: the redirect follow-up fetch carries the abort signal', async () => {
  const realFetch = globalThis.fetch;
  const signals: Array<AbortSignal | null | undefined> = [];
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    signals.push(init?.signal);
    if (signals.length === 1) {
      return new Response(null, {
        status: 302,
        headers: { location: 'https://raw.githubusercontent.com/a/b/main/SKILL.md' },
      });
    }
    return new Response('# skill', { status: 200 });
  }) as typeof fetch;
  try {
    const r = await fetchSkillMarkdownWithSafeRedirect('https://raw.githubusercontent.com/a/b/main/SKILL.md');
    assert.equal(r.ok, true);
    assert.equal(signals.length, 2);
    assert.ok(signals[1], 'second request has a signal');
    assert.equal(signals[0], signals[1]);
  } finally {
    globalThis.fetch = realFetch;
  }
});

// 12 + 7: conversation fields
test('conversations: incident association, kind, workId and work payload persist', async () => {
  const env: Env = { DB: createFakeD1() };
  const put = (id: string, extra: Record<string, unknown>) =>
    createApp().request(
      `/api/conversations/${id}`,
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json', 'x-chimera-client': CLIENT, 'cf-connecting-ip': `7.7.7.${++ip}` },
        body: JSON.stringify({ title: 'T', messages: [], ...extra }),
      },
      env
    );
  assert.equal((await put('c1', { incidentId: 'not-real', kind: 'incident' })).status, 200);
  const work = { id: 'work-1', prompt: 'Investigate', finalOutput: 'Fixed' };
  assert.equal(
    (await put('c2', { incidentId: null, kind: 'real', workId: 'work-1', work })).status,
    200
  );
  const list = (await (
    await createApp().request('/api/conversations', { headers: { 'x-chimera-client': CLIENT } }, env)
  ).json()) as any;
  const byId = Object.fromEntries(list.conversations.map((c: any) => [c.id, c]));
  assert.equal(byId.c1.incidentId, null);
  assert.equal(byId.c1.kind, 'incident');
  assert.equal(byId.c2.incidentId, null);
  assert.equal(byId.c2.workId, 'work-1');
  assert.deepEqual(byId.c2.work, work);
});

// 13: SSE heartbeat
test('execute-stream emits keep-alive comment frames while running', async () => {
  setSseHeartbeatMsForTests(5);
  try {
    const res = await post('/api/warroom/execute-stream', { prompt: 'diagnose the checkout crash' }, {});
    const text = await res.text();
    assert.match(text, /^: keep-alive$/m);
  } finally {
    setSseHeartbeatMsForTests(15_000);
  }
});

// 14 + 16: cache key covers every output-affecting input
test('cache key changes with history, optimizer settings and context fields', async () => {
  const base = { prompt: 'p' };
  const a = await buildCacheKey(base);
  assert.notEqual(a, await buildCacheKey({ ...base, extra: { history: [['user', 'hi']], optimizer: null } }));
  assert.notEqual(
    await buildCacheKey({ ...base, extra: { optimizer: { cavemanLevel: 'full' } } }),
    await buildCacheKey({ ...base, extra: { optimizer: { cavemanLevel: 'off' } } })
  );
  assert.notEqual(
    await buildCacheKey({ ...base, extra: { affectedFile: 'a.ts', livePatched: false } }),
    await buildCacheKey({ ...base, extra: { affectedFile: 'a.ts', livePatched: true } })
  );
});

// 15: live failure is explicit
test('analyze and diagnose return 502, not a canned 200, when the live call fails', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error('network down');
  }) as typeof fetch;
  const log = console.error;
  console.error = () => undefined;
  try {
    const env: Env = { GEMINI_API_KEY: 'real-key' };
    const analyze = await post('/api/warroom/analyze', { incidentTitle: 't', stackTrace: 's' }, env);
    assert.equal(analyze.status, 502);
    const diagnose = await post('/api/warroom/diagnose', { bugDescription: 'x' }, env);
    assert.equal(diagnose.status, 502);
  } finally {
    globalThis.fetch = realFetch;
    console.error = log;
  }
});

test('recorded replay audit is explicitly marked', async () => {
  const j = (await (await post('/api/warroom/analyze', { incidentTitle: 't', stackTrace: 's' }, {})).json()) as any;
  assert.equal(j.mode, 'recorded_replay');
});

// 17: documented Node prerequisite
test('node >= 22.12 is declared in package.json, .nvmrc and README', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.engines.node, '>=22.12');
  assert.match(readFileSync(new URL('../.nvmrc', import.meta.url), 'utf8'), /^22/);
  assert.match(readFileSync(new URL('../README.md', import.meta.url), 'utf8'), /Node\.js\*\* 22\.12\+/);
});

// v1 review follow-ups
test('probe: a custom PROBE_BASE_URL uses the sensitive rate bucket', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{}', { status: 200 })) as typeof fetch;
  try {
    const env: Env = { PROBE_BASE_URL: 'https://svc.example.com', ADMIN_TOKEN: 'secret', SENSITIVE_RATE_LIMIT_PER_MIN: '2' };
    const send = () =>
      createApp().request(
        '/api/probe',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'cf-connecting-ip': '5.5.5.5', 'x-admin-token': 'secret' },
          body: JSON.stringify({ incidentId: 'checkout-tax-crash' }),
        },
        env
      );
    assert.equal((await send()).status, 200);
    assert.equal((await send()).status, 200);
    assert.equal((await send()).status, 429);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('hermes routes do not echo internal error text', async () => {
  const realFetch = globalThis.fetch;
  const realError = console.error;
  globalThis.fetch = (async () => {
    throw new Error('internal-secret-detail');
  }) as typeof fetch;
  console.error = () => undefined;
  try {
    const res = await post(
      '/api/hermes/install',
      { urlOrSlug: 'nousresearch/hermes-agent/skills/x/SKILL.md' },
      {}
    );
    const text = await res.text();
    assert.equal(res.status, 502);
    assert.doesNotMatch(text, /internal-secret-detail/);
  } finally {
    globalThis.fetch = realFetch;
    console.error = realError;
  }
});
