# Cloudflare Deploy: Tasks

## FEAT-003
- [ ] Add `hono`, `wrangler`, `@cloudflare/workers-types`
- [ ] `wrangler.toml` with assets, KV, D1 bindings and vars
- [ ] `worker/index.ts` Hono app with all existing routes
- [ ] Extract execute-stream orchestration into a runtime-neutral module
- [ ] SSE with heartbeat and abort handling
- [ ] Prompt bound and cross-isolate rate limit
- [ ] Hermes marketplace cache in KV with SSRF-safe fetch kept
- [ ] `npx wrangler deploy --dry-run` passes
- [ ] Worker route tests with `app.request()`

## Deploy steps (for the user)
- [ ] `wrangler kv namespace create CACHE`, `wrangler d1 create chimeraops`, paste ids into `wrangler.toml`
- [ ] `wrangler secret put` for each secret listed in requirements
- [ ] `npm run build && npx wrangler deploy`
