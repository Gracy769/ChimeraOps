# War Room Flow: Requirements (implemented)

Source: `src/warroom/taskRouter.ts`, `personaCatalog.ts`, `contextOptimizer.ts`, `warRoomEngine.ts`, and the `/api/warroom/*` routes in `worker/routes/warroom.ts`.

1. WHEN a prompt is submitted to `POST /api/warroom/execute-stream`, THE SYSTEM SHALL respond with `Content-Type: text/event-stream` and emit named SSE events.
2. WHEN the prompt is empty after trimming, THE SYSTEM SHALL emit an `error` event and end the stream.
3. WHEN the prompt exceeds `MAX_PROMPT_CHARS` (8000), THE SYSTEM SHALL emit an `error` event naming the limit and not call the model.
4. WHEN a client exceeds `RATE_LIMIT_PER_MIN` requests in a 60 s window, THE SYSTEM SHALL answer with a rate limit error from `rateLimitMiddleware`.
5. WHEN a prompt arrives, THE SYSTEM SHALL classify it into one of the 12 `VALID_WORKFLOWS` using the model, and SHALL fall back to `classifyPromptHeuristic` if the model output fails `normalizeRouteDecision`.
6. WHEN a route is decided, THE SYSTEM SHALL emit `route` with workflow, complexity, mode, `eta_seconds` and rationale.
7. WHEN `shouldRunFullSwarm(workflow, mode)` is false, THE SYSTEM SHALL run a single fast-lane node and emit `plan`, `node_start`, `node_done`, `deliverable`.
8. WHEN the full swarm runs, THE SYSTEM SHALL decompose the task with `MANAGER_DECOMPOSITION_SYSTEM_PROMPT`, validate it with `normalizeSwarmPlan`, and fall back to `selectPersonaTeamHeuristic` on invalid output.
9. WHEN personas are assigned, THE SYSTEM SHALL only use ids present in `PERSONA_ROSTER`.
10. WHEN enabled Hermes skills match a node, THE SYSTEM SHALL emit `skill_broker` and apply sanitized skill markdown via `buildPersonaSystemPrompt`.
11. WHEN specialist nodes finish, THE SYSTEM SHALL emit `node_done` per node, then `synthesis_start`, then a final `deliverable` containing final output, optional code block, verification checks and verdict.
12. WHEN the client disconnects, THE SYSTEM SHALL stop emitting events (`aborted` flag in the handler).
13. WHEN `GEMINI_API_KEY` is missing or `DEMO_MODE` is true, THE SYSTEM SHALL stream a recorded replay via `streamRecordedDemoExecution` and mark events with `demoMode: true`.
14. WHEN the live model fails, THE SYSTEM SHALL retry with `GEMINI_FALLBACK_MODEL`, then fall back to the recorded replay with a `fallbackReason`.
15. WHEN optimizer settings are enabled, THE SYSTEM SHALL apply `compressCavemanText`, `headroomSmartCrunch`, `buildGsdAtomicSpecDirective` and `compactConversationHistory` and report `computeOptimizerTelemetry`.
16. WHEN a Hermes skill URL is installed, THE SYSTEM SHALL validate it with `validateSafeSkillUrl` and fetch it with `fetchSkillMarkdownWithSafeRedirect`.
17. WHEN `POST /api/warroom/diagnose` or `/chat` receive text, THE SYSTEM SHALL truncate each field to `MAX_PROMPT_CHARS`.
18. WHEN an incident rehearsal runs, THE SYSTEM SHALL advance investigator, fixer, tester, reviewer through `stepWarRoomAgent` and require `approveAndDeployFix` before marking deployment.
