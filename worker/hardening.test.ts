import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createApp } from './app.ts';
import type { Env, RateLimiterLike } from './env.ts';
import { checkRateLimit, resetRateLimitMemory } from './lib/rateLimit.ts';

beforeEach(() => resetRateLimitMemory());

test('API responses carry security headers and no CORS headers', async () => {
  const res = await createApp().request('/api/health', {}, {} as Env);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.match(res.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);
  assert.ok(res.headers.get('referrer-policy'));
  assert.equal(res.headers.get('access-control-allow-origin'), null);
});

test('cross-origin state-changing API requests are refused, same-origin allowed', async () => {
  const app = createApp();
  const send = (origin: string, env: Env = {}) =>
    app.request(
      'http://localhost/api/probe',
      { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{}' },
      env
    );
  assert.equal((await send('https://evil.example')).status, 403);
  assert.notEqual((await send('http://localhost')).status, 403);
  assert.notEqual((await send('https://ok.example', { ALLOWED_ORIGINS: 'https://ok.example' })).status, 403);
});

test('rate limit binding is used when present', async () => {
  const calls: string[] = [];
  const binding: RateLimiterLike = {
    async limit({ key }) {
      calls.push(key);
      return { success: calls.length <= 1 };
    },
  };
  const env: Env = { RATE_LIMITER: binding };
  assert.equal((await checkRateLimit(env, '9.9.9.9')).allowed, true);
  assert.equal((await checkRateLimit(env, '9.9.9.9')).allowed, false);
  assert.deepEqual(calls, ['9.9.9.9', '9.9.9.9']);
});

test('rate limiter falls back to memory when the binding throws or is absent', async () => {
  const broken: RateLimiterLike = {
    async limit() {
      throw new Error('down');
    },
  };
  const env: Env = { RATE_LIMITER: broken, RATE_LIMIT_PER_MIN: '5' };
  for (let i = 0; i < 5; i++) assert.equal((await checkRateLimit(env, '8.8.8.8')).allowed, true);
  assert.equal((await checkRateLimit(env, '8.8.8.8')).allowed, false);
  assert.equal((await checkRateLimit({ RATE_LIMIT_PER_MIN: '5' }, '7.7.7.7')).allowed, true);
});
