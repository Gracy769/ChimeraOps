import { useEffect, useSyncExternalStore } from 'react';
import type { AgentMessage, ConversationSummary, IncidentId } from '../warroom/types';

/** Mirror of GET /api/runtime/status. Booleans and labels only. */
export interface RuntimeStatus {
  ai?: { provider: 'openrouter' | 'gemini' | 'none' };
  gemini: { mode: 'live' | 'recorded_replay' };
  cache: { kind: string; persistent: boolean };
  d1: { configured: boolean };
  e2b: { configured: boolean; secret: string };
  neon: { configured: boolean; secret: string };
  probes: { target: 'custom' | 'self-hosted-demo' };
}

export type ModeLabel = 'LIVE' | 'NOT CONFIGURED' | 'RECORDED';

interface Snapshot {
  status: RuntimeStatus | null;
  /** Mode of the most recent execute-stream run, from its `mode` SSE event. */
  lastRun: { mode: 'live' | 'recorded_replay'; cached: boolean } | null;
}

let snapshot: Snapshot = { status: null, lastRun: null };
let started = false;
const listeners = new Set<() => void>();

function publish(next: Snapshot) {
  snapshot = next;
  listeners.forEach((l) => l());
}

export async function refreshRuntimeStatus(): Promise<void> {
  try {
    const res = await fetch('/api/runtime/status');
    if (res.ok) publish({ ...snapshot, status: (await res.json()) as RuntimeStatus });
  } catch {
    // Unknown stays unknown. Badges then show nothing instead of guessing.
  }
}

/** Called from the SSE handler in App.tsx. */
export function recordExecutionEvent(event: string, payload: Record<string, unknown>): void {
  if (event === 'mode') {
    const mode = payload.mode === 'live' ? 'live' : 'recorded_replay';
    publish({ ...snapshot, lastRun: { mode, cached: false } });
  } else if (event === 'cache_hit' && snapshot.lastRun) {
    publish({ ...snapshot, lastRun: { ...snapshot.lastRun, cached: true } });
  }
}

export function getRuntimeSnapshot(): Snapshot {
  return snapshot;
}

export function useRuntimeStatus(): Snapshot {
  useEffect(() => {
    if (!started) {
      started = true;
      void refreshRuntimeStatus();
    }
  }, []);
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot
  );
}

export function modeFor(configured: boolean | undefined): ModeLabel | null {
  if (configured === undefined) return null;
  return configured ? 'LIVE' : 'NOT CONFIGURED';
}

// ── D1 conversation sync (best effort, localStorage stays the source of truth offline) ──────────
const CLIENT_ID_KEY = 'chimeraops_client_id_v1';
const INCIDENT_IDS = new Set<IncidentId>([
  'checkout-tax-crash',
  'neon-pool-leak',
  'redis-cache-poison',
]);

function getIncidentId(value: string | null): IncidentId | null {
  return value && INCIDENT_IDS.has(value as IncidentId) ? (value as IncidentId) : null;
}

/** Random per page load. Used only when localStorage is blocked, so visitors never share one id. */
let memoryClientId: string | null = null;

function randomClientId(): string {
  return (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, '').slice(0, 40);
}

export function getClientId(): string {
  try {
    let id = window.localStorage.getItem(CLIENT_ID_KEY);
    if (!id || !/^[A-Za-z0-9_-]{16,64}$/.test(id)) {
      id = randomClientId();
      window.localStorage.setItem(CLIENT_ID_KEY, id);
    }
    return id;
  } catch {
    memoryClientId ??= randomClientId();
    return memoryClientId;
  }
}

export const clientHeaders = (): Record<string, string> => ({ 'x-chimera-client': getClientId() });

const lastPushed = new Map<string, string>();

export async function pushConversations(conversations: ConversationSummary[]): Promise<void> {
  if (!snapshot.status?.d1.configured) return;
  for (const c of conversations.slice(0, 10)) {
    const messages = (c.messages ?? []).slice(-40);
    const fingerprint = `${c.updatedAt}|${c.title}|${messages.length}|${messages.at(-1)?.body.length ?? 0}`;
    if (lastPushed.get(c.id) === fingerprint || messages.length === 0) continue;
    lastPushed.set(c.id, fingerprint);
    try {
      const res = await fetch(`/api/conversations/${encodeURIComponent(c.id)}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json', ...clientHeaders() },
        body: JSON.stringify({
          title: c.title,
          incidentId: c.incidentId,
          kind: c.kind ?? null,
          workId: c.workId ?? null,
          work: c.work ?? null,
          status: c.status,
          messages: messages.map((m) => ({
            id: m.id,
            role: m.agent,
            handle: m.handle,
            body: m.body.slice(0, 4_000),
            timestamp: m.timestamp,
          })),
        }),
      });
      // Retry later only on transient failures. A 4xx (bad payload, rate limited) would fail the
      // same way on every state change, so it is not retried until the conversation changes.
      if (!res.ok) lastPushed.delete(c.id);
    } catch {
      lastPushed.delete(c.id);
    }
  }
}

/** Adds conversations that exist in D1 but not locally. Returns the input when nothing changes. */
export async function restoreRemoteConversations(
  local: ConversationSummary[]
): Promise<ConversationSummary[]> {
  try {
    const res = await fetch('/api/conversations', { headers: clientHeaders() });
    if (!res.ok) return local;
    const data = (await res.json()) as {
      conversations: Array<{
        id: string;
        title: string;
        incidentId: string | null;
        kind?: string | null;
        workId?: string | null;
        work?: ConversationSummary['work'];
        status: string;
        updatedAt: string;
        messages: Array<{ id: string; role: string; handle?: string; body: string; timestamp?: string }>;
      }>;
    };
    const known = new Set(local.map((c) => c.id));
    const restored: ConversationSummary[] = data.conversations
      .filter((c) => !known.has(c.id))
      .map((c) => ({
        id: c.id,
        title: c.title,
        kind: c.kind === 'incident' ? ('incident' as const) : ('real' as const),
        ...(c.workId ? { workId: c.workId } : {}),
        incidentId: getIncidentId(c.incidentId),
        updatedAt: c.updatedAt,
        status: c.status === 'resolved' ? ('resolved' as const) : ('active' as const),
        work: c.work ?? null,
        messages: c.messages.map(
          (m): AgentMessage => ({
            id: m.id,
            agent: m.role as AgentMessage['agent'],
            handle: m.handle ?? '',
            originRepo: 'Cloudflare D1',
            timestamp: m.timestamp ?? '',
            headline: '',
            body: m.body,
          })
        ),
      }));
    return restored.length ? [...local, ...restored] : local;
  } catch {
    return local;
  }
}

/**
 * Startup sync once runtime status is known. The first conversation push runs before status
 * resolves and returns early, so local conversations are pushed here, then remote ones restored.
 * Returns the restored conversations (empty when D1 is not configured).
 */
export async function syncConversationsOnLoad(
  getLocal: () => ConversationSummary[]
): Promise<ConversationSummary[]> {
  await refreshRuntimeStatus();
  if (!getRuntimeSnapshot().status?.d1.configured) return [];
  void pushConversations(getLocal());
  return restoreRemoteConversations([]);
}
