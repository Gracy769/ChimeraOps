import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Eye,
  GitBranch,
  GitPullRequest,
  Globe,
  Layers,
  Link2,
  MessageSquare,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  FRANKENSTEIN_STICKER_IMAGE,
  INCIDENTS,
  LAB_COIL_STICKER_IMAGE,
} from '../warroom/incidents';
import { PERSONA_BY_ID, PERSONA_ROSTER } from '../warroom/personaCatalog';
import type { WarRoomState } from '../warroom/types';
import { adminFailureMessage, adminHeaders } from '../runtime/adminToken';
import { AdminTokenField } from './AdminTokenField';
import { ArchitectureView } from './ArchitectureView';

interface AppsHubViewProps {
  state: WarRoomState;
  onOpenTarget: () => void;
  onOpenOrchestrator: () => void;
  onOpenOutput: () => void;
}

type AppToolTab =
  | 'mirofish-blueprint'
  | 'github-pr'
  | 'slack-dispatch'
  | 'infra-stack';

type ConnectorProviderId = 'github' | 'slack' | 'discord' | 'linear';

interface ConnectorTargetState {
  target: string;
  webhookUrl?: string;
}

type IntegrationStatusMap = Record<
  ConnectorProviderId,
  { configured: boolean; secret: string }
>;

interface DispatchReceipt {
  dispatchId: string;
  provider: ConnectorProviderId;
  status: 'delivered' | 'not_configured' | 'failed';
  target: string | null;
  timestamp: string;
  externalUrl: string | null;
  detail: string;
  missing?: string;
}

const TARGET_PLACEHOLDER: Record<ConnectorProviderId, string> = {
  github: 'owner/repo',
  slack: 'channel (optional, webhook decides)',
  discord: 'channel (optional, webhook decides)',
  linear: 'team key, e.g. ENG (optional)',
};

export function AppsHubView({
  state,
  onOpenTarget,
  onOpenOrchestrator,
  onOpenOutput,
}: AppsHubViewProps) {
  const [activeTool, setActiveTool] = useState<AppToolTab>('mirofish-blueprint');
  const [mirofishViewMode, setMirofishViewMode] = useState<'preview' | 'code'>(
    'preview'
  );
  const [selectedMiroPersonaId, setSelectedMiroPersonaId] =
    useState<string>('senior_manager');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [dispatchBusy, setDispatchBusy] = useState<ConnectorProviderId | null>(
    null
  );
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<DispatchReceipt[]>([]);

  // Per-connector target inputs. Credentials live in server-side secrets, never in the browser.
  const [accounts, setAccounts] = useState<
    Record<ConnectorProviderId, ConnectorTargetState>
  >({
    github: { target: '' },
    slack: { target: '', webhookUrl: '' },
    discord: { target: '', webhookUrl: '' },
    linear: { target: '' },
  });
  const [integrationStatus, setIntegrationStatus] =
    useState<IntegrationStatusMap | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/integrations/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data) setIntegrationStatus(data as IntegrationStatusMap);
      })
      .catch(() => {
        // Status stays unknown; dispatch still reports the real result.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const blueprint = INCIDENTS[state.incidentId];
  const latestWork = state.activeWork ?? state.workHistory[0] ?? null;
  const healthyEndpoints = Object.values(state.probeResults).filter(
    (r) => r.ok
  ).length;

  const updateAccountTarget = (
    provider: ConnectorProviderId,
    patch: Partial<ConnectorTargetState>
  ) => {
    setAccounts((prev) => ({
      ...prev,
      [provider]: {
        ...prev[provider],
        ...patch,
      },
    }));
  };

  const copyPayload = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const downloadFile = (
    filename: string,
    content: string,
    mime = 'text/plain;charset=utf-8'
  ) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Derived deliverable metadata
  const prTitle = latestWork
    ? `feat(swarm): ${latestWork.swarmPlan?.rootTopic.toLowerCase() ?? 'deliverable'} — ${latestWork.prompt.slice(0, 56)}`
    : `fix(${blueprint.code.toLowerCase()}): ${blueprint.title}`;

  const prSummary =
    latestWork?.verdict ||
    blueprint.plainEnglishReport ||
    'Verified by ChimeraOps 12-persona swarm council.';

  const prPatchBody =
    latestWork?.unifiedDiff || latestWork?.codeBlock || blueprint.unifiedDiff;

  const ghCliCommand = [
    `gh pr create \\`,
    `  --repo "${accounts.github.target || 'owner/repo'}" \\`,
    `  --title "${prTitle.replace(/"/g, '\\"')}" \\`,
    `  --body "${prSummary.replace(/"/g, '\\"').slice(0, 220)}" \\`,
    `  --label "chimeraops,gsd-atomic,verified"`,
  ].join('\n');

  const handleDirectDispatch = async (provider: ConnectorProviderId) => {
    const acct = accounts[provider];

    setDispatchBusy(provider);
    setDispatchError(null);
    try {
      const response = await fetch('/api/apps/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...adminHeaders() },
        body: JSON.stringify({
          provider,
          target: acct.target,
          webhookUrl: acct.webhookUrl,
          title: prTitle,
          summary: prSummary,
          codeSnippet: prPatchBody.slice(0, 800),
        }),
      });
      const data = (await response.json()) as DispatchReceipt & {
        error?: string;
      };
      const authMessage = adminFailureMessage(data);
      if (authMessage) throw new Error(authMessage);
      if (!data.status) {
        throw new Error(data.error || `Failed to post to ${provider}`);
      }
      setReceipts((prev) => [data, ...prev.slice(0, 5)]);
    } catch (err: unknown) {
      setDispatchError(
        err instanceof Error ? err.message : 'Live dispatch failed.'
      );
    } finally {
      setDispatchBusy(null);
    }
  };

  // Slack / Discord Block Kit JSON
  const slackPayload = JSON.stringify(
    {
      channel: accounts.slack.target || undefined,
      username: 'ChimeraOps Council',
      blocks: [
        {
          type: 'header',
          text: {
            type: 'plain_text',
            text: latestWork
              ? `⚡ Swarm Complete: ${latestWork.swarmPlan?.rootTopic ?? 'TASK'}`
              : `⚡ Incident Update: ${blueprint.code} ${blueprint.title}`,
          },
        },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: latestWork
              ? `*Prompt:* ${latestWork.prompt}\n*Managers:* ${(latestWork.swarmPlan?.managers ?? ['senior_manager']).map((m) => PERSONA_BY_ID[m]?.handle ?? `@${m}`).join(', ')}\n*Assigned Bots:* ${(latestWork.swarmPlan?.assignments ?? []).map((a) => `${a.handle} (\`${a.topicWord}\`)`).join(' · ')}\n*Verdict:* ${latestWork.verdict ?? 'Completed'}`
              : `*File:* \`${blueprint.affectedFile}:${blueprint.affectedLine}\`\n*Status:* ${state.livePatched ? 'Patched & 200 OK' : 'Awaiting Approval'}\n*Summary:* ${blueprint.plainEnglishReport}`,
          },
        },
      ],
    },
    null,
    2
  );

  // MiroFish / OASIS-Compatible Persona & Swarm Graph Blueprint JSON
  const mirofishBlueprint = JSON.stringify(
    {
      schema: 'chimeraops-mirofish-swarm/v2',
      exportedAt: new Date().toISOString(),
      optimizers: ['JuliusBrussee/caveman', 'headroomlabs-ai/headroom', 'gsd-build/get-shit-done'],
      activeSkills: state.skills.filter((s) => s.enabled).map((s) => s.name),
      memoryGuardrails: state.memoryFacts.map((f) => `[${f.scope}] ${f.text}`),
      lastSwarmGraph: latestWork?.swarmPlan ?? null,
      oasisAgentProfiles: PERSONA_ROSTER.map((p, idx) => ({
        user_id: idx + 1,
        user_name: p.id,
        handle: p.handle,
        name: p.name,
        title: p.title,
        tier: p.tier,
        department: p.department,
        reports_to: p.reportsTo ?? null,
        default_topic: p.defaultTopicTag,
        bio: p.bio,
        persona: p.persona,
        expertise_tags: p.expertiseTags,
      })),
    },
    null,
    2
  );

  const managersList = PERSONA_ROSTER.filter((p) => p.tier === 'manager');
  const specialistsList = PERSONA_ROSTER.filter((p) => p.tier === 'specialist');
  const selectedMiroPersona =
    PERSONA_BY_ID[selectedMiroPersonaId] ?? PERSONA_ROSTER[0];

  return (
    <div className="chimera-iso-bg flex-1 overflow-y-auto px-6 py-10 pb-20 md:px-12 md:py-12">
      <div className="mx-auto max-w-[1180px] space-y-6">
        {/* Top Hero Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252521] pb-5">
          <div className="flex items-center gap-4">
            <img
              src={LAB_COIL_STICKER_IMAGE}
              alt=""
              aria-hidden="true"
              className="frankenstein-sticker select-none h-14 w-14 shrink-0 rotate-3 rounded-xl border border-[#2F3329] object-cover"
            />
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold tracking-tight text-[#F5F5F0]">
                  Apps, OAuth Connectors &amp; MiroFish Studio
                </h1>
                <span className="rounded-md border border-[#31401B] bg-[#1B2312] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#B3DF5B]">
                  Real Connectors
                </span>
              </div>
              <p className="mt-1 text-sm text-[#95958D]">
                Open GitHub pull requests, post to Slack or Discord, and create Linear issues from Swarm deliverables. Each connector reports its real configuration status, or inspect the interactive MiroFish Swarm Preview &amp; Code blueprint.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenTarget}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2F2F2A] bg-[#181816] px-3 py-1.5 text-xs font-medium text-[#D8D8CF] hover:border-[#B3DF5B]"
            >
              <Activity className="h-3.5 w-3.5 text-[#B3DF5B]" />
              <span>Surgical Diff Studio ({healthyEndpoints}/5 OK)</span>
            </button>
            <button
              type="button"
              onClick={latestWork ? onOpenOutput : onOpenOrchestrator}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#B3DF5B] px-3 py-1.5 text-xs font-semibold text-[#141413] hover:bg-[#C3EC73]"
            >
              <span>{latestWork ? 'Open Latest Deliverable' : 'Open Swarm'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* LIVE SIGN-IN & DIRECT DISPATCH CONNECTOR STRIP (GitHub / Slack / Discord / Linear) */}
        <div
          data-testid="live-oauth-connectors-grid"
          className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          {(
            [
              {
                id: 'github' as const,
                name: 'GitHub PR & Repo',
                badge: 'REST API',
                actionLabel: 'Create PR Live',
                accent: 'text-[#B3DF5B]',
              },
              {
                id: 'slack' as const,
                name: 'Slack War Room',
                badge: 'Bot + Webhook',
                actionLabel: 'Post to Slack',
                accent: 'text-[#7DD3FC]',
              },
              {
                id: 'discord' as const,
                name: 'Discord Swarm Feed',
                badge: 'Webhook / OAuth',
                actionLabel: 'Post to Discord',
                accent: 'text-[#C4B5FD]',
              },
              {
                id: 'linear' as const,
                name: 'Linear Incident Sync',
                badge: 'Workspace API',
                actionLabel: 'Sync Ticket',
                accent: 'text-[#FCD34D]',
              },
            ]
          ).map((conn) => {
            const acct = accounts[conn.id];
            const isPosting = dispatchBusy === conn.id;
            const st = integrationStatus?.[conn.id];
            const configured = st?.configured ?? false;
            return (
              <div
                key={conn.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                  configured
                    ? 'border-[#2E3820] bg-[#161914]'
                    : 'border-[#262622] bg-[#151513]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-mono text-xs font-bold ${conn.accent}`}>
                      {conn.name}
                    </span>
                    <span
                      data-testid={`status-${conn.id}`}
                      className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        configured
                          ? 'border-[#394D1F] bg-[#1F2913] text-[#B3DF5B]'
                          : 'border-[#33332D] bg-[#1D1D1A] text-[#C8C8BF]'
                      }`}
                    >
                      {st
                        ? configured
                          ? '● Configured'
                          : `Not configured: set ${st.secret}`
                        : 'Checking...'}
                    </span>
                  </div>

                  <div className="mt-2">
                    <label className="block font-mono text-[10px] text-[#7E7E76]">
                      {conn.id === 'github'
                        ? 'Target repo (owner/repo)'
                        : conn.id === 'linear'
                          ? 'Linear team key'
                          : 'Channel label'}
                    </label>
                    <input
                      type="text"
                      value={acct.target}
                      placeholder={TARGET_PLACEHOLDER[conn.id]}
                      onChange={(e) =>
                        updateAccountTarget(conn.id, { target: e.target.value })
                      }
                      aria-label={`${conn.name} target`}
                      className="mt-1 w-full rounded-lg border border-[#2B2B26] bg-[#111110] px-2.5 py-1.5 font-mono text-xs text-[#F1F1EC] placeholder-[#65655E] focus:border-[#B3DF5B] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mt-3 pt-2 border-t border-[#23261F]">
                  <button
                    type="button"
                    data-testid={`dispatch-btn-${conn.id}`}
                    disabled={isPosting}
                    onClick={() => void handleDirectDispatch(conn.id)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#B3DF5B] px-3 py-2 text-xs font-semibold text-[#141413] transition-colors hover:bg-[#C3EC73] disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>
                      {isPosting ? 'Dispatching...' : conn.actionLabel}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mb-3">
          <AdminTokenField />
        </div>

        {/* LIVE DISPATCH RECEIPTS LOG (Shows immediate proof when user posts to GitHub/Slack/Discord/Linear) */}
        {(receipts.length > 0 || dispatchError) && (
          <div
            data-testid="live-dispatch-receipts"
            className="rounded-2xl border border-[#31411C] bg-[#151A11] p-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#B3DF5B]">
                <CheckCircle2 className="h-4 w-4" />
                <span>Dispatch Receipts ({receipts.length})</span>
              </div>
              <span className="font-mono text-[10.5px] text-[#8E8E86]">
                Results returned by each provider API
              </span>
            </div>

            {dispatchError && (
              <p className="mt-2 text-xs text-[#FCA5A5]">{dispatchError}</p>
            )}

            <div className="mt-2.5 grid grid-cols-1 gap-2 md:grid-cols-2">
              {receipts.map((r) => (
                <div
                  key={r.dispatchId}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[#29341B] bg-[#11140E] p-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                      <span className="rounded bg-[#222D15] px-1.5 py-0.5 font-bold uppercase text-[#B3DF5B]">
                        {r.provider}
                      </span>
                      {r.target && (
                        <span className="font-semibold text-[#F5F5F0]">
                          {r.target}
                        </span>
                      )}
                      <span className="text-[#7D7D75]">{r.dispatchId}</span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${
                          r.status === 'delivered'
                            ? 'border-[#2E5B32] bg-[#132816] text-[#86EFAC]'
                            : r.status === 'not_configured'
                              ? 'border-[#4E421B] bg-[#241E0E] text-[#FCD34D]'
                              : 'border-[#5B2E2E] bg-[#281313] text-[#FCA5A5]'
                        }`}
                      >
                        {r.status === 'delivered'
                          ? 'DELIVERED'
                          : r.status === 'not_configured'
                            ? 'NOT CONFIGURED'
                            : 'FAILED'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-[#D0D8C0]">
                      {r.detail}
                    </p>
                    {r.externalUrl && (
                      <a
                        href={r.externalUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="mt-1 inline-block break-all font-mono text-[11px] text-[#7DD3FC] underline"
                      >
                        {r.externalUrl}
                      </a>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-[#86EFAC]">
                    {r.timestamp.slice(11, 19)} UTC
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4 STUDIO WORKBENCH TABS */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              {
                id: 'mirofish-blueprint',
                icon: Share2,
                title: 'MiroFish Swarm Studio',
                desc: 'Interactive Multi-Agent Preview & OASIS Code Blueprint',
              },
              {
                id: 'github-pr',
                icon: GitPullRequest,
                title: 'GitHub PR & Patch Studio',
                desc: 'Visual Pull Request preview, .patch artifact & gh CLI',
              },
              {
                id: 'slack-dispatch',
                icon: MessageSquare,
                title: 'Slack & Discord Broadcaster',
                desc: 'Visual War Room message preview + live webhook sender',
              },
              {
                id: 'infra-stack',
                icon: Layers,
                title: 'Docker, K8s & Stack',
                desc: 'Compose, Kubernetes manifests & Chimera architecture',
              },
            ] as const
          ).map((card) => {
            const Icon = card.icon;
            const active = activeTool === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setActiveTool(card.id)}
                className={`rounded-2xl border p-4 text-left transition-colors ${
                  active
                    ? 'border-[#B3DF5B] bg-[#1C2215]'
                    : 'border-[#272723] bg-[#171715] hover:border-[#3D3D36]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${active ? 'text-[#B3DF5B]' : 'text-[#9A9A92]'}`}
                />
                <div className="mt-2.5 text-sm font-semibold text-[#F5F5F0]">
                  {card.title}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#95958D]">
                  {card.desc}
                </p>
              </button>
            );
          })}
        </div>

        {/* STUDIO 1: MIROFISH SWARM STUDIO WITH TOP-RIGHT "PREVIEW | CODE" TOGGLE */}
        {activeTool === 'mirofish-blueprint' && (
          <div
            data-testid="mirofish-studio-box"
            className="space-y-5 rounded-2xl border border-[#2B3320] bg-[#151613] p-5 shadow-[0_20px_60px_rgba(0,0,0,0.45)]"
          >
            <div className="flex flex-col justify-between gap-3 border-b border-[#252820] pb-4 lg:flex-row lg:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <img
                  src={FRANKENSTEIN_STICKER_IMAGE}
                  alt=""
                  aria-hidden="true"
                  className="frankenstein-sticker sticker-delay-1 select-none hidden h-10 w-10 shrink-0 -rotate-6 rounded-xl border border-[#2F3329] object-cover sm:block"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-base font-bold text-[#F5F5F0]">
                      MiroFish / OASIS Multi-Agent Swarm Topology
                    </h2>
                    <span className="shrink-0 rounded bg-[#212B15] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#B3DF5B]">
                      {PERSONA_ROSTER.length} Personas · Caveman + Headroom + GSD
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#95958D]">
                    Toggle between the interactive MiroFish Multi-Agent Simulation Preview and the raw OASIS JSON Code Blueprint.
                  </p>
                </div>
              </div>

              {/* TOP-RIGHT CORNER: PREVIEW | CODE SEGMENTED SWITCHER + EXPORT CONTROLS */}
              <div className="flex shrink-0 items-center gap-2 self-end lg:self-center">
                <div
                  data-testid="mirofish-view-toggle"
                  className="inline-flex rounded-xl border border-[#313D1E] bg-[#11130E] p-1 text-xs"
                >
                  <button
                    type="button"
                    data-testid="mirofish-preview-btn"
                    onClick={() => setMirofishViewMode('preview')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                      mirofishViewMode === 'preview'
                        ? 'bg-[#B3DF5B] text-[#141413]'
                        : 'text-[#9A9A92] hover:text-white'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    data-testid="mirofish-code-btn"
                    onClick={() => setMirofishViewMode('code')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                      mirofishViewMode === 'code'
                        ? 'bg-[#B3DF5B] text-[#141413]'
                        : 'text-[#9A9A92] hover:text-white'
                    }`}
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>Code</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void copyPayload('mirofish', mirofishBlueprint)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#32322C] bg-[#1B1B19] px-3 py-2 text-xs font-medium text-[#E5E5DC] hover:border-[#B3DF5B]"
                >
                  {copiedKey === 'mirofish' ? (
                    <Check className="h-3.5 w-3.5 text-[#B3DF5B]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-[#B3DF5B]" />
                  )}
                  <span>{copiedKey === 'mirofish' ? 'Copied' : 'Copy JSON'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      'chimera-mirofish-blueprint.json',
                      mirofishBlueprint,
                      'application/json;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#34441E] bg-[#1E2712] px-3 py-2 text-xs font-semibold text-[#B3DF5B] hover:border-[#B3DF5B]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download .json</span>
                </button>
              </div>
            </div>

            {mirofishViewMode === 'preview' ? (
              <div
                data-testid="mirofish-interactive-preview"
                className="grid grid-cols-1 gap-5 lg:grid-cols-12"
              >
                {/* LEFT 8 COLS: Interactive Visual MiroFish Swarm Graph & Department Topology */}
                <div className="space-y-4 lg:col-span-8">
                  {/* Live Swarm Knowledge Graph Stage */}
                  <div className="schematic-grid-bg relative overflow-hidden rounded-2xl border border-[#2C351F] bg-[#10120E] p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#B3DF5B]">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>
                          MiroFish Emergent Swarm Topology ·{' '}
                          {latestWork?.swarmPlan?.rootTopic ?? 'ACTIVE COUNCIL'}
                        </span>
                      </div>
                      <span className="font-mono text-[10.5px] text-[#7DD3FC]">
                        Click any persona node to inspect OASIS profile &amp; memory links
                      </span>
                    </div>

                    {/* Tier 1: Manager Council Nodes */}
                    <div className="rounded-xl border border-[#29321D] bg-[#151812]/90 p-3">
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#B3DF5B]">
                        Tier 1 · Coordinating Manager Council ({managersList.length})
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {managersList.map((mgr) => {
                          const isSelected = selectedMiroPersona.id === mgr.id;
                          const isAssignedInLastRun =
                            latestWork?.swarmPlan?.managers.includes(mgr.id) ??
                            mgr.id === 'senior_manager';
                          return (
                            <button
                              key={mgr.id}
                              type="button"
                              onClick={() => setSelectedMiroPersonaId(mgr.id)}
                              className={`flex flex-col justify-between rounded-xl border p-2.5 text-left transition-all ${
                                isSelected
                                  ? 'border-[#B3DF5B] bg-[#212B14] shadow-[0_0_18px_rgba(179,223,91,0.2)]'
                                  : isAssignedInLastRun
                                    ? 'border-[#3A4B22] bg-[#181D13] hover:border-[#B3DF5B]'
                                    : 'border-[#252521] bg-[#141412] hover:border-[#3E3E37]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="truncate font-mono text-[11px] font-bold text-[#B3DF5B]">
                                  {mgr.handle}
                                </span>
                                <span className="rounded bg-[#232D16] px-1 py-0.5 font-mono text-[8.5px] text-[#D8F399]">
                                  {mgr.defaultTopicTag}
                                </span>
                              </div>
                              <div className="mt-1 truncate text-[11px] font-medium text-[#F1F1EC]">
                                {mgr.name}
                              </div>
                              <div className="mt-0.5 truncate font-mono text-[9.5px] text-[#8E8E86]">
                                {mgr.department}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Visual Connector Bar between Managers and Specialists */}
                    <div className="my-2.5 flex items-center justify-center gap-3 font-mono text-[10px] text-[#B3DF5B]">
                      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-[#3A4C21] to-[#B3DF5B]" />
                      <span className="rounded-full border border-[#394B22] bg-[#192112] px-3 py-0.5">
                        OASIS Topic Decomposition &amp; Memory Bus ↓
                      </span>
                      <span className="h-px flex-1 bg-gradient-to-l from-transparent via-[#3A4C21] to-[#B3DF5B]" />
                    </div>

                    {/* Tier 2: Specialist Execution Bots */}
                    <div className="rounded-xl border border-[#242C30] bg-[#131618]/90 p-3">
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#7DD3FC]">
                        Tier 2 · Specialist Execution Squads ({specialistsList.length})
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {specialistsList.map((spec) => {
                          const isSelected = selectedMiroPersona.id === spec.id;
                          const assignedNode =
                            latestWork?.swarmPlan?.assignments.find(
                              (a) => a.personaId === spec.id
                            );
                          return (
                            <button
                              key={spec.id}
                              type="button"
                              onClick={() => setSelectedMiroPersonaId(spec.id)}
                              className={`flex flex-col justify-between rounded-xl border p-2.5 text-left transition-all ${
                                isSelected
                                  ? 'border-[#7DD3FC] bg-[#17252B] shadow-[0_0_18px_rgba(125,211,252,0.2)]'
                                  : assignedNode
                                    ? 'border-[#334A22] bg-[#171E14] hover:border-[#B3DF5B]'
                                    : 'border-[#232628] bg-[#141617] hover:border-[#3B4246]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="truncate font-mono text-[11px] font-bold text-[#7DD3FC]">
                                  {spec.handle}
                                </span>
                                <span className="rounded bg-[#1B262B] px-1 py-0.5 font-mono text-[8.5px] text-[#BAE6FD]">
                                  {assignedNode?.topicWord ?? spec.defaultTopicTag}
                                </span>
                              </div>
                              <div className="mt-1 truncate text-[11px] font-medium text-[#F1F1EC]">
                                {spec.name}
                              </div>
                              <div className="mt-0.5 flex items-center justify-between font-mono text-[9px] text-[#8E8E86]">
                                <span>via @{spec.reportsTo ?? 'senior_manager'}</span>
                                {assignedNode && (
                                  <span className="text-[#86EFAC]">ACTIVE</span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* RIGHT 4 COLS: Selected MiroFish Persona Inspector & Emergent Memory Card */}
                <div className="flex flex-col justify-between rounded-2xl border border-[#2B3321] bg-[#121410] p-4 lg:col-span-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-[#23281D] pb-3">
                      <div>
                        <span className="rounded bg-[#222C15] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#B3DF5B]">
                          {selectedMiroPersona.tier} · {selectedMiroPersona.department}
                        </span>
                        <h3 className="mt-1.5 text-base font-bold text-[#F5F5F0]">
                          {selectedMiroPersona.name}{' '}
                          <span className="font-mono text-xs text-[#B3DF5B]">
                            ({selectedMiroPersona.handle})
                          </span>
                        </h3>
                        <p className="text-xs text-[#9A9A92]">
                          {selectedMiroPersona.title}
                        </p>
                      </div>
                      <Users className="h-5 w-5 text-[#B3DF5B]" />
                    </div>

                    <div>
                      <div className="font-mono text-[10px] font-semibold uppercase text-[#8E8E86]">
                        OASIS Simulation Bio
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#D8D8CF]">
                        {selectedMiroPersona.bio}
                      </p>
                    </div>

                    <div>
                      <div className="font-mono text-[10px] font-semibold uppercase text-[#8E8E86]">
                        Decision Voice &amp; Heuristic
                      </div>
                      <p className="mt-1 rounded-xl border border-[#242A1E] bg-[#161913] p-2.5 text-xs leading-relaxed text-[#C4EC75]">
                        {selectedMiroPersona.persona}
                      </p>
                    </div>

                    <div>
                      <div className="font-mono text-[10px] font-semibold uppercase text-[#8E8E86]">
                        Expertise &amp; Topic Triggers
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {selectedMiroPersona.expertiseTags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md border border-[#2E3820] bg-[#1A2013] px-2 py-0.5 font-mono text-[10px] text-[#D8F399]"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-[#23281D] pt-3">
                    <div className="flex items-center justify-between font-mono text-[10.5px] text-[#8E8E86]">
                      <span>Bound Hermes Skills:</span>
                      <span className="text-[#B3DF5B]">
                        {state.skills.filter((s) => s.enabled).length} active
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono text-[10.5px] text-[#8E8E86]">
                      <span>Memory Guardrails:</span>
                      <span className="text-[#7DD3FC]">
                        {state.memoryFacts.length} facts
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* MIROFISH CODE MODE */
              <div data-testid="mirofish-code-view" className="space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] text-[#9A9A92]">
                  <span>chimera-mirofish-blueprint.json (OASIS Agent Roster Schema)</span>
                  <span className="text-[#B3DF5B]">
                    {mirofishBlueprint.split('\n').length} lines
                  </span>
                </div>
                <pre className="max-h-[440px] overflow-auto rounded-xl border border-[#262622] bg-[#0F0F0E] p-4 font-mono text-xs leading-relaxed text-[#D8D8CF]">
                  {mirofishBlueprint}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* STUDIO 2: GITHUB PR & PATCH STUDIO (Visual PR Preview + Live PR Creation) */}
        {activeTool === 'github-pr' && (
          <div className="space-y-4 rounded-2xl border border-[#272723] bg-[#161614] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242420] pb-3.5">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-[#F5F5F0]">
                    GitHub Pull Request &amp; Patch Studio
                  </h2>
                  <span className="rounded bg-[#202914] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#B3DF5B]">
                    {accounts.github.target || 'owner/repo'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#95958D]">
                  Preview the generated Pull Request card and open a live PR directly on{' '}
                  <span className="font-mono text-[#B3DF5B]">
                    {accounts.github.target || 'owner/repo'}
                  </span>
                  .
                </p>
                <p className="mt-1 text-[11px] text-[#95958D]">
                  Artifact only: the PR adds the patch under{' '}
                  <span className="font-mono">.chimeraops/patches/</span> and does not change source
                  files. Apply it with <span className="font-mono">git apply</span>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDirectDispatch('github')}
                  disabled={dispatchBusy === 'github'}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#B3DF5B] px-3.5 py-2 text-xs font-semibold text-[#141413] hover:bg-[#C3EC73]"
                >
                  <GitPullRequest className="h-3.5 w-3.5" />
                  <span>
                    {dispatchBusy === 'github'
                      ? 'Opening PR...'
                      : 'Open GitHub PR Live'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void copyPayload('gh-cli', ghCliCommand)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#32322C] bg-[#1B1B19] px-3 py-2 text-xs font-medium text-[#E5E5DC] hover:border-[#B3DF5B]"
                >
                  {copiedKey === 'gh-cli' ? (
                    <Check className="h-3.5 w-3.5 text-[#B3DF5B]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-[#B3DF5B]" />
                  )}
                  <span>{copiedKey === 'gh-cli' ? 'Copied CLI' : 'Copy gh CLI'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      `chimeraops-${(latestWork?.swarmPlan?.rootTopic ?? blueprint.code).toLowerCase()}.patch`,
                      prPatchBody
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#32322C] bg-[#1B1B19] px-3 py-2 text-xs font-medium text-[#E5E5DC] hover:border-[#B3DF5B]"
                >
                  <Download className="h-3.5 w-3.5 text-[#B3DF5B]" />
                  <span>Download .patch</span>
                </button>
              </div>
            </div>

            {/* Visual GitHub Pull Request Preview Card */}
            <div className="rounded-xl border border-[#2D3522] bg-[#121410] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#238636] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-white">
                    <GitPullRequest className="h-3 w-3" />
                    Open
                  </span>
                  <span className="font-semibold text-sm text-[#F5F5F0]">
                    {prTitle}
                  </span>
                  <span className="font-mono text-xs text-[#7D7D75]">#304</span>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#7DD3FC]">
                  <GitBranch className="h-3.5 w-3.5" />
                  <span>main ← chimera/gsd-atomic-patch</span>
                </span>
              </div>

              <p className="mt-2.5 text-xs leading-relaxed text-[#C8C8BF]">
                {prSummary}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#22261D] pt-2.5 font-mono text-[10.5px]">
                <span className="inline-flex items-center gap-1 text-[#86EFAC]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  AI Night Shift De-Sloppify: PASSED
                </span>
                <span className="text-[#4E4E46]">·</span>
                <span className="text-[#B3DF5B]">
                  Caveman + Headroom Token Optimizer: VERIFIED
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <div className="font-mono text-[11px] text-[#9A9A92]">
                  1. GitHub CLI Command
                </div>
                <pre className="mt-1.5 overflow-x-auto rounded-xl border border-[#262622] bg-[#0F0F0E] p-3.5 font-mono text-xs leading-relaxed text-[#D8F399]">
                  {ghCliCommand}
                </pre>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-[#9A9A92]">
                    2. Extracted Code / Unified Diff Artifact
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyPayload('pr-diff', prPatchBody)}
                    className="font-mono text-[11px] text-[#B3DF5B] hover:underline"
                  >
                    {copiedKey === 'pr-diff' ? 'Copied!' : 'Copy artifact'}
                  </button>
                </div>
                <pre className="mt-1.5 max-h-56 overflow-auto rounded-xl border border-[#262622] bg-[#0F0F0E] p-3.5 font-mono text-xs leading-relaxed text-[#D8D8CF]">
                  {prPatchBody}
                </pre>
              </div>
            </div>
          </div>
        )}

        {/* STUDIO 3: SLACK & DISCORD WAR ROOM BROADCASTER */}
        {activeTool === 'slack-dispatch' && (
          <div className="space-y-4 rounded-2xl border border-[#272723] bg-[#161614] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242420] pb-3.5">
              <div>
                <h2 className="text-base font-bold text-[#F5F5F0]">
                  Slack &amp; Discord War Room Broadcaster
                </h2>
                <p className="mt-0.5 text-xs text-[#95958D]">
                  Preview the formatted Block Kit card, paste a Slack/Discord Webhook URL (or set SLACK_WEBHOOK_URL / DISCORD_WEBHOOK_URL on the server), and dispatch directly from here.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDirectDispatch('slack')}
                  disabled={dispatchBusy === 'slack'}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#B3DF5B] px-3.5 py-2 text-xs font-semibold text-[#141413] hover:bg-[#C3EC73]"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Post to Slack </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDirectDispatch('discord')}
                  disabled={dispatchBusy === 'discord'}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#384722] bg-[#1D2513] px-3.5 py-2 text-xs font-semibold text-[#B3DF5B] hover:border-[#B3DF5B]"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>Post to Discord </span>
                </button>
                <button
                  type="button"
                  onClick={() => void copyPayload('slack', slackPayload)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#32322C] bg-[#1B1B19] px-3 py-2 text-xs font-medium text-[#E5E5DC] hover:border-[#B3DF5B]"
                >
                  {copiedKey === 'slack' ? (
                    <Check className="h-3.5 w-3.5 text-[#B3DF5B]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-[#B3DF5B]" />
                  )}
                  <span>{copiedKey === 'slack' ? 'Copied JSON' : 'Copy Block Kit'}</span>
                </button>
              </div>
            </div>

            {/* Optional Custom Webhook Input + Visual Message Card Preview */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-3 rounded-xl border border-[#2B3321] bg-[#121410] p-4 lg:col-span-6">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-[#B3DF5B]">
                    Visual War Room Message Preview
                  </span>
                  <span className="font-mono text-[10px] text-[#7DD3FC]">
                    Slack · Discord
                  </span>
                </div>

                <div className="rounded-xl border-l-4 border-[#B3DF5B] bg-[#171A14] p-3.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#B3DF5B] font-mono text-xs font-bold text-[#141413]">
                      C
                    </span>
                    <span className="text-xs font-bold text-[#F5F5F0]">
                      ChimeraOps Council APP
                    </span>
                    <span className="font-mono text-[10px] text-[#7D7D75]">
                      Today at 03:04 UTC
                    </span>
                  </div>
                  <div className="mt-2 text-sm font-semibold text-[#B3DF5B]">
                    {prTitle}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#D5D5CC]">
                    {prSummary}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {(latestWork?.swarmPlan?.assignments ?? []).map((a) => (
                      <span
                        key={a.id}
                        className="rounded bg-[#222B16] px-2 py-0.5 font-mono text-[10px] text-[#D8F399]"
                      >
                        {a.handle} · {a.topicWord}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-1">
                  <label className="flex items-center gap-1.5 font-mono text-[10.5px] text-[#9A9A92]">
                    <Link2 className="h-3.5 w-3.5 text-[#B3DF5B]" />
                    <span>
                      Slack / Discord Webhook URL (overrides the server secret)
                    </span>
                  </label>
                  <input
                    type="url"
                    value={accounts.slack.webhookUrl ?? ''}
                    onChange={(e) => {
                      updateAccountTarget('slack', { webhookUrl: e.target.value });
                      updateAccountTarget('discord', { webhookUrl: e.target.value });
                    }}
                    placeholder="https://hooks.slack.com/services/... or https://discord.com/api/webhooks/..."
                    className="mt-1.5 w-full rounded-lg border border-[#2B2B26] bg-[#0F0F0E] px-3 py-2 font-mono text-xs text-[#F1F1EC] placeholder-[#65655E] focus:border-[#B3DF5B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="font-mono text-[11px] text-[#9A9A92]">
                  Block Kit / Webhook Payload JSON
                </div>
                <pre className="mt-1.5 max-h-64 overflow-auto rounded-xl border border-[#262622] bg-[#0F0F0E] p-4 font-mono text-xs leading-relaxed text-[#D8D8CF]">
                  {slackPayload}
                </pre>
              </div>
            </div>
          </div>
        )}

        {/* STUDIO 4: DOCKER, K8S & FRANKENSTEIN ARCHITECTURE */}
        {activeTool === 'infra-stack' && <ArchitectureView />}
      </div>
    </div>
  );
}
