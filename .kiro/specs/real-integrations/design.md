# Real Integrations: Design

## Module layout
Each client is a small function taking `(input, env, fetchImpl = fetch)` and returning a `IntegrationResult`:

```ts
type IntegrationResult<T> =
  | { status: 'live'; provider: string; data: T }
  | { status: 'degraded'; provider: string; reason: string; preview: unknown }
  | { status: 'error'; provider: string; httpStatus?: number; message: string };
```

Files: `worker/integrations/` (`github.ts`, `linear.ts`, `webhooks.ts`, `e2b.ts`, `neon.ts`, `types.ts`) and `worker/services/` (`semanticCache.ts`, `db.ts`). Probes are in `worker/routes/runtime.ts`. The UI reads them from `AppsHubView.tsx`, `LiveRuntimePanel.tsx`, `OrchestratorSchematic.tsx` and `WorkspaceView.tsx`. Receipt statuses in code are Live, `not_configured` and failed (see `types.ts`).

## Flows
- **GitHub**: `GET /repos/{o}/{r}` for default branch, `POST /git/refs`, `PUT /contents/{path}` for the `.patch` artifact, `POST /pulls`. Header `Authorization: Bearer`, `X-GitHub-Api-Version`.
- **Linear**: POST `https://api.linear.app/graphql` with `issueCreate` mutation.
- **Slack and Discord**: JSON POST to the webhook. Host allowlist matches the existing check in `/api/apps/dispatch`.
- **Prompt cache**: KV keyed by SHA-256 of the normalized prompt, depth, skills, memory, history and optimizer settings. Exact match only, no embeddings or Vectorize.
- **D1**: conversations, incident runs and dispatch receipts. Migrations `0001_init`, `0002_conversation_kind`, `0003_conversation_work` in `migrations/`.
- **E2B**: create sandbox, run code, read result, kill sandbox, over the E2B REST API.
- **Neon**: `POST /projects/{id}/branches`, then `DELETE` after the rehearsal.
- **Probes**: `fetch` with `AbortSignal.timeout`, record status and latency.
- **Admin gate**: E2B, Neon, dispatch and custom-target probes need `x-admin-token`. The UI keeps it in sessionStorage (`src/runtime/adminToken.ts`, `AdminTokenField.tsx`).

## Honest labeling
The UI reads `status` and renders Live, Degraded or Error badges. No code path may set `live` without a successful upstream response. Tests assert this with an injected `fetch` that returns failures.

## Testing
`node:test` with mocked `fetch`. Cases per client: success, missing secret (degraded), upstream 4xx/5xx (error), malformed response.
