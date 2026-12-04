import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeConnectRequest, parseConnectStream, runInE2bSandbox } from './e2b.ts';
import { createNeonBranch, deleteNeonBranch, redactConnectionUri } from './neon.ts';
import type { FetchLike } from './types.ts';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

function frame(obj: unknown): Uint8Array {
  return encodeConnectRequest(obj);
}
function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
const b64 = (s: string) => btoa(s);

test('connect framing round trips', () => {
  const buf = concat(frame({ a: 1 }), frame({ b: 2 }));
  assert.deepEqual(parseConnectStream(buf), [{ a: 1 }, { b: 2 }]);
});

test('E2B is not configured without a key and makes no request', async () => {
  let called = false;
  const res = await runInE2bSandbox({}, { code: 'echo hi' }, async () => {
    called = true;
    return json({});
  });
  assert.equal(res.status, 'not_configured');
  assert.equal(called, false);
});

test('E2B creates a sandbox, runs the command, returns output and kills the sandbox', async () => {
  const calls: Array<{ url: string; method: string; headers: Record<string, string>; body?: unknown }> = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({
      url,
      method: init?.method ?? 'GET',
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body,
    });
    if (url === 'https://api.e2b.app/sandboxes' && init?.method === 'POST') {
      return json({ sandboxID: 'sbx1', envdAccessToken: 'tok', domain: 'e2b.app' }, 201);
    }
    if (url.includes('process.Process/Start')) {
      const stream = concat(
        frame({ event: { start: { pid: 1 } } }),
        frame({ event: { data: { stdout: b64('hello\n') } } }),
        frame({ event: { data: { stderr: b64('warn') } } }),
        frame({ event: { end: { exitCode: 3, exited: true } } })
      );
      return new Response(stream as unknown as BodyInit, { status: 200 });
    }
    if (init?.method === 'DELETE') return new Response(null, { status: 204 });
    return json({}, 404);
  };

  const res = await runInE2bSandbox({ apiKey: 'k' }, { code: 'echo hello', language: 'bash' }, fetchImpl);
  assert.equal(res.status, 'executed');
  if (res.status !== 'executed') return;
  assert.equal(res.stdout, 'hello\n');
  assert.equal(res.stderr, 'warn');
  assert.equal(res.exitCode, 3);
  assert.equal(res.killed, true);
  assert.equal(res.sandboxId, 'sbx1');

  assert.equal(calls[0].headers['X-API-KEY'], 'k');
  assert.match(calls[1].url, /^https:\/\/49983-sbx1\.e2b\.app\/process\.Process\/Start$/);
  assert.equal(calls[1].headers['x-access-token'], 'tok');
  assert.equal(calls[2].method, 'DELETE');
  assert.match(calls[2].url, /\/sandboxes\/sbx1$/);
});

test('E2B kills the sandbox even when the command request fails', async () => {
  const methods: string[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    methods.push(`${init?.method} ${url.split('/').slice(-1)[0]}`);
    if (init?.method === 'POST' && url.endsWith('/sandboxes')) return json({ sandboxID: 's2' }, 201);
    if (init?.method === 'DELETE') return new Response(null, { status: 204 });
    return json({ error: 'boom' }, 500);
  };
  const res = await runInE2bSandbox({ apiKey: 'k' }, { code: 'x' }, fetchImpl);
  assert.equal(res.status, 'failed');
  assert.equal((res as { killed?: boolean }).killed, true);
  assert.ok(methods.some((m) => m.startsWith('DELETE')));
});

test('E2B reports a failed create without pretending to run', async () => {
  const res = await runInE2bSandbox({ apiKey: 'k' }, { code: 'x' }, async () => json({}, 401));
  assert.equal(res.status, 'failed');
  assert.match(res.detail, /401/);
});

test('Neon is not configured without both secrets', async () => {
  const res = await createNeonBranch({ apiKey: 'k' }, {}, async () => json({}));
  assert.equal(res.status, 'not_configured');
  assert.match(res.detail, /NEON_PROJECT_ID/);
});

test('Neon creates a branch and redacts the password', async () => {
  let seen: { url: string; body: any; auth: string } | null = null;
  const res = await createNeonBranch(
    { apiKey: 'nk', projectId: 'proj-1' },
    { name: 'chimeraops-inc 0304/fix', parentId: 'br-main' },
    async (url, init) => {
      seen = {
        url,
        body: JSON.parse(String(init?.body)),
        auth: (init?.headers as Record<string, string>).authorization,
      };
      return json({
        branch: { id: 'br-new', name: 'chimeraops-inc-0304-fix', parent_id: 'br-main' },
        endpoints: [{ host: 'ep-1.neon.tech' }],
        connection_uris: [{ connection_uri: 'postgres://user:s3cret@ep-1.neon.tech/db' }],
      });
    }
  );
  assert.equal(res.status, 'created');
  if (res.status !== 'created') return;
  assert.equal(res.branchId, 'br-new');
  assert.equal(res.connectionUriRedacted, 'postgres://user:***@ep-1.neon.tech/db');
  assert.ok(!JSON.stringify(res).includes('s3cret'));
  assert.equal(seen!.url, 'https://console.neon.tech/api/v2/projects/proj-1/branches');
  assert.equal(seen!.auth, 'Bearer nk');
  assert.equal(seen!.body.branch.parent_id, 'br-main');
  assert.equal(seen!.body.branch.name, 'chimeraops-inc-0304-fix');
});

test('Neon prefixes every branch name it creates', async () => {
  let name = '';
  await createNeonBranch({ apiKey: 'k', projectId: 'p' }, { name: 'prod' }, async (_u, init) => {
    name = JSON.parse(String(init?.body)).branch.name;
    return json({ branch: { id: 'br-x' } });
  });
  assert.equal(name, 'chimeraops-prod');
});

test('Neon deletes only app-created branches and reports API failures', async () => {
  const cfg = { apiKey: 'k', projectId: 'p' };
  const methods: string[] = [];
  const ok = await deleteNeonBranch(cfg, 'br-1', async (url, init) => {
    methods.push(String(init?.method));
    assert.match(url, /\/projects\/p\/branches\/br-1$/);
    return json({ branch: { name: 'chimeraops-a' } });
  });
  assert.equal(ok.status, 'deleted');
  assert.deepEqual(methods, ['GET', 'DELETE']);

  const foreign: string[] = [];
  const refused = await deleteNeonBranch(cfg, 'br-main', async (_u, init) => {
    foreign.push(String(init?.method));
    return json({ branch: { name: 'production' } });
  });
  assert.equal(refused.status, 'failed');
  assert.match(refused.detail, /Refused/);
  assert.deepEqual(foreign, ['GET']);

  const bad = await deleteNeonBranch(cfg, 'br-1', async () => json({}, 404));
  assert.equal(bad.status, 'failed');
});

test('redactConnectionUri hides passwords only', () => {
  assert.equal(redactConnectionUri('postgres://u:pw@h/db?sslmode=require'), 'postgres://u:***@h/db?sslmode=require');
});
