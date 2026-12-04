import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { KVLike } from '../env.ts';
import * as db from './db.ts';
import { createFakeD1 } from './fakeD1.ts';
import {
  buildCacheKey,
  normalizePrompt,
  resetSemanticCacheMemory,
  SemanticCache,
} from './semanticCache.ts';

function memoryKv(): KVLike & { store: Map<string, string>; ttls: number[] } {
  const store = new Map<string, string>();
  const ttls: number[] = [];
  return {
    store,
    ttls,
    async get(k) {
      return store.get(k) ?? null;
    },
    async put(k, v, o) {
      store.set(k, v);
      if (o?.expirationTtl) ttls.push(o.expirationTtl);
    },
  };
}

beforeEach(() => resetSemanticCacheMemory());

test('normalizePrompt ignores case, punctuation and spacing', () => {
  assert.equal(normalizePrompt('  Fix   the BUG!! '), 'fix the bug');
});

test('cache key changes with depth mode but not with trivial prompt differences', async () => {
  const a = await buildCacheKey({ prompt: 'Fix the bug!', depthMode: 'fast' });
  const b = await buildCacheKey({ prompt: 'fix  the bug', depthMode: 'fast' });
  const c = await buildCacheKey({ prompt: 'fix the bug', depthMode: 'max' });
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('KV cache stores with a TTL, hits on repeat and counts stats', async () => {
  const kv = memoryKv();
  const cache = new SemanticCache(kv);
  assert.equal(cache.kind, 'kv-normalized-prompt');
  const key = await buildCacheKey({ prompt: 'hello world' });

  assert.equal(await cache.lookup(key), null);
  assert.equal(await cache.store(key, 'hello world', [{ event: 'deliverable', payload: { x: 1 } }]), true);
  assert.ok(kv.ttls.includes(3600));

  const hit = await cache.lookup(key);
  assert.deepEqual(hit?.events, [{ event: 'deliverable', payload: { x: 1 } }]);
  assert.deepEqual(await new SemanticCache(kv).stats(), { hits: 1, misses: 1, stores: 1 });
});

test('cache falls back to memory without KV and expires entries', async () => {
  let t = 1_000;
  const cache = new SemanticCache(undefined, () => t);
  assert.equal(cache.kind, 'memory-normalized-prompt');
  await cache.store('k', 'p', [{ event: 'e', payload: 1 }]);
  assert.ok(await cache.lookup('k'));
  t += 3601 * 1000;
  assert.equal(await cache.lookup('k'), null);
});

test('oversized entries are not stored', async () => {
  const cache = new SemanticCache(memoryKv());
  const big = [{ event: 'deliverable', payload: 'x'.repeat(600_000) }];
  assert.equal(await cache.store('k', 'p', big), false);
});

const OWNER = 'owner-aaaaaaaaaaaaaaaa';
const OTHER = 'owner-bbbbbbbbbbbbbbbb';

test('D1 conversations round trip, replace messages and stay scoped to the owner', async () => {
  const d1 = createFakeD1();
  const conv = {
    id: 'c1',
    title: 'First',
    incidentId: 'checkout-tax-crash',
    status: 'active',
    updatedAt: '2026-01-01T00:00:00Z',
    messages: [
      { id: 'm0', role: 'user', body: 'hi' },
      { id: 'm1', role: 'assistant', handle: '@fixer', body: 'patched' },
    ],
  };
  await db.saveConversation(d1, OWNER, conv);
  await db.saveConversation(d1, OWNER, { ...conv, title: 'Renamed', messages: [conv.messages[1]] });

  const list = await db.listConversations(d1, OWNER);
  assert.equal(list.length, 1);
  assert.equal(list[0].title, 'Renamed');
  assert.deepEqual(list[0].messages.map((m) => m.body), ['patched']);

  assert.deepEqual(await db.listConversations(d1, OTHER), []);

  // Another owner cannot overwrite or delete it.
  await db.saveConversation(d1, OTHER, { ...conv, title: 'Hijack', messages: [] });
  await db.deleteConversation(d1, OTHER, 'c1');
  assert.equal((await db.listConversations(d1, OWNER))[0].title, 'Renamed');
  assert.equal((await db.listConversations(d1, OWNER))[0].messages.length, 1);

  await db.deleteConversation(d1, OWNER, 'c1');
  assert.deepEqual(await db.listConversations(d1, OWNER), []);
});

test('D1 stores incident runs and dispatch receipts', async () => {
  const d1 = createFakeD1();
  await db.saveIncidentRun(d1, OWNER, {
    id: 'RUN-1',
    incidentId: 'neon-pool-leak',
    patched: true,
    allHealthy: true,
    probes: [{ ok: true }],
    createdAt: '2026-01-01T00:00:00Z',
  });
  const runs = await db.listIncidentRuns(d1, OWNER);
  assert.equal(runs[0].allHealthy, true);
  assert.deepEqual(runs[0].probes, [{ ok: true }]);

  await db.saveDispatchReceipt(d1, OWNER, {
    dispatchId: 'DSP-1',
    provider: 'slack',
    status: 'delivered',
    externalUrl: null,
    detail: 'ok',
    target: '#ops',
    timestamp: '2026-01-01T00:00:00Z',
  });
  assert.equal((await db.listDispatchReceipts(d1, OWNER))[0].provider, 'slack');
  assert.deepEqual(await db.listDispatchReceipts(d1, OTHER), []);
});
