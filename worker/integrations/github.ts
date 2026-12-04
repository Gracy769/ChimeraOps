import {
  errorExcerpt,
  failed,
  notConfigured,
  utf8ToBase64,
  type DispatchInput,
  type FetchLike,
  type IntegrationResult,
} from './types.ts';

const API = 'https://api.github.com';
const REPO_RE = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})$/;

export interface GithubConfig {
  token?: string;
  /** Comma separated allowlist of "owner/repo" values. Required: empty refuses every repo. */
  allowedRepos?: string;
}

export function parseRepo(target: string | undefined): { owner: string; repo: string } | null {
  const m = REPO_RE.exec((target ?? '').trim());
  if (!m || m[2] === '.' || m[2] === '..') return null;
  return { owner: m[1], repo: m[2] };
}

/**
 * Creates a branch with the patch committed as a file under .chimeraops/patches/ and opens a pull
 * request. ARTIFACT ONLY: the patch is not applied to any source file. A reviewer applies it with
 * `git apply`.
 */
export async function createGithubPullRequest(
  cfg: GithubConfig,
  input: DispatchInput,
  fetchImpl: FetchLike,
  now: () => number = Date.now
): Promise<IntegrationResult> {
  if (!cfg.token) {
    return notConfigured(
      'github',
      'GITHUB_TOKEN',
      'Use the gh CLI text or .patch download as a fallback.'
    );
  }
  const parsed = parseRepo(input.target);
  if (!parsed) {
    return failed('github', 'Target must be in "owner/repo" format.');
  }
  const { owner, repo } = parsed;
  const allow = (cfg.allowedRepos ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (allow.length === 0) {
    return notConfigured(
      'github',
      'GITHUB_ALLOWED_REPOS',
      'GitHub PR creation fails closed until a comma separated owner/repo allowlist is set.'
    );
  }
  if (!allow.includes(`${owner}/${repo}`.toLowerCase())) {
    return failed('github', `Repository ${owner}/${repo} is not in GITHUB_ALLOWED_REPOS.`);
  }

  const headers = {
    Authorization: `Bearer ${cfg.token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'ChimeraOps',
    'Content-Type': 'application/json',
  };
  const base = `${API}/repos/${owner}/${repo}`;

  const call = async (step: string, path: string, method: string, body?: unknown) => {
    const res = await fetchImpl(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`GitHub ${step} failed (${res.status}): ${await errorExcerpt(res)}`);
    }
    return (await res.json()) as any;
  };

  try {
    const repoInfo = await call('repo lookup', '', 'GET');
    const defaultBranch = String(repoInfo.default_branch || 'main');
    const ref = await call(
      'base ref lookup',
      `/git/ref/heads/${encodeURIComponent(defaultBranch)}`,
      'GET'
    );
    const sha = String(ref?.object?.sha ?? '');
    if (!sha) throw new Error('GitHub base ref lookup returned no sha.');

    const id = `${now().toString(36)}`;
    const branch = `chimeraops/${id}`;
    await call('branch creation', '/git/refs', 'POST', { ref: `refs/heads/${branch}`, sha });

    const patch = (input.codeSnippet || input.summary || input.title).trimEnd() + '\n';
    await call('patch commit', `/contents/.chimeraops/patches/${id}.patch`, 'PUT', {
      message: input.title.slice(0, 200),
      content: utf8ToBase64(patch),
      branch,
    });

    const pr = await call('pull request creation', '/pulls', 'POST', {
      title: input.title.slice(0, 250),
      head: branch,
      base: defaultBranch,
      body: `${input.summary ?? ''}\n\n**Artifact only:** this PR adds the patch file \`.chimeraops/patches/${id}.patch\` and does not change any source file. Apply it with \`git apply .chimeraops/patches/${id}.patch\`.\n\nOpened by ChimeraOps.`.slice(
        0,
        4000
      ),
    });
    const url = typeof pr.html_url === 'string' ? pr.html_url : null;
    if (!url) throw new Error('GitHub did not return a pull request URL.');
    return {
      status: 'delivered',
      provider: 'github',
      externalUrl: url,
      detail: `Opened pull request #${pr.number} on ${owner}/${repo} from ${branch}. Artifact only: adds .chimeraops/patches/${id}.patch, source files are not modified.`,
    };
  } catch (err) {
    return failed('github', err instanceof Error ? err.message : 'GitHub request failed.');
  }
}
