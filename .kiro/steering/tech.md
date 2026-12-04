---
inclusion: always
---
# Tech

## Stack
- TypeScript (ESM, `"type": "module"`), React 19, Vite 8, Tailwind 4, `motion`, `lucide-react`.
- Server: Hono app in `worker/` (runs on Cloudflare Workers). `server.ts` hosts it locally through `@hono/node-server`, with Vite middleware in dev and `dist/` static serving with `start:prod`.
- LLM: `@google/genai`. Models from `GEMINI_MODEL` (default `gemini-2.5-flash`) with `GEMINI_FALLBACK_MODEL` (default `gemini-2.5-flash-lite`), via `generateWithFallback`.
- Runtime: Cloudflare Workers with static assets and Hono routing (see `.kiro/specs/cloudflare-deploy`). `npm run cf:dev`, `cf:deploy`, `cf:types`.

## Scripts (package.json)
- `npm run dev`: `tsx server.ts`, serves API and Vite on port 3000.
- `npm run build`: `vite build` to `dist/`.
- `npm run lint`: `tsc --noEmit`.
- `npm test`: `tsx --test` over `src/warroom/*.test.ts src/runtime/*.test.ts worker/*.test.ts worker/integrations/*.test.ts worker/services/*.test.ts`.
- `npm run cf:dev`, `cf:deploy`, `cf:types`: wrangler dev, build and deploy, binding types. Dry run: `npx wrangler deploy --dry-run --outdir <dir>` (needs a writable `XDG_CONFIG_HOME`).

## Runtime
- Node.js >= 22.12 (Wrangler requirement; tests use `node:sqlite`). Declared in `package.json` `engines` and `.nvmrc`.

## Environment variables
`GEMINI_API_KEY`, `DEMO_MODE`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `PORT`, `RATE_LIMIT_PER_MIN`, `GITHUB_TOKEN`, `GITHUB_ALLOWED_REPOS` (mandatory for GitHub dispatch), `ADMIN_TOKEN`, `SENSITIVE_RATE_LIMIT_PER_MIN`, `LINEAR_API_KEY`, `SLACK_WEBHOOK_URL`, `DISCORD_WEBHOOK_URL`, `E2B_API_KEY`, `NEON_API_KEY`, `NEON_PROJECT_ID`, `PROBE_BASE_URL`. Bindings: `KV`, `DB` (D1), `ASSETS`, optional `RATE_LIMITER` and `SENSITIVE_RATE_LIMITER` (Workers Rate Limiting, fall back to KV/memory). Var `ALLOWED_ORIGINS` for cross-origin API callers. `.env*` and `.dev.vars*` are git-ignored except the `.example` files. On Workers, secrets go through `wrangler secret put`, never in code or `wrangler.jsonc`.

## Testing
- `node:test` run by `tsx`, files next to the code in `src/warroom/`, `src/runtime/`, `worker/`, `worker/integrations/` and `worker/services/`. D1 is faked with `node:sqlite` running the real migration.
- Property-style invariants live in `src/warroom/invariants.pbt.test.ts`.
- Network integrations are tested with an injected `fetch`. No test may need real credentials.
- Pure logic stays in `src/warroom/` so it runs unchanged in Node, the browser and Workers.

## Constraints
- Prompt length limit `MAX_PROMPT_CHARS = 8000`; per-IP limit `RATE_LIMIT_PER_MIN` (default 25) per 60 s window.
- SSRF-safe fetching for Hermes skills (`fetchSkillMarkdownWithSafeRedirect`). Keep it when porting.
- Writing: no em dashes in prose, docs or UI copy.

Auth: sandbox, Neon and dispatch routes require `ADMIN_TOKEN` (`x-admin-token` header) once their integration is configured, and fail closed (403) when it is unset. They also use a separate low rate limit bucket. Neon delete is limited to `chimeraops-*` branches.

Behavior notes: `POST /api/probe` with `PROBE_BASE_URL` set requires the admin token and rejects empty or unknown `endpointIds` with 400. GitHub dispatch is artifact only (commits `.chimeraops/patches/<id>.patch`, never edits source). Live `/analyze` and `/diagnose` failures return 502 instead of a canned payload; recorded replays carry `mode: "recorded_replay"`. The prompt cache is KV exact match (no embeddings). The prompt cache key covers prompt, depth, skills, memory, conversation history, optimizer settings, and chat context fields. The global error handler returns a generic 500. Migration `0002` adds `conversations.kind`, `0003` adds `work_json` (the persisted work). SSE streams send `: keep-alive` comment frames.

Hardening: `secureHeaders` middleware in `worker/app.ts` plus `public/_headers` for assets; no CORS, foreign-Origin writes to `/api/*` get 403. Signed sessions and per-user auth are a documented known limitation (one shared `ADMIN_TOKEN`). The UI stores the admin token in sessionStorage only. `WorkspaceView` is lazy loaded and react is a separate chunk in `vite.config.ts`.
