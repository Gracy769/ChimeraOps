/**
 * Runtime-agnostic environment contract shared by the Cloudflare Worker and the local Node server.
 * Minimal structural types are used for bindings so the same code type-checks under the DOM lib
 * used by the Vite client and under the Workers runtime.
 */
export interface KVLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

/** Minimal structural subset of a Cloudflare D1 database. */
export interface D1StatementLike {
  bind(...values: unknown[]): D1StatementLike;
  run(): Promise<unknown>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
}
export interface D1Like {
  prepare(sql: string): D1StatementLike;
  batch?(statements: D1StatementLike[]): Promise<unknown>;
}

export interface AssetsLike {
  fetch(request: Request): Promise<Response>;
}

/** Cloudflare Workers Rate Limiting binding. Atomic per location, limit and period set in wrangler config. */
export interface RateLimiterLike {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GEMINI_FALLBACK_MODEL?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
  DEMO_MODE?: string;
  RATE_LIMIT_PER_MIN?: string;
  /** Shared secret required (header x-admin-token or Bearer) by routes that spend credentials. */
  ADMIN_TOKEN?: string;
  /** Per-IP limit per minute for sandbox, Neon and dispatch routes. Default 5. */
  SENSITIVE_RATE_LIMIT_PER_MIN?: string;
  GITHUB_TOKEN?: string;
  /** Comma separated "owner/repo" allowlist for PR creation. Required: empty means GitHub is refused. */
  GITHUB_ALLOWED_REPOS?: string;
  LINEAR_API_KEY?: string;
  SLACK_WEBHOOK_URL?: string;
  DISCORD_WEBHOOK_URL?: string;
  /** Optional Workers Rate Limiting bindings. When present they replace the KV/memory limiter. */
  RATE_LIMITER?: RateLimiterLike;
  SENSITIVE_RATE_LIMITER?: RateLimiterLike;
  /** Extra origins (comma separated) allowed to call state-changing /api routes cross-origin. Default: none. */
  ALLOWED_ORIGINS?: string;
  /** KV namespace used for the rate limiter and the Hermes marketplace cache. Optional. */
  KV?: KVLike;
  E2B_API_KEY?: string;
  NEON_API_KEY?: string;
  NEON_PROJECT_ID?: string;
  /** Base URL probed by POST /api/probe. Defaults to the built in /api/demo-target/* endpoints. */
  PROBE_BASE_URL?: string;
  /** D1 database binding for conversations, incident runs and dispatch receipts. Optional. */
  DB?: D1Like;
  /** Static asset binding that serves the Vite build output (dist). Optional locally. */
  ASSETS?: AssetsLike;
}

export type AppEnv = { Bindings: Env };

export const MAX_PROMPT_CHARS = 8_000;
export const RATE_LIMIT_WINDOW_MS = 60_000;

export function getRateLimitMax(env: Env): number {
  return Math.max(5, Number(env.RATE_LIMIT_PER_MIN) || 25);
}

export function getSensitiveRateLimitMax(env: Env): number {
  return Math.max(1, Number(env.SENSITIVE_RATE_LIMIT_PER_MIN) || 5);
}

export function getPrimaryModel(env: Env): string {
  return env.GEMINI_MODEL || 'gemini-3.8-flash';
}

export function getFallbackModel(env: Env): string {
  return env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
}
