# Real Integrations: Requirements (forward-looking)

Today `POST /api/apps/dispatch` (`server.ts`) only delivers to Slack and Discord when the user pastes a webhook URL. GitHub and Linear are dry runs, and the Redis cache, Neon branch and E2B sandbox in `OrchestratorSchematic.tsx` and `WorkspaceView.tsx` are browser simulations. This spec replaces them with real calls.

1. WHEN provider is `github` and `GITHUB_TOKEN` is set, THE SYSTEM SHALL create a branch, commit the patch and open a pull request through the GitHub REST API, and SHALL return the PR `html_url`.
2. WHEN provider is `linear` and `LINEAR_API_KEY` is set, THE SYSTEM SHALL create an issue through the Linear GraphQL API and return its identifier and URL.
3. WHEN provider is `slack` or `discord` and a webhook (request or env) is configured, THE SYSTEM SHALL POST to it and return the HTTP status. THE SYSTEM SHALL accept only Slack and Discord webhook hosts.
4. WHEN a repeated or semantically similar prompt arrives, THE SYSTEM SHALL return a cached deliverable from the semantic cache and label it `cache_hit` with similarity score.
5. WHEN conversations or deliverables are produced, THE SYSTEM SHALL persist them in D1 and expose list and fetch endpoints.
6. WHEN verification of generated code is requested and `E2B_API_KEY` is set, THE SYSTEM SHALL run it in an E2B sandbox and return stdout, stderr and exit code.
7. WHEN a fix rehearsal needs an isolated database and `NEON_API_KEY` is set, THE SYSTEM SHALL create a Neon branch through the Neon API and delete it afterwards.
8. WHEN endpoint probes run, THE SYSTEM SHALL perform real HTTP requests with a timeout and report measured status and latency.
9. IF a required secret is absent, THEN THE SYSTEM SHALL NOT report success. It SHALL return `status: "degraded"` with a reason naming the missing variable and the dry-run artifact produced.
10. IF a real call fails, THEN THE SYSTEM SHALL return `status: "error"` with the upstream status and message.
11. THE SYSTEM SHALL expose `GET /api/integrations/status` listing each integration as `live`-capable or `degraded` without revealing secret values.
12. IF an integration that spends credentials (E2B, Neon, GitHub, Linear, Slack, Discord) is configured, THEN THE SYSTEM SHALL require `ADMIN_TOKEN` in the `x-admin-token` header, SHALL return 403 `admin_not_configured` when `ADMIN_TOKEN` is unset, and 401 `unauthorized` when the token is wrong.
13. THE SYSTEM SHALL refuse GitHub dispatch unless `GITHUB_ALLOWED_REPOS` is non-empty, and SHALL delete only Neon branches created by this app (`chimeraops-` prefix).
14. THE SYSTEM SHALL limit sandbox, Neon and dispatch routes with a separate per-IP bucket (`SENSITIVE_RATE_LIMIT_PER_MIN`, default 5).
15. THE SYSTEM SHALL use only `fetch` and Web APIs so it runs on Cloudflare Workers.

## Integrations, secrets, degraded behavior

| Integration | Secrets / bindings | Degraded behavior when absent |
| --- | --- | --- |
| GitHub PR | `GITHUB_TOKEN` (repo scope), `GITHUB_ALLOWED_REPOS`, `ADMIN_TOKEN`, target `owner/repo` in request | Return `gh` CLI commands and a `.patch`, status `degraded` |
| Linear issue | `LINEAR_API_KEY`, `LINEAR_TEAM_ID` | Return issue payload preview, status `degraded` |
| Slack | `SLACK_WEBHOOK_URL` or request webhook | Return message preview, status `degraded` |
| Discord | `DISCORD_WEBHOOK_URL` or request webhook | Return message preview, status `degraded` |
| Semantic cache | KV binding `CACHE`, optional Vectorize `VECTORS`, Workers AI `AI` for embeddings | Exact-hash KV only, or no cache, labeled `cache: off` |
| Persistence | D1 binding `DB` | Browser localStorage only (existing behavior) |
| E2B sandbox | `E2B_API_KEY` | Skip execution, verification checks marked `not_run` |
| Neon branching | `NEON_API_KEY`, `NEON_PROJECT_ID` | Branch step marked `not_run` |
| Endpoint probes | none (target URLs from config) | Not applicable, probes are real |
| Gemini | `GEMINI_API_KEY` | Existing demo mode, labeled recorded |

10. WHEN a custom `PROBE_BASE_URL` is configured, THE SYSTEM SHALL require the admin token for `POST /api/probe`, and SHALL reject empty or unknown `endpointIds` with 400.
11. THE GitHub dispatch SHALL be labeled artifact only: it commits a patch file and SHALL NOT modify source files.
12. IF a live Gemini call fails, THEN THE SYSTEM SHALL return an explicit error and SHALL NOT substitute a recorded payload without marking it `recorded_replay`.
