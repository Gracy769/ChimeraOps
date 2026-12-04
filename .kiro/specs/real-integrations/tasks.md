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
- [x] GitHub dispatch is artifact only: commits `.chimeraops/patches/<id>.patch`, never edits source, requires `GITHUB_ALLOWED_REPOS`

## FEAT-005 Runtime integrations
- [x] Prompt cache (KV exact match on normalized prompt; no Vectorize or embeddings) with tests
- [x] D1 schema, migrations and persistence endpoints (`0001_init`, `0002_conversation_kind`, `0003_conversation_work`)
- [x] E2B sandbox execution client with tests
- [x] Neon branch create and delete client with tests
- [x] Admin token gate (`ADMIN_TOKEN`, fail closed) and separate sensitive rate limit bucket for sandbox, Neon, dispatch, and custom `PROBE_BASE_URL` probes
- [x] Admin token field with session gate status (`AdminTokenField.tsx`, sessionStorage via `src/runtime/adminToken.ts`) and E2B snippet presets in `LiveRuntimePanel.tsx`
- [x] Real endpoint probes replacing `executeEndpointProbe` scripted output
- [x] Replace browser-only digital twins in `OrchestratorSchematic.tsx` and `WorkspaceView.tsx` with server results

## FEAT-006 Docs
- [x] README documents each secret and degraded behavior
- [ ] E2B and Neon clients verified against live APIs (only mocked so far)
- [ ] Incident story sandbox tests and cache list are still local recorded data
- [ ] Signed sessions or per-user auth (known limitation: one shared `ADMIN_TOKEN`)
