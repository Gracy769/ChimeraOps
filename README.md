<div align="center">
  <img src="public/chimeraops-logo.png" width="59" height="66" alt="ChimeraOps logo" />
  <h1>ChimeraOps</h1>
  <p><strong>An autonomous AI war room for planning, debugging, and rehearsing production incidents.</strong></p>
  <p>Route a task to a specialist swarm, coordinate the work, and get a reviewed deliverable in one command center.</p>
  <p>
    <a href="https://chimeraops.graceperez769.workers.dev">Open the live app</a>
  </p>
  <p>
    <img alt="React" src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white" />
    <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white" />
    <img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white" />
    <img alt="OpenRouter" src="https://img.shields.io/badge/AI-OpenRouter-6B5CE7" />
    <img alt="Gemini" src="https://img.shields.io/badge/AI-Gemini-4285F4?logo=googlegemini&logoColor=white" />
    <img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-B3DF5B" />
  </p>
</div>

---

## Live Video Walkthrough

<!-- Add your video, GIF, or GitHub video attachment here. -->
<br />
<br />
<br />
<br />
<br />

---

## What is ChimeraOps?

ChimeraOps is a multi-agent AI workspace built around a Hono API and a React interface. Its task router classifies work, selects specialist roles, loads relevant Hermes skills, and streams the plan and final output to the War Room.

It also includes an incident rehearsal space for exercising endpoint probes, reviewing patch proposals, running code in E2B, and creating isolated Neon branches. Integrations report their actual configuration state; unavailable services are shown as unconfigured or recorded rather than presented as successful.

## Capabilities

| Capability | How it works |
| --- | --- |
| **AI War Room** | Streams multi-agent execution over SSE. OpenRouter is preferred when configured; direct Gemini is the fallback. |
| **Task router** | Classifies requests into 12 workflows, with heuristic routing available even without AI credentials. |
| **Specialist swarm** | Selects a role-based team, assigns subtasks, and combines the results into a reviewed deliverable. |
| **Hermes skills** | Searches and installs `SKILL.md` references, with a bundled catalog fallback and KV caching when available. |
| **Context optimization** | Applies Caveman, Headroom, and GSD techniques to reduce noise and structure work. |
| **Incident rehearsal** | Runs demo or configured endpoint probes and records incident runs in D1. |
| **Prompt cache** | Caches exact matches over normalized prompts in KV. This is not an embedding or vector search. |
| **Persistent history** | Stores conversations, incident runs, and dispatch receipts in Cloudflare D1. |
| **Apps Hub** | Can create GitHub patch-artifact PRs and dispatch to Linear, Slack, or Discord when credentials are configured. |
| **Sandbox and database branches** | Can run code in E2B and create/delete Neon branches when credentials and the admin token are configured. |

### Integrations

| Integration | Configuration | Behavior |
| --- | --- | --- |
| OpenRouter | `OPENROUTER_API_KEY` | Preferred AI provider; defaults to `google/gemini-3.8-flash`. |
| Google Gemini | `GEMINI_API_KEY` | Direct Gemini fallback when OpenRouter is unavailable or fails. |
| GitHub | `GITHUB_TOKEN`, `GITHUB_ALLOWED_REPOS` | Creates a PR containing a `.chimeraops/patches/<id>.patch` artifact; it does not modify source files. |
| Slack | `SLACK_WEBHOOK_URL` or a request webhook URL | Sends the Apps Hub message to an allowlisted webhook host. |
| Discord | `DISCORD_WEBHOOK_URL` or a request webhook URL | Sends the Apps Hub message to an allowlisted webhook host. |
| Linear | `LINEAR_API_KEY` | Creates an issue from the Apps Hub. |
| E2B | `E2B_API_KEY` | Runs the requested code in an E2B sandbox. |
| Neon | `NEON_API_KEY`, `NEON_PROJECT_ID` | Creates and deletes branches prefixed with `chimeraops-`; Neon is not the primary app database. |

Credential-backed actions require `ADMIN_TOKEN`. Set it as a Worker secret and enter it in the app's Admin token field. The app keeps the entered token in `sessionStorage` for the current tab.

## Architecture

```mermaid
flowchart LR
    Browser[React UI] --> Worker[Cloudflare Worker · Hono API]
    Worker --> Router[12-workflow router]
    Worker --> AI[OpenRouter]
    AI -. fallback .-> Gemini[Google Gemini]
    Worker --> KV[Cloudflare KV · cache and rate limits]
    Worker --> D1[Cloudflare D1 · app persistence]
    Worker -. optional .-> E2B[E2B sandbox]
    Worker -. optional .-> Neon[Neon branches]
    Worker -. optional .-> Apps[GitHub · Linear · Slack · Discord]
    Worker --> Assets[Static app assets]
```

## Run locally

### Requirements

- Node.js 22.12 or newer
- npm

### Start the Node development server

```bash
npm install
```

Copy `.env.example` to `.env`, then start the app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without either AI key, the War Room uses a deterministic recorded replay.

### Run with Wrangler

Copy `.dev.vars.example` to `.dev.vars`, add any local secrets you want to use, then run:

```bash
npm run cf:dev
```

Wrangler uses local emulation for KV and D1 by default. Apply migrations to the local D1 database when needed:

```bash
npx wrangler d1 migrations apply chimeraops --local
```

## Deploy to Cloudflare

The production Worker, KV namespace, and D1 database are already provisioned and referenced in `wrangler.jsonc`. The Neon project is linked locally for CLI use; its non-secret project ID is also configured for the Worker. The app uses D1 for primary persistence and Neon for optional branch operations.

Install dependencies, confirm the Cloudflare account, and apply any pending D1 migrations:

```bash
npm install
npx wrangler whoami
npx wrangler d1 migrations apply chimeraops --remote
```

Add whichever integration secrets you have. Wrangler prompts for each value; never put API keys in `wrangler.jsonc` or commit them to the repository.

```bash
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put ADMIN_TOKEN
npx wrangler secret put GITHUB_TOKEN
npx wrangler secret put LINEAR_API_KEY
npx wrangler secret put SLACK_WEBHOOK_URL
npx wrangler secret put DISCORD_WEBHOOK_URL
npx wrangler secret put E2B_API_KEY
npx wrangler secret put NEON_API_KEY
```

`wrangler secret put` publishes a Worker version. After configuring the secrets you want, build and deploy:

```bash
npm run cf:deploy
```

The current deployment is [chimeraops.graceperez769.workers.dev](https://chimeraops.graceperez769.workers.dev). Check these endpoints to see live configuration:

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Worker health and demo/live mode. |
| `GET /api/runtime/status` | AI provider, KV, D1, E2B, Neon, and probe status. |
| `GET /api/integrations/status` | GitHub, Linear, Slack, Discord, and admin-token status. |

For a new Cloudflare account, create the KV namespace and D1 database first, then add their IDs to `wrangler.jsonc`. Apply `migrations/` to the remote D1 database before deploying.

## Configuration reference

Set sensitive values with `wrangler secret put`. Set non-secret values in `wrangler.jsonc` under `vars`. Local Node values go in `.env`; local Worker values go in `.dev.vars`.

| Name | Type | Used for |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | Secret | Preferred AI provider. |
| `OPENROUTER_MODEL` | Variable | Defaults to `google/gemini-3.8-flash`. |
| `GEMINI_API_KEY` | Secret | Direct Gemini fallback. |
| `GEMINI_MODEL` | Variable | Defaults to `gemini-3.8-flash`. |
| `GEMINI_FALLBACK_MODEL` | Variable | Defaults to `gemini-3.5-flash-lite`. |
| `DEMO_MODE` | Variable | Set to `true` to force recorded replay. |
| `ADMIN_TOKEN` | Secret | Required for credential-backed dispatch, E2B, Neon, and custom probes. |
| `GITHUB_TOKEN` | Secret | Authorizes GitHub patch-artifact PRs. |
| `GITHUB_ALLOWED_REPOS` | Variable | Comma-separated `owner/repo` allowlist; empty means GitHub dispatch is refused. |
| `LINEAR_API_KEY` | Secret | Authorizes Linear issue creation. |
| `SLACK_WEBHOOK_URL` | Secret | Default Slack incoming webhook. A request URL can also be supplied. |
| `DISCORD_WEBHOOK_URL` | Secret | Default Discord incoming webhook. A request URL can also be supplied. |
| `E2B_API_KEY` | Secret | Authorizes sandbox execution. |
| `NEON_API_KEY` | Secret | Authorizes Neon branch operations. |
| `NEON_PROJECT_ID` | Variable | Neon project ID used for branch operations. |
| `PROBE_BASE_URL` | Variable | Optional external probe target; requires `ADMIN_TOKEN`. |
| `RATE_LIMIT_PER_MIN` | Variable | General request limit; defaults to 25 per IP. |
| `SENSITIVE_RATE_LIMIT_PER_MIN` | Variable | Sandbox, Neon, and dispatch limit; defaults to 5 per IP. |
| `KV` | Binding | Prompt/Hermes cache and best-effort rate limiting. |
| `DB` | Binding | D1 persistence for conversations, incident runs, and dispatch receipts. |

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Hono API and Vite development server. |
| `npm run start:prod` | Serves the production build and API locally. |
| `npm run build` | Builds the production client bundle. |
| `npm run preview` | Previews the Vite build locally. |
| `npm run lint` | Runs TypeScript checking. |
| `npm test` | Runs the unit and property-based test suites. |
| `npm run cf:dev` | Builds the app and starts Wrangler local development. |
| `npm run cf:deploy` | Builds and deploys the Worker and static assets. |
| `npm run cf:types` | Generates Cloudflare Worker binding types. |

## Security and limitations

- **Keep credentials server-side.** Store API keys and webhook URLs as Worker secrets, not client-side values or checked-in files.
- **Protect credential-backed actions.** E2B, Neon, GitHub, Linear, Slack, Discord, and custom probes require `ADMIN_TOKEN` when credentials are configured. Without it, those routes fail closed.
- **Restrict GitHub access.** Set `GITHUB_ALLOWED_REPOS`; the app refuses GitHub dispatch when the allowlist is empty.
- **Treat D1 client IDs as partitioning, not authentication.** Browser rows are scoped by `x-chimera-client`, which is not a user identity. Use Cloudflare Access or add user authentication if stored data must be private.
- **Know what probes target.** Without `PROBE_BASE_URL`, endpoint probes call the repository's built-in demo handlers. A custom target receives fixed POST requests and requires the admin token.
- **AI requests leave the Worker.** Prompts are sent to OpenRouter when configured, then Gemini on fallback. Review each provider's data handling and billing settings.
- **Third-party API clients have limited live validation.** The E2B and Neon clients have been exercised with mocked responses, not against the live APIs.
- **Rate limiting is best effort without atomic bindings.** KV/memory fallback limits are not globally atomic. The optional `ratelimits` block in `wrangler.jsonc` can enable Cloudflare's atomic limit bindings.
- **Neon is optional.** D1 remains the app's primary data store. The Neon integration manages isolated branches only.

## License

Released under the [MIT License](LICENSE).
