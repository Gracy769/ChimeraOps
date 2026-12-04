---
inclusion: always
---
# Tech

## Stack
- TypeScript (ESM, `"type": "module"`), React 19, Vite 8, Tailwind 4, `motion`, `lucide-react`.
- Server: Hono app in `worker/` (runs on Cloudflare Workers). `server.ts` hosts it locally through `@hono/node-server`, with Vite middleware in dev and `dist/` static serving with `start:prod`.
- LLM: `@google/genai`. Models from `GEMINI_MODEL` (default `gemini-2.5-flash`) with `GEMINI_FALLBACK_MODEL` (default `gemini-2.5-flash-lite`), via `generateWithFallback`.
- Runtime: Cloudflare Workers with static assets and Hono routing (see `.kiro/specs/cloudflare-deploy`). `npm run cf:dev`, `cf:deploy`, `cf:types`.

## Scripts (package.json)
- `npm run dev`: `tsx server.ts`, serves API and Vite on port 3000.
- `npm run build`: `vite build` to `dist/`.
- `npm run lint`: `tsc --noEmit`.
- `npm test`: `tsx --test src/warroom/*.test.ts worker/*.test.ts`.

## Environment variables
`GEMINI_API_KEY`, `DEMO_MODE`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `PORT`, `RATE_LIMIT_PER_MIN`, `GITHUB_TOKEN`. Planned (see `specs/real-integrations`): `LINEAR_API_KEY`, `LINEAR_TEAM_ID`, `SLACK_WEBHOOK_URL`, `DISCORD_WEBHOOK_URL`, `E2B_API_KEY`, `NEON_API_KEY`, `NEON_PROJECT_ID`. `.env*` is git-ignored except `.env.example`. On Workers, secrets go through `wrangler secret put`, never in code or `wrangler.jsonc`.

## Testing
- `node:test` run by `tsx`, files next to the code in `src/warroom/*.test.ts`.
- Property-style invariants live in `src/warroom/invariants.pbt.test.ts`.
- Network integrations are tested with an injected `fetch`. No test may need real credentials.
- Pure logic stays in `src/warroom/` so it runs unchanged in Node, the browser and Workers.

## Constraints
- Prompt length limit `MAX_PROMPT_CHARS = 8000`; per-IP limit `RATE_LIMIT_PER_MIN` (default 25) per 60 s window.
- SSRF-safe fetching for Hermes skills (`fetchSkillMarkdownWithSafeRedirect`). Keep it when porting.
- Writing: no em dashes in prose, docs or UI copy.
