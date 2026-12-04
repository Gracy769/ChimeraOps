import type { KVLike } from '../env.ts';

/**
 * Prompt cache for the live Gemini path.
 *
 * Honest scope: this is an exact match cache over a NORMALIZED prompt (lowercased, punctuation and
 * whitespace collapsed) plus the settings that change the answer. It is not an embedding based
 * semantic cache. Vectorize and Workers AI embeddings are intentionally not used.
 * Storage is Cloudflare KV when bound, otherwise per-isolate memory.
 */
export const CACHE_TTL_SECONDS = 3600;
const MAX_ENTRY_BYTES = 500_000;
const KEY_PREFIX = 'sc:v1:';
const STATS_KEY = 'sc:stats';

export type CacheKind = 'kv-normalized-prompt' | 'memory-normalized-prompt';

export interface CachedEvent {
  event: string;
  payload: unknown;
}

export interface CacheEntry {
  storedAt: string;
  prompt: string;
  events: CachedEvent[];
}

export interface CacheStats {
  hits: number;
  misses: number;
  stores: number;
}

const memory = new Map<string, { value: string; expiresAt: number }>();
let memoryStats: CacheStats = { hits: 0, misses: 0, stores: 0 };

export function resetSemanticCacheMemory(): void {
  memory.clear();
  memoryStats = { hits: 0, misses: 0, stores: 0 };
}

export function normalizePrompt(prompt: string): string {
  return prompt
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function buildCacheKey(input: {
  prompt: string;
  depthMode?: string;
  skills?: string[];
  memoryFacts?: string[];
  /** Every other input that changes the output (history, optimizer settings, context fields). */
  extra?: unknown;
}): Promise<string> {
  const material = JSON.stringify([
    normalizePrompt(input.prompt),
    input.depthMode ?? 'auto',
    [...(input.skills ?? [])].sort(),
    [...(input.memoryFacts ?? [])].map(normalizePrompt),
    input.extra ?? null,
  ]);
  return KEY_PREFIX + (await sha256Hex(material));
}

export class SemanticCache {
  readonly kind: CacheKind;

  constructor(
    private readonly kv: KVLike | undefined,
    private readonly now: () => number = Date.now
  ) {
    this.kind = kv ? 'kv-normalized-prompt' : 'memory-normalized-prompt';
  }

  private async read(key: string): Promise<string | null> {
    if (this.kv) return this.kv.get(key);
    const hit = memory.get(key);
    if (!hit) return null;
    if (hit.expiresAt < this.now()) {
      memory.delete(key);
      return null;
    }
    return hit.value;
  }

  private async write(key: string, value: string, ttl: number): Promise<void> {
    if (this.kv) {
      await this.kv.put(key, value, { expirationTtl: ttl });
      return;
    }
    memory.set(key, { value, expiresAt: this.now() + ttl * 1000 });
  }

  /** Best effort counters. KV has no atomic increment, so concurrent updates may be lost. */
  private async bump(field: keyof CacheStats): Promise<void> {
    try {
      const stats = await this.stats();
      stats[field] += 1;
      if (this.kv) await this.kv.put(STATS_KEY, JSON.stringify(stats));
      else memoryStats = stats;
    } catch {
      // Stats must never break a request.
    }
  }

  async stats(): Promise<CacheStats> {
    if (!this.kv) return { ...memoryStats };
    try {
      const raw = await this.kv.get(STATS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CacheStats>;
        return {
          hits: Number(parsed.hits) || 0,
          misses: Number(parsed.misses) || 0,
          stores: Number(parsed.stores) || 0,
        };
      }
    } catch {
      // fall through to zeros
    }
    return { hits: 0, misses: 0, stores: 0 };
  }

  async lookup(key: string): Promise<CacheEntry | null> {
    try {
      const raw = await this.read(key);
      if (raw) {
        const entry = JSON.parse(raw) as CacheEntry;
        if (Array.isArray(entry.events)) {
          await this.bump('hits');
          return entry;
        }
      }
    } catch {
      // Corrupt entry or KV error: treat as a miss.
    }
    await this.bump('misses');
    return null;
  }

  /** Returns false when the entry is too large or the write failed. */
  async store(key: string, prompt: string, events: CachedEvent[]): Promise<boolean> {
    const value = JSON.stringify({
      storedAt: new Date(this.now()).toISOString(),
      prompt: prompt.slice(0, 200),
      events,
    } satisfies CacheEntry);
    if (value.length > MAX_ENTRY_BYTES) return false;
    try {
      await this.write(key, value, CACHE_TTL_SECONDS);
      await this.bump('stores');
      return true;
    } catch {
      return false;
    }
  }
}
