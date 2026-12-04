import type {
  AgentMessage,
  ConversationSummary,
  IncidentId,
  RealWorkExecution,
} from './types';

export const CONVERSATIONS_STORAGE_KEY = 'chimeraops_conversations_v2';
export const WORK_HISTORY_STORAGE_KEY = 'chimeraops_work_history_v2';
const MAX_SAVED_CONVERSATIONS = 25;
const MAX_SAVED_MESSAGES_PER_CONV = 40;

export function formatConversationTitle(rawPrompt: string): string {
  const clean = rawPrompt.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Untitled War Room Session';
  return clean.length > 52 ? `${clean.slice(0, 52).trim()}...` : clean;
}

export function trimMessagesForStorage(messages: AgentMessage[]): AgentMessage[] {
  return messages.slice(-MAX_SAVED_MESSAGES_PER_CONV).map((msg) => ({
    ...msg,
    body: msg.body.length > 4_000 ? `${msg.body.slice(0, 4_000)}...` : msg.body,
  }));
}

export function trimWorkForStorage(
  work: RealWorkExecution | null | undefined
): RealWorkExecution | null {
  if (!work) return null;
  return {
    ...work,
    finalOutput:
      work.finalOutput.length > 24_000
        ? `${work.finalOutput.slice(0, 24_000)}\n\n...(truncated for local storage)`
        : work.finalOutput,
    codeBlock:
      work.codeBlock && work.codeBlock.length > 16_000
        ? work.codeBlock.slice(0, 16_000)
        : work.codeBlock,
    unifiedDiff:
      work.unifiedDiff && work.unifiedDiff.length > 16_000
        ? work.unifiedDiff.slice(0, 16_000)
        : work.unifiedDiff,
    stages: work.stages.map((s) => ({
      ...s,
      content: s.content.length > 6_000 ? s.content.slice(0, 6_000) : s.content,
    })),
  };
}

/**
 * Inserts or updates a conversation and moves it to the top of the list.
 * Never duplicates entries with the same `id` or `workId`.
 */
export function upsertConversation(
  conversations: ConversationSummary[],
  entry: ConversationSummary
): ConversationSummary[] {
  const normalized: ConversationSummary = {
    ...entry,
    kind: entry.kind ?? (entry.workId || entry.work ? 'real' : 'incident'),
    messages: entry.messages ? trimMessagesForStorage(entry.messages) : entry.messages,
    work: entry.work !== undefined ? trimWorkForStorage(entry.work) : entry.work,
  };

  const remaining = conversations.filter(
    (c) =>
      c.id !== normalized.id &&
      !(normalized.workId && c.workId && c.workId === normalized.workId)
  );

  return [normalized, ...remaining].slice(0, MAX_SAVED_CONVERSATIONS);
}

/**
 * Removes a saved conversation by ID.
 */
export function removeConversation(
  conversations: ConversationSummary[],
  conversationId: string
): ConversationSummary[] {
  return conversations.filter((c) => c.id !== conversationId);
}

export interface ResolvedConversationOpen {
  conversation: ConversationSummary;
  kind: 'real' | 'incident';
  incidentId: IncidentId | null;
  sessionTitle: string;
  messages: AgentMessage[] | null;
  activeWork: RealWorkExecution | null;
  showIncidentSim: boolean;
  targetTab: 'orchestrator' | 'output';
}

/**
 * Resolves everything needed to accurately reopen a saved conversation
 * (either a real multi-agent prompt conversation or an incident simulation).
 */
export function resolveConversationToOpen(
  conversations: ConversationSummary[],
  workHistory: RealWorkExecution[],
  conversationId: string
): ResolvedConversationOpen | null {
  const conv = conversations.find((c) => c.id === conversationId);
  if (!conv) return null;

  const isReal = conv.kind === 'real' || Boolean(conv.workId || conv.work);
  if (!isReal && !conv.incidentId) return null;

  if (isReal) {
    const matchedWork =
      conv.work ??
      (conv.workId ? workHistory.find((w) => w.id === conv.workId) ?? null : null);

    let restoredMessages: AgentMessage[] =
      Array.isArray(conv.messages) && conv.messages.length > 0 ? conv.messages : [];

    // If messages were missing on an older saved work entry, reconstruct a clean summary thread
    if (restoredMessages.length === 0 && matchedWork) {
      restoredMessages = [
        {
          id: `restored-user-${matchedWork.id}`,
          agent: 'human',
          handle: '@you',
          originRepo: 'Chimera Prompt',
          timestamp: matchedWork.createdAt,
          headline: 'Restored conversation',
          body: matchedWork.prompt,
        },
        ...(matchedWork.finalOutput
          ? [
              {
                id: `restored-out-${matchedWork.id}`,
                agent: 'reviewer' as const,
                handle: '@senior_manager',
                originRepo: 'Restored Deliverable',
                timestamp: matchedWork.createdAt,
                headline: matchedWork.verdict ?? 'Deliverable ready in Output tab',
                body:
                  matchedWork.finalOutput.length > 360
                    ? `${matchedWork.finalOutput.slice(0, 360).trim()}...\n\n(Full deliverable ready in Output tab)`
                    : matchedWork.finalOutput,
              },
            ]
          : []),
      ];
    }

    const hasDeliverable = Boolean(
      matchedWork && matchedWork.finalOutput && matchedWork.finalOutput.trim().length > 0
    );

    return {
      conversation: conv,
      kind: 'real',
      incidentId: conv.incidentId,
      sessionTitle: conv.title,
      messages: restoredMessages,
      activeWork: matchedWork,
      showIncidentSim: false,
      targetTab: hasDeliverable ? 'output' : 'orchestrator',
    };
  }

  return {
    conversation: conv,
    kind: 'incident',
    incidentId: conv.incidentId,
    sessionTitle: conv.title,
    messages:
      Array.isArray(conv.messages) && conv.messages.length > 0 ? conv.messages : null,
    activeWork: null,
    showIncidentSim: true,
    targetTab: 'orchestrator',
  };
}

export function loadSavedConversations(
  fallback: ConversationSummary[]
): ConversationSummary[] {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(CONVERSATIONS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return fallback;
    return (parsed as ConversationSummary[]).map((c) =>
      c.status === 'working' ? { ...c, status: 'active' } : c
    );
  } catch {
    return fallback;
  }
}

export function saveConversations(conversations: ConversationSummary[]): void {
  if (typeof window === 'undefined') return;
  try {
    const safe = conversations.slice(0, MAX_SAVED_CONVERSATIONS).map((c) => ({
      ...c,
      messages: c.messages ? trimMessagesForStorage(c.messages) : c.messages,
      work: c.work !== undefined ? trimWorkForStorage(c.work) : c.work,
    }));
    window.localStorage.setItem(CONVERSATIONS_STORAGE_KEY, JSON.stringify(safe));
  } catch {
    // Fallback: save a leaner snapshot if localStorage quota is nearly full
    try {
      const lean = conversations.slice(0, 12).map((c) => ({
        ...c,
        messages: c.messages ? c.messages.slice(-8) : undefined,
        work: c.work
          ? {
              ...c.work,
              finalOutput: c.work.finalOutput.slice(0, 6_000),
              stages: c.work.stages.slice(0, 4).map((s) => ({
                ...s,
                content: s.content.slice(0, 1_500),
              })),
            }
          : null,
      }));
      window.localStorage.setItem(CONVERSATIONS_STORAGE_KEY, JSON.stringify(lean));
    } catch {
      // Ignore unrecoverable storage quota errors
    }
  }
}

export function loadSavedWorkHistory(): RealWorkExecution[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(WORK_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RealWorkExecution[]) : [];
  } catch {
    return [];
  }
}

export function saveWorkHistory(workHistory: RealWorkExecution[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = workHistory
      .slice(0, 12)
      .map((w) => trimWorkForStorage(w))
      .filter((w): w is RealWorkExecution => w !== null);
    window.localStorage.setItem(WORK_HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}
