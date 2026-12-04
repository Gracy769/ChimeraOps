# ChimeraOps: Autonomous Multi-Agent AI War Room

> **One-Line Pitch:** An autonomous multi-agent AI War Room that stitches a **12-Workflow Smart Router**, **NousResearch Hermes `SKILL.md` Marketplace Sync**, a **MiroFish 14-Persona Swarm Council**, **Caveman + Headroom + GSD Context Optimizers**, and a **Incident Rehearsal Sandbox (KV cache · Neon · E2B, live when keyed)** into one real-time schematic command center.

---

## What is Live, Not configured, or Recorded

ChimeraOps runs as a Hono app on Cloudflare Workers (the same app runs locally through `server.ts`). Every integration reports its real status. Nothing returns fake success: without credentials a feature says `not_configured` or is labeled `RECORDED`.

| Feature | Live when | Without credentials |
| :--- | :--- | :--- |
| **War Room swarm** (`POST /api/warroom/execute-stream`, SSE) | `OPENROUTER_API_KEY` or `GEMINI_API_KEY` is set | **Recorded**: deterministic replay, badge shows `RECORDED REPLAY` |
| **12-workflow router** (`src/warroom/taskRouter.ts`) | Always (heuristics, plus OpenRouter or Gemini when keyed) | Heuristics only |
| **14-persona roster** (`src/warroom/personaCatalog.ts`) | Always | Same |
| **Hermes `SKILL.md` marketplace** | Always (SSRF-safe fetch, KV cache if bound) | Bundled fallback index if upstream is unreachable |
| **Context optimizers** (caveman, headroom, GSD) | Always | Same |
| **GitHub PR** (Apps Hub, artifact only: adds `.chimeraops/patches/<id>.patch`, does not modify source files) | `GITHUB_TOKEN` (plus `GITHUB_ALLOWED_REPOS`) | `not_configured` receipt |
| **Linear issue** (Apps Hub) | `LINEAR_API_KEY` | `not_configured` receipt |
| **Slack / Discord** (Apps Hub) | `SLACK_WEBHOOK_URL` / `DISCORD_WEBHOOK_URL`, or a URL per request (host allowlisted) | `not_configured` receipt |
| **Prompt cache** (exact match on normalized prompt, no embeddings) | `KV` binding | Per-isolate memory fallback |
| **Conversations, incident runs, dispatch receipts** | `DB` (D1) binding | Browser localStorage only |
| **Sandbox code execution** (`POST /api/sandbox/run`) | `E2B_API_KEY` | `not_configured`, UI labeled `RECORDED` |
| **Database branching** (`POST /api/db/branch`) | `NEON_API_KEY` and `NEON_PROJECT_ID` | `not_configured`, UI labeled `RECORDED` |
| **Endpoint probes** (`POST /api/probe`) | Always. Hits the built-in `/api/demo-target/*` endpoints, or `PROBE_BASE_URL` if set (a custom target sends fixed POSTs, so it needs the admin token) | n/a |
| **Guided incident story** (`INC-0304`, `INC-0419`, `INC-0512`: sandbox tests, cache list) | n/a | Local scripted data, labeled `RECORDED` |

**Honest caveats**

- The E2B client (REST create/delete plus the envd Connect RPC) and the Neon branch client were written against the public docs and tested only with mocked `fetch`. They have **not** been run against the live APIs. Expect to adjust response parsing on first real use.
- **Admin token gate.** Routes that spend your credentials (`POST /api/sandbox/run`, `POST /api/db/branch`, `DELETE /api/db/branch/:id`, `POST /api/apps/dispatch`) require the secret `ADMIN_TOKEN`, sent as the `x-admin-token` header (or `Authorization: Bearer`). The UI has an "Admin token" field that keeps it in `sessionStorage` for the tab. When the integration itself is unconfigured the route answers `not_configured` and needs no token. When the integration is configured but `ADMIN_TOKEN` is unset, the route fails closed with `403 admin_not_configured`. A wrong or missing token gives `401 unauthorized`. For a public demo: set `ADMIN_TOKEN`, enter it once before recording, and visitors who do not know it can still use everything else (recorded replay, live probes, Hermes).
- `GITHUB_ALLOWED_REPOS` (comma separated `owner/repo`) is mandatory for GitHub dispatch. With `GITHUB_TOKEN` set and no allowlist, dispatch returns `not_configured`.
- Cloudflare D1 is this app's conversation and receipt store. Neon is used only for the optional branch create/delete integration; the app does not use Neon Postgres for its primary persistence.
- Sandbox, Neon and dispatch routes use their own per-IP bucket (`SENSITIVE_RATE_LIMIT_PER_MIN`, default 5). The KV based limiter is best effort (eventually consistent, one KV write per allowed request, and the free tier allows about 1,000 writes per day). For atomic limits, uncomment the `ratelimits` block in `wrangler.jsonc` (bindings `RATE_LIMITER` and `SENSITIVE_RATE_LIMITER`). The Worker uses them when present and falls back to the KV/memory limiter otherwise. Neither needs a pre-created resource id.
- Neon deletion only works on branches named `chimeraops-*` that are not protected. The app prefixes every branch it creates.
- If the `KV` and `D1` bindings are missing from `wrangler.jsonc`, `npm run cf:deploy` still succeeds but runs with per-isolate rate limits, memory-only cache and no server persistence. Check `GET /api/runtime/status` after every deploy: `d1.configured` and `cache.persistent` should be `true`.
- Probes without `PROBE_BASE_URL` hit demo handlers written in this repo, not a customer system. The UI labels this `demo target`.
- D1 rows are scoped by an `x-chimera-client` id sent by the browser. This is not authentication. Put Cloudflare Access in front of the Worker if the data matters.
- The SSE stream has no heartbeat frames yet.

---

## Quick Start (local)

Prerequisites: **Node.js** 22.12+ (Wrangler requires it, and the test DB uses `node:sqlite`) and **npm**.

```bash
npm install
cp .env.example .env      # all keys are optional
npm run dev               # http://localhost:3000
```

With neither AI key set, the swarm runs in `RECORDED REPLAY` mode. OpenRouter is preferred when configured; direct Gemini is the fallback. For local runs, set the keys in `.env` or copy `.dev.vars.example` to `.dev.vars` for `npm run cf:dev`.

---

## Deploy to Cloudflare

Run everything from the repo root.

The production Worker, KV namespace, D1 database, and Neon project are already provisioned for this repository and configured in `wrangler.jsonc`. The app prefers OpenRouter when `OPENROUTER_API_KEY` exists and falls back to direct Gemini. The Neon project ID is a non-secret variable; the app still needs `NEON_API_KEY` before branch operations become live. Primary app persistence remains on D1.

```bash
# Install and check the Cloudflare account
npm install
npx wrangler whoami
npx wrangler d1 migrations apply chimeraops --remote
```

   **Upgrading an existing deployment:** run the same command again before deploying new code. Later migrations add conversation type, work ID, and work payload columns. Without them, conversation persistence may fail or restored conversations may be incomplete.

Set any integration secrets you have. Each command prompts for the value; secrets can also be added later. `GITHUB_ALLOWED_REPOS`, `NEON_PROJECT_ID`, and other non-secret settings live in `wrangler.jsonc`.

```bash
npx wrangler secret put OPENROUTER_API_KEY     # preferred AI provider
npx wrangler secret put GEMINI_API_KEY          # direct Gemini fallback
npx wrangler secret put GITHUB_TOKEN
npx wrangler secret put ADMIN_TOKEN             # required to use E2B, Neon and dispatch (fails closed without it)
npx wrangler secret put LINEAR_API_KEY
npx wrangler secret put SLACK_WEBHOOK_URL
npx wrangler secret put DISCORD_WEBHOOK_URL
npx wrangler secret put E2B_API_KEY
npx wrangler secret put NEON_API_KEY
```

`wrangler secret put` deploys the updated Worker version. The Worker already exists, so secrets can be added now or after the initial deploy.

Build and deploy:

```bash
npm run cf:deploy
```

Wrangler prints the `https://chimeraops.<account>.workers.dev` URL. Check `GET /api/health`, `GET /api/runtime/status` and `GET /api/integrations/status` to see which integrations are live.

**Git alternative (Workers Builds):** push the repo to GitHub, then in the Cloudflare dashboard go to Workers & Pages, Create, Import a repository. Use build command `npm run build` and deploy command `npx wrangler deploy`. Add the secrets under Settings, Variables and Secrets. KV and D1 ids still have to be committed in `wrangler.jsonc`, and the D1 migration is still applied once with the command in step 5.

### Environment reference

Set non-secret vars in `wrangler.jsonc` `vars`, secrets with `wrangler secret put`, local values in `.env` (Node) or `.dev.vars` (wrangler dev).

| Name | Kind | Required | When absent |
| :--- | :--- | :--- | :--- |
| `OPENROUTER_API_KEY` | secret | No | Falls back to direct Gemini when configured, otherwise `RECORDED REPLAY` |
| `OPENROUTER_MODEL` | var | No | `google/gemini-3.8-flash` |
| `GEMINI_API_KEY` | secret | For fallback AI | `RECORDED REPLAY` mode when OpenRouter is also absent |
| `GEMINI_MODEL` | var | No | `gemini-3.8-flash` |
| `GEMINI_FALLBACK_MODEL` | var | No | `gemini-3.5-flash-lite` |
| `DEMO_MODE` | var | No | Set `true` to force recorded replay even with a key |
| `RATE_LIMIT_PER_MIN` | var | No | `25` per IP (minimum 5) |
| `GITHUB_TOKEN` | secret | No | GitHub dispatch returns `not_configured` |
| `GITHUB_ALLOWED_REPOS` | var/secret | With `GITHUB_TOKEN` | GitHub dispatch returns `not_configured` (fails closed) |
| `ADMIN_TOKEN` | secret | With any of E2B, Neon, GitHub, Linear, Slack, Discord | Those routes return `403 admin_not_configured` |
| `SENSITIVE_RATE_LIMIT_PER_MIN` | var | No | `5` per IP (minimum 1) for sandbox, Neon and dispatch |
| `LINEAR_API_KEY` | secret | No | Linear dispatch returns `not_configured` |
| `SLACK_WEBHOOK_URL` | secret | No | Needs a URL per request, else `not_configured` |
| `DISCORD_WEBHOOK_URL` | secret | No | Needs a URL per request, else `not_configured` |
| `E2B_API_KEY` | secret | No | Sandbox run returns `not_configured` |
| `NEON_API_KEY` | secret | No | Branching returns `not_configured` |
| `NEON_PROJECT_ID` | var | With `NEON_API_KEY` | Branching returns `not_configured` |
| `PROBE_BASE_URL` | var | No | Probes target built-in `/api/demo-target/*` |
| `PORT` | env | No | Local Node server only, default `3000` |
| `KV` | binding | No | Memory fallback |
| `DB` | binding | No | No server persistence |

---

## Scripts & Verification Suite

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Hono API (shared with the Cloudflare Worker) + Vite on port `3000` |
| `npm test` | Runs all unit and property-based invariant test suites (`src/warroom`, `worker`, `worker/integrations`, `worker/services`) via Node's native test runner |
| `npm run lint` | Runs strict TypeScript typechecking (`tsc --noEmit`) |
| `npm run build` | Builds the production client bundle into `dist/` |
| `npm run start:prod` | Serves the production build and `/api/*` routes on port `3000` |
| `npm run cf:dev` | Builds, then runs the Worker locally with `wrangler dev` |
| `npm run cf:deploy` | Builds and deploys to Cloudflare Workers (see Deploy to Cloudflare above) |
| `npm run cf:types` | Generates Worker binding types |

---

## Security & Hardening

1. **SSRF-Safe Hermes `SKILL.md` Importer (`validateSafeSkillUrl`)**: Rejects non-HTTPS protocols, private/loopback IPs, path traversal (`..`), and unapproved hosts. Only permits `raw.githubusercontent.com`, `github.com`, `nousresearch.github.io`, and `hermes-agent.nousresearch.com`, with manual redirect validation.
2. **Untrusted `SKILL.md` Prompt-Injection Sandboxing (`sanitizeUntrustedSkillMarkdown`)**: Strips role-override and system-override directives from imported markdown and wraps external skill text inside `<untrusted_skill_reference data_only="true">...</untrusted_skill_reference>` tags.
3. **Per-IP Sliding-Window Rate Limiting & Input Bounds**: Protects `/api/warroom/*`, `/api/hermes/install`, and `/api/apps/dispatch` with configurable per-IP rate limiting (`RATE_LIMIT_PER_MIN`, default `25` req/min) and an `8,000`-character prompt limit.

---

### Headers, CORS and known limitations

- Every Worker response gets `nosniff`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, a strict `Referrer-Policy`, HSTS and a CSP (self plus Google Fonts). Static assets get the same headers from `public/_headers`.
- No CORS headers are sent. State-changing `/api/*` requests with a foreign `Origin` get 403. Add trusted origins with the `ALLOWED_ORIGINS` var (comma separated).
- The frontend is split into lazy chunks (`WorkspaceView`, react vendor), so the build no longer warns about a 500 kB chunk.
- Known limitation: the admin token is a shared secret kept in `sessionStorage`. Signed, expiring sessions (per-user login) are not implemented.
- Known limitation: without the optional rate limit bindings the limiter is best effort.

## License

Released under the [MIT License](./LICENSE).
