import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createApp } from '../app.ts';
import { resetRateLimitMemory } from '../lib/rateLimit.ts';
import { createGithubPullRequest, parseRepo } from './github.ts';
import { createLinearIssue } from './linear.ts';
import { isAllowedWebhook, sendWebhook } from './webhooks.ts';
import type { FetchLike } from './types.ts';

beforeEach(() => resetRateLimitMemory());

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: any;
}

function mockFetch(handler: (c: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fn: FetchLike = async (url, init) => {
    const call: Call = {
      url,
      method: init?.method ?? 'GET',
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(call);
    return handler(call);
  };
  return { fn, calls };
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

const input = { title: 'fix: bug', summary: 'sum', codeSnippet: '--- a\n+++ b', target: 'acme/web' };

test('parseRepo validates owner/repo', () => {
  assert.deepEqual(parseRepo('acme/web'), { owner: 'acme', repo: 'web' });
  assert.equal(parseRepo('acme'), null);
  assert.equal(parseRepo('acme/../x'), null);
  assert.equal(parseRepo('a/b/c'), null);
  assert.equal(parseRepo('acme/..'), null);
});

test('github: not_configured without token, names GITHUB_TOKEN', async () => {
  const { fn, calls } = mockFetch(() => json({}));
  const r = await createGithubPullRequest({}, input, fn);
  assert.equal(r.status, 'not_configured');
  assert.equal(r.missing, 'GITHUB_TOKEN');
  assert.equal(calls.length, 0);
});

test('github: issues the expected REST sequence and returns html_url', async () => {
  const { fn, calls } = mockFetch((c) => {
    if (c.method === 'GET' && c.url.endsWith('/repos/acme/web')) return json({ default_branch: 'trunk' });
    if (c.url.endsWith('/git/ref/heads/trunk')) return json({ object: { sha: 'abc123' } });
    if (c.url.endsWith('/git/refs')) return json({}, 201);
    if (c.method === 'PUT') return json({}, 201);
    if (c.url.endsWith('/pulls')) return json({ html_url: 'https://github.com/acme/web/pull/7', number: 7 }, 201);
    return json({}, 404);
  });
  const r = await createGithubPullRequest({ token: 'ghp_secret', allowedRepos: 'acme/web' }, input, fn, () => 1000);
  assert.equal(r.status, 'delivered');
  assert.equal(r.externalUrl, 'https://github.com/acme/web/pull/7');
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url.replace('https://api.github.com', '')}`),
    [
      'GET /repos/acme/web',
      'GET /repos/acme/web/git/ref/heads/trunk',
      'POST /repos/acme/web/git/refs',
      'PUT /repos/acme/web/contents/.chimeraops/patches/rs.patch',
      'POST /repos/acme/web/pulls',
    ]
  );
  for (const c of calls) assert.equal(c.headers.Authorization, 'Bearer ghp_secret');
  assert.deepEqual(calls[2].body, { ref: 'refs/heads/chimeraops/rs', sha: 'abc123' });
  assert.equal(calls[3].body.branch, 'chimeraops/rs');
  assert.equal(Buffer.from(calls[3].body.content, 'base64').toString(), '--- a\n+++ b\n');
  assert.equal(calls[4].body.base, 'trunk');
  assert.equal(calls[4].body.head, 'chimeraops/rs');
  assert.ok(!JSON.stringify(r).includes('ghp_secret'));
});

test('github: maps API errors to failed without leaking the token', async () => {
  const { fn } = mockFetch(() => new Response('Bad credentials', { status: 401 }));
  const r = await createGithubPullRequest({ token: 'ghp_secret', allowedRepos: 'acme/web' }, input, fn);
  assert.equal(r.status, 'failed');
  assert.match(r.detail, /401/);
  assert.ok(!r.detail.includes('ghp_secret'));
});

test('github: fails closed without GITHUB_ALLOWED_REPOS', async () => {
  const { fn, calls } = mockFetch(() => json({}));
  const r = await createGithubPullRequest({ token: 't' }, input, fn);
  assert.equal(r.status, 'not_configured');
  assert.equal(r.missing, 'GITHUB_ALLOWED_REPOS');
  assert.equal(calls.length, 0);
});

test('github: rejects bad target and repos outside the allowlist before any call', async () => {
  const { fn, calls } = mockFetch(() => json({}));
  assert.equal((await createGithubPullRequest({ token: 't', allowedRepos: 'acme/web' }, { ...input, target: 'nope' }, fn)).status, 'failed');
  const r = await createGithubPullRequest({ token: 't', allowedRepos: 'other/repo' }, input, fn);
  assert.equal(r.status, 'failed');
  assert.equal(calls.length, 0);
});

test('linear: not_configured without key', async () => {
  const r = await createLinearIssue({}, input, mockFetch(() => json({})).fn);
  assert.equal(r.status, 'not_configured');
  assert.equal(r.missing, 'LINEAR_API_KEY');
});

test('linear: looks up team by key then creates issue', async () => {
  const { fn, calls } = mockFetch((c) =>
    c.body.query.includes('teams')
      ? json({ data: { teams: { nodes: [{ id: 't1', key: 'ENG' }, { id: 't2', key: 'OPS' }] } } })
      : json({
          data: { issueCreate: { success: true, issue: { id: 'i', identifier: 'OPS-9', url: 'https://linear.app/x/issue/OPS-9' } } },
        })
  );
  const r = await createLinearIssue({ apiKey: 'lin_secret' }, { ...input, target: 'ops' }, fn);
  assert.equal(r.status, 'delivered');
  assert.equal(r.externalUrl, 'https://linear.app/x/issue/OPS-9');
  assert.equal(calls[0].url, 'https://api.linear.app/graphql');
  assert.equal(calls[0].headers.Authorization, 'lin_secret');
  assert.equal(calls[1].body.variables.input.teamId, 't2');
  assert.ok(!JSON.stringify(r).includes('lin_secret'));
});

test('linear: GraphQL errors and unknown team map to failed', async () => {
  const gqlErr = await createLinearIssue(
    { apiKey: 'k' },
    input,
    mockFetch(() => json({ errors: [{ message: 'Authentication required' }] })).fn
  );
  assert.equal(gqlErr.status, 'failed');
  assert.match(gqlErr.detail, /Authentication required/);
  const noTeam = await createLinearIssue(
    { apiKey: 'k' },
    { ...input, target: 'ZZZ' },
    mockFetch(() => json({ data: { teams: { nodes: [{ id: 't', key: 'ENG' }] } } })).fn
  );
  assert.equal(noTeam.status, 'failed');
});

test('webhook host allowlist', () => {
  assert.ok(isAllowedWebhook('slack', 'https://hooks.slack.com/services/T/B/x'));
  assert.ok(isAllowedWebhook('discord', 'https://discord.com/api/webhooks/1/x'));
  assert.ok(!isAllowedWebhook('slack', 'http://hooks.slack.com/services/T'));
  assert.ok(!isAllowedWebhook('slack', 'https://hooks.slack.com.evil.com/services/T'));
  assert.ok(!isAllowedWebhook('slack', 'https://hooks.slack.com@evil.com/services/T'));
  assert.ok(!isAllowedWebhook('discord', 'https://hooks.slack.com/services/T'));
});

test('webhook: not_configured, delivered, failed and rejected', async () => {
  const nc = await sendWebhook('slack', {}, input, mockFetch(() => json({})).fn);
  assert.equal(nc.status, 'not_configured');
  assert.equal(nc.missing, 'SLACK_WEBHOOK_URL');
  assert.equal((await sendWebhook('discord', {}, input, mockFetch(() => json({})).fn)).missing, 'DISCORD_WEBHOOK_URL');

  const ok = mockFetch(() => new Response(null, { status: 204 }));
  const sent = await sendWebhook('discord', { envUrl: 'https://discord.com/api/webhooks/1/x' }, input, ok.fn);
  assert.equal(sent.status, 'delivered');
  assert.match(ok.calls[0].body.content, /fix: bug/);

  const bad = await sendWebhook(
    'slack',
    {},
    { ...input, webhookUrl: 'https://hooks.slack.com/services/T/B/x' },
    mockFetch(() => new Response('invalid_token', { status: 403 })).fn
  );
  assert.equal(bad.status, 'failed');
  assert.match(bad.detail, /403/);

  const rej = mockFetch(() => json({}));
  const r = await sendWebhook('slack', {}, { ...input, webhookUrl: 'https://evil.example/x' }, rej.fn);
  assert.equal(r.status, 'failed');
  assert.equal(rej.calls.length, 0);
});

test('GET /api/integrations/status returns booleans only', async () => {
  const res = await createApp().request('/api/integrations/status', {}, { GITHUB_TOKEN: 'ghp_secret', GITHUB_ALLOWED_REPOS: 'acme/web', SLACK_WEBHOOK_URL: 'https://hooks.slack.com/services/x' });
  const text = await res.text();
  assert.ok(!text.includes('ghp_secret'));
  assert.ok(!text.includes('hooks.slack.com'));
  const data = JSON.parse(text);
  assert.equal(data.github.configured, true);
  assert.equal(data.slack.configured, true);
  assert.equal(data.linear.configured, false);
  assert.equal(data.discord.configured, false);
});

test('POST /api/apps/dispatch returns typed receipts', async () => {
  const app = createApp();
  const post = (body: unknown, env: object) =>
    app.request(
      '/api/apps/dispatch',
      { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '9.9.9.9', 'x-admin-token': 'adm' }, body: JSON.stringify(body) },
      env
    );

  const nc = await post({ provider: 'github', title: 't', target: 'acme/web' }, {});
  assert.equal(nc.status, 200);
  const ncBody = (await nc.json()) as any;
  assert.equal(ncBody.status, 'not_configured');
  assert.equal(ncBody.missing, 'GITHUB_TOKEN');
  assert.equal('simulated' in ncBody, false);

  assert.equal((await post({ provider: 'nope', title: 't' }, {})).status, 400);

  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('nope', { status: 500 })) as typeof fetch;
  try {
    const res = await post({ provider: 'slack', title: 't', webhookUrl: 'https://hooks.slack.com/services/a/b/c' }, { ADMIN_TOKEN: 'adm' });
    assert.equal(res.status, 502);
    assert.equal(((await res.json()) as any).status, 'failed');
    globalThis.fetch = (async () => new Response('ok', { status: 200 })) as typeof fetch;
    const ok = (await (await post({ provider: 'slack', title: 't', webhookUrl: 'https://hooks.slack.com/services/a/b/c' }, { ADMIN_TOKEN: 'adm' })).json()) as any;
    assert.equal(ok.status, 'delivered');
  } finally {
    globalThis.fetch = realFetch;
  }
});
