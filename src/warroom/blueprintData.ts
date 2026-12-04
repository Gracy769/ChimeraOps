export interface SlideCritiqueRow {
  layer: string;
  proposedStack: string;
  flaw: string;
  winningFix: string;
}

export interface BlueprintSnippet {
  id: string;
  filename: string;
  category: string;
  content: string;
}

export const ARCHITECTURE_CRITIQUE: SlideCritiqueRow[] = [
  {
    layer: 'Agent UI & Orchestration',
    proposedStack: 'OpenDots + Rakazo + OpenMausBot (all 3 combined)',
    flaw: 'All three are full multi-bot chat shells with per-bot VMs. Stitching all three verbatim creates redundant UIs, conflicting memory stores, and a brittle Frankenstein demo.',
    winningFix:
      'Harvest ONE distinct organ from each: OpenDots for AG-UI Spaces & Human Approval Gates, Rakazo for @mention specialist delegation + BYOM routing, and OpenMausBot solely as the local-first VM mode.',
  },
  {
    layer: 'Sandbox Verification',
    proposedStack: '"Cloud E2B or embedded Postgres"',
    flaw: 'Embedded Postgres (e.g., PGlite) is a database, not a code-execution sandbox. Running untrusted patches inside the main server process risks crashing the host during a live judge demo.',
    winningFix:
      'Pair Neon copy-on-write database branching (instant isolated DB fork) with an isolated E2B / Docker sandbox container that executes real Checkout, Login, and Search regression suites.',
  },
  {
    layer: 'Caching & Speculation',
    proposedStack: 'Redis for semantic caching & predictive speculation',
    flaw: 'Speculatively pre-running LLM code repairs in the background burns tokens, risks race conditions on edits, and confuses judges when speculative branches go unused.',
    winningFix:
      'Use Redis for two high-leverage jobs: (1) Semantic Incident Fingerprint Cache (instant recall when a stack trace recurs) and (2) Distributed File Mutex Locks so two Fixers never patch the same file.',
  },
  {
    layer: 'Skills & Extensibility',
    proposedStack: 'NousResearch/hermes-agent skills & plugins',
    flaw: 'Dumping every runbook into a giant static system prompt bloats context and degrades patch precision.',
    winningFix:
      'Follow Hermes lazy-loaded SKILL.md manifests + plugin.yaml lifecycle hooks (pre_investigate, post_tool_call, sandbox_verify, post_deploy) so agents load only the exact runbook matching the active outage.',
  },
  {
    layer: 'Deployment & Scaling',
    proposedStack: 'Docker + Kubernetes autoscaling cluster',
    flaw: 'Full Kubernetes cluster setup slows hackathon demos down to YAML debugging instead of showcasing the 3:00 AM self-healing moment.',
    winningFix:
      'Ship a single-command docker-compose stack for local/cloud demo reliability, plus an exportable K8s Deployment manifest for production scale-out.',
  },
  {
    layer: 'Multi-Provider BYOM',
    proposedStack: 'Sign in with any provider or paste API keys in browser UI',
    flaw: 'Client-side API key forms expose credentials in browser storage/network logs and create clunky onboarding friction.',
    winningFix:
      'Use Hermes-style server-side Provider ABC adapters routed through /api/* proxy endpoints, letting teams switch Gemini, Claude, OpenAI, or local Ollama cleanly via server configuration.',
  },
];

export const BLUEPRINT_SNIPPETS: BlueprintSnippet[] = [
  {
    id: 'compose',
    filename: 'docker-compose.yml',
    category: 'Runtime Stack',
    content: `services:
  warroom-web:
    build: .
    ports:
      - "3000:3000"
    environment:
      NEON_DATABASE_URL: \${NEON_DATABASE_URL}
      REDIS_URL: redis://redis:6379/0
      E2B_SANDBOX_TEMPLATE: chimera-node22-playwright
      HERMES_SKILLS_DIR: /app/hermes/skills
    depends_on:
      - redis

  redis:
    image: redis:7-alpine
    command: redis-server --maxmemory 256mb --maxmemory-policy allkeys-lru
    ports:
      - "6379:6379"`,
  },
  {
    id: 'langgraph',
    filename: 'warroom/langgraph_pipeline.py',
    category: 'Multi-Agent Graph',
    content: `"""ChimeraOps 4-Agent War Room (LangGraph + Hermes + OpenDots Gate)"""
from typing import Literal, TypedDict
from langgraph.graph import StateGraph, END

class WarRoomState(TypedDict):
    incident_code: str
    stack_trace: str
    loaded_skill_md: str
    proposed_diff: str
    sandbox_passed: bool
    human_approved: bool

def investigator(state: WarRoomState) -> WarRoomState:
    # 1. Check Redis semantic fingerprint cache
    # 2. Lazy-load matching ~/.hermes/skills/<domain>/SKILL.md
    return state

def fixer(state: WarRoomState) -> WarRoomState:
    # Acquire Redis file mutex + generate minimal unified diff via BYOM adapter
    return state

def sandbox_tester(state: WarRoomState) -> WarRoomState:
    # Fork Neon branch + run Checkout/Login/Search suite inside E2B sandbox
    return {**state, "sandbox_passed": True}

def reviewer_route(state: WarRoomState) -> Literal["fixer", "__end__"]:
    return END if state["sandbox_passed"] else "fixer"

graph = StateGraph(WarRoomState)
graph.add_node("investigator", investigator)
graph.add_node("fixer", fixer)
graph.add_node("sandbox_tester", sandbox_tester)
graph.set_entry_point("investigator")
graph.add_edge("investigator", "fixer")
graph.add_edge("fixer", "sandbox_tester")
graph.add_conditional_edges("sandbox_tester", reviewer_route)
warroom = graph.compile(interrupt_after=["sandbox_tester"])  # OpenDots Human Gate`,
  },
  {
    id: 'hermes-plugin',
    filename: 'hermes/plugins/sandbox_verifier/plugin.yaml',
    category: 'Hermes Plugin',
    content: `name: e2b_neon_sandbox_runner
version: 1.0.0
description: Forks a Neon copy-on-write database branch and executes regression tests in E2B.
provides_tools:
  - fork_neon_branch
  - run_sandbox_regression_suite
provides_hooks:
  - pre_investigate
  - sandbox_verify
  - post_deploy`,
  },
];
