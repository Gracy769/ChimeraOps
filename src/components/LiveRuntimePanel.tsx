import { useState } from 'react';
import { adminFailureMessage, adminHeaders } from '../runtime/adminToken';
import { clientHeaders, modeFor, useRuntimeStatus } from '../runtime/runtimeStatus';
import type { EndpointProbeResult, IncidentId } from '../warroom/types';
import { AdminTokenField } from './AdminTokenField';
import { RuntimeBadge } from './RuntimeBadge';

interface SandboxResponse {
  status: 'executed' | 'not_configured' | 'failed' | 'unauthorized' | 'admin_not_configured';
  detail: string;
  stdout?: string;
  stderr?: string;
  exitCode?: number;
  sandboxId?: string;
  killed?: boolean;
}

interface BranchResponse {
  status: 'created' | 'deleted' | 'not_configured' | 'failed' | 'unauthorized' | 'admin_not_configured';
  detail: string;
  branchId?: string;
  branchName?: string;
  host?: string | null;
  connectionUriRedacted?: string | null;
}

const box = 'rounded-xl border border-[#2A2A26] bg-[#151513] p-4';
const btn =
  'rounded-lg bg-[#B3DF5B] px-3 py-1.5 text-xs font-semibold text-[#141413] hover:bg-[#C3EC73] disabled:opacity-50';

async function callJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json()) as T & { status?: string; error?: string; detail?: string };
  const authMessage = adminFailureMessage(data);
  // Surface auth failures through the same `detail` line the panels already render.
  return (authMessage ? { ...data, detail: authMessage } : data) as T;
}

/**
 * Real runtime actions: E2B code execution, Neon branching and HTTP endpoint probes. Every result
 * comes from the Worker. Nothing here is simulated, and unconfigured services say so.
 */
export function LiveRuntimePanel({
  incidentId,
  patched,
}: {
  incidentId: IncidentId;
  patched: boolean;
}) {
  const { status, lastRun } = useRuntimeStatus();
  const [code, setCode] = useState('echo "hello from E2B" && uname -a');
  const [language, setLanguage] = useState<'bash' | 'python' | 'node'>('bash');
  const [sandbox, setSandbox] = useState<SandboxResponse | null>(null);
  const [branch, setBranch] = useState<BranchResponse | null>(null);
  const [probes, setProbes] = useState<EndpointProbeResult[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    setError(null);
    try {
      await fn();
    } catch {
      setError('Request to the Worker failed. Is the API running?');
    } finally {
      setBusy(null);
    }
  };

  const json = { 'content-type': 'application/json', ...clientHeaders() };
  const adminJson = { ...json, ...adminHeaders() };

  return (
    <div className="space-y-4" data-testid="live-runtime-panel">
      <div className={`${box} flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#C9C9C0]`}>
        <span className="flex items-center gap-1.5">
          Gemini
          {status ? (
            <RuntimeBadge
              mode={status.gemini.mode === 'live' ? 'LIVE' : 'RECORDED'}
              label={status.gemini.mode === 'live' ? 'LIVE' : 'RECORDED REPLAY'}
            />
          ) : null}
        </span>
        <span className="flex items-center gap-1.5">
          Prompt cache
          {status ? (
            <RuntimeBadge
              mode="LIVE"
              label={status.cache.persistent ? 'LIVE · KV (exact match)' : 'LIVE · MEMORY (exact match)'}
            />
          ) : null}
        </span>
        <span className="flex items-center gap-1.5">
          D1
          {status ? <RuntimeBadge mode={modeFor(status.d1.configured)!} /> : null}
        </span>
        <span className="flex items-center gap-1.5">
          E2B
          {status ? <RuntimeBadge mode={modeFor(status.e2b.configured)!} /> : null}
        </span>
        <span className="flex items-center gap-1.5">
          Neon
          {status ? <RuntimeBadge mode={modeFor(status.neon.configured)!} /> : null}
        </span>
        <span className="flex items-center gap-1.5">
          Probes
          {status ? (
            <RuntimeBadge
              mode="LIVE"
              label={status.probes.target === 'custom' ? 'LIVE · PROBE_BASE_URL' : 'LIVE · demo target'}
            />
          ) : null}
        </span>
        {lastRun && (
          <span className="text-[#9A9A92]">
            Last run: {lastRun.mode === 'live' ? 'live model' : 'recorded replay'}
            {lastRun.cached ? ' (cache hit)' : ''}
          </span>
        )}
        {!status && <span className="text-[#9A9A92]">Runtime status unavailable.</span>}
      </div>

      <AdminTokenField />

      {error && <p className="text-xs text-[#FCA5A5]">{error}</p>}

      <div className={box}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#F1F1EC]">Endpoint probes</h3>
          <button
            type="button"
            className={btn}
            disabled={busy !== null}
            onClick={() =>
              run('probe', async () => {
                const data = await callJson<{
                  results?: EndpointProbeResult[];
                  detail?: string;
                  error?: string;
                }>('/api/probe', {
                  method: 'POST',
                  headers: adminJson,
                  body: JSON.stringify({ incidentId, patched }),
                });
                if (!data.results) {
                  setProbes(null);
                  setError(data.detail ?? data.error ?? 'Probe request failed.');
                  return;
                }
                setProbes(data.results);
              })
            }
          >
            {busy === 'probe' ? 'Probing...' : `Run real HTTP probes (${patched ? 'patched' : 'unpatched'})`}
          </button>
        </div>
        {probes && (
          <ul className="space-y-1 font-mono text-[11px]">
            {probes.map((p) => (
              <li key={p.endpointId} className="flex flex-wrap items-center gap-2">
                <span className={p.ok ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'}>
                  {p.httpStatus || 'ERR'}
                </span>
                <span className="text-[#C9C9C0]">
                  {p.method} {p.path}
                </span>
                <span className="text-[#84847C]">{p.latencyMs}ms</span>
                {p.errorTitle && <span className="text-[#FCA5A5]">{p.errorTitle}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={box}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#F1F1EC]">E2B sandbox</h3>
          {status && <RuntimeBadge mode={modeFor(status.e2b.configured)!} />}
        </div>
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          rows={3}
          maxLength={10_000}
          aria-label="Code to run in the E2B sandbox"
          className="w-full rounded-lg border border-[#2A2A26] bg-[#0E0E0D] p-2 font-mono text-xs text-[#E5E5DE]"
        />
        <div className="mt-2 flex items-center gap-2">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as typeof language)}
            aria-label="Language"
            className="rounded-lg border border-[#2A2A26] bg-[#0E0E0D] px-2 py-1.5 text-xs text-[#E5E5DE]"
          >
            <option value="bash">bash</option>
            <option value="python">python</option>
            <option value="node">node</option>
          </select>
          <button
            type="button"
            className={btn}
            disabled={busy !== null || !code.trim()}
            onClick={() =>
              run('sandbox', async () => {
                setSandbox(
                  await callJson<SandboxResponse>('/api/sandbox/run', {
                    method: 'POST',
                    headers: adminJson,
                    body: JSON.stringify({ code, language }),
                  })
                );
              })
            }
          >
            {busy === 'sandbox' ? 'Running...' : 'Run in E2B'}
          </button>
        </div>
        {sandbox && (
          <div className="mt-3 font-mono text-[11px] text-[#C9C9C0]">
            <p className={sandbox.status === 'executed' ? 'text-[#86EFAC]' : 'text-[#F5D06B]'}>
              {sandbox.detail}
            </p>
            {sandbox.status === 'executed' && (
              <>
                <p className="mt-1 text-[#84847C]">
                  exit {sandbox.exitCode} · sandbox {sandbox.sandboxId} ·{' '}
                  {sandbox.killed ? 'killed' : 'kill not confirmed'}
                </p>
                {sandbox.stdout && <pre className="mt-1 whitespace-pre-wrap">{sandbox.stdout}</pre>}
                {sandbox.stderr && (
                  <pre className="mt-1 whitespace-pre-wrap text-[#FCA5A5]">{sandbox.stderr}</pre>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <div className={box}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#F1F1EC]">Neon branch</h3>
          {status && <RuntimeBadge mode={modeFor(status.neon.configured)!} />}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={btn}
            disabled={busy !== null}
            onClick={() =>
              run('branch', async () => {
                setBranch(
                  await callJson<BranchResponse>('/api/db/branch', {
                    method: 'POST',
                    headers: adminJson,
                    body: JSON.stringify({ name: `chimeraops-${incidentId}-${Date.now()}` }),
                  })
                );
              })
            }
          >
            {busy === 'branch' ? 'Creating...' : 'Create copy-on-write branch'}
          </button>
          {branch?.status === 'created' && branch.branchId && (
            <button
              type="button"
              className={btn}
              disabled={busy !== null}
              onClick={() =>
                run('delete-branch', async () => {
                  setBranch(
                    await callJson<BranchResponse>(
                      `/api/db/branch/${encodeURIComponent(branch.branchId!)}`,
                      { method: 'DELETE', headers: { ...clientHeaders(), ...adminHeaders() } }
                    )
                  );
                })
              }
            >
              Delete branch
            </button>
          )}
        </div>
        {branch && (
          <div className="mt-3 font-mono text-[11px] text-[#C9C9C0]">
            <p className={branch.status === 'created' || branch.status === 'deleted' ? 'text-[#86EFAC]' : 'text-[#F5D06B]'}>
              {branch.detail}
            </p>
            {branch.status === 'created' && (
              <p className="mt-1 text-[#84847C]">
                {branch.branchName} · {branch.host ?? 'no endpoint host'}
                {branch.connectionUriRedacted ? ` · ${branch.connectionUriRedacted}` : ''}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
