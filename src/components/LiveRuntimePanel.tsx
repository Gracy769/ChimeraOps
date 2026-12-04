import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  Database,
  GitBranch,
  Globe,
  HardDrive,
  Play,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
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

const E2B_PRESETS: Array<{
  label: string;
  lang: 'bash' | 'python' | 'node';
  code: string;
}> = [
  {
    label: 'Kernel & Host Check',
    lang: 'bash',
    code: 'echo "hello from E2B" && uname -a',
  },
  {
    label: 'Node Tax Guardrail Test',
    lang: 'node',
    code: 'const rate = undefined ?? 0.08;\nconsole.log(JSON.stringify({ region: "EU-WEST", taxRate: rate, status: "PASS" }));',
  },
  {
    label: 'Python Latency Digest',
    lang: 'python',
    code: 'import platform, time\nprint(f"Python {platform.python_version()} sandbox probe OK @ {int(time.time())}")',
  },
];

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
      {/* 6-Service Live Telemetry Matrix */}
      <div className="rounded-2xl border border-[#282B22] bg-[#141512] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#B3DF5B] shadow-[0_0_8px_#B3DF5B]" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#D7E8B5]">
              Cloudflare Worker &amp; Sandbox Telemetry Matrix
            </span>
          </div>
          {lastRun ? (
            <span className="rounded-md border border-[#2C3420] bg-[#181D12] px-2 py-0.5 font-mono text-[10.5px] text-[#B3DF5B]">
              Last run: {lastRun.mode === 'live' ? 'live model' : 'recorded replay'}
              {lastRun.cached ? ' (cache hit)' : ''}
            </span>
          ) : !status ? (
            <span className="font-mono text-[11px] text-[#9A9A92]">
              Runtime status unavailable.
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <div className="flex flex-col justify-between rounded-xl border border-[#252621] bg-[#10110F] p-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#9A9A91]">
              <span>AI provider</span>
              <Sparkles className="h-3.5 w-3.5 text-[#B3DF5B]" />
            </div>
            <div className="mt-2">
              {status ? (
                <RuntimeBadge
                  mode={status.gemini.mode === 'live' ? 'LIVE' : 'RECORDED'}
                  label={
                    status.gemini.mode === 'live'
                      ? (status.ai?.provider === 'openrouter' ? 'LIVE · OPENROUTER' : 'LIVE · GEMINI')
                      : 'RECORDED REPLAY'
                  }
                />
              ) : (
                <span className="font-mono text-[10px] text-[#6E6E66]">Checking...</span>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[#252621] bg-[#10110F] p-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#9A9A91]">
              <span>Prompt cache</span>
              <Cpu className="h-3.5 w-3.5 text-[#7DD3FC]" />
            </div>
            <div className="mt-2">
              {status ? (
                <RuntimeBadge
                  mode="LIVE"
                  label={
                    status.cache.persistent
                      ? 'LIVE · KV (exact)'
                      : 'LIVE · MEMORY'
                  }
                />
              ) : (
                <span className="font-mono text-[10px] text-[#6E6E66]">Checking...</span>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[#252621] bg-[#10110F] p-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#9A9A91]">
              <span>D1 Store</span>
              <HardDrive className="h-3.5 w-3.5 text-[#B3DF5B]" />
            </div>
            <div className="mt-2">
              {status ? (
                <RuntimeBadge mode={modeFor(status.d1.configured)!} />
              ) : (
                <span className="font-mono text-[10px] text-[#6E6E66]">Checking...</span>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[#252621] bg-[#10110F] p-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#9A9A91]">
              <span>E2B VM</span>
              <Terminal className="h-3.5 w-3.5 text-[#B3DF5B]" />
            </div>
            <div className="mt-2">
              {status ? (
                <RuntimeBadge mode={modeFor(status.e2b.configured)!} />
              ) : (
                <span className="font-mono text-[10px] text-[#6E6E66]">Checking...</span>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[#252621] bg-[#10110F] p-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#9A9A91]">
              <span>Neon DB</span>
              <Database className="h-3.5 w-3.5 text-[#7DD3FC]" />
            </div>
            <div className="mt-2">
              {status ? (
                <RuntimeBadge mode={modeFor(status.neon.configured)!} />
              ) : (
                <span className="font-mono text-[10px] text-[#6E6E66]">Checking...</span>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[#252621] bg-[#10110F] p-2.5">
            <div className="flex items-center justify-between text-[11px] text-[#9A9A91]">
              <span>Probes</span>
              <Activity className="h-3.5 w-3.5 text-[#B3DF5B]" />
            </div>
            <div className="mt-2">
              {status ? (
                <RuntimeBadge
                  mode="LIVE"
                  label={
                    status.probes.target === 'custom'
                      ? 'LIVE · CUSTOM URL'
                      : 'LIVE · DEMO TARGET'
                  }
                />
              ) : (
                <span className="font-mono text-[10px] text-[#6E6E66]">Checking...</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <AdminTokenField />

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-[#4D2323] bg-[#1D1111] px-3.5 py-2.5 text-xs text-[#FCA5A5]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 2-Column Interactive Workbench: E2B Isolated VM Terminal + Live HTTP Probe Runner */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT 7 COLS: E2B MicroVM Code Execution Studio */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#292C23] bg-[#131411] overflow-hidden lg:col-span-7">
          <div>
            {/* Mac-style Terminal Window Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#23251E] bg-[#171914] px-4 py-2.5">
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#3A3A33]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#4A5535]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#B3DF5B]" />
                </div>
                <Terminal className="h-3.5 w-3.5 text-[#B3DF5B]" />
                <h3 className="text-xs font-semibold text-[#F1F1EC]">
                  E2B sandbox
                </h3>
                <span className="hidden sm:inline-block font-mono text-[10px] text-[#7D7D74]">
                  ephemeral microVM · auto-kill on exit
                </span>
              </div>
              {status && <RuntimeBadge mode={modeFor(status.e2b.configured)!} />}
            </div>

            {/* Quick Snippet Presets */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[#20221C] bg-[#11120F] px-3.5 py-2">
              <span className="font-mono text-[10px] text-[#7A7A72]">Presets:</span>
              {E2B_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setLanguage(preset.lang);
                    setCode(preset.code);
                  }}
                  className="rounded-md border border-[#272A21] bg-[#171A13] px-2 py-0.5 font-mono text-[10px] text-[#C8D4B0] transition-colors hover:border-[#B3DF5B] hover:text-white"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Code Editor Textarea */}
            <div className="p-3.5">
              <textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                rows={4}
                maxLength={10_000}
                aria-label="Code to run in the E2B sandbox"
                className="w-full rounded-xl border border-[#272922] bg-[#0B0C0A] p-3 font-mono text-xs leading-relaxed text-[#E5F2C9] focus:border-[#B3DF5B] focus:outline-none"
              />
            </div>
          </div>

          <div className="border-t border-[#22241D] bg-[#151712] px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10.5px] text-[#8E8E86]">Runtime:</span>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as typeof language)}
                  aria-label="Language"
                  className="rounded-lg border border-[#2F3427] bg-[#0E0E0D] px-2.5 py-1.5 font-mono text-xs text-[#E5E5DE] focus:border-[#B3DF5B] focus:outline-none"
                >
                  <option value="bash">bash</option>
                  <option value="python">python</option>
                  <option value="node">node</option>
                </select>
              </div>

              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#B3DF5B] px-3.5 py-1.5 text-xs font-semibold text-[#141413] transition-colors hover:bg-[#C3EC73] disabled:opacity-50"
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
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{busy === 'sandbox' ? 'Running...' : 'Run in E2B'}</span>
              </button>
            </div>

            {sandbox && (
              <div className="mt-3 rounded-xl border border-[#262920] bg-[#0C0D0B] p-3 font-mono text-[11px] text-[#C9C9C0]">
                <div className="flex items-center justify-between gap-2">
                  <p
                    className={
                      sandbox.status === 'executed'
                        ? 'font-semibold text-[#86EFAC]'
                        : 'text-[#F5D06B]'
                    }
                  >
                    {sandbox.detail}
                  </p>
                  {sandbox.status === 'executed' && (
                    <span className="rounded bg-[#1B2412] px-1.5 py-0.5 text-[10px] text-[#B3DF5B]">
                      exit {sandbox.exitCode}
                    </span>
                  )}
                </div>
                {sandbox.status === 'executed' && (
                  <>
                    <p className="mt-1 text-[10px] text-[#84847C]">
                      sandbox {sandbox.sandboxId} ·{' '}
                      {sandbox.killed ? 'killed cleanly' : 'kill not confirmed'}
                    </p>
                    {sandbox.stdout && (
                      <pre className="mt-2 overflow-x-auto rounded-lg border border-[#1E2418] bg-[#10130D] p-2 text-[#D8F399] whitespace-pre-wrap">
                        {sandbox.stdout}
                      </pre>
                    )}
                    {sandbox.stderr && (
                      <pre className="mt-2 overflow-x-auto rounded-lg border border-[#3B1D1D] bg-[#180E0E] p-2 text-[#FCA5A5] whitespace-pre-wrap">
                        {sandbox.stderr}
                      </pre>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT 5 COLS: Live HTTP Endpoint Probes + Neon Copy-on-Write Branch Manager */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          {/* Endpoint Probes Card */}
          <div className="flex flex-1 flex-col justify-between rounded-2xl border border-[#292C23] bg-[#131411] p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#2F3A1E] bg-[#1A2112] text-[#B3DF5B]">
                    <Globe className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <h3 className="text-xs font-semibold text-[#F1F1EC]">
                      Endpoint probes
                    </h3>
                    <p className="font-mono text-[10px] text-[#84847C]">
                      Target: {incidentId} ({patched ? 'patched' : 'unpatched'})
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#B3DF5B] px-3 py-1.5 text-xs font-semibold text-[#141413] transition-colors hover:bg-[#C3EC73] disabled:opacity-50"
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
                  <Activity className="h-3.5 w-3.5" />
                  <span>
                    {busy === 'probe'
                      ? 'Probing...'
                      : `Run real HTTP probes (${patched ? 'patched' : 'unpatched'})`}
                  </span>
                </button>
              </div>

              {probes ? (
                <ul className="mt-3 space-y-1.5 font-mono text-[11px]">
                  {probes.map((p) => (
                    <li
                      key={p.endpointId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#242620] bg-[#0E0F0D] px-2.5 py-1.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            p.ok
                              ? 'bg-[#172812] text-[#86EFAC]'
                              : 'bg-[#2A1414] text-[#FCA5A5]'
                          }`}
                        >
                          {p.httpStatus || 'ERR'}
                        </span>
                        <span className="truncate text-[#E5E5DC]">
                          {p.method} {p.path}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {p.errorTitle && (
                          <span className="max-w-[110px] truncate text-[10px] text-[#FCA5A5]">
                            {p.errorTitle}
                          </span>
                        )}
                        <span className="text-[10px] text-[#84847C] tabular-nums">
                          {p.latencyMs}ms
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-3 rounded-xl border border-dashed border-[#262821] bg-[#0F100E] px-3 py-4 text-center font-mono text-[11px] text-[#7E7E75]">
                  Click &ldquo;Run real HTTP probes&rdquo; to fire live Worker requests against the active incident endpoints and inspect HTTP status codes &amp; latency.
                </div>
              )}
            </div>
          </div>

          {/* Neon Copy-on-Write Branch Card */}
          <div className="rounded-2xl border border-[#292C23] bg-[#131411] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#233842] bg-[#121D22] text-[#7DD3FC]">
                  <GitBranch className="h-3.5 w-3.5" />
                </span>
                <div>
                  <h3 className="text-xs font-semibold text-[#F1F1EC]">
                    Neon branch
                  </h3>
                  <p className="font-mono text-[10px] text-[#84847C]">
                    Zero-copy isolated Postgres fork
                  </p>
                </div>
              </div>
              {status && <RuntimeBadge mode={modeFor(status.neon.configured)!} />}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#B3DF5B] px-3 py-1.5 text-xs font-semibold text-[#141413] transition-colors hover:bg-[#C3EC73] disabled:opacity-50"
                disabled={busy !== null}
                onClick={() =>
                  run('branch', async () => {
                    setBranch(
                      await callJson<BranchResponse>('/api/db/branch', {
                        method: 'POST',
                        headers: adminJson,
                        body: JSON.stringify({
                          name: `chimeraops-${incidentId}-${Date.now()}`,
                        }),
                      })
                    );
                  })
                }
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>
                  {busy === 'branch' ? 'Creating...' : 'Create copy-on-write branch'}
                </span>
              </button>

              {branch?.status === 'created' && branch.branchId && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#4D2525] bg-[#211212] px-3 py-1.5 text-xs font-semibold text-[#FCA5A5] hover:border-[#FCA5A5] disabled:opacity-50"
                  disabled={busy !== null}
                  onClick={() =>
                    run('delete-branch', async () => {
                      setBranch(
                        await callJson<BranchResponse>(
                          `/api/db/branch/${encodeURIComponent(branch.branchId!)}`,
                          {
                            method: 'DELETE',
                            headers: { ...clientHeaders(), ...adminHeaders() },
                          }
                        )
                      );
                    })
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete branch</span>
                </button>
              )}
            </div>

            {branch && (
              <div className="mt-3 rounded-xl border border-[#252820] bg-[#0D0E0C] p-2.5 font-mono text-[11px] text-[#C9C9C0]">
                <div className="flex items-center gap-1.5">
                  {branch.status === 'created' || branch.status === 'deleted' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#86EFAC]" />
                  ) : null}
                  <p
                    className={
                      branch.status === 'created' || branch.status === 'deleted'
                        ? 'text-[#86EFAC]'
                        : 'text-[#F5D06B]'
                    }
                  >
                    {branch.detail}
                  </p>
                </div>
                {branch.status === 'created' && (
                  <p className="mt-1 truncate text-[10px] text-[#84847C]">
                    {branch.branchName} · {branch.host ?? 'no endpoint host'}
                    {branch.connectionUriRedacted
                      ? ` · ${branch.connectionUriRedacted}`
                      : ''}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
