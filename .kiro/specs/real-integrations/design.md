# Real Integrations: Design (forward-looking)

## Module layout
Each client is a small function taking `(input, env, fetchImpl = fetch)` and returning a `IntegrationResult`:

```ts
type IntegrationResult<T> =
  | { status: 'live'; provider: string; data: T }
  | { status: 'degraded'; provider: string; reason: string; preview: unknown }
  | { status: 'error'; provider: string; httpStatus?: number; message: string };
```

Files under `src/integrations/`: `github.ts`, `linear.ts`, `slack.ts`, `discord.ts`, `semanticCache.ts`, `e2b.ts`, `neon.ts`, `probes.ts`. They replace the simulations referenced from `AppsHubView.tsx`, `OrchestratorSchematic.tsx`, `WorkspaceView.tsx`, and `warRoomEngine.executeEndpointProbe`.

## Flows
- **GitHub**: `GET /repos/{o}/{r}` for default branch, `POST /git/refs`, `PUT /contents/{path}` (or git trees API for multiple files), `POST /pulls`. Header `Authorization: Bearer`, `X-GitHub-Api-Version`.
- **Linear**: POST `https://api.linear.app/graphql` with `issueCreate` mutation.
- **Slack and Discord**: JSON POST to the webhook. Host allowlist matches the existing check in `/api/apps/dispatch`.
- **Semantic cache**: embed the prompt (Workers AI `@cf/baai/bge-base-en-v1.5`), query Vectorize top 1, accept above a threshold, fetch the stored deliverable from KV. Without Vectorize, key KV by SHA-256 of the normalized prompt.
- **D1**: tables `conversations`, `deliverables`, `integration_events`. Migrations in `migrations/`.
- **E2B**: create sandbox, run code, read result, kill sandbox, over the E2B REST API.
- **Neon**: `POST /projects/{id}/branches`, then `DELETE` after the rehearsal.
- **Probes**: `fetch` with `AbortSignal.timeout`, record status and latency.

## Honest labeling
The UI reads `status` and renders Live, Degraded or Error badges. No code path may set `live` without a successful upstream response. Tests assert this with an injected `fetch` that returns failures.

## Testing
`node:test` with mocked `fetch`. Cases per client: success, missing secret (degraded), upstream 4xx/5xx (error), malformed response.
