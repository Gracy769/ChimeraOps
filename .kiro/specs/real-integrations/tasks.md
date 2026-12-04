# Real Integrations: Tasks

Mapped to the task plan features. Check items off as they land.

## FEAT-003 Worker foundation
- [x] Integration receipt type and shared helpers (`worker/integrations/types.ts`)

## FEAT-004 Delivery integrations
- [x] GitHub PR creation via REST (`worker/integrations/github.ts`) with tests
- [x] Linear issue creation via GraphQL with tests
- [x] Slack and Discord delivery with env or request webhook, with tests
- [x] Rewrite `POST /api/apps/dispatch` to return `IntegrationResult`
- [x] `GET /api/integrations/status`
- [x] Update `AppsHubView.tsx` to show Live, Degraded, Error from real responses

## FEAT-005 Runtime integrations
- [x] Prompt cache (KV exact match on normalized prompt; no Vectorize or embeddings) with tests
- [x] D1 schema, migrations and persistence endpoints
- [x] E2B sandbox execution client with tests
- [x] Neon branch create and delete client with tests
- [x] Real endpoint probes replacing `executeEndpointProbe` scripted output
- [x] Replace browser-only digital twins in `OrchestratorSchematic.tsx` and `WorkspaceView.tsx` with server results

## FEAT-006 Docs
- [x] README documents each secret and degraded behavior
- [ ] E2B and Neon clients verified against live APIs (only mocked so far)
- [ ] Incident story sandbox tests and cache list are still local recorded data
