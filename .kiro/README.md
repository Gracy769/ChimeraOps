# .kiro

Kiro workspace configuration for ChimeraOps. Everything here describes the code as it exists in this repository. Unchecked tasks mark work that is not done.

| Path | Purpose |
| --- | --- |
| `steering/product.md` | What ChimeraOps is, the router, personas, Hermes marketplace, honest-labeling rule. |
| `steering/tech.md` | Stack, scripts, environment variables, Cloudflare Workers target, testing approach, writing rules. |
| `steering/structure.md` | Directory layout and where new Worker code goes. |
| `specs/war-room-flow/` | Requirements, design and tasks for the existing routing, swarm and SSE flow (implemented). |
| `specs/real-integrations/` | Real GitHub, Linear, Slack, Discord, prompt cache, D1, E2B, Neon, probes. Implemented; E2B and Neon unverified against live APIs. |
| `specs/cloudflare-deploy/` | Hono on Workers, static assets, KV/D1, wrangler config. Implemented; the deploy steps are for the user. |
| `hooks/*.kiro.hook` | Automations: typecheck on save, tests on engine changes, spec sync, `.env` staging guard. |
| `settings/mcp.json` | Optional MCP servers (Cloudflare docs). |
