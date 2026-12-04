import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  getClientId,
  pushConversations,
  refreshRuntimeStatus,
  restoreRemoteConversations,
} from './runtimeStatus.ts';
import type { ConversationSummary } from '../warroom/types.ts';

const g = globalThis as any;
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  delete g.window;
});

// 1
test('client id: storage-blocked browsers get a random id, not a shared constant', () => {
  g.window = {
    localStorage: {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
    },
  };
  const id = getClientId();
  assert.notEqual(id, 'anonymous-session-id-0000');
  assert.match(id, /^[A-Za-z0-9_-]{16,64}$/);
  assert.equal(getClientId(), id, 'stable within the page');
});

const conv = (id: string): ConversationSummary => ({
  id,
  title: 'T',
  incidentId: 'checkout-tax-crash',
  updatedAt: 'now',
  status: 'active',
  messages: [{ id: 'm', agent: 'user', handle: '@u', originRepo: '', timestamp: '', headline: '', body: 'hi' } as never],
});

// 6
test('push: a failed response clears the fingerprint so the next push retries', async () => {
  g.window = { localStorage: { getItem: () => null, setItem: () => undefined } };
  let puts = 0;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    if (String(url).includes('/api/runtime/status')) {
      return new Response(JSON.stringify({ d1: { configured: true } }), { status: 200 });
    }
    if (init?.method === 'PUT') puts++;
    return new Response('{}', { status: 500 });
  }) as typeof fetch;
  await refreshRuntimeStatus();
  await pushConversations([conv('retry-1')]);
  await pushConversations([conv('retry-1')]);
  assert.equal(puts, 2);
});

// 7
test('restore: kind and workId from D1 are kept instead of forcing real', async () => {
  g.window = { localStorage: { getItem: () => null, setItem: () => undefined } };
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        conversations: [
          { id: 'a', title: 'A', incidentId: null, kind: 'incident', status: 'active', updatedAt: 'x', messages: [] },
          { id: 'b', title: 'B', incidentId: null, kind: 'real', workId: 'w9', status: 'active', updatedAt: 'x', messages: [] },
        ],
      }),
      { status: 200 }
    )) as typeof fetch;
  const out = await restoreRemoteConversations([]);
  assert.equal(out.find((c) => c.id === 'a')?.kind, 'incident');
  const b = out.find((c) => c.id === 'b');
  assert.equal(b?.kind, 'real');
  assert.equal(b?.workId, 'w9');
});
