import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AppsHubView } from './components/AppsHubView';
import { HermesHubView } from './components/HermesHubView';
import { HomePromptView } from './components/HomePromptView';
import { IconRail, type RailSection } from './components/IconRail';
import { MemoryView } from './components/MemoryView';
import { BotsView } from './components/RailSectionViews';
import type { WorkspaceTab } from './components/WorkspaceView';
import {
  getRuntimeSnapshot,
  pushConversations,
  recordExecutionEvent,
  refreshRuntimeStatus,
  restoreRemoteConversations,
} from './runtime/runtimeStatus';
import {
  compactConversationHistory,
  DEFAULT_OPTIMIZER_SETTINGS,
  type OptimizerSettings,
} from './warroom/contextOptimizer';
import {
  formatConversationTitle,
  loadSavedConversations,
  loadSavedWorkHistory,
  removeConversation,
  resolveConversationToOpen,
  saveConversations,
  saveWorkHistory,
  upsertConversation,
} from './warroom/conversationStore';
import type {
  AgentMessage,
  ConversationSummary,
  DepthMode,
  GeminiWarRoomAnalysis,
  HermesSkill,
  IncidentId,
  MemoryFact,
  OrchestratorNodeId,
  ProviderId,
  RealAgentStageOutput,
  RealWorkCheck,
  RealWorkExecution,
  RouteDecision,
  SkillSupplyMatch,
  SwarmExecutionPlan,
  WarRoomState,
} from './warroom/types';
import {
  addMemoryFact,
  appendChatInteraction,
  applyGeminiEnhancement,
  approveAndDeployFix,
  createInitialWarRoomState,
  dispatchPromptToWarRoom,
  installHermesSkill,
  rejectAndRerunFix,
  removeHermesSkill,
  removeMemoryFact,
  stepWarRoomAgent,
  toggleHermesSkill,
  triggerFreshOutage,
} from './warroom/warRoomEngine';

// The workspace view carries most of the bundle, so it loads on first use.
const WorkspaceView = lazy(() =>
  import('./components/WorkspaceView').then((m) => ({ default: m.WorkspaceView }))
);

const MEMORY_STORAGE_KEY = 'chimeraops_memory_facts_v2';
const SKILLS_STORAGE_KEY = 'chimeraops_hermes_skills_v1';

function loadSavedMemoryFacts(): MemoryFact[] {
  try {
    const raw = window.localStorage.getItem(MEMORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadSavedSkills(fallback: HermesSkill[]): HermesSkill[] {
  try {
    const raw = window.localStorage.getItem(SKILLS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return fallback;
    return parsed as HermesSkill[];
  } catch {
    return fallback;
  }
}

function nowTimeLabel(): string {
  return new Date().toISOString().slice(11, 19) + ' UTC';
}

export default function App() {
  const [section, setSection] = useState<RailSection>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'workspace';
    }
    return 'home';
  });
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('orchestrator');
  const [depthMode, setDepthMode] = useState<DepthMode>('balanced');
  const [optimizerSettings, setOptimizerSettings] = useState<OptimizerSettings>(
    DEFAULT_OPTIMIZER_SETTINGS
  );
  const [compactedTurnsCount, setCompactedTurnsCount] = useState(0);
  const [reclaimedTokensCount, setReclaimedTokensCount] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [showIncidentSim, setShowIncidentSim] = useState(false);
  const [selectedNode, setSelectedNode] =
    useState<OrchestratorNodeId>('orchestrator');
  const [chatBusy, setChatBusy] = useState(false);
  const [realWorkStatus, setRealWorkStatus] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const activeConversationIdRef = useRef<string | null>(null);
  const activeStreamRef = useRef<AbortController | null>(null);

  const [state, setState] = useState<WarRoomState>(() => {
    const initial = createInitialWarRoomState('checkout-tax-crash', 'gemini-4-hydrogen');
    if (typeof window !== 'undefined') {
      initial.memoryFacts = loadSavedMemoryFacts();
      initial.skills = loadSavedSkills(initial.skills);
      initial.conversations = loadSavedConversations(initial.conversations);
      initial.workHistory = loadSavedWorkHistory();
    }
    return initial;
  });

  // Persist user Memory facts across reloads
  useEffect(() => {
    try {
      window.localStorage.setItem(
        MEMORY_STORAGE_KEY,
        JSON.stringify(state.memoryFacts)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [state.memoryFacts]);

  // Persist installed/toggled Hermes skills across reloads
  useEffect(() => {
    try {
      window.localStorage.setItem(SKILLS_STORAGE_KEY, JSON.stringify(state.skills));
    } catch {
      // Ignore storage quota errors
    }
  }, [state.skills]);

  // Latest conversations for the one-off push once runtime status resolves (see below).
  const conversationsRef = useRef(state.conversations);
  conversationsRef.current = state.conversations;

  // Persist saved conversations across reloads
  useEffect(() => {
    saveConversations(state.conversations);
    void pushConversations(state.conversations);
  }, [state.conversations]);

  // Pull conversations saved in Cloudflare D1 (no-op when D1 is not bound)
  useEffect(() => {
    let cancelled = false;
    void refreshRuntimeStatus().then(async () => {
      if (!getRuntimeSnapshot().status?.d1.configured) return;
      // The push above returns early while status is unknown. Retry once it is known.
      void pushConversations(conversationsRef.current);
      const remote = await restoreRemoteConversations([]);
      if (cancelled || remote.length === 0) return;
      setState((prev) => {
        const known = new Set(prev.conversations.map((c) => c.id));
        const missing = remote.filter((c) => !known.has(c.id));
        return missing.length
          ? { ...prev, conversations: [...prev.conversations, ...missing] }
          : prev;
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist work history across reloads
  useEffect(() => {
    saveWorkHistory(state.workHistory);
  }, [state.workHistory]);

  const syncRealConversation = (
    prev: WarRoomState,
    convId: string,
    work: RealWorkExecution,
    messages: AgentMessage[],
    status: ConversationSummary['status'],
    titleOverride?: string
  ): ConversationSummary[] => {
    const existing = prev.conversations.find((c) => c.id === convId);
    const title = titleOverride ?? existing?.title ?? formatConversationTitle(work.prompt);
    return upsertConversation(prev.conversations, {
      id: convId,
      title,
      kind: 'real',
      incidentId: prev.incidentId,
      workId: work.id,
      updatedAt: nowTimeLabel(),
      status,
      messages,
      work,
    });
  };

  // Incident simulation playback timer (only used for interactive Chaos Lab / Incident demos)
  useEffect(() => {
    if (!isAutoPlaying) return;
    if (
      state.currentStage === 'awaiting-human' ||
      state.currentStage === 'deployed'
    ) {
      setIsAutoPlaying(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setState((prev) => {
        const next = stepWarRoomAgent(prev);
        if (
          next.currentStage === 'investigator' ||
          next.currentStage === 'fixer' ||
          next.currentStage === 'tester' ||
          next.currentStage === 'reviewer'
        ) {
          setSelectedNode(next.currentStage);
        } else if (next.currentStage === 'awaiting-human') {
          setSelectedNode('reviewer');
        }
        const incConvId = `conv-${next.incidentId}`;
        next.conversations = upsertConversation(next.conversations, {
          id: incConvId,
          title: next.sessionTitle,
          kind: 'incident',
          incidentId: next.incidentId,
          updatedAt: nowTimeLabel(),
          status: next.livePatched ? 'resolved' : 'active',
          messages: next.messages,
        });
        return next;
      });
    }, 950);

    return () => window.clearTimeout(timer);
  }, [isAutoPlaying, state.currentStage, state.attemptNumber]);

  const handleStopSwarm = () => {
    if (activeStreamRef.current) {
      activeStreamRef.current.abort();
      activeStreamRef.current = null;
    }
    setIsAutoPlaying(false);
    setChatBusy(false);
    setRealWorkStatus('');
    setState((prev) => {
      if (!prev.activeWork || prev.activeWork.status !== 'running') return prev;
      const stopped: RealWorkExecution = { ...prev.activeWork, status: 'stopped' };
      const convId = activeConversationIdRef.current ?? `conv-${stopped.id}`;
      return {
        ...prev,
        activeWire: null,
        activeWork: stopped,
        workHistory: [
          stopped,
          ...prev.workHistory.filter((w) => w.id !== stopped.id),
        ],
        conversations: syncRealConversation(
          prev,
          convId,
          stopped,
          prev.messages,
          'active'
        ),
      };
    });
  };

  /**
   * REAL Multi-Agent Work Execution.
   * Streams SSE events from POST /api/warroom/execute-stream:
   * - Classifies prompt into 12 workflows (trivial -> fast lane; code/research/reasoning -> 4-agent swarm)
   * - Animates the real-time Orchestrator Schematic wires in lockstep with live backend agent calls
   * - Delivers complete working code, verified checks, and Markdown output to the Output tab & chat feed
   */
  const handleExecuteRealTask = async (
    rawPrompt: string,
    modeOverride?: DepthMode,
    options?: { startNewConversation?: boolean }
  ) => {
    const cleanPrompt = rawPrompt.trim();
    if (!cleanPrompt) return;

    if (activeStreamRef.current) {
      activeStreamRef.current.abort();
    }
    const controller = new AbortController();
    activeStreamRef.current = controller;

    setIsAutoPlaying(false);
    setShowIncidentSim(false);
    setChatError(null);
    setChatBusy(true);
    setRealWorkStatus('Classifying prompt via 12-workflow Smart Router...');
    setSection('workspace');
    setWorkspaceTab('orchestrator');

    const workId = `work-${Date.now()}`;
    const startFresh =
      Boolean(options?.startNewConversation) ||
      !activeConversationIdRef.current ||
      showIncidentSim;
    const convId = startFresh
      ? `conv-${workId}`
      : (activeConversationIdRef.current ?? `conv-${workId}`);
    activeConversationIdRef.current = convId;
    setActiveConversationId(convId);

    const newWork: RealWorkExecution = {
      id: workId,
      prompt: cleanPrompt,
      createdAt: nowTimeLabel(),
      status: 'running',
      route: null,
      swarmPlan: null,
      synthesisStatus: 'idle',
      activeSkills: [],
      stages: [],
      verificationChecks: [],
      finalOutput: '',
    };

    const effectiveMode = modeOverride ?? depthMode;
    const userMessage: AgentMessage = {
      id: `msg-real-user-${Date.now()}`,
      agent: 'human',
      handle: '@you',
      originRepo: 'Chimera Prompt',
      timestamp: nowTimeLabel(),
      headline: `Submitted task (${effectiveMode} mode)`,
      body: cleanPrompt,
    };

    const convTitle = formatConversationTitle(cleanPrompt);

    setState((prev) => {
      const baseMessages = startFresh
        ? []
        : prev.messages.filter(
            (m) => !m.id.startsWith('msg-alert-') && !m.id.startsWith('msg-seed-')
          );
      const nextMessages = [...baseMessages, userMessage];
      return {
        ...prev,
        sessionTitle: startFresh ? convTitle : prev.sessionTitle || convTitle,
        activeWork: newWork,
        workHistory: [newWork, ...prev.workHistory.slice(0, 11)],
        conversations: syncRealConversation(
          prev,
          convId,
          newWork,
          nextMessages,
          'working',
          startFresh ? convTitle : undefined
        ),
        activeWire: 'orch->inv',
        stageStatuses: {
          investigator: 'idle',
          fixer: 'idle',
          tester: 'idle',
          reviewer: 'idle',
        },
        messages: nextMessages,
      };
    });

    try {
      const response = await fetch('/api/warroom/execute-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: cleanPrompt,
          depthMode: effectiveMode,
          enabledSkills: state.skills.filter((s) => s.enabled),
          memoryFacts: state.memoryFacts.map((f) => `[${f.scope}] ${f.text}`),
          conversationHistory: state.messages.slice(-4).map((m) => ({
            role: m.agent === 'human' ? 'user' : 'assistant',
            text: `${m.headline}: ${m.body}`,
          })),
        }),
      });

      if (!response.ok || !response.body) {
        const errPayload = await response.json().catch(() => ({}));
        throw new Error(
          (errPayload as { error?: string })?.error ||
            `Execution stream failed (HTTP ${response.status}).`
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const processBlock = (block: string) => {
        const lines = block.split('\n');
        let eventName = 'message';
        let dataStr = '';
        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataStr += line.slice(5).trim();
          }
        }
        if (!dataStr) return;

        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(dataStr) as Record<string, unknown>;
        } catch {
          return;
        }

        if (eventName === 'mode' || eventName === 'cache_hit') {
          recordExecutionEvent(eventName, payload);
        } else if (eventName === 'route') {
          const route = payload.route as RouteDecision;
          const activeSkills = Array.isArray(payload.activeSkills)
            ? (payload.activeSkills as string[])
            : [];
          const willFanOut = Boolean(payload.willFanOut);
          setRealWorkStatus(
            willFanOut
              ? `Routed [${route.workflow} · ${route.complexity}] → Manager Council decomposing topic...`
              : `Routed [${route.workflow} · ${route.mode}] → Fast Lane...`
          );
          setState((prev) => {
            const updatedWork: RealWorkExecution = {
              ...(prev.activeWork ?? newWork),
              route,
              activeSkills,
            };
            const nextMessages: AgentMessage[] = [
              ...prev.messages,
              {
                id: `msg-route-${Date.now()}`,
                agent: 'orchestrator',
                handle: '@router',
                originRepo: 'Chimera 12-Workflow Smart Router',
                timestamp: nowTimeLabel(),
                headline: willFanOut
                  ? `Classified as ${route.workflow} — waking Manager Council`
                  : `Classified as ${route.workflow} — taking fast lane`,
                routeBadge: `${route.workflow} · ${route.complexity} · ${route.mode}${activeSkills.length > 0 ? ` · skills: ${activeSkills.join(', ')}` : ''}`,
                body: route.rationale,
              },
            ];
            return {
              ...prev,
              activeWork: updatedWork,
              workHistory: prev.workHistory.map((w) =>
                w.id === updatedWork.id ? updatedWork : w
              ),
              conversations: syncRealConversation(
                prev,
                convId,
                updatedWork,
                nextMessages,
                'working'
              ),
              messages: nextMessages,
            };
          });
        } else if (eventName === 'plan') {
          const plan = payload.plan as SwarmExecutionPlan;
          setRealWorkStatus(plan.coordinationNote);
          setState((prev) => {
            const current = prev.activeWork ?? newWork;
            const updatedWork: RealWorkExecution = {
              ...current,
              swarmPlan: plan,
            };
            const botList = plan.assignments
              .map((a) => `${a.handle} [${a.topicWord}]`)
              .join(', ');
            const nextMessages: AgentMessage[] = [
              ...prev.messages,
              {
                id: `msg-plan-${Date.now()}`,
                agent: 'orchestrator',
                handle: '@senior_manager',
                originRepo: 'Chimera Manager Council',
                timestamp: nowTimeLabel(),
                headline: `Topic [${plan.rootTopic}] distributed to ${plan.assignments.length} specialist${plan.assignments.length === 1 ? '' : 's'}`,
                routeBadge: botList,
                body: plan.coordinationNote,
              },
            ];
            return {
              ...prev,
              activeWork: updatedWork,
              workHistory: prev.workHistory.map((w) =>
                w.id === updatedWork.id ? updatedWork : w
              ),
              conversations: syncRealConversation(
                prev,
                convId,
                updatedWork,
                nextMessages,
                'working'
              ),
              messages: nextMessages,
            };
          });
        } else if (eventName === 'skill_broker') {
          const supplies = Array.isArray(payload.supplies)
            ? (payload.supplies as SkillSupplyMatch[])
            : [];
          const summary = String(
            payload.summary ??
              '@skill_bot monitored specialist inputs and supplied relevant installed Hermes skills.'
          );
          setRealWorkStatus(summary);
          setState((prev) => {
            const current = prev.activeWork ?? newWork;
            const updatedWork: RealWorkExecution = {
              ...current,
              skillSupplies: supplies,
            };
            const badgeText = supplies
              .map((s) => `${s.targetHandle} ← ${s.suppliedSkillName}`)
              .join(' · ');
            const nextMessages: AgentMessage[] = [
              ...prev.messages,
              {
                id: `msg-skillbroker-${Date.now()}`,
                agent: 'orchestrator',
                handle: '@skill_bot',
                originRepo: 'Hermes Skill Broker',
                timestamp: nowTimeLabel(),
                headline: `Monitored ${supplies.length} bot input${supplies.length === 1 ? '' : 's'} & supplied installed skills`,
                routeBadge: badgeText,
                body: supplies.map((s) => `• ${s.matchReason}`).join('\n'),
              },
            ];
            return {
              ...prev,
              activeWork: updatedWork,
              workHistory: prev.workHistory.map((w) =>
                w.id === updatedWork.id ? updatedWork : w
              ),
              conversations: syncRealConversation(
                prev,
                convId,
                updatedWork,
                nextMessages,
                'working'
              ),
              messages: nextMessages,
            };
          });
        } else if (eventName === 'node_start') {
          const nodeId = String(payload.nodeId ?? '');
          const statusText = String(payload.statusText ?? 'Working...');
          setRealWorkStatus(statusText);
          setState((prev) => {
            const current = prev.activeWork ?? newWork;
            if (!current.swarmPlan) return prev;
            const updatedPlan: SwarmExecutionPlan = {
              ...current.swarmPlan,
              assignments: current.swarmPlan.assignments.map((a) =>
                a.id === nodeId ? { ...a, status: 'working' } : a
              ),
            };
            const updatedWork: RealWorkExecution = {
              ...current,
              swarmPlan: updatedPlan,
            };
            return {
              ...prev,
              activeWork: updatedWork,
              workHistory: prev.workHistory.map((w) =>
                w.id === updatedWork.id ? updatedWork : w
              ),
            };
          });
        } else if (eventName === 'node_done') {
          const nodeId = String(payload.nodeId ?? '');
          const personaId = String(payload.personaId ?? 'senior_dev');
          const handle = String(payload.handle ?? '@specialist');
          const topicWord = String(payload.topicWord ?? 'TASK');
          const headline = String(payload.headline ?? 'Completed slice');
          const summary = String(payload.summary ?? '');
          const content = String(payload.content ?? '');
          const durationMs = Number(payload.durationMs ?? 0);
          const skillApplied =
            typeof payload.skillApplied === 'string' ? payload.skillApplied : undefined;
          const stageChecks = Array.isArray(payload.checks)
            ? (payload.checks as RealWorkCheck[])
            : undefined;

          const stageEntry: RealAgentStageOutput = {
            role: personaId,
            handle,
            headline,
            summary,
            content,
            durationMs,
            topicWord,
            skillApplied,
          };

          setState((prev) => {
            const current = prev.activeWork ?? newWork;
            const updatedPlan: SwarmExecutionPlan | null = current.swarmPlan
              ? {
                  ...current.swarmPlan,
                  assignments: current.swarmPlan.assignments.map((a) =>
                    a.id === nodeId
                      ? {
                          ...a,
                          status: 'done',
                          durationMs,
                          summary,
                          output: content,
                          skillApplied,
                        }
                      : a
                  ),
                }
              : null;

            const updatedWork: RealWorkExecution = {
              ...current,
              swarmPlan: updatedPlan,
              synthesisStatus: nodeId === 'synthesis' ? 'done' : current.synthesisStatus,
              stages: [...current.stages, stageEntry],
              verificationChecks: stageChecks ?? current.verificationChecks,
            };
            const nextMessages: AgentMessage[] = [
              ...prev.messages,
              {
                id: `msg-node-${personaId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                agent: nodeId === 'synthesis' ? 'reviewer' : 'fixer',
                handle,
                originRepo: `Topic: ${topicWord}`,
                timestamp: nowTimeLabel(),
                headline,
                routeBadge: topicWord,
                body:
                  nodeId === 'synthesis' || current.route?.workflow === 'trivial'
                    ? content.length > 380
                      ? `${content.slice(0, 380).trim()}...\n\n(Full deliverable ready in Output tab)`
                      : content
                    : summary,
                skillLoaded: skillApplied ? `Hermes skill: ${skillApplied}` : undefined,
              },
            ];
            return {
              ...prev,
              activeWork: updatedWork,
              workHistory: prev.workHistory.map((w) =>
                w.id === updatedWork.id ? updatedWork : w
              ),
              conversations: syncRealConversation(
                prev,
                convId,
                updatedWork,
                nextMessages,
                'working'
              ),
              messages: nextMessages,
            };
          });
        } else if (eventName === 'synthesis_start') {
          const statusText = String(payload.statusText ?? 'Manager Council synthesizing...');
          setRealWorkStatus(statusText);
          setState((prev) => {
            const current = prev.activeWork ?? newWork;
            const updatedWork: RealWorkExecution = {
              ...current,
              synthesisStatus: 'working',
            };
            return {
              ...prev,
              activeWork: updatedWork,
              workHistory: prev.workHistory.map((w) =>
                w.id === updatedWork.id ? updatedWork : w
              ),
            };
          });
        } else if (eventName === 'deliverable') {
          const finalOutput = String(payload.finalOutput ?? '');
          const codeBlock =
            typeof payload.codeBlock === 'string' ? payload.codeBlock : undefined;
          const codeLanguage =
            typeof payload.codeLanguage === 'string' ? payload.codeLanguage : undefined;
          const unifiedDiff =
            typeof payload.unifiedDiff === 'string' ? payload.unifiedDiff : undefined;
          const verificationChecks = Array.isArray(payload.verificationChecks)
            ? (payload.verificationChecks as RealWorkCheck[])
            : [];
          const verdict = typeof payload.verdict === 'string' ? payload.verdict : undefined;
          const totalDurationMs = Number(payload.totalDurationMs ?? 0);

          setState((prev) => {
            const current = prev.activeWork ?? newWork;
            const completed: RealWorkExecution = {
              ...current,
              status: 'completed',
              synthesisStatus: 'done',
              finalOutput,
              codeBlock,
              codeLanguage,
              unifiedDiff,
              verificationChecks:
                verificationChecks.length > 0
                  ? verificationChecks
                  : current.verificationChecks,
              verdict,
              totalDurationMs,
            };
            return {
              ...prev,
              activeWire: 'gate->live',
              activeWork: completed,
              workHistory: prev.workHistory.map((w) =>
                w.id === completed.id ? completed : w
              ),
              conversations: syncRealConversation(
                prev,
                convId,
                completed,
                prev.messages,
                'resolved'
              ),
            };
          });
        } else if (eventName === 'error') {
          const errMsg = String(payload.error ?? 'Execution failed.');
          setChatError(errMsg);
          setState((prev) => {
            const current = prev.activeWork ?? newWork;
            const failed: RealWorkExecution = {
              ...current,
              status: 'error',
              errorMessage: errMsg,
            };
            return {
              ...prev,
              activeWire: null,
              activeWork: failed,
              workHistory: prev.workHistory.map((w) =>
                w.id === failed.id ? failed : w
              ),
              conversations: syncRealConversation(
                prev,
                convId,
                failed,
                prev.messages,
                'active'
              ),
            };
          });
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() ?? '';
        for (const chunk of chunks) {
          processBlock(chunk);
        }
      }
      if (buffer.trim()) {
        processBlock(buffer);
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to reach Gemini 4 execution stream.';
        setChatError(msg);
        setState((prev) => {
          const current = prev.activeWork ?? newWork;
          const failed: RealWorkExecution = {
            ...current,
            status: 'error',
            errorMessage: msg,
          };
          return {
            ...prev,
            activeWire: null,
            activeWork: failed,
            workHistory: prev.workHistory.map((w) =>
              w.id === failed.id ? failed : w
            ),
            conversations: syncRealConversation(
              prev,
              convId,
              failed,
              prev.messages,
              'active'
            ),
          };
        });
      }
    } finally {
      activeStreamRef.current = null;
      setChatBusy(false);
      setRealWorkStatus('');
    }
  };

  const handleDispatchIncident = (prompt: string, explicitIncidentId: IncidentId) => {
    setChatError(null);
    setShowIncidentSim(true);
    const incConvId = `conv-${explicitIncidentId}`;
    activeConversationIdRef.current = incConvId;
    setActiveConversationId(incConvId);
    setState((prev) => {
      const next = dispatchPromptToWarRoom(prev, prompt, explicitIncidentId);
      next.activeWork = null;
      next.conversations = upsertConversation(next.conversations, {
        id: incConvId,
        title: next.sessionTitle,
        kind: 'incident',
        incidentId: explicitIncidentId,
        updatedAt: nowTimeLabel(),
        status: 'active',
        messages: next.messages,
      });
      return next;
    });
    setSelectedNode('investigator');
    setWorkspaceTab('orchestrator');
    setSection('workspace');
    setIsAutoPlaying(true);
  };

  const handleSelectIncident = (incidentId: IncidentId) => {
    setIsAutoPlaying(false);
    const incConvId = `conv-${incidentId}`;
    activeConversationIdRef.current = incConvId;
    setActiveConversationId(incConvId);
    setState((prev) => {
      const fresh = createInitialWarRoomState(incidentId, prev.providerId);
      fresh.skills = structuredClone(prev.skills);
      fresh.plugins = structuredClone(prev.plugins);
      fresh.redisCache = structuredClone(prev.redisCache);
      fresh.memoryFacts = structuredClone(prev.memoryFacts);
      fresh.routines = structuredClone(prev.routines);
      fresh.conversations = structuredClone(prev.conversations);
      fresh.activeWork = null;
      fresh.workHistory = structuredClone(prev.workHistory);
      return fresh;
    });
    setSelectedNode('orchestrator');
  };

  const handleOpenConversation = (conversationId: string) => {
    if (activeStreamRef.current) {
      activeStreamRef.current.abort();
      activeStreamRef.current = null;
    }
    setIsAutoPlaying(false);
    setChatBusy(false);
    setRealWorkStatus('');
    setChatError(null);

    const resolved = resolveConversationToOpen(
      state.conversations,
      state.workHistory,
      conversationId
    );
    if (!resolved) return;

    activeConversationIdRef.current = resolved.conversation.id;
    setActiveConversationId(resolved.conversation.id);

    if (resolved.kind === 'real') {
      setShowIncidentSim(false);
      setState((prev) => {
        const nextWorkHistory =
          resolved.activeWork &&
          !prev.workHistory.some((w) => w.id === resolved.activeWork?.id)
            ? [resolved.activeWork, ...prev.workHistory.slice(0, 11)]
            : prev.workHistory;
        return {
          ...prev,
          sessionTitle: resolved.sessionTitle,
          activeWork: resolved.activeWork,
          workHistory: nextWorkHistory,
          messages: resolved.messages ?? [],
          activeWire: resolved.activeWork?.status === 'completed' ? 'gate->live' : null,
        };
      });
      setWorkspaceTab(resolved.targetTab);
      setSection('workspace');
      return;
    }

    setShowIncidentSim(true);
    setState((prev) => {
      const fresh = createInitialWarRoomState(resolved.incidentId, prev.providerId);
      fresh.skills = structuredClone(prev.skills);
      fresh.plugins = structuredClone(prev.plugins);
      fresh.redisCache = structuredClone(prev.redisCache);
      fresh.memoryFacts = structuredClone(prev.memoryFacts);
      fresh.routines = structuredClone(prev.routines);
      fresh.conversations = structuredClone(prev.conversations);
      fresh.workHistory = structuredClone(prev.workHistory);
      fresh.activeWork = null;
      fresh.sessionTitle = resolved.sessionTitle;
      if (resolved.messages && resolved.messages.length > 0) {
        fresh.messages = structuredClone(resolved.messages);
      }
      return fresh;
    });
    setSelectedNode('orchestrator');
    setWorkspaceTab('orchestrator');
    setSection('workspace');
  };

  const handleDeleteConversation = (conversationId: string) => {
    setState((prev) => ({
      ...prev,
      conversations: removeConversation(prev.conversations, conversationId),
    }));
    if (activeConversationIdRef.current === conversationId) {
      activeConversationIdRef.current = null;
      setActiveConversationId(null);
    }
  };

  const handleSelectProvider = (providerId: ProviderId) => {
    setState((prev) => ({ ...prev, providerId }));
  };

  const handleToggleAutoPlay = () => {
    if (state.currentStage === 'deployed') {
      setState((prev) => triggerFreshOutage(prev));
      setSelectedNode('investigator');
      setIsAutoPlaying(true);
      return;
    }
    if (state.currentStage === 'awaiting-human') {
      setSelectedNode('reviewer');
      setIsAutoPlaying(false);
      return;
    }
    setIsAutoPlaying((running) => !running);
  };

  const handleStepNext = () => {
    setIsAutoPlaying(false);
    setState((prev) => {
      const next = stepWarRoomAgent(prev);
      if (
        next.currentStage === 'fixer' ||
        next.currentStage === 'tester' ||
        next.currentStage === 'reviewer'
      ) {
        setSelectedNode(next.currentStage);
      } else if (next.currentStage === 'awaiting-human') {
        setSelectedNode('reviewer');
      }
      return next;
    });
  };

  const handleResetOutage = () => {
    setIsAutoPlaying(false);
    setState((prev) => triggerFreshOutage(prev));
    setSelectedNode('orchestrator');
  };

  const handleApproveDeploy = () => {
    setIsAutoPlaying(false);
    setState((prev) => approveAndDeployFix(prev));
    setSelectedNode('orchestrator');
  };

  const handleRejectRerun = () => {
    setState((prev) => rejectAndRerunFix(prev));
    setSelectedNode('fixer');
    setIsAutoPlaying(true);
  };

  const handleApplyGeminiAudit = (analysis: GeminiWarRoomAnalysis) => {
    setState((prev) => applyGeminiEnhancement(prev, analysis));
  };

  const handleSendFollowUpChat = async (text: string) => {
    const lower = text.trim().toLowerCase();
    setChatError(null);

    if (
      (lower === 'approve' || lower === 'deploy' || lower === 'approve and deploy') &&
      state.currentStage === 'awaiting-human'
    ) {
      setState((prev) =>
        approveAndDeployFix(appendChatInteraction(prev, text))
      );
      setSelectedNode('orchestrator');
      return;
    }

    if (
      (lower === 'reject' || lower === 're-run' || lower === 'rerun') &&
      state.currentStage === 'awaiting-human'
    ) {
      setState((prev) =>
        rejectAndRerunFix(appendChatInteraction(prev, text), text)
      );
      setSelectedNode('fixer');
      setIsAutoPlaying(true);
      return;
    }

    // All real prompts run through the real 12-workflow classifier + streaming multi-agent engine!
    await handleExecuteRealTask(text, depthMode);
  };

  const handleSelectWorkHistory = (workId: string) => {
    setState((prev) => {
      const found = prev.workHistory.find((w) => w.id === workId);
      return found ? { ...prev, activeWork: found } : prev;
    });
  };

  const handleAddMemoryFact = (text: string, scope: MemoryFact['scope']) => {
    setState((prev) => addMemoryFact(prev, text, scope));
  };

  const handleUpdateOptimizerSettings = (patch: Partial<OptimizerSettings>) => {
    setOptimizerSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleCompactChatNow = () => {
    setState((prev) => {
      const res = compactConversationHistory(prev.messages, 2);
      if (res.snapshot.turnsCompacted > 0) {
        setCompactedTurnsCount((c) => c + res.snapshot.turnsCompacted);
        setReclaimedTokensCount((t) => t + res.snapshot.tokensReclaimed);
      }
      return {
        ...prev,
        messages: res.compactedMessages,
      };
    });
  };

  return (
    <div className="flex min-h-screen w-full bg-[#141413] text-[#F1F1EC]">
      <IconRail
        activeSection={section}
        onSelectSection={(next) => {
          setSection(next);
          if (next === 'workspace') {
            setWorkspaceTab('orchestrator');
          }
        }}
        hasActiveOutage={state.outageActive}
      />

      {section === 'home' && (
        <HomePromptView
          state={state}
          activeConversationId={activeConversationId}
          isWorking={isAutoPlaying || chatBusy}
          depthMode={depthMode}
          onChangeDepthMode={setDepthMode}
          onSelectProvider={handleSelectProvider}
          onExecuteRealTask={(promptText, mode) =>
            void handleExecuteRealTask(promptText, mode, { startNewConversation: true })
          }
          onDispatchIncident={handleDispatchIncident}
          onStopSwarm={handleStopSwarm}
          onOpenLiveTarget={() => {
            setWorkspaceTab('diff');
            setSection('workspace');
          }}
          onOpenHermesHub={() => setSection('skills')}
          onOpenConversation={handleOpenConversation}
          onDeleteConversation={handleDeleteConversation}
        />
      )}

      {section === 'workspace' && (
        <Suspense fallback={<div className="p-6 text-sm text-[#C9C9C0]">Loading workspace...</div>}>
        <WorkspaceView
          state={state}
          activeConversationId={activeConversationId}
          activeTab={workspaceTab}
          isAutoPlaying={isAutoPlaying}
          showIncidentSim={showIncidentSim}
          depthMode={depthMode}
          realWorkStatus={realWorkStatus}
          selectedNode={selectedNode}
          optimizerSettings={optimizerSettings}
          compactedTurnsCount={compactedTurnsCount}
          reclaimedTokensCount={reclaimedTokensCount}
          onUpdateOptimizerSettings={handleUpdateOptimizerSettings}
          onCompactChatNow={handleCompactChatNow}
          onChangeTab={setWorkspaceTab}
          onChangeDepthMode={setDepthMode}
          onSelectNode={setSelectedNode}
          onBackHome={() => {
            handleStopSwarm();
            setSection('home');
          }}
          onOpenConversation={handleOpenConversation}
          onDeleteConversation={handleDeleteConversation}
          onSelectIncident={(incId) => {
            setShowIncidentSim(true);
            handleSelectIncident(incId);
          }}
          onSelectProvider={handleSelectProvider}
          onToggleAutoPlay={handleToggleAutoPlay}
          onStopSwarm={handleStopSwarm}
          onStepNext={handleStepNext}
          onApproveDeploy={handleApproveDeploy}
          onRejectRerun={handleRejectRerun}
          onResetOutage={handleResetOutage}
          onApplyGeminiAudit={handleApplyGeminiAudit}
          onSendFollowUpChat={handleSendFollowUpChat}
          onSelectWorkHistory={handleSelectWorkHistory}
          onRunQuickRealTask={(promptText, mode) =>
            void handleExecuteRealTask(promptText, mode)
          }
          onLaunchIncidentDemo={() => {
            setShowIncidentSim(true);
            setIsAutoPlaying(true);
          }}
          onClearSwarmCanvas={() => {
            handleStopSwarm();
            setShowIncidentSim(false);
            activeConversationIdRef.current = null;
            setActiveConversationId(null);
            setState((prev) => ({ ...prev, activeWork: null, messages: [] }));
          }}
          chatBusy={chatBusy}
          chatError={chatError}
        />
        </Suspense>
      )}

      {section === 'bots' && (
        <BotsView
          state={state}
          onSelectProvider={handleSelectProvider}
          onDispatchBot={(promptText) =>
            void handleExecuteRealTask(promptText, 'balanced', { startNewConversation: true })
          }
        />
      )}

      {section === 'memory' && (
        <MemoryView
          state={state}
          onAddFact={handleAddMemoryFact}
          onRemoveFact={(id) => setState((prev) => removeMemoryFact(prev, id))}
        />
      )}

      {section === 'skills' && (
        <HermesHubView
          state={state}
          onToggleSkill={(id) => setState((prev) => toggleHermesSkill(prev, id))}
          onInstallSkill={(skill) => setState((prev) => installHermesSkill(prev, skill))}
          onRemoveSkill={(id) => setState((prev) => removeHermesSkill(prev, id))}
        />
      )}

      {section === 'apps' && (
        <AppsHubView
          state={state}
          onOpenTarget={() => {
            setWorkspaceTab('diff');
            setSection('workspace');
          }}
          onOpenOrchestrator={() => {
            setWorkspaceTab('orchestrator');
            setSection('workspace');
          }}
          onOpenOutput={() => {
            setWorkspaceTab('output');
            setSection('workspace');
          }}
        />
      )}
    </div>
  );
}
