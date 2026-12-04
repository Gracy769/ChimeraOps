# .kiro

Kiro workspace configuration for ChimeraOps. Everything here describes the code as it exists in this repository. Specs marked "forward-looking" describe work that is planned and tracked with unchecked tasks.

| Path | Purpose |
| --- | --- |
| `steering/product.md` | What ChimeraOps is, the router, personas, Hermes marketplace, honest-labeling rule. |
| `steering/tech.md` | Stack, scripts, environment variables, Cloudflare Workers target, testing approach, writing rules. |
| `steering/structure.md` | Directory layout and where new Worker code goes. |
| `specs/war-room-flow/` | Requirements, design and tasks for the existing routing, swarm and SSE flow (implemented). |
| `specs/real-integrations/` | Forward-looking spec: real GitHub, Linear, Slack, Discord, semantic cache, D1, E2B, Neon. |
| `specs/cloudflare-deploy/` | Forward-looking spec: Hono on Workers, static assets, SSE, KV/D1, wrangler config. |
| `hooks/*.kiro.hook` | Automations: typecheck on save, tests on engine changes, spec sync, `.env` staging guard. |
| `settings/mcp.json` | Optional MCP servers (Cloudflare docs). |
