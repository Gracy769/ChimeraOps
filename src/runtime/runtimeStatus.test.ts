import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  getClientId,
  pushConversations,
  refreshRuntimeStatus,
  restoreRemoteConversations,
  syncConversationsOnLoad,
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
          {
            id: 'a',
            title: 'A',
            incidentId: null,
            kind: 'incident',
            status: 'active',
            updatedAt: 'x',
            messages: [],
          },
          {
            id: 'b',
            title: 'B',
            incidentId: null,
            kind: 'real',
            workId: 'w9',
            work: { id: 'w9', prompt: 'work prompt', finalOutput: 'deliverable' },
            status: 'active',
            updatedAt: 'x',
            messages: [],
          },
        ],
      }),
      { status: 200 }
    )) as typeof fetch;
  const out = await restoreRemoteConversations([]);
  assert.equal(out.find((c) => c.id === 'a')?.kind, 'incident');
  const b = out.find((c) => c.id === 'b');
  assert.equal(b?.kind, 'real');
  assert.equal(b?.workId, 'w9');
  assert.equal(b?.incidentId, null);
  assert.deepEqual(b?.work, { id: 'w9', prompt: 'work prompt', finalOutput: 'deliverable' });
});

test('push: a 4xx response clears the fingerprint so the next push retries', async () => {
  g.window = { localStorage: { getItem: () => null, setItem: () => undefined } };
  let puts = 0;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    if (String(url).includes('/api/runtime/status')) {
      return new Response(JSON.stringify({ d1: { configured: true } }), { status: 200 });
    }
    if (init?.method === 'PUT') puts++;
    return new Response('{}', { status: 429 });
  }) as typeof fetch;
  await refreshRuntimeStatus();
  await pushConversations([conv('no-retry-1')]);
  await pushConversations([conv('no-retry-1')]);
  assert.equal(puts, 2);
});

test('startup sync pushes local conversations once D1 is known, then restores remote ones', async () => {
  g.window = { localStorage: { getItem: () => null, setItem: () => undefined } };
  const putIds: string[] = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/api/runtime/status')) {
      return new Response(JSON.stringify({ d1: { configured: true } }), { status: 200 });
    }
    if (init?.method === 'PUT') {
      putIds.push(decodeURIComponent(u.split('/').pop() ?? ''));
      return new Response('{}', { status: 200 });
    }
    return new Response(
      JSON.stringify({
        conversations: [{ id: 'remote-1', title: 'R', incidentId: null, status: 'active', updatedAt: 'x', messages: [] }],
      }),
      { status: 200 }
    );
  }) as typeof fetch;
  const remote = await syncConversationsOnLoad(() => [conv('startup-1')]);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(putIds, ['startup-1']);
  assert.deepEqual(remote.map((c) => c.id), ['remote-1']);
});

test('startup sync does nothing when D1 is not configured', async () => {
  g.window = { localStorage: { getItem: () => null, setItem: () => undefined } };
  let calls = 0;
  globalThis.fetch = (async (url: string) => {
    calls++;
    if (String(url).includes('/api/runtime/status')) {
      return new Response(JSON.stringify({ d1: { configured: false } }), { status: 200 });
    }
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
  assert.deepEqual(await syncConversationsOnLoad(() => [conv('startup-2')]), []);
  assert.equal(calls, 1);
});
