# Cloudflare Deploy: Requirements (forward-looking)

1. WHEN `wrangler deploy` runs, THE SYSTEM SHALL publish a Worker that serves the Vite build from static assets and the API under `/api/*`.
2. WHEN a request path is not an asset or `/api/*`, THE SYSTEM SHALL serve `index.html` (SPA fallback).
3. THE SYSTEM SHALL implement the existing routes of `server.ts` (`/api/health`, `/api/hermes/marketplace`, `/api/hermes/install`, `/api/warroom/{execute-stream,analyze,diagnose,chat}`, `/api/apps/dispatch`) with identical request and response shapes.
4. WHEN `/api/warroom/execute-stream` runs, THE SYSTEM SHALL stream SSE using a `ReadableStream` response, with comment heartbeats so intermediaries keep the connection open.
5. WHEN a client disconnects, THE SYSTEM SHALL stop work via the request `AbortSignal`.
6. THE SYSTEM SHALL read configuration from Worker bindings (`env`), not `process.env`, and secrets SHALL only be set with `wrangler secret put`.
7. THE SYSTEM SHALL enforce the 8000 character prompt bound and a rate limit that works across isolates (KV or Durable Object, not an in-memory Map).
8. WHEN `GEMINI_API_KEY` is missing, THE SYSTEM SHALL serve labeled demo output as it does today.
9. THE SYSTEM SHALL pass `wrangler deploy --dry-run` in CI-like conditions and `npm run lint`, `npm test`, `npm run build`.
10. THE SYSTEM SHALL keep local development working through `npm run dev` or `wrangler dev`.

## Secrets and bindings
Secrets: `GEMINI_API_KEY`, `ADMIN_TOKEN`, `GITHUB_ALLOWED_REPOS`, `GITHUB_TOKEN`, `LINEAR_API_KEY`, `LINEAR_TEAM_ID`, `SLACK_WEBHOOK_URL`, `DISCORD_WEBHOOK_URL`, `E2B_API_KEY`, `NEON_API_KEY`, `NEON_PROJECT_ID`.
Vars: `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `RATE_LIMIT_PER_MIN`, `DEMO_MODE`.
Bindings: `ASSETS`, `CACHE` (KV), `DB` (D1), optional `VECTORS` (Vectorize), optional `AI`, `RATE_LIMITER` (Durable Object, optional).
