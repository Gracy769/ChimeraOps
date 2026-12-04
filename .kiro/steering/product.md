---
inclusion: always
---
# Product: ChimeraOps

ChimeraOps is a multi-agent "war room" for engineering work. A user submits a prompt, a router classifies it, a manager council splits it into subtasks, specialist personas work in parallel, and a synthesis step returns one deliverable. Progress streams to the browser over Server-Sent Events.

## Core concepts (with source)
- **12-workflow router**: `src/warroom/taskRouter.ts`. `VALID_WORKFLOWS` is `trivial, chat, short_code, big_code, research, deep_reasoning, math, creative, long_context, vision, translation, tool_call`. `classifyPromptHeuristic` is the offline classifier, `normalizeRouteDecision` validates model output, `shouldRunFullSwarm` decides between the fast lane and the full swarm. Depth modes are `fast | balanced | max`.
- **Personas**: `src/warroom/personaCatalog.ts`. `PERSONA_ROSTER` holds 14 profiles in two tiers (`manager`, `specialist`), for example `senior_manager`, `eng_manager`, `backend`, `security`, `devops`, `qa`, `skill_broker`. `selectPersonaTeamHeuristic` and `normalizeSwarmPlan` build a `SwarmExecutionPlan`.
- **Hermes marketplace**: `src/warroom/hermesCatalog.ts` plus `/api/hermes/*` in `worker/routes/hermes.ts`. Skills are SKILL.md files fetched from the NousResearch index. `validateSafeSkillUrl` and `sanitizeUntrustedSkillMarkdown` in `taskRouter.ts` guard installs.
- **Context optimizers**: `src/warroom/contextOptimizer.ts`. Caveman text compression (`off|lite|full|ultra`), `headroomSmartCrunch`, GSD atomic spec directive, auto-compaction of chat history, and `computeOptimizerTelemetry` for token savings.
- **Incident rehearsal**: `src/warroom/incidents.ts` and `warRoomEngine.ts`. Three scripted incidents (`checkout-tax-crash`, `neon-pool-leak`, `redis-cache-poison`) run through investigator, fixer, tester, reviewer stages with human approval.
- **Apps Hub**: `src/components/AppsHubView.tsx` and `POST /api/apps/dispatch` send results to GitHub (a `.patch` artifact PR, never applied source), Slack, Discord, Linear.
- **Ghost avatars**: `getKiroweenGhostAvatar()` in `src/warroom/incidents.ts` maps persona ids and schematic node ids to six Kiroween ghost images (`src/assets/images`, mirrored in `public/src/assets/images`).
- **Admin token**: `AdminTokenField` keeps `ADMIN_TOKEN` in sessionStorage and shows a session gate state. `LiveRuntimePanel` offers E2B snippet presets, Neon branching and probes.

## Honest-labeling principle
Never fake success. Every integration must report one of: `live` (a real call succeeded, with the remote id or URL), `degraded` (credentials missing, so a clearly labeled dry run or export was produced), or `error` (the real call failed, with the reason). UI copy, API responses and the README must say which one happened. Demo mode (no `GEMINI_API_KEY`) must be visibly labeled as recorded output (`mode: "recorded_replay"`).

## Users and goals
Engineers who want a transparent, inspectable multi-agent run: see the route, plan, each node, and the final verified deliverable, then ship it to their tools.
