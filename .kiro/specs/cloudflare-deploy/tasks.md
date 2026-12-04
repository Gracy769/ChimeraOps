# Cloudflare Deploy: Tasks

## FEAT-003
- [x] Add `hono`, `@hono/node-server`, `wrangler` (no workers-types: bindings use minimal structural types in `worker/env.ts`)
- [x] `wrangler.jsonc` with assets, vars, and documented KV and D1 bindings (commented until ids exist)
- [x] `worker/index.ts` Hono app with all existing routes (`worker/app.ts`, `worker/routes/*`)
- [x] Extract execute-stream orchestration into a runtime-neutral module (`worker/lib/execute.ts`)
- [x] SSE with heartbeat and abort handling (`stream.onAbort`, plus a `: keep-alive` comment frame every 15 s in `worker/routes/warroom.ts`, tested in `worker/review-fixes.test.ts`)
- [x] Prompt bound and cross-isolate rate limit (KV sliding window, best effort, memory fallback)
- [x] Hermes marketplace cache in KV with SSRF-safe fetch kept
- [x] `npx wrangler deploy --dry-run` passes
- [x] Worker route tests with `app.request()` (`worker/app.test.ts`)

## Deploy steps (for the user, exact commands in README "Deploy to Cloudflare")
- [ ] `wrangler kv namespace create KV`, `wrangler d1 create chimeraops`, uncomment the bindings in `wrangler.jsonc` and paste the ids
- [ ] `wrangler secret put` for each secret listed in requirements
- [ ] `npm run build && npx wrangler deploy`
- [x] Optional Workers Rate Limiting bindings (`RATE_LIMITER`, `SENSITIVE_RATE_LIMITER`, commented in `wrangler.jsonc`) with KV/memory fallback, `secureHeaders` plus `public/_headers`, same-origin API policy (`ALLOWED_ORIGINS`), lazy chunks
- [x] Node >= 22.12 declared in `package.json` `engines` and `.nvmrc`
- [ ] Check `GET /api/runtime/status` on a deployed Worker (needs the deploy steps above)
