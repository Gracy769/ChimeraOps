# Cloudflare Deploy: Tasks

## FEAT-003
- [x] Add `hono`, `@hono/node-server`, `wrangler` (no workers-types: bindings use minimal structural types in `worker/env.ts`)
- [x] `wrangler.jsonc` with assets, vars, and documented KV and D1 bindings (commented until ids exist)
- [x] `worker/index.ts` Hono app with all existing routes (`worker/app.ts`, `worker/routes/*`)
- [x] Extract execute-stream orchestration into a runtime-neutral module (`worker/lib/execute.ts`)
- [ ] SSE with heartbeat and abort handling (abort handling done via `stream.onAbort`; heartbeat not added)
- [x] Prompt bound and cross-isolate rate limit (KV sliding window, best effort, memory fallback)
- [x] Hermes marketplace cache in KV with SSRF-safe fetch kept
- [x] `npx wrangler deploy --dry-run` passes
- [x] Worker route tests with `app.request()` (`worker/app.test.ts`)

## Deploy steps (for the user, exact commands in README "Deploy to Cloudflare")
- [ ] `wrangler kv namespace create KV`, `wrangler d1 create chimeraops`, uncomment the bindings in `wrangler.jsonc` and paste the ids
- [ ] `wrangler secret put` for each secret listed in requirements
- [ ] `npm run build && npx wrangler deploy`
- [x] Workers Rate Limiting binding with KV/memory fallback, security headers, same-origin API policy, lazy chunks
