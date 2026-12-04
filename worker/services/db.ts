import type { D1Like } from '../env.ts';

/**
 * Thin D1 persistence layer. Every row is scoped to an opaque `owner` id (the browser's client id,
 * sent as x-chimera-client). This separates visitors of a public deployment, it is not authentication.
 */

export interface ConversationRecord {
  id: string;
  title: string;
  incidentId: string | null;
  kind?: 'real' | 'incident' | null;
  workId?: string | null;
  work?: unknown;
  status: string;
  updatedAt: string;
  messages: Array<{ id: string; role: string; handle?: string; body: string; timestamp?: string }>;
}

export interface IncidentRunRecord {
  id: string;
  incidentId: string;
  patched: boolean;
  allHealthy: boolean;
  probes: unknown;
  createdAt: string;
}

export interface DispatchReceiptRecord {
  dispatchId: string;
  provider: string;
  status: string;
  externalUrl: string | null;
  detail: string;
  target: string | null;
  timestamp: string;
}

const MAX_MESSAGES = 60;
const MAX_WORK_JSON_CHARS = 100_000;
const str = (v: unknown, max: number): string => String(v ?? '').slice(0, max);

export async function saveConversation(db: D1Like, owner: string, conv: ConversationRecord): Promise<void> {
  const updatedAt = conv.updatedAt || new Date().toISOString();
  const serializedWork = conv.work == null ? null : JSON.stringify(conv.work);
  const workJson =
    serializedWork && serializedWork.length <= MAX_WORK_JSON_CHARS ? serializedWork : null;
  const statements = [
    db
      .prepare(
        `INSERT INTO conversations (id, owner, title, incident_id, status, updated_at, kind, work_id, work_json)
         VALUES (?1, ?6, ?2, ?3, ?4, ?5, ?7, ?8, ?9)
         ON CONFLICT(id) DO UPDATE SET title = ?2, incident_id = ?3, status = ?4, updated_at = ?5,
           kind = ?7, work_id = ?8, work_json = ?9
         WHERE conversations.owner = ?6`
      )
      .bind(
        str(conv.id, 120),
        str(conv.title, 200),
        conv.incidentId,
        str(conv.status, 40),
        updatedAt,
        owner,
        conv.kind ?? null,
        conv.workId ? str(conv.workId, 120) : null,
        workJson
      ),
    db
      .prepare('DELETE FROM messages WHERE conversation_id = ?1 AND ?2 = (SELECT owner FROM conversations WHERE id = ?1)')
      .bind(conv.id, owner),
    ...conv.messages.slice(-MAX_MESSAGES).map((m, i) =>
      db
        .prepare(
          `INSERT OR REPLACE INTO messages (id, conversation_id, position, role, handle, body, timestamp)
           SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE EXISTS (SELECT 1 FROM conversations WHERE id = ?2 AND owner = ?8)`
        )
        .bind(
          `${conv.id}:${i}`,
          conv.id,
          i,
          str(m.role, 40),
          m.handle ?? null,
          str(m.body, 8_000),
          m.timestamp ?? null,
          owner
        )
    ),
  ];
  if (db.batch) await db.batch(statements);
  else for (const s of statements) await s.run();
}

export async function listConversations(db: D1Like, owner: string, limit = 25): Promise<ConversationRecord[]> {
  const { results = [] } = await db
    .prepare(
      `SELECT id, title, incident_id AS incidentId, kind, work_id AS workId, work_json AS workJson, status, updated_at AS updatedAt
       FROM conversations WHERE owner = ?2 ORDER BY updated_at DESC LIMIT ?1`
    )
    .bind(limit, owner)
    .all<Omit<ConversationRecord, 'messages' | 'work'> & { workJson: string | null }>();
  const out: ConversationRecord[] = [];
  for (const row of results) {
    const msgs = await db
      .prepare(
        `SELECT id, role, handle, body, timestamp FROM messages
         WHERE conversation_id = ?1 ORDER BY position ASC`
      )
      .bind(row.id)
      .all<ConversationRecord['messages'][number]>();
    const { workJson, ...conversation } = row;
    let work: unknown = null;
    if (workJson) {
      try {
        work = JSON.parse(workJson);
      } catch {
        work = null;
      }
    }
    out.push({ ...conversation, work, messages: msgs.results ?? [] });
  }
  return out;
}

export async function deleteConversation(db: D1Like, owner: string, id: string): Promise<void> {
  await db
    .prepare('DELETE FROM messages WHERE conversation_id = ?1 AND ?2 = (SELECT owner FROM conversations WHERE id = ?1)')
    .bind(id, owner)
    .run();
  await db.prepare('DELETE FROM conversations WHERE id = ?1 AND owner = ?2').bind(id, owner).run();
}

export async function saveIncidentRun(db: D1Like, owner: string, run: IncidentRunRecord): Promise<void> {
  await db
    .prepare(
      `INSERT INTO incident_runs (id, owner, incident_id, patched, all_healthy, probes_json, created_at)
       VALUES (?1, ?7, ?2, ?3, ?4, ?5, ?6)`
    )
    .bind(run.id, run.incidentId, run.patched ? 1 : 0, run.allHealthy ? 1 : 0, JSON.stringify(run.probes), run.createdAt, owner)
    .run();
}

export async function listIncidentRuns(db: D1Like, owner: string, limit = 20): Promise<IncidentRunRecord[]> {
  const { results = [] } = await db
    .prepare(
      `SELECT id, incident_id, patched, all_healthy, probes_json, created_at
       FROM incident_runs WHERE owner = ?2 ORDER BY created_at DESC LIMIT ?1`
    )
    .bind(limit, owner)
    .all<Record<string, unknown>>();
  return results.map((r) => ({
    id: String(r.id),
    incidentId: String(r.incident_id),
    patched: Boolean(r.patched),
    allHealthy: Boolean(r.all_healthy),
    probes: JSON.parse(String(r.probes_json ?? 'null')),
    createdAt: String(r.created_at),
  }));
}

export async function saveDispatchReceipt(db: D1Like, owner: string, r: DispatchReceiptRecord): Promise<void> {
  await db
    .prepare(
      `INSERT INTO dispatch_receipts (dispatch_id, owner, provider, status, external_url, detail, target, created_at)
       VALUES (?1, ?8, ?2, ?3, ?4, ?5, ?6, ?7)`
    )
    .bind(r.dispatchId, r.provider, r.status, r.externalUrl, str(r.detail, 500), r.target, r.timestamp, owner)
    .run();
}

export async function listDispatchReceipts(db: D1Like, owner: string, limit = 25): Promise<DispatchReceiptRecord[]> {
  const { results = [] } = await db
    .prepare(
      `SELECT dispatch_id, provider, status, external_url, detail, target, created_at
       FROM dispatch_receipts WHERE owner = ?2 ORDER BY created_at DESC LIMIT ?1`
    )
    .bind(limit, owner)
    .all<Record<string, unknown>>();
  return results.map((r) => ({
    dispatchId: String(r.dispatch_id),
    provider: String(r.provider),
    status: String(r.status),
    externalUrl: (r.external_url as string | null) ?? null,
    detail: String(r.detail ?? ''),
    target: (r.target as string | null) ?? null,
    timestamp: String(r.created_at),
  }));
}
