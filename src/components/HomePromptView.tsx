import {
  Activity,
  ChevronDown,
  Globe,
  History,
  MessageSquare,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  BRAIN_JAR_STICKER_IMAGE,
  FRANKENSTEIN_STICKER_IMAGE,
  PROVIDER_PROFILES,
  SKULL_PCB_STICKER_IMAGE,
  TESLA_HAND_STICKER_IMAGE,
} from '../warroom/incidents';
import type { DepthMode, IncidentId, ProviderId, WarRoomState } from '../warroom/types';
import { ChimeraEmblem } from './IconRail';
import { OrbitingComposer, WorkingDotsLabel } from './ThinkingComposer';

interface HomePromptViewProps {
  state: WarRoomState;
  activeConversationId: string | null;
  isWorking: boolean;
  depthMode: DepthMode;
  onChangeDepthMode: (mode: DepthMode) => void;
  onSelectProvider: (providerId: ProviderId) => void;
  onExecuteRealTask: (prompt: string, modeOverride?: DepthMode) => void;
  onDispatchIncident: (prompt: string, incidentId: IncidentId) => void;
  onStopSwarm: () => void;
  onOpenLiveTarget: () => void;
  onOpenHermesHub: () => void;
  onOpenConversation: (conversationId: string) => void;
  onDeleteConversation: (conversationId: string) => void;
}

const QUICK_TASKS: Array<{
  label: string;
  prompt: string;
  kind: 'real' | 'incident';
  incidentId?: IncidentId;
  mode?: DepthMode;
}> = [
  {
    label: '⚡ Build TS Rate Limiter',
    prompt:
      'Write a production TypeScript sliding-window rate limiter middleware for Express with Redis fallback and edge-case tests.',
    kind: 'real',
    mode: 'balanced',
  },
  {
    label: '🧪 Neon vs RDS Verdict',
    prompt:
      'Compare Neon Postgres copy-on-write branching vs AWS RDS read replicas for ephemeral CI testing. Give a crisp verdict and flip factor.',
    kind: 'real',
    mode: 'balanced',
  },
  {
    label: '💀 Checkout API 500 Demo',
    prompt:
      'POST /api/checkout/charge is throwing HTTP 500 TypeError on regionRate for EU-WEST traffic. Investigate, patch, verify in sandbox, and hold for approval.',
    kind: 'incident',
    incidentId: 'checkout-tax-crash',
  },
  {
    label: '👋 Test "hi" (Trivial Fast Lane)',
    prompt: 'hi',
    kind: 'real',
    mode: 'fast',
  },
];

export function HomePromptView({
  state,
  activeConversationId,
  isWorking,
  depthMode,
  onChangeDepthMode,
  onSelectProvider,
  onExecuteRealTask,
  onDispatchIncident,
  onStopSwarm,
  onOpenLiveTarget,
  onOpenHermesHub,
  onOpenConversation,
  onDeleteConversation,
}: HomePromptViewProps) {
  const [prompt, setPrompt] = useState('');
  const [showSessions, setShowSessions] = useState(false);
  const [showMentionMenu, setShowMentionMenu] = useState(false);
  const [sessionFilter, setSessionFilter] = useState('');
  const [failedStickers, setFailedStickers] = useState<Record<string, boolean>>({});

  const markStickerFailed = (key: string) =>
    setFailedStickers((prev) => ({ ...prev, [key]: true }));

  const handlePromptTextSubmit = (rawText: string) => {
    const text = rawText.trim();
    if (!text) {
      onDispatchIncident(
        'POST /api/checkout/charge is throwing HTTP 500 on EU-WEST traffic. Wake the 4-agent monster orchestrator to trace, patch, and test safely.',
        'checkout-tax-crash'
      );
      return;
    }
    onExecuteRealTask(text, depthMode);
  };

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    handlePromptTextSubmit(prompt);
  };

  const handleInsertSampleStackTrace = () => {
    setPrompt(
      "Fix this production crash and write a unit test:\nTypeError: Cannot read properties of undefined (reading 'regionRate') at calculateOrderTotals (src/services/checkoutService.ts:42:37) when region is 'EU-WEST' with coupon 'FLASH30'."
    );
  };

  const filteredConversations = state.conversations.filter((c) =>
    c.title.toLowerCase().includes(sessionFilter.trim().toLowerCase())
  );

  return (
    <div className="chimera-iso-bg relative flex min-h-screen flex-1 overflow-hidden pb-16 md:pb-0">
      {/* Peripheral Die-Cut Creepy Frankenstein Laptop Stickers (Animated on Hover — Never Redirects Tabs) */}
      {!failedStickers.skull && (
        <div
          aria-hidden="true"
          className="frankenstein-sticker sticker-delay-1 select-none absolute left-8 top-24 z-10 hidden h-20 w-20 -rotate-12 overflow-hidden rounded-2xl border border-[#2D3228] bg-[#141413] p-0.5 opacity-90 xl:block"
        >
          <img
            src={SKULL_PCB_STICKER_IMAGE}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => markStickerFailed('skull')}
            className="h-full w-full rounded-xl object-cover"
          />
        </div>
      )}

      {!failedStickers.jar && (
        <div
          aria-hidden="true"
          className="frankenstein-sticker sticker-delay-2 select-none absolute right-10 top-24 z-10 hidden h-20 w-20 rotate-12 overflow-hidden rounded-2xl border border-[#2D3228] bg-[#141413] p-0.5 opacity-90 xl:block"
        >
          <img
            src={BRAIN_JAR_STICKER_IMAGE}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => markStickerFailed('jar')}
            className="h-full w-full rounded-xl object-cover"
          />
        </div>
      )}

      {!failedStickers.hand && (
        <div
          aria-hidden="true"
          className="frankenstein-sticker sticker-delay-3 select-none absolute bottom-10 right-12 z-10 hidden h-20 w-20 -rotate-6 overflow-hidden rounded-2xl border border-[#2D3228] bg-[#141413] p-0.5 opacity-90 xl:block"
        >
          <img
            src={TESLA_HAND_STICKER_IMAGE}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => markStickerFailed('hand')}
            className="h-full w-full rounded-xl object-cover"
          />
        </div>
      )}

      {/* Saved Conversations Drawer */}
      {showSessions && (
        <aside
          data-testid="conversations-drawer"
          aria-label="Recent War Room conversations"
          className="z-20 flex w-80 shrink-0 flex-col border-r border-[#262622] bg-[#121211]/95 p-4 backdrop-blur"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F1F1EC]">
              Conversations ({state.conversations.length})
            </h2>
            <button
              type="button"
              onClick={() => setShowSessions(false)}
              aria-label="Close conversations sidebar"
              className="rounded-lg p-1.5 text-[#8D8D85] hover:bg-[#1E1E1B] hover:text-[#F1F1EC]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#75756E]" />
            <input
              type="text"
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value)}
              placeholder="Search saved conversations..."
              aria-label="Search conversations"
              className="w-full rounded-lg border border-[#2A2A26] bg-[#181816] py-2 pl-8 pr-3 text-xs text-[#F1F1EC] placeholder-[#75756E] focus:border-[#B3DF5B] focus:outline-none"
            />
          </div>

          <div className="mt-4 flex-1 space-y-2 overflow-y-auto">
            {filteredConversations.length === 0 ? (
              <div className="rounded-xl border border-[#242420] bg-[#161614] p-3 text-xs text-[#8A8A82]">
                No saved conversations match your filter.
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isReal = conv.kind === 'real' || Boolean(conv.workId || conv.work);
                const busyItem =
                  conv.status === 'working' ||
                  (isWorking && conv.id === activeConversationId);
                const isSelected = conv.id === activeConversationId;
                const msgCount = conv.messages?.length ?? 0;
                return (
                  <div
                    key={conv.id}
                    data-testid={`conversation-item-${conv.id}`}
                    className={`group flex items-start gap-1.5 rounded-xl border p-2.5 transition-colors ${
                      isSelected
                        ? 'border-[#B3DF5B]/60 bg-[#1B2214]'
                        : 'border-[#252521] bg-[#181816] hover:border-[#B3DF5B]/45 hover:bg-[#1E1E1B]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenConversation(conv.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase ${
                            isReal
                              ? 'bg-[#202B14] text-[#B3DF5B]'
                              : 'bg-[#281E1A] text-[#FDBA74]'
                          }`}
                        >
                          {isReal ? 'Swarm' : 'Incident'}
                        </span>
                        <span className="truncate text-xs font-medium text-[#F1F1EC]">
                          {conv.title}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#8A8A82]">
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="h-3 w-3 text-[#6E6E66]" />
                          {conv.status === 'resolved'
                            ? 'Saved · Done'
                            : conv.status === 'working'
                              ? 'Running'
                              : 'Saved'}
                          {msgCount > 0 && ` · ${msgCount} msgs`}
                        </span>
                        {busyItem ? (
                          <WorkingDotsLabel />
                        ) : (
                          <span className="font-mono text-[10px] tabular-nums">
                            {conv.updatedAt}
                          </span>
                        )}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteConversation(conv.id);
                      }}
                      title="Delete saved conversation"
                      aria-label={`Delete ${conv.title}`}
                      className="rounded-lg p-1 text-[#6C6C64] opacity-0 transition-opacity hover:bg-[#2A1B1B] hover:text-[#FCA5A5] group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* Main Centered Formwright-inspired Stage */}
      <div className="relative flex flex-1 flex-col">
        <header className="flex items-center justify-between px-6 py-4">
          <button
            type="button"
            data-testid="home-conversations-btn"
            onClick={() => setShowSessions((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#2A2A26] bg-[#191917]/90 px-3 py-1.5 text-xs font-medium text-[#C8C8BF] transition-colors hover:border-[#3E3E38] hover:text-[#F1F1EC] whitespace-nowrap"
          >
            <History className="h-3.5 w-3.5 text-[#B3DF5B]" />
            <span>Conversations</span>
            <span className="font-mono text-[11px] text-[#85857D] tabular-nums">
              ({state.conversations.length})
            </span>
          </button>
        </header>

        {/* Centered Hero Prompt Canvas */}
        <main className="mx-auto flex w-full max-w-[780px] flex-1 flex-col items-center justify-center px-5 pb-12 pt-2">
          {/* Brand Lockup + Hand-Crafted Die-Cut Frankenstein Lab Sticker (Non-Redirecting) */}
          <div className="mb-7 flex items-center gap-4">
            {!failedStickers.hero ? (
              <div
                aria-hidden="true"
                className="frankenstein-sticker select-none h-16 w-16 shrink-0 -rotate-6 overflow-hidden rounded-2xl border border-[#2F3329] bg-[#141413] p-0.5"
              >
                <img
                  src={FRANKENSTEIN_STICKER_IMAGE}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => markStickerFailed('hero')}
                  className="h-full w-full rounded-xl object-cover"
                />
              </div>
            ) : (
              <ChimeraEmblem className="h-10 w-10" />
            )}

            <div className="text-left">
              <div className="flex items-center gap-2.5">
                <ChimeraEmblem className="h-7 w-7" />
                <h1 className="text-3xl font-bold tracking-tight text-[#F5F5F0] sm:text-[34px]">
                  ChimeraOps
                </h1>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#A3A39B]">
                When production bleeds at 3:00 AM, wake the stitched council — 12 specialist personas that dissect, patch, and sandbox-verify code before you even rub your eyes.
              </p>
            </div>
          </div>

          {/* Primary Prompt Composer Box with OpenBot Orbiting Border Animation */}
          <form onSubmit={handleSubmit} className="w-full">
            <OrbitingComposer
              id="chimera-home-prompt"
              ariaLabel="Describe an outage, code task, or question for ChimeraOps"
              value={prompt}
              placeholder="What monster are we waking tonight? Drop a 3:00 AM stack trace, attach files via +, or describe what to build..."
              rows={4}
              isThinking={isWorking}
              onChange={setPrompt}
              onSubmit={handleSubmit}
              onSubmitPrompt={handlePromptTextSubmit}
              onStop={onStopSwarm}
              onPlusClick={handleInsertSampleStackTrace}
              plusTitle="Attach files (No .ZIP files)"
              leftControls={
                <div className="relative">
                  <button
                    type="button"
                    data-testid="home-mention-bot-btn"
                    onClick={() => setShowMentionMenu((v) => !v)}
                    className="rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#8F8F86] transition-colors hover:bg-[#252522] hover:text-[#D5D5CC]"
                  >
                    @mention bot
                  </button>
                  {showMentionMenu && (
                    <div
                      data-testid="mention-bot-menu"
                      className="absolute bottom-full left-0 z-40 mb-2 max-h-56 w-64 overflow-y-auto rounded-2xl border border-[#303A20] bg-[#151712] p-1.5 shadow-[0_18px_50px_rgba(0,0,0,0.8)]"
                    >
                      {(
                        [
                          { handle: '@skill_bot', role: 'Hermes Skill Broker (Monitors & Supplies Skills)' },
                          { handle: '@common_people', role: 'Common People Pulse (Public Input & Sentiment)' },
                          { handle: '@senior_manager', role: 'Executive Delivery Lead' },
                          { handle: '@senior_dev', role: 'Principal Systems Engineer' },
                          { handle: '@frontend', role: 'React & UI Specialist' },
                          { handle: '@backend', role: 'APIs & Distributed Systems' },
                          { handle: '@data_architect', role: 'Postgres, Neon & Redis' },
                          { handle: '@security', role: 'AppSec & Threat Auditor' },
                          { handle: '@qa', role: 'Independent Test Verifier' },
                        ] as const
                      ).map((bot) => (
                        <button
                          key={bot.handle}
                          type="button"
                          onClick={() => {
                            setPrompt((prev) =>
                              prev.includes(bot.handle)
                                ? prev
                                : `${bot.handle} ${prev}`.trim() + ' '
                            );
                            setShowMentionMenu(false);
                          }}
                          className="flex w-full flex-col rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-[#202717]"
                        >
                          <span className="font-mono text-xs font-bold text-[#B3DF5B]">
                            {bot.handle}
                          </span>
                          <span className="text-[10.5px] text-[#9A9A92]">
                            {bot.role}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              }
            />

            {/* Sub-Composer Control Bar (Swarm runs by default — no mode toggle needed) */}
            <div className="mt-3 flex flex-wrap items-center justify-end gap-3 px-1">
              <div className="flex items-center gap-3 text-xs text-[#9E9E95]">
                <label className="relative inline-flex items-center gap-1.5">
                  <span className="sr-only">Model provider</span>
                  <select
                    aria-label="Select AI provider"
                    value={state.providerId}
                    onChange={(e) => onSelectProvider(e.target.value as ProviderId)}
                    className="cursor-pointer appearance-none rounded-md bg-transparent py-1 pl-1 pr-5 text-xs font-medium text-[#C5C5BC] hover:text-white focus:outline-none"
                  >
                    {PROVIDER_PROFILES.map((p) => (
                      <option key={p.id} value={p.id} className="bg-[#1C1C1A] text-[#F1F1EC]">
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none -ml-4 h-3.5 w-3.5 text-[#7E7E76]" />
                </label>

                <label className="relative inline-flex items-center gap-1.5">
                  <span className="sr-only">Council depth mode</span>
                  <select
                    aria-label="Council depth mode"
                    value={depthMode}
                    onChange={(e) => onChangeDepthMode(e.target.value as DepthMode)}
                    className="cursor-pointer appearance-none rounded-md bg-transparent py-1 pl-1 pr-5 text-xs font-medium text-[#B3DF5B] hover:text-[#D5F594] focus:outline-none"
                  >
                    <option value="fast" className="bg-[#1C1C1A] text-[#F1F1EC]">
                      Fast Lane
                    </option>
                    <option value="balanced" className="bg-[#1C1C1A] text-[#F1F1EC]">
                      Balanced Swarm
                    </option>
                    <option value="max" className="bg-[#1C1C1A] text-[#F1F1EC]">
                      Max 4-Agent Council
                    </option>
                  </select>
                  <ChevronDown className="pointer-events-none -ml-4 h-3.5 w-3.5 text-[#7E7E76]" />
                </label>
              </div>
            </div>
          </form>

          {/* Quick Example Prompts Row */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 text-xs text-[#8D8D85]">
            {QUICK_TASKS.map((item, idx) => (
              <div key={item.label} className="flex items-center gap-2.5">
                {idx > 0 && (
                  <span aria-hidden="true" className="text-[#4B4B44]">
                    ·
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (item.kind === 'incident' && item.incidentId) {
                      onDispatchIncident(item.prompt, item.incidentId);
                    } else {
                      onExecuteRealTask(item.prompt, item.mode ?? depthMode);
                    }
                  }}
                  className="transition-colors hover:text-[#B3DF5B]"
                >
                  {item.label}
                </button>
              </div>
            ))}
          </div>

          {/* 2-Card Bottom Action Strip (Removed redundant Launch War Room card per user feedback) */}
          <div className="mt-8 grid w-full grid-cols-1 gap-3.5 md:grid-cols-2">
            <button
              type="button"
              onClick={onOpenHermesHub}
              className="group flex items-start gap-3.5 rounded-2xl border border-[#2B2B26] bg-[#1C1C1A] p-4 text-left text-[#F1F1EC] transition-colors hover:border-[#43433B] hover:bg-[#21211E] focus-visible:outline-2 focus-visible:outline-[#B3DF5B]"
            >
              <Globe className="mt-0.5 h-5 w-5 shrink-0 text-[#B3DF5B]" />
              <div>
                <div className="text-sm font-semibold leading-snug">
                  Marketplace by Hermes
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#92928A]">
                  Sync live from NousResearch Hermes Marketplace &amp; import SKILL.md
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenLiveTarget}
              className="group flex items-start gap-3.5 rounded-2xl border border-[#2B2B26] bg-[#1C1C1A] p-4 text-left text-[#F1F1EC] transition-colors hover:border-[#43433B] hover:bg-[#21211E] focus-visible:outline-2 focus-visible:outline-[#B3DF5B]"
            >
              <Activity className="mt-0.5 h-5 w-5 shrink-0 text-[#B3DF5B]" />
              <div>
                <div className="text-sm font-semibold leading-snug">
                  Night Shift &amp; Surgical Diff Studio
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#92928A]">
                  Inspect generated files, De-Sloppify pass, and shift handoff diffs
                </p>
              </div>
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}
