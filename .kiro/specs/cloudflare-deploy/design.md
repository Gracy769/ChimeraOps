# Cloudflare Deploy: Design

## Runtime choice
Hono on Workers with the `assets` binding for `dist/`. Hono works with the Web `Request`/`Response` model. `server.ts` hosts the same Hono app locally through `@hono/node-server` with Vite middleware (dev) or `dist/` (prod).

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
`worker/routes/warroom.ts` streams with Hono `streamSSE`. Writes are serialized so events keep order, `stream.onAbort` stops work, and a `: keep-alive` comment frame is written every 15 s.

## State choices
- KV: semantic cache values, Hermes marketplace cache (replaces `marketplaceCache`).
- D1: conversations, deliverables, integration events.
- Rate limiting: optional Workers Rate Limiting bindings (atomic). Without them, a KV counter keyed by IP, documented as approximate, then per-isolate memory.
- Hardening: `secureHeaders` in `worker/app.ts` and `public/_headers`. No CORS: foreign-Origin writes to `/api/*` get 403 unless listed in `ALLOWED_ORIGINS`.

## Config
`wrangler.jsonc`: `main = "worker/index.ts"`, `compatibility_date`, `assets` with `directory` `./dist`, `not_found_handling` `single-page-application`, `run_worker_first` `["/api/*"]`, `vars` for non-secret settings. KV, D1 and `ratelimits` bindings are commented until the user creates them.

## Code sharing
`src/warroom/*` is imported unchanged. The execute-stream orchestration lives in `worker/lib/execute.ts` and is runtime neutral. Both local and Workers hosting call it through `worker/app.ts`.
