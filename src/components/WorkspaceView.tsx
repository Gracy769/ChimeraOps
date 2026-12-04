import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Columns,
  Copy,
  Cpu,
  Download,
  FileCode2,
  Folder,
  FolderOpen,
  History,
  Layers,
  Maximize2,
  Minimize2,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  WrapText,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { LiveRuntimePanel } from './LiveRuntimePanel';
import {
  computeOptimizerTelemetry,
  type CavemanLevel,
  type OptimizerSettings,
} from '../warroom/contextOptimizer';
import {
  buildNightShiftBriefing,
  extractVirtualFiles,
  groupFilesByFolder,
  type VirtualFileEntry,
} from '../warroom/fileTreeParser';
import {
  BRAIN_JAR_STICKER_IMAGE,
  FRANKENSTEIN_STICKER_IMAGE,
  INCIDENTS,
  INCIDENT_ORDER,
  LAB_COIL_STICKER_IMAGE,
  PROVIDER_PROFILES,
  SKULL_PCB_STICKER_IMAGE,
  STITCHED_HEART_STICKER_IMAGE,
  getKiroweenGhostAvatar,
} from '../warroom/incidents';
import { cleanChatPreviewText } from '../warroom/markdownFormatter';
import type {
  DepthMode,
  GeminiWarRoomAnalysis,
  IncidentId,
  OrchestratorNodeId,
  ProviderId,
  WarRoomState,
} from '../warroom/types';
import { generatePostmortemMarkdown } from '../warroom/warRoomEngine';
import { ChimeraEmblem } from './IconRail';
import { OrchestratorSchematic } from './OrchestratorSchematic';
import {
  RealWorkOutputView,
  type DeliverableFocusRequest,
} from './RealWorkOutputView';
import {
  OrbitingComposer,
  ThinkingIndicator,
  WorkingDotsLabel,
} from './ThinkingComposer';

export type WorkspaceTab = 'orchestrator' | 'output' | 'diff' | 'sandbox';

interface WorkspaceViewProps {
  state: WarRoomState;
  activeConversationId: string | null;
  activeTab: WorkspaceTab;
  isAutoPlaying: boolean;
  showIncidentSim: boolean;
  depthMode: DepthMode;
  realWorkStatus: string;
  selectedNode: OrchestratorNodeId;
  optimizerSettings: OptimizerSettings;
  compactedTurnsCount: number;
  reclaimedTokensCount: number;
  onUpdateOptimizerSettings: (patch: Partial<OptimizerSettings>) => void;
  onCompactChatNow: () => void;
  onChangeTab: (tab: WorkspaceTab) => void;
  onChangeDepthMode: (mode: DepthMode) => void;
  onSelectNode: (node: OrchestratorNodeId) => void;
  onBackHome: () => void;
  onOpenConversation: (conversationId: string) => void;
  onDeleteConversation: (conversationId: string) => void;
  onSelectIncident: (incidentId: IncidentId) => void;
  onSelectProvider: (providerId: ProviderId) => void;
  onToggleAutoPlay: () => void;
  onStopSwarm: () => void;
  onStepNext: () => void;
  onApproveDeploy: () => void;
  onRejectRerun: () => void;
  onResetOutage: () => void;
  onApplyGeminiAudit: (analysis: GeminiWarRoomAnalysis) => void;
  onSendFollowUpChat: (text: string) => Promise<void>;
  onSelectWorkHistory: (workId: string) => void;
  onRunQuickRealTask: (prompt: string, mode?: DepthMode) => void;
  onLaunchIncidentDemo: () => void;
  onClearSwarmCanvas: () => void;
  chatBusy: boolean;
  chatError: string | null;
}

const WORKSPACE_TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'orchestrator', label: 'Swarm' },
  { id: 'output', label: 'Output' },
  { id: 'diff', label: 'Code Diff' },
  { id: 'sandbox', label: 'Sandbox' },
];

export function WorkspaceView({
  state,
  activeConversationId,
  activeTab,
  isAutoPlaying,
  showIncidentSim,
  depthMode,
  realWorkStatus,
  selectedNode,
  optimizerSettings,
  compactedTurnsCount,
  reclaimedTokensCount,
  onUpdateOptimizerSettings,
  onCompactChatNow,
  onChangeTab,
  onChangeDepthMode,
  onSelectNode,
  onBackHome,
  onOpenConversation,
  onDeleteConversation,
  onSelectIncident,
  onSelectProvider,
  onToggleAutoPlay,
  onStopSwarm,
  onStepNext,
  onApproveDeploy,
  onRejectRerun,
  onResetOutage,
  onApplyGeminiAudit,
  onSendFollowUpChat,
  onSelectWorkHistory,
  onRunQuickRealTask,
  onLaunchIncidentDemo,
  onClearSwarmCanvas,
  chatBusy,
  chatError,
}: WorkspaceViewProps) {
  const [followUp, setFollowUp] = useState('');
  const [auditBusy, setAuditBusy] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [exportedNote, setExportedNote] = useState(false);
  const [stickerFailed, setStickerFailed] = useState(false);
  const [showConvSwitcher, setShowConvSwitcher] = useState(false);

  // File tree & Code Diff selection state (starts unselected so "Select a file to show changes" shows cleanly)
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [fileSearch, setFileSearch] = useState('');
  const [deliverableFocus, setDeliverableFocus] =
    useState<DeliverableFocusRequest | null>(null);
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({});
  const [rightBarOpen, setRightBarOpen] = useState(true);
  const [rightBarWide, setRightBarWide] = useState(false);
  const [diffWrap, setDiffWrap] = useState(true);
  const [diffMode, setDiffMode] = useState<'unified' | 'split' | 'after'>('unified');
  const [copiedDiff, setCopiedDiff] = useState(false);

  const feedScrollRef = useRef<HTMLDivElement | null>(null);

  const isThinking = isAutoPlaying || chatBusy || auditBusy;

  // Virtual files extracted dynamically from activeWork or incident simulation
  const virtualFiles = useMemo(
    () => extractVirtualFiles(state, showIncidentSim),
    [state, showIncidentSim]
  );

  const filteredVirtualFiles = useMemo(() => {
    const q = fileSearch.trim().toLowerCase();
    if (!q) return virtualFiles;
    return virtualFiles.filter(
      (f) =>
        f.path.toLowerCase().includes(q) ||
        f.topicWord.toLowerCase().includes(q) ||
        f.authorHandle.toLowerCase().includes(q)
    );
  }, [virtualFiles, fileSearch]);

  const folderGroups = useMemo(
    () => groupFilesByFolder(filteredVirtualFiles),
    [filteredVirtualFiles]
  );
  const nightShiftBriefing = useMemo(
    () => buildNightShiftBriefing(state, showIncidentSim, virtualFiles),
    [state, showIncidentSim, virtualFiles]
  );

  // Reset selected file if active work changes and selectedFileId no longer matches
  useEffect(() => {
    if (selectedFileId && !virtualFiles.some((f) => f.id === selectedFileId)) {
      setSelectedFileId(null);
    }
  }, [virtualFiles, selectedFileId]);

  const selectedFile: VirtualFileEntry | null =
    virtualFiles.find((f) => f.id === selectedFileId) ?? null;

  useEffect(() => {
    const el = feedScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [state.messages.length, state.currentStage, state.livePatched, isThinking]);

  const blueprint = INCIDENTS[state.incidentId];
  const activeFile = state.customDiagnosis?.affectedFile ?? blueprint.affectedFile;
  const activeDiff = state.customDiagnosis?.unifiedDiff ?? blueprint.unifiedDiff;

  // Filter out irrelevant static INC-0304 messages when the user is running normal tasks
  const relevantMessages = useMemo(() => {
    if (showIncidentSim) {
      return state.messages;
    }
    return state.messages.filter(
      (m) => !m.id.startsWith('msg-alert-') && !m.id.startsWith('msg-seed-')
    );
  }, [state.messages, showIncidentSim]);

  // Live telemetry for Caveman + Headroom + GSD Optimizers
  const optimizerTelemetry = useMemo(
    () =>
      computeOptimizerTelemetry({
        prompt: followUp || state.activeWork?.prompt || '',
        messages: relevantMessages,
        settings: optimizerSettings,
        compactedTurnsCount,
        reclaimedTokens: reclaimedTokensCount,
      }),
    [
      followUp,
      state.activeWork?.prompt,
      relevantMessages,
      optimizerSettings,
      compactedTurnsCount,
      reclaimedTokensCount,
    ]
  );

  // Right sidebar ONLY appears in the Code Diff tab (NEVER in Swarm, Output, or Sandbox!)
  const showRightSidebar = activeTab === 'diff';

  const handleFollowUpPromptSubmit = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || chatBusy) return;
    setFollowUp('');
    await onSendFollowUpChat(trimmed);
  };

  const handleFollowUpSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    await handleFollowUpPromptSubmit(followUp);
  };

  const handleGeminiAudit = async () => {
    setAuditBusy(true);
    setAuditError(null);
    try {
      const response = await fetch('/api/warroom/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          incidentTitle: state.customDiagnosis?.title ?? blueprint.title,
          affectedFile: activeFile,
          stackTrace: state.customDiagnosis?.rawStackTrace ?? blueprint.stackTrace,
          unifiedDiff: activeDiff,
          enabledSkills: state.skills.filter((s) => s.enabled).map((s) => s.name),
          sandboxSummary:
            state.sandboxTests.length > 0
              ? `${state.sandboxTests.filter((t) => t.passed).length}/${state.sandboxTests.length} sandbox checks green`
              : 'Sandbox verification pending',
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error || 'Gemini 4 War Room audit failed.');
      }
      onApplyGeminiAudit(payload as GeminiWarRoomAnalysis);
    } catch (err: unknown) {
      setAuditError(
        err instanceof Error ? err.message : 'Unable to reach Gemini 4 server route.'
      );
    } finally {
      setAuditBusy(false);
    }
  };

  const handleExportPostmortem = () => {
    const md = generatePostmortemMarkdown(state);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `chimeraops-${blueprint.code.toLowerCase()}-morning-briefing.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportedNote(true);
    window.setTimeout(() => setExportedNote(false), 2500);
  };

  const copySelectedFileCode = async (file: VirtualFileEntry) => {
    try {
      await navigator.clipboard.writeText(
        diffMode === 'unified' ? file.unifiedDiff : file.afterCode
      );
      setCopiedDiff(true);
      window.setTimeout(() => setCopiedDiff(false), 1800);
    } catch {
      // Clipboard restricted
    }
  };

  const thinkingDetail = auditBusy
    ? 'Gemini 4 auditing patch safety...'
    : chatBusy && realWorkStatus
      ? realWorkStatus
      : chatBusy
        ? 'Classifying prompt & dispatching agents...'
        : state.currentStage === 'investigator'
          ? '@investigator scanning trace & Redis cache...'
          : state.currentStage === 'fixer'
            ? '@fixer acquiring file mutex & drafting diff...'
            : state.currentStage === 'tester'
              ? '@tester forking Neon branch & running 4 probes...'
              : '@reviewer checking regression proof...';

  const toggleFolder = (folder: string) => {
    setOpenFolders((prev) => ({
      ...prev,
      [folder]: !(prev[folder] ?? true),
    }));
  };

  const totalAddedLines = virtualFiles.reduce((acc, f) => acc + f.addedLines, 0);
  const totalRemovedLines = virtualFiles.reduce((acc, f) => acc + f.removedLines, 0);

  return (
    <div className="flex h-screen flex-1 flex-col overflow-hidden bg-[#141413] pb-14 md:pb-0">
      {/* Top Workspace Header */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-[#252522] bg-[#141413] px-4">
        <div className="flex min-w-0 items-center gap-4">
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-2 text-left text-sm font-semibold text-[#F1F1EC] hover:text-[#B3DF5B] whitespace-nowrap shrink-0"
          >
            <ChimeraEmblem className="h-5 w-5" />
            <span className="max-w-[210px] truncate">
              {!showIncidentSim && state.activeWork
                ? state.activeWork.prompt
                : showIncidentSim
                  ? state.sessionTitle
                  : 'ChimeraOps War Room'}
            </span>
          </button>

          <nav aria-label="Workspace views" className="hidden sm:flex items-center gap-1">
            {WORKSPACE_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeTab(tab.id)}
                  className={`relative px-3 py-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-[#F5F5F0]' : 'text-[#8C8C84] hover:text-[#D9D9D0]'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2 bottom-0 h-[2px] bg-[#B3DF5B]"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            data-testid="optimizer-header-pill"
            className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-[#2C371C] bg-[#161C11] px-2.5 py-1 font-mono text-[10.5px] text-[#B3DF5B]"
          >
            <Zap className="h-3 w-3" />
            <span>
              Caveman {optimizerSettings.cavemanLevel.toUpperCase()} · −
              {optimizerTelemetry.savingsPercent}% tok
            </span>
          </span>

          {showIncidentSim ? (
            <>
              <label className="hidden lg:inline-flex items-center">
                <span className="sr-only">Switch live incident</span>
                <select
                  aria-label="Switch live incident"
                  value={state.incidentId}
                  onChange={(e) => onSelectIncident(e.target.value as IncidentId)}
                  className="rounded-lg border border-[#2B2B26] bg-[#1B1B19] px-2.5 py-1 text-xs text-[#D5D5CC] focus:border-[#B3DF5B] focus:outline-none"
                >
                  {INCIDENT_ORDER.map((id) => (
                    <option key={id} value={id} className="bg-[#1B1B19]">
                      {INCIDENTS[id].code}: {INCIDENTS[id].title}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={onToggleAutoPlay}
                aria-label="Run orchestrator flow"
                title="Run live orchestrator flow"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B2B26] bg-[#1B1B19] text-[#B3DF5B] transition-colors hover:border-[#B3DF5B]/60"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
              </button>

              <button
                type="button"
                onClick={onResetOutage}
                aria-label="Trigger fresh outage"
                title="Trigger fresh outage"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B2B26] bg-[#1B1B19] text-[#B8B8AF] transition-colors hover:border-[#45453E] hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-[#28311B] bg-[#161B11] px-2.5 py-1 font-mono text-[11px] text-[#B3DF5B]">
              <Moon className="h-3 w-3" />
              <span>AI Night Shift Active</span>
            </span>
          )}

          <button
            type="button"
            onClick={handleExportPostmortem}
            title="Download Markdown Morning Briefing"
            className="hidden md:inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2B2B26] bg-[#1B1B19] px-2.5 text-xs font-medium text-[#D2D2C9] transition-colors hover:border-[#B3DF5B]/60 hover:text-white whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[#B3DF5B]" />
            <span>{exportedNote ? 'Exported .md' : 'Morning Briefing'}</span>
          </button>
        </div>
      </header>

      {/* Mobile Tab Switcher */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[#252522] bg-[#141413] px-3 py-1.5 sm:hidden">
        {WORKSPACE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChangeTab(tab.id)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
              activeTab === tab.id ? 'bg-[#252521] text-[#B3DF5B]' : 'text-[#8E8E86]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Content Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT PANE: Organized Chimera Orchestrator Feed + Caveman / Headroom / GSD Auto-Compact */}
        <aside className="flex w-full max-w-[330px] shrink-0 flex-col border-r border-[#242420] bg-[#151514] lg:w-[320px] xl:w-[335px]">
          <div className="relative flex items-center justify-between border-b border-[#23231F] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              {!stickerFailed && (
                <img
                  src={FRANKENSTEIN_STICKER_IMAGE}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  onError={() => setStickerFailed(true)}
                  className="frankenstein-sticker select-none h-6 w-6 -rotate-3 rounded-md border border-[#2E3328] object-cover"
                />
              )}
              <span className="text-xs font-semibold text-[#F1F1EC]">
                Chimera Orchestrator
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="workspace-conversations-btn"
                onClick={() => setShowConvSwitcher((v) => !v)}
                title="Switch saved conversations"
                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                  showConvSwitcher
                    ? 'border-[#B3DF5B] bg-[#1E2713] text-[#B3DF5B]'
                    : 'border-[#2A2A26] bg-[#191917] text-[#A8A8A0] hover:border-[#42423B] hover:text-white'
                }`}
              >
                <History className="h-3 w-3 text-[#B3DF5B]" />
                <span>{state.conversations.length}</span>
              </button>
              {isThinking ? (
                <WorkingDotsLabel />
              ) : showIncidentSim ? (
                <span className="font-mono text-[10px] text-[#7D7D75] tabular-nums">
                  {state.livePatched ? 'Healed' : `${blueprint.code}`}
                </span>
              ) : (
                <span className="rounded bg-[#1F2814] px-1.5 py-0.5 font-mono text-[10px] text-[#B3DF5B]">
                  {state.activeWork?.route?.workflow ?? 'Ready'}
                </span>
              )}
            </div>

            {showConvSwitcher && (
              <div
                data-testid="workspace-conversations-menu"
                className="absolute left-2 right-2 top-full z-40 mt-1 max-h-72 overflow-y-auto rounded-xl border border-[#313B22] bg-[#141612] p-1.5 shadow-[0_18px_50px_rgba(0,0,0,0.85)]"
              >
                <div className="flex items-center justify-between border-b border-[#24291D] px-2 pb-1.5 pt-0.5 text-[10px] font-mono uppercase tracking-wider text-[#B3DF5B]">
                  <span>Saved Conversations ({state.conversations.length})</span>
                  <button
                    type="button"
                    onClick={() => setShowConvSwitcher(false)}
                    className="text-[#8E8E86] hover:text-white"
                  >
                    Close
                  </button>
                </div>
                <div className="mt-1 space-y-1">
                  {state.conversations.map((conv) => {
                    const isReal = conv.kind === 'real' || Boolean(conv.workId || conv.work);
                    const active = conv.id === activeConversationId;
                    return (
                      <div
                        key={conv.id}
                        className={`group flex items-center gap-1 rounded-lg border px-2 py-1.5 transition-colors ${
                          active
                            ? 'border-[#B3DF5B]/55 bg-[#1C2414]'
                            : 'border-transparent hover:border-[#2C2F26] hover:bg-[#1B1D19]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onOpenConversation(conv.id);
                            setShowConvSwitcher(false);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`shrink-0 rounded px-1 py-0.5 font-mono text-[8.5px] font-semibold uppercase ${
                                isReal
                                  ? 'bg-[#212D15] text-[#B3DF5B]'
                                  : 'bg-[#291F1A] text-[#FDBA74]'
                              }`}
                            >
                              {isReal ? 'Swarm' : 'Inc'}
                            </span>
                            <span className="truncate text-[11px] font-medium text-[#F1F1EC]">
                              {conv.title}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between font-mono text-[9.5px] text-[#7D7D75]">
                            <span>{conv.status === 'resolved' ? 'Saved · Done' : conv.status}</span>
                            <span>{conv.updatedAt}</span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteConversation(conv.id)}
                          aria-label={`Delete ${conv.title}`}
                          className="rounded p-1 text-[#6C6C64] opacity-0 hover:bg-[#2A1A1A] hover:text-[#FCA5A5] group-hover:opacity-100"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Optimizer & Auto-Compact Control Strip (Caveman + Headroom + GSD) */}
          <div
            data-testid="chat-optimizer-strip"
            className="border-b border-[#23231F] bg-[#121310] px-3 py-2 text-[10.5px]"
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-semibold text-[#B3DF5B]">
                  Caveman:
                </span>
                <select
                  aria-label="Caveman token optimizer level"
                  value={optimizerSettings.cavemanLevel}
                  onChange={(e) =>
                    onUpdateOptimizerSettings({
                      cavemanLevel: e.target.value as CavemanLevel,
                    })
                  }
                  className="rounded border border-[#2D361E] bg-[#192012] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#B3DF5B] focus:outline-none"
                >
                  <option value="off">OFF</option>
                  <option value="lite">LITE</option>
                  <option value="full">FULL (−65%)</option>
                  <option value="ultra">ULTRA (−75%)</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOptimizerSettings({
                      autoCompactChat: !optimizerSettings.autoCompactChat,
                    })
                  }
                  className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] transition-colors ${
                    optimizerSettings.autoCompactChat
                      ? 'border-[#33461D] bg-[#1B2412] text-[#B3DF5B]'
                      : 'border-[#2B2B26] bg-[#181816] text-[#8E8E86]'
                  }`}
                  title="GSD Spec-Driven Auto-Compact prevents context rot when turns accumulate"
                >
                  Auto-Compact {optimizerSettings.autoCompactChat ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  data-testid="chat-auto-compact-btn"
                  onClick={onCompactChatNow}
                  disabled={relevantMessages.length <= 2}
                  className="rounded border border-[#2C3B42] bg-[#141D21] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#7DD3FC] transition-colors hover:border-[#7DD3FC] disabled:opacity-40"
                  title="Compact older chat turns into a GSD Context Snapshot now"
                >
                  Compact
                </button>
              </div>
            </div>

            <div className="mt-1.5 flex items-center justify-between font-mono text-[9.5px] text-[#8E8E86]">
              <span>
                Headroom: {optimizerTelemetry.optimizedTokens} tok (
                {optimizerTelemetry.headroomBudgetUsedPercent}% ctx)
              </span>
              <span className="text-[#86EFAC]">
                Saved {optimizerTelemetry.savedTokens} tok (
                {optimizerTelemetry.savingsPercent}%)
              </span>
            </div>
          </div>

          {/* Scrollable Organized Live Feed */}
          <div
            ref={feedScrollRef}
            className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3 text-xs leading-relaxed"
          >
            {relevantMessages.length === 0 ? (
              <div className="rounded-xl border border-[#252521] bg-[#121211] p-3.5 text-xs text-[#95958D]">
                <div className="flex items-center gap-2">
                  <img
                    src={BRAIN_JAR_STICKER_IMAGE}
                    alt=""
                    aria-hidden="true"
                    className="frankenstein-sticker h-6 w-6 shrink-0 rounded-md border border-[#313B22] object-cover"
                  />
                  <div className="font-semibold text-[#E8E8E0]">
                    Swarm Council Standby
                  </div>
                </div>
                <p className="mt-1.5 leading-relaxed">
                  Submit any prompt below. Caveman &amp; Headroom compress token overhead while GSD Auto-Compact prevents context rot.
                </p>
              </div>
            ) : (
              relevantMessages.map((msg) => {
                const isUser = msg.agent === 'human';
                const isOrch = msg.agent === 'orchestrator';
                const isCompactor = msg.handle === '@gsd_compactor';
                const compactBody = isUser || isCompactor
                  ? msg.body
                  : cleanChatPreviewText(msg.body, 145);
                const hasDeliverableAction =
                  !isUser &&
                  !isOrch &&
                  (Boolean(state.activeWork?.finalOutput) || msg.body.length > 100);
                const isSynthesisMsg =
                  msg.routeBadge === 'SYNTHESIS' || msg.agent === 'reviewer';

                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl border p-3 ${
                      isCompactor
                        ? 'border-[#2D4A54] bg-[#12191C]'
                        : isUser
                          ? 'border-[#2E3622] bg-[#181B14]'
                          : isOrch
                            ? 'border-[#272722] bg-[#131312]'
                            : 'border-[#24292E] bg-[#131618]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex min-w-0 items-center gap-1.5">
                        {!isUser && (
                          <img
                            src={getKiroweenGhostAvatar(msg.handle || msg.agent)}
                            alt=""
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 rounded border border-[#2F3A22] object-cover"
                          />
                        )}
                        <span
                          className={`truncate font-mono font-semibold ${
                            isCompactor
                              ? 'text-[#7DD3FC]'
                              : isUser
                                ? 'text-[#F5F5F0]'
                                : isOrch
                                  ? 'text-[#B3DF5B]'
                                  : 'text-[#7DD3FC]'
                          }`}
                        >
                          {msg.handle}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-[#6F6F67] tabular-nums">
                        {msg.timestamp}
                      </span>
                    </div>

                    <div className="mt-1 text-xs font-semibold text-[#F1F1EC]">
                      {msg.headline}
                    </div>

                    {msg.routeBadge && (
                      <div className="mt-1 inline-block rounded bg-[#1E2614] px-1.5 py-0.5 font-mono text-[10px] text-[#B3DF5B]">
                        {msg.routeBadge}
                      </div>
                    )}

                    <p className="mt-1.5 whitespace-pre-line text-[11.5px] leading-relaxed text-[#A7A79F]">
                      {compactBody}
                    </p>

                    {hasDeliverableAction && (
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onChangeTab('output');
                            setDeliverableFocus({
                              target: isSynthesisMsg ? 'main' : msg.handle,
                              nonce: Date.now(),
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-[#32411D] bg-[#1B2212] px-2.5 py-1 font-mono text-[10px] font-medium text-[#B3DF5B] transition-colors hover:border-[#B3DF5B] hover:bg-[#232D16]"
                        >
                          <span>
                            {isSynthesisMsg
                              ? 'Focus Deliverable'
                              : `Inspect ${msg.handle} Slice`}
                          </span>
                          <ArrowRight className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {/* Shimmering "Thinking" Indicator while active */}
            {isThinking && (
              <ThinkingIndicator label="Thinking" detail={thinkingDetail} />
            )}

            {/* Contextual Status Summary */}
            {!showIncidentSim && state.activeWork && (
              <div className="suture-rule pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F1F1EC]">
                    {state.activeWork.status === 'completed'
                      ? 'Shift Deliverable Ready'
                      : state.activeWork.status === 'error'
                        ? 'Shift Halted'
                        : 'Active Swarm Progress'}
                  </span>
                  {virtualFiles.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onChangeTab('diff')}
                      className="font-mono text-[10.5px] text-[#B3DF5B] hover:underline"
                    >
                      {virtualFiles.length} files in Code Diff →
                    </button>
                  )}
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-[#C6C6BD]">
                  {state.activeWork.stages.map((st, idx) => (
                    <li key={`${st.role}-${idx}`} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B3DF5B]" />
                      <span className="truncate">
                        <strong className="font-mono text-[#E8E8E0]">{st.handle}</strong>:{' '}
                        {st.headline}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {showIncidentSim && (
              <div className="suture-rule pt-3">
                <div className="text-xs font-semibold text-[#F1F1EC]">
                  {state.livePatched
                    ? 'Deployed live to production cluster.'
                    : state.currentStage === 'awaiting-human'
                      ? 'Verified in sandbox. Ready to deploy.'
                      : `Incident ${blueprint.code} verification`}
                </div>

                <ul className="mt-2 space-y-1.5 text-xs text-[#C6C6BD]">
                  <li className="flex items-start gap-2">
                    <Check
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        state.stageStatuses.investigator === 'passed'
                          ? 'text-[#B3DF5B]'
                          : 'text-[#4D4D46]'
                      }`}
                    />
                    <span>Root cause isolated in {activeFile}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        state.stageStatuses.fixer === 'passed'
                          ? 'text-[#B3DF5B]'
                          : 'text-[#4D4D46]'
                      }`}
                    />
                    <span>Surgical patch drafted under Redis file mutex</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        state.stageStatuses.tester === 'passed'
                          ? 'text-[#B3DF5B]'
                          : 'text-[#4D4D46]'
                      }`}
                    />
                    <span>
                      Sandbox probes:{' '}
                      {state.sandboxTests.length > 0
                        ? `${state.sandboxTests.filter((t) => t.passed).length}/${state.sandboxTests.length} passed`
                        : 'Pending sandbox execution'}
                    </span>
                  </li>
                </ul>

                {state.geminiAnalysis && (
                  <div className="mt-2.5 rounded-lg border border-[#2D381B] bg-[#181D12] p-2.5 text-xs text-[#D8E5BE]">
                    <div className="font-mono text-[10px] font-semibold text-[#B3DF5B]">
                      {state.geminiAnalysis.mode === 'recorded_replay' || state.geminiAnalysis.demoMode
                        ? 'RECORDED REPLAY: scripted audit, not a model response'
                        : 'Gemini 4 Executive Audit'}
                    </div>
                    <p className="mt-1 leading-relaxed">
                      {state.geminiAnalysis.executiveSummary}
                    </p>
                  </div>
                )}

                {auditError && (
                  <p className="mt-2 text-xs text-[#FCA5A5]">{auditError}</p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {state.currentStage === 'awaiting-human' && (
                    <>
                      <button
                        type="button"
                        onClick={onApproveDeploy}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#B3DF5B] px-3 py-1.5 text-xs font-semibold text-[#141413] transition-colors hover:bg-[#C4EC75]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Approve &amp; Deploy</span>
                      </button>
                      <button
                        type="button"
                        onClick={onRejectRerun}
                        className="rounded-lg border border-[#34342E] bg-[#1C1C1A] px-2.5 py-1.5 text-xs font-medium text-[#C8C8BF] hover:border-[#55554D] hover:text-white"
                      >
                        Reject &amp; Re-run
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={handleGeminiAudit}
                    disabled={auditBusy}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#A8A8A0] hover:text-[#B3DF5B] disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{auditBusy ? 'Auditing...' : 'Run Gemini 4 Audit'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Pinned Follow-Up Chat Composer */}
          <form
            onSubmit={handleFollowUpSubmit}
            className="border-t border-[#242420] bg-[#141413] p-3"
          >
            {chatError && (
              <p className="mb-2 text-[11px] text-[#FCA5A5]">{chatError}</p>
            )}
            <OrbitingComposer
              id="workspace-chat-input"
              ariaLabel="Ask the Chimera Orchestrator to build, debug, or answer anything"
              value={followUp}
              placeholder="Ask the swarm anything..."
              rows={2}
              compact
              isThinking={isThinking}
              onChange={setFollowUp}
              onSubmit={handleFollowUpSubmit}
              onSubmitPrompt={(text) => void handleFollowUpPromptSubmit(text)}
              onStop={onStopSwarm}
              leftControls={
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Workspace AI provider"
                    value={state.providerId}
                    onChange={(e) => onSelectProvider(e.target.value as ProviderId)}
                    className="max-w-[125px] truncate bg-transparent text-[11px] text-[#9A9A91] focus:outline-none"
                  >
                    {PROVIDER_PROFILES.map((p) => (
                      <option key={p.id} value={p.id} className="bg-[#1B1B19]">
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Workspace council depth"
                    value={depthMode}
                    onChange={(e) => onChangeDepthMode(e.target.value as DepthMode)}
                    className="bg-transparent text-[11px] font-medium text-[#B3DF5B] focus:outline-none"
                  >
                    <option value="fast" className="bg-[#1B1B19] text-[#F1F1EC]">
                      Fast
                    </option>
                    <option value="balanced" className="bg-[#1B1B19] text-[#F1F1EC]">
                      Balanced
                    </option>
                    <option value="max" className="bg-[#1B1B19] text-[#F1F1EC]">
                      Max
                    </option>
                  </select>
                </div>
              }
            />
          </form>
        </aside>

        {/* CENTER PANE: Swarm / Output / Code Diff / Sandbox */}
        <section className="min-w-0 flex-1 overflow-hidden bg-[#0E0E0D]">
          {activeTab === 'orchestrator' && (
            <OrchestratorSchematic
              state={state}
              isAutoPlaying={isAutoPlaying || chatBusy}
              showIncidentSim={showIncidentSim}
              selectedNode={selectedNode}
              onSelectNode={onSelectNode}
              onToggleAutoPlay={onToggleAutoPlay}
              onStepNext={onStepNext}
              onResetOutage={onResetOutage}
              onRunQuickPrompt={onRunQuickRealTask}
              onOpenOutput={() => onChangeTab('output')}
              onLaunchIncidentDemo={onLaunchIncidentDemo}
              onClearToBlank={onClearSwarmCanvas}
            />
          )}

          {activeTab === 'output' && (
            <RealWorkOutputView
              activeWork={state.activeWork}
              workHistory={state.workHistory}
              files={virtualFiles}
              selectedFileId={selectedFileId}
              focusRequest={deliverableFocus}
              isRunning={chatBusy}
              statusDetail={realWorkStatus || thinkingDetail}
              onSelectWork={onSelectWorkHistory}
              onSelectFile={(fileId) => {
                setSelectedFileId(fileId);
              }}
              onOpenDiffTab={() => onChangeTab('diff')}
              onRunQuickPrompt={onRunQuickRealTask}
            />
          )}

          {/* CREATIVE UNIFIED CODE DIFF STUDIO (Zero Duplicate File Tree!) */}
          {activeTab === 'diff' && (
            <div className="flex h-full flex-col overflow-hidden p-5 lg:p-6">
              {/* Top Surgical Diff & Blast-Radius Studio Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242420] pb-4">
                <div className="flex items-center gap-3">
                  <img
                    src={STITCHED_HEART_STICKER_IMAGE}
                    alt=""
                    aria-hidden="true"
                    className="frankenstein-sticker select-none hidden h-10 w-10 -rotate-6 rounded-xl border border-[#2F3329] object-cover sm:block"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-[#F5F5F0]">
                        Surgical Diff &amp; Blast-Radius Studio
                      </h2>
                      <span className="rounded-md border border-[#32411D] bg-[#1A2212] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#B3DF5B]">
                        GSD Atomic · {virtualFiles.length} files (+{totalAddedLines} / −
                        {totalRemovedLines})
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#94948C]">
                      Pick any file from the Blast-Radius matrix or the expandable File Tree sidebar on the right to inspect Unified, Split Before/After, or Clean Patched code.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* 3-Way Creative View Mode Switcher */}
                  <div className="inline-flex rounded-lg border border-[#2B2B26] bg-[#161614] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setDiffMode('unified')}
                      className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                        diffMode === 'unified'
                          ? 'bg-[#262E18] text-[#B3DF5B]'
                          : 'text-[#8E8E86] hover:text-white'
                      }`}
                    >
                      Unified Diff
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiffMode('split')}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                        diffMode === 'split'
                          ? 'bg-[#262E18] text-[#B3DF5B]'
                          : 'text-[#8E8E86] hover:text-white'
                      }`}
                    >
                      <Columns className="h-3 w-3" />
                      <span>Split Compare</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiffMode('after')}
                      className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                        diffMode === 'after'
                          ? 'bg-[#262E18] text-[#B3DF5B]'
                          : 'text-[#8E8E86] hover:text-white'
                      }`}
                    >
                      Clean File
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDiffWrap((w) => !w)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      diffWrap
                        ? 'border-[#4D7C0F] bg-[#1E2614] text-[#B3DF5B]'
                        : 'border-[#30302A] bg-[#1A1A18] text-[#A8A8A0]'
                    }`}
                  >
                    <WrapText className="h-3.5 w-3.5" />
                    <span>{diffWrap ? 'Wrap Long Lines' : 'Horizontal Scroll'}</span>
                  </button>
                </div>
              </div>

              {/* Quick File Switcher Ribbon (Only shown after files exist) */}
              {virtualFiles.length > 0 && (
                <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
                  <span className="shrink-0 font-mono text-[10.5px] text-[#7E7E76]">
                    Changed modules:
                  </span>
                  {virtualFiles.map((file) => {
                    const active = selectedFile?.id === file.id;
                    return (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => setSelectedFileId(file.id)}
                        className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                          active
                            ? 'border-[#B3DF5B] bg-[#1F2813] text-[#F5F5F0]'
                            : 'border-[#272723] bg-[#151513] text-[#B8B8AF] hover:border-[#3F3F38] hover:text-white'
                        }`}
                      >
                        <FileCode2 className="h-3.5 w-3.5 text-[#B3DF5B]" />
                        <span>{file.fileName}</span>
                        <span className="text-[10px] text-[#86EFAC]">+{file.addedLines}</span>
                        {file.removedLines > 0 && (
                          <span className="text-[10px] text-[#FCA5A5]">
                            -{file.removedLines}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Center Full-Width Surgical Diff Stage */}
              <div className="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#272723] bg-[#131311]">
                {virtualFiles.length === 0 ? (
                  <div
                    data-testid="diff-empty-state"
                    className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-6 text-center"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#303B1D] bg-[#192012] text-[#B3DF5B]">
                      <Layers className="h-5 w-5" />
                    </div>
                    <h3 className="mt-3 text-base font-semibold text-[#F5F5F0]">
                      No code changes yet
                    </h3>
                    <p className="mt-1 max-w-md text-xs leading-relaxed text-[#8E8E86]">
                      Ask the swarm to write or patch code in the chat on the left. Once code is generated, modified files and surgical diffs will appear here and in the File Tree panel.
                    </p>
                  </div>
                ) : !selectedFile ? (
                  <div
                    data-testid="diff-empty-state"
                    className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-6 text-center"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#303B1D] bg-[#192012] text-[#B3DF5B]">
                      <Layers className="h-5 w-5" />
                    </div>
                    <h3 className="mt-3 text-base font-semibold text-[#F5F5F0]">
                      Select a file to show changes
                    </h3>
                    <p className="mt-1 max-w-md text-xs leading-relaxed text-[#8E8E86]">
                      Choose a module from the expandable File Tree sidebar on the right or click any Blast-Radius card below to inspect surgical diffs, Split Before/After comparisons, and AI Night Shift De-Sloppify audits.
                    </p>

                    {/* Creative Blast-Radius Impact Grid inside the Empty State */}
                    <div className="mt-6 grid w-full max-w-3xl grid-cols-1 gap-3 text-left sm:grid-cols-3">
                      {virtualFiles.map((file) => {
                        const totalDelta = Math.max(
                          1,
                          file.addedLines + file.removedLines
                        );
                        const addPct = Math.round((file.addedLines / totalDelta) * 100);
                        return (
                          <button
                            key={file.id}
                            type="button"
                            onClick={() => setSelectedFileId(file.id)}
                            className="group flex flex-col justify-between rounded-xl border border-[#282824] bg-[#161614] p-3.5 text-left transition-all hover:border-[#B3DF5B]"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="rounded bg-[#1E2713] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#B3DF5B]">
                                  {file.authorHandle} · {file.topicWord}
                                </span>
                                <span className="font-mono text-[10px] tabular-nums">
                                  <span className="text-[#86EFAC]">
                                    +{file.addedLines}
                                  </span>
                                  {file.removedLines > 0 && (
                                    <span className="ml-1 text-[#FCA5A5]">
                                      -{file.removedLines}
                                    </span>
                                  )}
                                </span>
                              </div>
                              <div className="mt-2 truncate font-mono text-xs font-semibold text-[#F5F5F0] group-hover:text-[#B3DF5B]">
                                {file.path}
                              </div>
                              <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#95958D]">
                                {file.summary}
                              </p>
                            </div>

                            <div className="mt-3">
                              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#291515]">
                                <div
                                  className="h-full bg-[#86EFAC]"
                                  style={{ width: `${addPct}%` }}
                                />
                              </div>
                              <div className="mt-1.5 flex items-center justify-between font-mono text-[9.5px] text-[#7E7E76]">
                                <span>Blast-radius delta</span>
                                <span className="text-[#B3DF5B]">Inspect →</span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Active File Header with Blast-Radius Telemetry */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#23231F] bg-[#171715] px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <FileCode2 className="h-4 w-4 shrink-0 text-[#B3DF5B]" />
                        <span className="truncate font-mono text-xs font-semibold text-[#F5F5F0]">
                          {selectedFile.path}
                        </span>
                        <span className="rounded bg-[#1F2814] px-1.5 py-0.5 font-mono text-[10px] text-[#B3DF5B]">
                          {selectedFile.authorHandle} · {selectedFile.topicWord}
                        </span>
                        <span className="font-mono text-xs tabular-nums">
                          <span className="text-[#86EFAC]">
                            +{selectedFile.addedLines}
                          </span>
                          {selectedFile.removedLines > 0 && (
                            <span className="ml-1.5 text-[#FCA5A5]">
                              -{selectedFile.removedLines}
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void copySelectedFileCode(selectedFile)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#30302A] bg-[#1B1B18] px-2.5 py-1 font-mono text-[11px] text-[#E5E5DC] hover:border-[#B3DF5B]"
                        >
                          {copiedDiff ? (
                            <>
                              <Check className="h-3 w-3 text-[#B3DF5B]" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3 text-[#B3DF5B]" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedFileId(null)}
                          className="rounded-lg border border-[#2A2A26] bg-[#1A1A18] px-2.5 py-1 text-[11px] text-[#9A9A92] hover:text-white"
                        >
                          Close File
                        </button>
                      </div>
                    </div>

                    {/* AI Night Shift & GSD Atomic Change Summary Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#22221E] bg-[#141711] px-4 py-2 text-xs">
                      <span className="text-[#D2E3B4]">{selectedFile.summary}</span>
                      <span className="font-mono text-[10.5px] text-[#7DD3FC]">
                        {selectedFile.handoffNote}
                      </span>
                    </div>

                    {/* DIFF RENDERER: Unified vs Split Before/After vs Clean File */}
                    {diffMode === 'split' ? (
                      <div className="grid flex-1 grid-cols-1 divide-y divide-[#23231F] overflow-auto bg-[#0E0E0D] font-mono text-xs leading-6 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
                        {/* BEFORE PANE */}
                        <div className="flex flex-col">
                          <div className="sticky top-0 z-10 border-b border-[#23231F] bg-[#191313] px-3.5 py-1.5 font-mono text-[10.5px] font-semibold text-[#FCA5A5]">
                            BEFORE (Baseline / Pre-Patch)
                          </div>
                          <div className="py-2">
                            {(selectedFile.beforeCode || '// New file created by ChimeraOps Swarm')
                              .split('\n')
                              .map((line, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-start px-3 text-[#D0B8B8] hover:bg-[#191414]"
                                >
                                  <span className="w-8 shrink-0 select-none pr-2.5 text-right text-[10px] text-[#635858] tabular-nums">
                                    {idx + 1}
                                  </span>
                                  <span
                                    className={`min-w-0 flex-1 ${
                                      diffWrap
                                        ? 'whitespace-pre-wrap break-words'
                                        : 'whitespace-pre'
                                    }`}
                                  >
                                    {line || ' '}
                                  </span>
                                </div>
                              ))}
                          </div>
                        </div>

                        {/* AFTER PANE */}
                        <div className="flex flex-col">
                          <div className="sticky top-0 z-10 border-b border-[#23231F] bg-[#141E12] px-3.5 py-1.5 font-mono text-[10.5px] font-semibold text-[#86EFAC]">
                            AFTER (Patched &amp; De-Sloppified)
                          </div>
                          <div className="py-2">
                            {selectedFile.afterCode.split('\n').map((line, idx) => (
                              <div
                                key={idx}
                                className="flex items-start px-3 text-[#D8F399] hover:bg-[#141C11]"
                              >
                                <span className="w-8 shrink-0 select-none pr-2.5 text-right text-[10px] text-[#5B6955] tabular-nums">
                                  {idx + 1}
                                </span>
                                <span
                                  className={`min-w-0 flex-1 ${
                                    diffWrap
                                      ? 'whitespace-pre-wrap break-words'
                                      : 'whitespace-pre'
                                  }`}
                                >
                                  {line || ' '}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 overflow-auto bg-[#0E0E0D] py-2.5 font-mono text-xs leading-6">
                        {(diffMode === 'unified'
                          ? selectedFile.unifiedDiff
                          : selectedFile.afterCode
                        )
                          .split('\n')
                          .map((line, idx) => {
                            const isAdd =
                              diffMode === 'unified' &&
                              line.startsWith('+') &&
                              !line.startsWith('+++');
                            const isDel =
                              diffMode === 'unified' &&
                              line.startsWith('-') &&
                              !line.startsWith('---');
                            const isHunk =
                              diffMode === 'unified' &&
                              (line.startsWith('@@') ||
                                line.startsWith('---') ||
                                line.startsWith('+++'));

                            return (
                              <div
                                key={idx}
                                className={`flex items-start px-3 ${
                                  isAdd
                                    ? 'bg-[#172611] text-[#C8F280]'
                                    : isDel
                                      ? 'bg-[#291313] text-[#FCA5A5]'
                                      : isHunk
                                        ? 'bg-[#131B22] text-[#7DD3FC]'
                                        : 'text-[#D4D4CB] hover:bg-[#151513]'
                                }`}
                              >
                                <span className="w-9 shrink-0 select-none pr-3 text-right text-[10px] text-[#63635B] tabular-nums">
                                  {idx + 1}
                                </span>
                                <span
                                  className={`min-w-0 flex-1 ${
                                    diffWrap
                                      ? 'whitespace-pre-wrap break-words'
                                      : 'whitespace-pre'
                                  }`}
                                >
                                  {line || ' '}
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {activeTab === 'sandbox' && (
            <div className="chimera-iso-bg relative h-full overflow-y-auto p-5 lg:p-6">
              {/* Decorative Floating Kiroween Ghost Stickers */}
              <img
                src={LAB_COIL_STICKER_IMAGE}
                alt=""
                aria-hidden="true"
                className="frankenstein-sticker sticker-delay-1 select-none hidden xl:block absolute right-6 top-6 h-14 w-14 rotate-6 rounded-2xl border border-[#2F3526] object-cover opacity-90"
              />
              <img
                src={SKULL_PCB_STICKER_IMAGE}
                alt=""
                aria-hidden="true"
                className="frankenstein-sticker sticker-delay-2 select-none hidden xl:block absolute right-7 bottom-7 h-14 w-14 -rotate-6 rounded-2xl border border-[#2F3526] object-cover opacity-85"
              />

              <div className="mx-auto max-w-[1040px] space-y-5">
                {/* Top Hero Banner with Kiroween Scientist Ghost Mascot */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#2A2E23] bg-[#141512]/95 p-4 shadow-[0_14px_40px_rgba(0,0,0,0.45)]">
                  <div className="flex items-center gap-3.5">
                    <img
                      src={LAB_COIL_STICKER_IMAGE}
                      alt=""
                      aria-hidden="true"
                      className="frankenstein-sticker select-none h-12 w-12 -rotate-3 rounded-xl border border-[#354220] object-cover"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-[#F5F5F0] sm:text-lg">
                          Isolated Sandbox &amp; AI Night Shift Verification Suite
                        </h2>
                        <span className="rounded-md border border-[#32411D] bg-[#1A2212] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#B3DF5B]">
                          E2B MicroVM · Neon COW · Live Probes
                        </span>
                      </div>
                      <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#94948C]">
                        The runtime workbench below executes real E2B sandboxes, Neon Postgres branches, and HTTP endpoint probes through the Worker (reporting <span className="font-mono text-[#F5D06B]">NOT CONFIGURED</span> when an API key is unset).
                      </p>
                    </div>
                  </div>

                  {showIncidentSim && state.sandboxTests.length === 0 && (
                    <button
                      type="button"
                      onClick={onToggleAutoPlay}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#B3DF5B] px-3.5 py-2 text-xs font-semibold text-[#141413] shadow-[0_0_20px_rgba(179,223,91,0.25)] transition-colors hover:bg-[#C3EC73]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Run Sandbox Verification</span>
                    </button>
                  )}
                </div>

                {/* Real Cloudflare Worker Live Runtime Workbench */}
                <LiveRuntimePanel incidentId={state.incidentId} patched={state.livePatched} />

                {/* Bottom 2-Column Grid: AI Night Shift Verification Checks + Neon COW Branch Topology */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  {/* Verification Assertions Panel (7 cols) */}
                  <div className="rounded-2xl border border-[#282A23] bg-[#131411] p-4 lg:col-span-7">
                    <div className="flex items-center justify-between border-b border-[#22241E] pb-3">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-[#B3DF5B]" />
                        <h3 className="text-xs font-semibold text-[#F1F1EC]">
                          {!showIncidentSim && state.activeWork
                            ? 'Swarm De-Sloppify & Sandbox Assertions'
                            : 'Verification Suite (Recorded Incident Walkthrough)'}
                        </h3>
                      </div>
                      <span className="rounded bg-[#1B2212] px-2 py-0.5 font-mono text-[10px] text-[#B3DF5B]">
                        {!showIncidentSim && state.activeWork
                          ? `${state.activeWork.verificationChecks.length} checks`
                          : showIncidentSim
                            ? `${state.sandboxTests.length} probes`
                            : 'Standby'}
                      </span>
                    </div>

                    {!showIncidentSim &&
                    state.activeWork &&
                    state.activeWork.verificationChecks.length > 0 ? (
                      <div className="mt-3 space-y-2.5">
                        {state.activeWork.verificationChecks.map((chk, idx) => (
                          <div
                            key={`${chk.name}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#262920] bg-[#0F100D] px-3.5 py-2.5"
                          >
                            <div className="flex items-start gap-2.5">
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#B3DF5B]" />
                              <div>
                                <div className="text-xs font-semibold text-[#F1F1EC]">
                                  {chk.name}
                                </div>
                                <div className="mt-0.5 font-mono text-[11px] text-[#9A9A92]">
                                  {chk.detail}
                                </div>
                              </div>
                            </div>
                            <span className="rounded bg-[#1B2612] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#B3DF5B]">
                              {chk.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : !showIncidentSim || state.sandboxTests.length === 0 ? (
                      <div className="mt-3 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#272A22] bg-[#0E0F0D] px-4 py-8 text-center">
                        <img
                          src={FRANKENSTEIN_STICKER_IMAGE}
                          alt=""
                          aria-hidden="true"
                          className="frankenstein-sticker h-10 w-10 rounded-xl border border-[#303A20] object-cover"
                        />
                        <p className="mt-2.5 text-xs font-semibold text-[#E2E2DA]">
                          No swarm verification checks queued yet
                        </p>
                        <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-[#8A8A82]">
                          Run a task in the Swarm chat or execute live bash/python/node snippets directly in the E2B terminal above.
                        </p>
                      </div>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        {state.sandboxTests.map((tc) => (
                          <div
                            key={tc.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#262920] bg-[#0F100D] px-3.5 py-2.5"
                          >
                            <div>
                              <div className="text-xs font-semibold text-[#F1F1EC]">
                                {tc.name}
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] text-[#9A9A92]">
                                {tc.assertion}
                              </div>
                            </div>
                            <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums">
                              <span className="text-[#8E8E86]">{tc.durationMs}ms</span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  tc.passed
                                    ? 'bg-[#1B2612] text-[#B3DF5B]'
                                    : 'bg-[#2A1414] text-[#FCA5A5]'
                                }`}
                              >
                                {tc.passed ? 'PASS' : 'FAIL'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Neon Copy-on-Write Topology Snapshot (5 cols) */}
                  <div className="rounded-2xl border border-[#282A23] bg-[#131411] p-4 lg:col-span-5">
                    <div className="flex items-center justify-between border-b border-[#22241E] pb-3">
                      <span className="text-xs font-semibold text-[#F1F1EC]">
                        Neon Copy-on-Write Branches
                      </span>
                      <span className="rounded border border-[#33332D] bg-[#1B1B18] px-1.5 py-0.5 font-mono text-[9.5px] text-[#B8B8AF]">
                        RECORDED WALKTHROUGH
                      </span>
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-[#8A8A82]">
                      Reference topology for isolated DB branching during the 3:00 AM outage walkthrough (use the Neon branch panel above for real API calls).
                    </p>
                    <div className="mt-3 space-y-2">
                      {state.neonBranches.map((br) => (
                        <div
                          key={br.branchName}
                          className="flex items-center justify-between rounded-xl border border-[#23251F] bg-[#0E0F0D] px-3 py-2 font-mono text-xs"
                        >
                          <div className="flex items-center gap-2 truncate">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                br.status === 'verified-clean' || br.status === 'merged'
                                  ? 'bg-[#B3DF5B]'
                                  : 'bg-[#7DD3FC]'
                              }`}
                            />
                            <span className="truncate text-[#E5E5DC]">{br.branchName}</span>
                          </div>
                          <span className="shrink-0 text-[10.5px] text-[#8E8E86]">
                            {br.status} · {br.storageDeltaMb} MB
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT PANE: Single Expandable & Contractable File Tree + AI Night Shift & GSD Protocol Sidebar
            ONLY rendered in 'diff' tab — zero duplicate diff viewer inside the narrow sidebar! */}
        {showRightSidebar && (
          <aside
            data-testid="expandable-diff-sidebar"
            className={`hidden lg:flex shrink-0 flex-col border-l border-[#242420] bg-[#151514] transition-all duration-150 ${
              !rightBarOpen
                ? 'w-11'
                : rightBarWide
                  ? 'w-[370px] xl:w-[410px]'
                  : 'w-[285px] xl:w-[310px]'
            }`}
          >
            {/* Collapsed Vertical Bar */}
            {!rightBarOpen ? (
              <div className="flex h-full flex-col items-center justify-between py-3">
                <button
                  type="button"
                  onClick={() => setRightBarOpen(true)}
                  aria-label="Expand file tree sidebar"
                  title="Expand File Tree & Night Shift Inspector"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B2B26] bg-[#1B1B18] text-[#B3DF5B] hover:border-[#B3DF5B]"
                >
                  <PanelRightOpen className="h-4 w-4" />
                </button>
                <span className="[writing-mode:vertical-rl] rotate-180 font-mono text-[10.5px] tracking-wider text-[#8E8E86]">
                  FILE TREE &amp; NIGHT SHIFT ({virtualFiles.length})
                </span>
                <Moon className="h-3.5 w-3.5 text-[#7DD3FC]" />
              </div>
            ) : (
              <>
                {/* Top Header with Expand Width & Contract Controls */}
                <div className="flex items-center justify-between border-b border-[#23231F] px-3.5 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <FolderOpen className="h-4 w-4 shrink-0 text-[#B3DF5B]" />
                    <span className="truncate text-xs font-semibold text-[#F1F1EC]">
                      Workspace File Tree
                    </span>
                    <span className="rounded bg-[#212915] px-1.5 py-0.5 font-mono text-[10px] text-[#B3DF5B]">
                      {virtualFiles.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setRightBarWide((w) => !w)}
                      aria-label={
                        rightBarWide ? 'Narrow file tree bar' : 'Widen file tree bar'
                      }
                      title={rightBarWide ? 'Restore standard width' : 'Expand width'}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#2A2A26] bg-[#1A1A18] text-[#C8C8BF] hover:border-[#B3DF5B]"
                    >
                      {rightBarWide ? (
                        <Minimize2 className="h-3.5 w-3.5" />
                      ) : (
                        <Maximize2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightBarOpen(false)}
                      aria-label="Contract file tree sidebar"
                      title="Contract sidebar"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#2A2A26] bg-[#1A1A18] text-[#C8C8BF] hover:border-[#B3DF5B]"
                    >
                      <PanelRightClose className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Filter Input */}
                <div className="border-b border-[#23231F] px-3 py-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#75756E]" />
                    <input
                      type="text"
                      value={fileSearch}
                      onChange={(e) => setFileSearch(e.target.value)}
                      placeholder="Filter changed files..."
                      aria-label="Filter changed files"
                      className="w-full rounded-lg border border-[#2A2A26] bg-[#181816] py-1.5 pl-8 pr-2.5 font-mono text-[11px] text-[#F1F1EC] placeholder-[#75756E] focus:border-[#B3DF5B] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Top Section: Single Collapsible Folder & File Tree */}
                <div className="flex-1 overflow-y-auto border-b border-[#242420] px-3 py-2.5 text-xs">
                  {virtualFiles.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center px-3 py-8 text-center">
                      <Folder className="h-6 w-6 text-[#5E5E56]" />
                      <div className="mt-2 text-xs font-medium text-[#C8C8BF]">
                        No changed files yet
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#7E7E76]">
                        Files and diffs will populate here once the swarm writes or patches code.
                      </p>
                    </div>
                  ) : (
                    folderGroups.map((group) => {
                      const isOpen = openFolders[group.folder] ?? true;
                      return (
                        <div key={group.folder} className="mb-2 last:mb-0">
                          <button
                            type="button"
                            onClick={() => toggleFolder(group.folder)}
                            className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-left font-mono text-[11px] font-medium text-[#B8B8AF] hover:bg-[#1B1B18] hover:text-white"
                          >
                            <span className="flex items-center gap-1.5 truncate">
                              {isOpen ? (
                                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                              )}
                              {isOpen ? (
                                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#B3DF5B]" />
                              ) : (
                                <Folder className="h-3.5 w-3.5 shrink-0 text-[#8E8E86]" />
                              )}
                              <span className="truncate">{group.folder}</span>
                            </span>
                            <span className="font-mono text-[10px] text-[#6E6E66]">
                              {group.files.length}
                            </span>
                          </button>

                          {isOpen && (
                            <div className="mt-1 space-y-1 pl-4">
                              {group.files.map((file) => {
                                const active = selectedFile?.id === file.id;
                                return (
                                  <button
                                    key={file.id}
                                    type="button"
                                    onClick={() => setSelectedFileId(file.id)}
                                    className={`flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors ${
                                      active
                                        ? 'border border-[#B3DF5B]/60 bg-[#222B17] text-[#F5F5F0]'
                                        : 'text-[#C6C6BD] hover:bg-[#1C1C19]'
                                    }`}
                                  >
                                    <div className="flex w-full items-center justify-between gap-2">
                                      <span className="flex items-center gap-1.5 truncate">
                                        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#B3DF5B]" />
                                        <span className="truncate">{file.fileName}</span>
                                      </span>
                                      <span className="shrink-0 text-[10px] tabular-nums">
                                        <span className="text-[#86EFAC]">
                                          +{file.addedLines}
                                        </span>
                                        {file.removedLines > 0 && (
                                          <span className="ml-1 text-[#FCA5A5]">
                                            -{file.removedLines}
                                          </span>
                                        )}
                                      </span>
                                    </div>
                                    <div className="mt-0.5 flex items-center justify-between text-[9.5px] text-[#8A8A82]">
                                      <span>{file.authorHandle}</span>
                                      <span className="text-[#B3DF5B]">{file.topicWord}</span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Bottom Section: AI Night Shift Protocol & GSD Context Optimizer Telemetry (only shown after files exist) */}
                {virtualFiles.length > 0 && (
                  <div className="max-h-[48%] overflow-y-auto px-3.5 py-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#7DD3FC]">
                        <Moon className="h-3.5 w-3.5 text-[#B3DF5B]" />
                        <span>AI Night Shift &amp; GSD Audit</span>
                      </span>
                      <span className="rounded bg-[#1D2813] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#B3DF5B]">
                        {nightShiftBriefing.deSloppifyStatus}
                      </span>
                    </div>

                    <div className="mt-1 font-mono text-[10.5px] text-[#8E8E86]">
                      {nightShiftBriefing.roundLabel} · {nightShiftBriefing.atomicCommits}{' '}
                      atomic file{nightShiftBriefing.atomicCommits === 1 ? '' : 's'}
                    </div>

                    {/* Optimizer Pipeline Card (Caveman + Headroom + GSD) */}
                    <div className="mt-2.5 rounded-xl border border-[#28331B] bg-[#13170F] p-2.5">
                      <div className="flex items-center justify-between font-mono text-[10px] font-semibold text-[#B3DF5B]">
                        <span className="flex items-center gap-1">
                          <Cpu className="h-3 w-3" />
                          <span>OPTIMIZER PIPELINE</span>
                        </span>
                        <span>−{optimizerTelemetry.savingsPercent}% TOKENS</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {optimizerTelemetry.activeEngines.map((eng) => (
                          <span
                            key={eng}
                            className="rounded border border-[#32411D] bg-[#1A2212] px-1.5 py-0.5 font-mono text-[9px] text-[#D8F399]"
                          >
                            {eng}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* De-Sloppify Audit Notes */}
                    <div className="mt-2.5 space-y-1 rounded-xl border border-[#252A1E] bg-[#121410] p-2.5">
                      <div className="font-mono text-[10px] font-semibold uppercase text-[#B3DF5B]">
                        De-Sloppify Quality Gate
                      </div>
                      {(selectedFile?.deSloppifyNotes ??
                        nightShiftBriefing.guardrailRules
                      ).map((note) => (
                        <div
                          key={note}
                          className="flex items-start gap-1.5 text-[11px] text-[#C8C8BF]"
                        >
                          <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-[#B3DF5B]" />
                          <span>{note}</span>
                        </div>
                      ))}
                    </div>

                    {/* Shift Boundary Handoffs */}
                    <div className="mt-2.5 space-y-1.5">
                      <div className="font-mono text-[10px] font-semibold uppercase text-[#8E8E86]">
                        Shift Boundary Handoffs
                      </div>
                      {nightShiftBriefing.handoffs.map((h, i) => (
                        <div
                          key={`${h.fromAgent}-${h.toAgent}-${i}`}
                          className="rounded-lg border border-[#23231F] bg-[#121211] px-2.5 py-1.5"
                        >
                          <div className="flex items-center justify-between font-mono text-[10px]">
                            <span className="text-[#B3DF5B]">
                              {h.fromAgent} → {h.toAgent}
                            </span>
                            <span className="text-[#86EFAC]">{h.status}</span>
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-[#A8A8A0]">
                            {h.summary}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
