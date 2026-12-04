# Cloudflare Deploy: Requirements

1. WHEN `wrangler deploy` runs, THE SYSTEM SHALL publish a Worker that serves the Vite build from static assets and the API under `/api/*`.
2. WHEN a request path is not an asset or `/api/*`, THE SYSTEM SHALL serve `index.html` (SPA fallback).
3. THE SYSTEM SHALL implement the existing API routes (now `worker/routes/*`) (`/api/health`, `/api/hermes/marketplace`, `/api/hermes/install`, `/api/warroom/{execute-stream,analyze,diagnose,chat}`, `/api/apps/dispatch`) with identical request and response shapes.
4. WHEN `/api/warroom/execute-stream` runs, THE SYSTEM SHALL stream SSE using a `ReadableStream` response, with `: keep-alive` comment heartbeats every 15 s so intermediaries keep the connection open.
5. WHEN a client disconnects, THE SYSTEM SHALL stop work via the request `AbortSignal`.
6. THE SYSTEM SHALL read configuration from Worker bindings (`env`), not `process.env`, and secrets SHALL only be set with `wrangler secret put`.
7. THE SYSTEM SHALL enforce the 8000 character prompt bound and a rate limit that works across isolates (optional Workers Rate Limiting binding, else KV sliding window, else per-isolate memory).
8. WHEN `GEMINI_API_KEY` is missing, THE SYSTEM SHALL serve labeled demo output as it does today.
9. THE SYSTEM SHALL pass `wrangler deploy --dry-run` in CI-like conditions and `npm run lint`, `npm test`, `npm run build`.
10. THE SYSTEM SHALL keep local development working through `npm run dev` or `wrangler dev`.

## Secrets and bindings
Secrets: `GEMINI_API_KEY`, `ADMIN_TOKEN`, `GITHUB_ALLOWED_REPOS`, `GITHUB_TOKEN`, `LINEAR_API_KEY`, `SLACK_WEBHOOK_URL`, `DISCORD_WEBHOOK_URL`, `E2B_API_KEY`, `NEON_API_KEY`, `NEON_PROJECT_ID`.
Vars: `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `RATE_LIMIT_PER_MIN`, `DEMO_MODE`.
Bindings: `ASSETS`, `KV` (rate limiter, Hermes cache, prompt cache; optional), `DB` (D1, optional), optional `RATE_LIMITER` and `SENSITIVE_RATE_LIMITER` (Workers Rate Limiting, fall back to KV or memory).
Optional var: `ALLOWED_ORIGINS` (extra origins allowed for cross-origin API writes), `SENSITIVE_RATE_LIMIT_PER_MIN`, `PROBE_BASE_URL`.
Runtime: Node >= 22.12.
