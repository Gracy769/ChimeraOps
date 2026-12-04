# ChimeraOps — Autonomous Multi-Agent AI War Room

> **One-Line Pitch:** An autonomous multi-agent AI War Room that stitches a **12-Workflow Smart Router**, **NousResearch Hermes `SKILL.md` Marketplace Sync**, a **MiroFish 12-Persona Swarm Council**, **Caveman + Headroom + GSD Context Optimizers**, and a **Digital-Twin Incident Rehearsal Sandbox (Redis · Neon · E2B)** into one real-time schematic command center.

---

## Frankenstein Architecture: Live Integrations vs. Digital-Twin Layers

ChimeraOps combines real server-side and client-side integrations with interactive digital-twin infrastructure simulation so engineering teams can both execute real multi-agent tasks and rehearse 3:00 AM production outages safely:

| Subsystem | Role in ChimeraOps | Execution Mode |
| :--- | :--- | :--- |
| **12-Workflow Smart Router** (`src/warroom/taskRouter.ts`) | Classifies prompts into 12 workflows (`trivial`, `short_code`, `big_code`, `research`, `deep_reasoning`, `math`, `tool_call`, etc.) with sub-millisecond deterministic shortcuts and fast-lane bypass for greetings/banter. | **Live Production Engine** |
| **MiroFish 12-Persona Swarm Council** (`src/warroom/personaCatalog.ts`, `server.ts`) | Decomposes tasks into 1-word topic slices, dispatches parallel specialist personas (`@senior_dev`, `@frontend`, `@backend`, `@data_architect`, `@security`, `@qa`, etc.) via Server-Sent Events (`POST /api/warroom/execute-stream`), and synthesizes a verified deliverable. | **Live Production Engine** *(with automatic zero-key `DEMO_MODE` deterministic SSE replay)* |
| **NousResearch Hermes `SKILL.md` Marketplace** (`server.ts`, `src/warroom/hermesCatalog.ts`) | Live-syncs the upstream NousResearch Hermes Agent skill index (`GET /api/hermes/marketplace`) and imports external `SKILL.md` runbooks (`POST /api/hermes/install`) with strict HTTPS host allowlisting and prompt-injection sandboxing. | **Live Production Integration** *(with bundled offline fallback index)* |
| **Caveman + Headroom + GSD Context Optimizers** (`src/warroom/contextOptimizer.ts`) | Compresses conversational fluff while preserving fenced code blocks (`JuliusBrussee/caveman`), crunches repetitive JSON/log arrays (`headroomlabs-ai/headroom`), and enforces atomic spec-driven deliverables (`gsd-build/get-shit-done`) plus AI Night Shift De-Sloppify audits. | **Live Production Engine** |
| **Apps Hub Outbound Connectors** (`src/components/AppsHubView.tsx`, `POST /api/apps/dispatch`) | Sends real HTTPS webhook payloads when a live Slack (`hooks.slack.com`) or Discord (`discord.com/api/webhooks`) URL is supplied, exports `gh pr create` CLI commands & `.patch` artifacts, and clearly labels no-token runs as **`SIMULATED DRY-RUN`**. | **Hybrid Live Webhook + Transparent Dry-Run** |
| **Redis Semantic Cache · Neon CoW Branch · E2B Sandbox** (`src/components/OrchestratorSchematic.tsx`, `src/components/WorkspaceView.tsx`) | Interactive browser digital-twin rehearsal nodes for stepping through 3:00 AM production incidents (`INC-0304`, `INC-0419`, `INC-0512`), file mutexes, and copy-on-write database branching. | **Interactive Digital-Twin Simulation** |

---

## Quick Start

### Prerequisites
- **Node.js** 20+ and **npm**

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment (Zero-Key `DEMO_MODE` or Live Gemini Key)
```bash
cp .env.example .env
```
- **Zero-Key Offline Mode (Works Out of the Box):** Leave `GEMINI_API_KEY=""` or set `DEMO_MODE="true"` in `.env`. ChimeraOps automatically runs its **Deterministic Multi-Agent SSE Replay** so every tab, wire animation, surgical code diff, and verification check works without any external credentials.
- **Live Gemini Multi-Agent Mode:** Set `GEMINI_API_KEY="your_key_here"` in `.env` (optional `GEMINI_MODEL` and `GEMINI_FALLBACK_MODEL` overrides are also supported).

### 3. Start the War Room Server
```bash
npm run dev
```
Open **`http://localhost:3000`** in your browser.

---

## Scripts & Verification Suite

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Hono API (shared with the Cloudflare Worker) + Vite on port `3000` |
| `npm test` | Runs all unit and property-based invariant test suites (`src/warroom/*.test.ts`, `worker/*.test.ts`) via Node's native test runner |
| `npm run lint` | Runs strict TypeScript typechecking (`tsc --noEmit`) |
| `npm run build` | Builds the production client bundle into `dist/` |
| `npm run start:prod` | Serves the production build and `/api/*` routes on port `3000` |
| `npm run cf:dev` | Builds, then runs the Worker locally with `wrangler dev` |
| `npm run cf:deploy` | Builds and deploys to Cloudflare Workers (see `wrangler.jsonc` for KV/D1 setup and `wrangler secret put GEMINI_API_KEY`) |
| `npm run cf:types` | Generates Worker binding types |

---

## Security & Hardening

1. **SSRF-Safe Hermes `SKILL.md` Importer (`validateSafeSkillUrl`)**: Rejects non-HTTPS protocols, private/loopback IPs, path traversal (`..`), and unapproved hosts. Only permits `raw.githubusercontent.com`, `github.com`, `nousresearch.github.io`, and `hermes-agent.nousresearch.com`, with manual redirect validation.
2. **Untrusted `SKILL.md` Prompt-Injection Sandboxing (`sanitizeUntrustedSkillMarkdown`)**: Strips role-override and system-override directives from imported markdown and wraps external skill text inside `<untrusted_skill_reference data_only="true">...</untrusted_skill_reference>` tags.
3. **Per-IP Sliding-Window Rate Limiting & Input Bounds**: Protects `/api/warroom/*`, `/api/hermes/install`, and `/api/apps/dispatch` with configurable per-IP rate limiting (`RATE_LIMIT_PER_MIN`, default `25` req/min) and an `8,000`-character prompt limit.

---

## License

Released under the [MIT License](./LICENSE).
