import type { FetchLike } from './types.ts';

export type NeonBranchResult =
  | {
      status: 'created';
      provider: 'neon';
      branchId: string;
      branchName: string;
      parentId: string | null;
      host: string | null;
      /** Connection URI with the password replaced by ***. The real secret is never returned. */
      connectionUriRedacted: string | null;
      detail: string;
    }
  | { status: 'deleted'; provider: 'neon'; branchId: string; detail: string }
  | { status: 'not_configured'; provider: 'neon'; missing: string; detail: string }
  | { status: 'failed'; provider: 'neon'; detail: string };

const API = 'https://console.neon.tech/api/v2';

export function redactConnectionUri(uri: string): string {
  return uri.replace(/(\/\/[^:/@]+:)([^@]+)(@)/, '$1***$3');
}

function missingConfig(config: { apiKey?: string; projectId?: string }): NeonBranchResult | null {
  const missing = [!config.apiKey && 'NEON_API_KEY', !config.projectId && 'NEON_PROJECT_ID'].filter(Boolean);
  if (missing.length === 0) return null;
  return {
    status: 'not_configured',
    provider: 'neon',
    missing: missing.join(', '),
    detail: `Not configured: set ${missing.join(' and ')}. No branch was created.`,
  };
}

const safeName = (s: string) => s.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 60) || 'chimeraops-branch';

export async function createNeonBranch(
  config: { apiKey?: string; projectId?: string },
  input: { name?: string; parentId?: string },
  fetchImpl: FetchLike
): Promise<NeonBranchResult> {
  const missing = missingConfig(config);
  if (missing) return missing;
  const name = safeName(input.name ?? `chimeraops-${Date.now()}`);
  try {
    const res = await fetchImpl(`${API}/projects/${encodeURIComponent(config.projectId!)}/branches`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${config.apiKey}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        branch: { name, ...(input.parentId ? { parent_id: input.parentId } : {}) },
        endpoints: [{ type: 'read_write' }],
      }),
    });
    if (!res.ok) {
      return { status: 'failed', provider: 'neon', detail: `Neon create branch failed: HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      branch?: { id?: string; name?: string; parent_id?: string };
      endpoints?: Array<{ host?: string }>;
      connection_uris?: Array<{ connection_uri?: string }>;
    };
    if (!data.branch?.id) {
      return { status: 'failed', provider: 'neon', detail: 'Neon response had no branch id.' };
    }
    const uri = data.connection_uris?.[0]?.connection_uri;
    return {
      status: 'created',
      provider: 'neon',
      branchId: data.branch.id,
      branchName: data.branch.name ?? name,
      parentId: data.branch.parent_id ?? null,
      host: data.endpoints?.[0]?.host ?? null,
      connectionUriRedacted: uri ? redactConnectionUri(uri) : null,
      detail: `Created real copy-on-write Neon branch ${data.branch.id}.`,
    };
  } catch (err) {
    return { status: 'failed', provider: 'neon', detail: `Neon request error: ${err instanceof Error ? err.message : 'unknown'}` };
  }
}

export async function deleteNeonBranch(
  config: { apiKey?: string; projectId?: string },
  branchId: string,
  fetchImpl: FetchLike
): Promise<NeonBranchResult> {
  const missing = missingConfig(config);
  if (missing) return missing;
  try {
    const res = await fetchImpl(
      `${API}/projects/${encodeURIComponent(config.projectId!)}/branches/${encodeURIComponent(branchId)}`,
      { method: 'DELETE', headers: { authorization: `Bearer ${config.apiKey}`, accept: 'application/json' } }
    );
    if (!res.ok) {
      return { status: 'failed', provider: 'neon', detail: `Neon delete branch failed: HTTP ${res.status}` };
    }
    return { status: 'deleted', provider: 'neon', branchId, detail: `Deleted Neon branch ${branchId}.` };
  } catch (err) {
    return { status: 'failed', provider: 'neon', detail: `Neon request error: ${err instanceof Error ? err.message : 'unknown'}` };
  }
}
