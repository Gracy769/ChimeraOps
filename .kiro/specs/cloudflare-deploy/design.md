# Cloudflare Deploy: Design (forward-looking)

## Runtime choice
Hono on Workers with the `assets` binding for `dist/`. Hono keeps handlers close to the Express ones in `server.ts`, and works with the Web `Request`/`Response` model. `express`, `dotenv` and `vite` middleware stay for local dev only.

```mermaid
flowchart LR
  B[Browser] --> W[Worker: worker/index.ts]
  W -->|/api/*| H[Hono routes]
  W -->|other| A[ASSETS binding: dist]
  H --> G[Gemini via fetch]
  H --> KV[(KV cache)]
  H --> D1[(D1)]
  H --> X[GitHub, Linear, Slack, Discord, E2B, Neon]
```

## SSE on Workers
Return `new Response(readable, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } })`. Write frames with the same format as `sendEvent` in `server.ts`. Send `: ping` every 15 s. Use `c.executionCtx.waitUntil` for trailing persistence.

## State choices
- KV: semantic cache values, Hermes marketplace cache (replaces `marketplaceCache`).
- D1: conversations, deliverables, integration events.
- Durable Object: only if strict rate limiting is needed. Default is a KV counter keyed by IP and minute, documented as approximate.

## Config
`wrangler.toml`: `main = "worker/index.ts"`, `compatibility_date`, `[assets] directory = "dist"` with `not_found_handling = "single-page-application"`, `run_worker_first = ["/api/*"]`, KV and D1 bindings, `[vars]` for non-secret settings.

## Code sharing
`src/warroom/*` is imported unchanged. The orchestration in `server.ts` (about 600 lines inside `execute-stream`) is extracted into a runtime-neutral function that takes `sendEvent`, an LLM client and `isAborted`, then called from both Express and Hono.
