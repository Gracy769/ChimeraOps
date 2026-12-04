# War Room Flow: Design

## Architecture
The React client (`src/App.tsx`) posts the prompt and reads the SSE stream. `worker/lib/execute.ts` orchestrates (hosted by `worker/app.ts`): router, planner, specialists, synthesis. Pure logic is imported from `src/warroom/`.

```mermaid
flowchart LR
  UI[React App] -->|POST execute-stream| API[worker/app.ts]
  API --> R[taskRouter: classify]
  R -->|fast lane| F[single node]
  R -->|swarm| M[manager decomposition]
  M --> P[personaCatalog: normalizeSwarmPlan]
  P --> S[specialist nodes in parallel]
  F --> D[deliverable]
  S --> Y[synthesis]
  Y --> D
  API -. no key .-> Demo[streamRecordedDemoExecution]
  D -->|SSE| UI
```

## Data flow
1. Validate body, prompt length, rate limit.
2. Route: Gemini JSON classification with `CHIMERA_ROUTER_SYSTEM_PROMPT`, else `classifyPromptHeuristic`.
3. Plan: `SwarmExecutionPlan` with `assignments: SwarmTaskNode[]` (see `types.ts`).
4. Run nodes, each with `buildPersonaSystemPrompt` plus optimizer directives.
5. Synthesize and emit `deliverable` (shape follows `RealWorkExecution`).

## SSE event schema
Each frame is `event: <name>\ndata: <json>\n\n`.

| Event | Payload (summary) |
| --- | --- |
| `route` | `RouteDecision` fields, optional `demoMode` |
| `plan` | `{ plan: SwarmExecutionPlan, demoMode? }` |
| `skill_broker` | `SkillSupplyMatch` data for assigned skills |
| `node_start` | node id, persona handle, subtask |
| `node_done` | node id, `durationMs`, `summary`, `output`, `skillApplied` |
| `synthesis_start` | synthesis stage marker |
| `deliverable` | final output, code block, language, verification checks, verdict, total duration |
| `error` | `{ error: string }` |

## Incident rehearsal
`warRoomEngine.ts` is a pure reducer-style state machine (`WarRoomState` in `types.ts`). `executeEndpointProbe` currently returns scripted JSON, which `specs/real-integrations` replaces with real probes.

## Persistence
Browser only: `conversationStore.ts` using `chimeraops_conversations_v2` and `chimeraops_work_history_v2` in localStorage. Server persistence is covered by `specs/real-integrations` (D1).
