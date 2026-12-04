---
inclusion: always
---
# Structure

```
server.ts                 Thin local entry: shared Hono app + Vite middleware (dev) or dist/ (prod)
worker/                   Cloudflare Worker and shared API (Hono)
  index.ts, app.ts, env.ts  Worker entry, app factory, Env type
  routes/                 health, hermes, warroom, apps, runtime, demoTarget
  lib/                    gemini, execute (SSE pipeline), demo, hermes cache, rateLimit, http
  integrations/           github, linear, webhooks, e2b, neon, types (Live / not_configured / failed receipts)
  services/               semanticCache (KV prompt cache), db (D1 store), fakeD1 (test helper)
  *.test.ts               app.request() and service tests
migrations/               D1 schema: 0001_init, 0002_conversation_kind, 0003_conversation_work
wrangler.jsonc            Worker config (assets, vars, KV, D1 and rate limit placeholders)
public/_headers           Security headers for static assets
public/src/assets/images  Ghost avatar images served at /src/assets/images
index.html, vite.config.ts, tsconfig.json
src/
  main.tsx, App.tsx       React entry and app shell, SSE client state
  index.css
  runtime/                adminToken (sessionStorage gate), runtimeStatus, with tests
  components/             Views: AppsHubView, HermesHubView, HomePromptView, IconRail,
                          LiveRuntimePanel, AdminTokenField, RuntimeBadge, MemoryView, OrchestratorSchematic, RailSectionViews,
                          RealWorkOutputView, ThinkingComposer, WorkspaceView, ArchitectureView
  warroom/                Pure logic and tests (no I/O)
    types.ts              All shared types, including RouteDecision, SwarmExecutionPlan, RealWorkExecution
    taskRouter.ts         12-workflow classifier, prompts, Hermes URL/markdown validation
    personaCatalog.ts     PERSONA_ROSTER, swarm planning, skill brokering
    contextOptimizer.ts   Caveman, headroom, GSD, compaction, telemetry
    warRoomEngine.ts      Incident rehearsal state machine, endpoint probes, postmortem
    incidents.ts          Scripted incidents, providers, production endpoints, getKiroweenGhostAvatar
    hermesCatalog.ts      Official and fallback Hermes skills
    conversationStore.ts  localStorage persistence helpers
    markdownFormatter.ts, fileTreeParser.ts, blueprintData.ts
    *.test.ts             node:test suites
.kiro/                    Steering, specs, hooks (tracked in git)
```

## API routes (worker/routes)
`GET /api/health`, `GET /api/hermes/marketplace`, `POST /api/hermes/install`, `POST /api/warroom/execute-stream` (SSE), `POST /api/warroom/analyze`, `POST /api/warroom/diagnose`, `POST /api/warroom/chat`, `POST /api/apps/dispatch`, `GET /api/integrations/status`, `GET /api/runtime/status`, `GET /api/cache/stats`, `POST /api/sandbox/run`, `POST /api/db/branch`, `DELETE /api/db/branch/:id`, `POST /api/probe`, `/api/demo-target/*`, `/api/conversations`, `/api/incidents/runs`, `/api/dispatch/receipts`.

## Where new code goes
- API routes: `worker/routes/*.ts`. `server.ts` only hosts them locally.
- Integration clients (fetch-based, runtime agnostic): `worker/integrations/` for delivery, `worker/services/` for runtime services, each with a `*.test.ts` using injected `fetch`. Add new folders to the `npm test` glob.
- Worker config: `wrangler.jsonc` at the repo root, D1 schema in `migrations/`.
- Do not put I/O in `src/warroom/`.
