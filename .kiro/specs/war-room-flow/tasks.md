# War Room Flow: Tasks

- [x] 12-workflow heuristic router (`classifyPromptHeuristic`, `normalizeRouteDecision`)
- [x] Persona roster, heuristic team selection, swarm plan normalization
- [x] SSE route/plan/skill_broker/node_start/node_done/synthesis_start/deliverable/error events
- [x] Rate limiter and 8000 char prompt bound
- [x] Demo mode recorded replay without API key
- [x] Primary and fallback Gemini model chain
- [x] Context optimizers (caveman, headroom, GSD, compaction, telemetry)
- [x] Hermes marketplace sync, URL validation, safe redirect fetch
- [x] Incident rehearsal state machine with human approval
- [x] localStorage conversation and work history
- [x] node:test and property tests for the pure modules
- [x] Heartbeat comment frames on long SSE streams (`: keep-alive` every 15 s, see `specs/cloudflare-deploy`)
- [x] Live Gemini failures return 502 and recorded replays carry `mode: "recorded_replay"`
- [x] Kiroween ghost avatars per persona via `getKiroweenGhostAvatar()` in `src/warroom/incidents.ts` (images in `src/assets/images` and `public/src/assets/images`), used by `OrchestratorSchematic`, `RailSectionViews`, `WorkspaceView`
- [x] Virtual file tree and night shift briefing stay empty until code has been generated (`src/warroom/fileTreeParser.ts`, tested)
- [x] Persist conversations and incident runs server side (D1, see `specs/real-integrations`)
- [x] Real HTTP probes via `POST /api/probe` (sync `executeEndpointProbe` kept as recorded initial state)
