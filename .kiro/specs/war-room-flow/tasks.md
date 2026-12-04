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
- [ ] Heartbeat comment frames on long SSE streams (needed on Workers, see `specs/cloudflare-deploy`)
- [x] Persist conversations and incident runs server side (D1, see `specs/real-integrations`)
- [x] Real HTTP probes via `POST /api/probe` (sync `executeEndpointProbe` kept as recorded initial state)
