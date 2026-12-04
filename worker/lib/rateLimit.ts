import type { Context, MiddlewareHandler } from 'hono';
import {
  getRateLimitMax,
  getSensitiveRateLimitMax,
  RATE_LIMIT_WINDOW_MS,
  type AppEnv,
  type Env,
  type KVLike,
} from '../env.ts';

// In-memory fallback (local dev, or when no KV binding exists). Per isolate only.
const memoryBuckets = new Map<string, number[]>();

export function resetRateLimitMemory(): void {
  memoryBuckets.clear();
}

export function getClientIp(c: Context<AppEnv>): string {
  const cf = c.req.header('cf-connecting-ip');
  if (cf) return cf.trim();
  const forwarded = c.req.header('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return 'local';
}

async function loadTimestamps(
  kv: KVLike | undefined,
  key: string,
  windowStart: number
): Promise<number[]> {
  let stored: number[] | undefined;
  if (kv) {
    try {
      const raw = await kv.get(key);
      stored = raw ? (JSON.parse(raw) as number[]) : [];
    } catch {
      stored = undefined; // KV unavailable, use memory
    }
  }
  const base = stored ?? memoryBuckets.get(key) ?? [];
  return base.filter((ts) => typeof ts === 'number' && ts > windowStart);
}

/**
 * Limiter keyed by client IP. Uses the Workers Rate Limiting binding when configured (atomic).
 * Otherwise a sliding window that uses KV when bound (best effort, KV is eventually
 * consistent across locations) and falls back to an in-memory map otherwise.
 * Returns true when the request is allowed.
 */
export async function checkRateLimit(
  env: Env,
  clientIp: string,
  now = Date.now(),
  scope: 'default' | 'sensitive' = 'default'
): Promise<{ allowed: boolean; limit: number }> {
  const limit = scope === 'sensitive' ? getSensitiveRateLimitMax(env) : getRateLimitMax(env);
  const binding = scope === 'sensitive' ? env.SENSITIVE_RATE_LIMITER : env.RATE_LIMITER;
  if (binding) {
    try {
      const { success } = await binding.limit({ key: clientIp });
      return { allowed: success, limit };
    } catch {
      // Binding failed: fall through to the KV/memory limiter instead of failing open or closed.
    }
  }
  const key = scope === 'sensitive' ? `rls:${clientIp}` : `rl:${clientIp}`;
  const recent = await loadTimestamps(env.KV, key, now - RATE_LIMIT_WINDOW_MS);

  if (recent.length >= limit) {
    return { allowed: false, limit };
  }

  recent.push(now);
  memoryBuckets.set(key, recent);
  if (env.KV) {
    try {
      // KV requires expirationTtl >= 60 seconds.
      await env.KV.put(key, JSON.stringify(recent), {
        expirationTtl: Math.max(60, Math.ceil(RATE_LIMIT_WINDOW_MS / 1000)),
      });
    } catch {
      // memory bucket already updated
    }
  }
  return { allowed: true, limit };
}

function limiter(scope: 'default' | 'sensitive'): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const result = await checkRateLimit(c.env ?? {}, getClientIp(c), Date.now(), scope);
    if (!result.allowed) {
      return c.json(
        {
          error: `Rate limit exceeded (${result.limit} requests/min). Wait a few seconds and retry.`,
        },
        429
      );
    }
    await next();
  };
}

export const rateLimitMiddleware: MiddlewareHandler<AppEnv> = limiter('default');
/** Much lower separate bucket for routes that spend paid or destructive credentials. */
export const sensitiveRateLimitMiddleware: MiddlewareHandler<AppEnv> = limiter('sensitive');
