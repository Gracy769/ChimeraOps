import { FALLBACK_HERMES_MARKETPLACE } from '../../src/warroom/hermesCatalog.ts';
import { validateSafeSkillUrl } from '../../src/warroom/taskRouter.ts';
import type { HermesMarketplaceEntry } from '../../src/warroom/types.ts';
import type { Env } from '../env.ts';

const HERMES_LIVE_INDEX_URL =
  'https://nousresearch.github.io/hermes-agent/docs/api/skills-index.json';
const HERMES_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const HERMES_FALLBACK_TTL_MS = 5 * 60 * 1000; // retry a failed upstream sooner
const HERMES_KV_KEY = 'hermes:marketplace:v1';

export interface MarketplaceIndex {
  fetchedAt: number;
  source: 'live-hermes-hub' | 'bundled-fallback';
  entries: HermesMarketplaceEntry[];
}

let marketplaceCache: MarketplaceIndex | null = null;

export function resetHermesMemoryCache(): void {
  marketplaceCache = null;
}

function isFresh(cache: MarketplaceIndex | null): cache is MarketplaceIndex {
  if (!cache) return false;
  const ttl = cache.source === 'live-hermes-hub' ? HERMES_CACHE_TTL_MS : HERMES_FALLBACK_TTL_MS;
  return Date.now() - cache.fetchedAt < ttl;
}

async function readKvCache(env: Env): Promise<MarketplaceIndex | null> {
  if (!env.KV) return null;
  try {
    const raw = await env.KV.get(HERMES_KV_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MarketplaceIndex;
    return parsed?.source === 'live-hermes-hub' && Array.isArray(parsed.entries) ? parsed : null;
  } catch {
    return null;
  }
}

async function writeKvCache(env: Env, index: MarketplaceIndex): Promise<void> {
  if (!env.KV || index.source !== 'live-hermes-hub') return;
  try {
    await env.KV.put(HERMES_KV_KEY, JSON.stringify(index), {
      expirationTtl: Math.floor(HERMES_CACHE_TTL_MS / 1000),
    });
  } catch {
    // cache write is best effort
  }
}

export async function fetchHermesMarketplaceIndex(
  env: Env,
  forceRefresh = false
): Promise<MarketplaceIndex> {
  if (!forceRefresh && isFresh(marketplaceCache)) {
    return marketplaceCache;
  }
  if (!forceRefresh) {
    const fromKv = await readKvCache(env);
    if (fromKv && isFresh(fromKv)) {
      marketplaceCache = fromKv;
      return fromKv;
    }
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(HERMES_LIVE_INDEX_URL, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'chimeraops-warroom/1.0',
      },
    });
    clearTimeout(timeout);

    if (!resp.ok) {
      throw new Error(`Upstream Hermes index returned HTTP ${resp.status}`);
    }

    const data = (await resp.json()) as {
      skills?: Array<Record<string, unknown>>;
    };
    const rawList = Array.isArray(data?.skills) ? data.skills : [];

    const normalized: HermesMarketplaceEntry[] = [];
    const seen = new Set<string>();

    for (const curated of FALLBACK_HERMES_MARKETPLACE) {
      seen.add(curated.name.toLowerCase());
      normalized.push(curated);
    }

    for (const item of rawList) {
      const name = String(item.name ?? '').trim();
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());

      const repo = String(item.repo ?? 'nousresearch/hermes-agent').trim();
      const itemPath = String(item.path ?? `skills/${name}/SKILL.md`).trim();
      const cleanPath = itemPath.endsWith('.md') ? itemPath : `${itemPath}/SKILL.md`;
      const trustRaw = String(item.trust_level ?? item.trustLevel ?? 'community').toLowerCase();
      const trustLevel: 'official' | 'trusted' | 'community' =
        trustRaw === 'official' || repo === 'nousresearch/hermes-agent'
          ? 'official'
          : trustRaw === 'trusted' || repo.startsWith('anthropics/') || repo.startsWith('openai/')
            ? 'trusted'
            : 'community';

      const category =
        String(item.category ?? '').trim() ||
        (cleanPath.split('/')[1] && cleanPath.startsWith('skills/')
          ? cleanPath.split('/')[1]
          : 'community');

      const tags = Array.isArray(item.tags)
        ? item.tags.map((t) => String(t)).slice(0, 6)
        : [];

      const rawUrl =
        repo.includes('/') && !cleanPath.includes('..')
          ? `https://raw.githubusercontent.com/${repo}/main/${cleanPath}`
          : undefined;

      normalized.push({
        id: String(item.identifier ?? `${repo}/${cleanPath}`),
        name,
        description: String(item.description ?? 'Hermes Hub community skill.').slice(0, 260),
        category,
        source: String(item.source ?? 'hermes-hub'),
        identifier: String(item.identifier ?? `${repo}/${cleanPath}`),
        trustLevel,
        repo,
        path: cleanPath,
        tags,
        rawUrl,
      });

      if (normalized.length >= 250) break;
    }

    marketplaceCache = {
      fetchedAt: Date.now(),
      source: 'live-hermes-hub',
      entries: normalized,
    };
    await writeKvCache(env, marketplaceCache);
    return marketplaceCache;
  } catch {
    marketplaceCache = {
      fetchedAt: Date.now(),
      source: 'bundled-fallback',
      entries: FALLBACK_HERMES_MARKETPLACE,
    };
    return marketplaceCache;
  }
}

export async function fetchSkillMarkdownWithSafeRedirect(
  fetchUrl: string
): Promise<{ ok: true; markdown: string } | { ok: false; status: number; error: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const resp = await fetch(fetchUrl, {
      signal: controller.signal,
      redirect: 'manual',
      headers: {
        Accept: 'text/plain, text/markdown, */*',
        'User-Agent': 'chimeraops-warroom/1.0',
      },
    });

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location') ?? '';
      const hopCheck = validateSafeSkillUrl(location);
      if (!hopCheck.ok) {
        return {
          ok: false,
          status: 400,
          error: 'Blocked redirect to unverified external host.',
        };
      }
      const hopResp = await fetch(hopCheck.fetchUrl, {
        signal: controller.signal,
        redirect: 'error',
        headers: { 'User-Agent': 'chimeraops-warroom/1.0' },
      });
      if (!hopResp.ok) {
        return {
          ok: false,
          status: 404,
          error: `Could not fetch SKILL.md (HTTP ${hopResp.status}).`,
        };
      }
      const markdown = (await hopResp.text()).slice(0, 32_000);
      return { ok: true, markdown };
    }

    if (!resp.ok) {
      return {
        ok: false,
        status: 404,
        error: `SKILL.md not found (HTTP ${resp.status}). Verify the GitHub path or branch.`,
      };
    }

    const markdown = (await resp.text()).slice(0, 32_000);
    return { ok: true, markdown };
  } finally {
    clearTimeout(timeout);
  }
}
