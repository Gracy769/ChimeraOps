import type { HermesMarketplaceEntry, HermesSkill } from './types';

/**
 * Real official SKILL.md definitions imported directly from cloned nousresearch/hermes-agent/skills/
 * plus ChimeraOps War Room runbooks.
 */
export const OFFICIAL_HERMES_SKILLS: HermesSkill[] = [
  {
    id: 'systematic-debugging',
    name: 'systematic-debugging',
    folder: 'nousresearch/hermes-agent/skills/software-development/systematic-debugging/SKILL.md',
    category: 'software-development',
    description: '4-phase root cause debugging: understand bugs before fixing.',
    version: '1.1.0',
    author: 'Hermes Agent (adapted from obra/superpowers)',
    tags: ['debugging', 'troubleshooting', 'root-cause', 'investigation'],
    source: 'hermes-official',
    trustLevel: 'official',
    repoUrl: 'https://github.com/nousresearch/hermes-agent/tree/main/skills/software-development/systematic-debugging',
    enabled: true,
    triggersOn: ['checkout-tax-crash', 'neon-pool-leak', 'redis-cache-poison'],
    markdown: `---
name: systematic-debugging
description: "4-phase root cause debugging: understand bugs before fixing."
version: 1.1.0
author: Hermes Agent (adapted from obra/superpowers)
license: MIT
metadata:
  hermes:
    tags: [debugging, troubleshooting, problem-solving, root-cause, investigation]
---
# Systematic Debugging

## The Iron Law
NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST.
Random fixes waste time and create new bugs. Quick patches mask underlying issues.

## Phase 1 — Root Cause & Tight Feedback Loop
1. Identify a tight, deterministic reproduction command that goes RED on the symptom and GREEN when fixed.
2. Read the exact stack trace, line number, and upstream data invariants before touching any file.

## Phase 2 — Pattern & Invariant Analysis
- Compare failing inputs against healthy sibling paths (e.g. Auth & Search).
- Verify boundary conditions, null/undefined map lookups, connection release paths, and cache key dimensions.

## Phase 3 — Minimal Scoped Fix
- Edit the smallest surface possible under file mutex. Never refactor unrelated working modules.

## Phase 4 — Independent Verification
- Prove the original failure passes AND sibling routes show zero regressions before requesting human approval.`,
  },
  {
    id: 'test-driven-development',
    name: 'test-driven-development',
    folder: 'nousresearch/hermes-agent/skills/software-development/test-driven-development/SKILL.md',
    category: 'software-development',
    description: 'TDD: enforce RED-GREEN-REFACTOR, tests before code.',
    version: '1.1.0',
    author: 'Hermes Agent (adapted from obra/superpowers)',
    tags: ['testing', 'tdd', 'quality', 'red-green-refactor'],
    source: 'hermes-official',
    trustLevel: 'official',
    repoUrl: 'https://github.com/nousresearch/hermes-agent/tree/main/skills/software-development/test-driven-development',
    enabled: true,
    triggersOn: ['checkout-tax-crash', 'neon-pool-leak', 'redis-cache-poison'],
    markdown: `---
name: test-driven-development
description: "TDD: enforce RED-GREEN-REFACTOR, tests before code."
version: 1.1.0
author: Hermes Agent (adapted from obra/superpowers)
license: MIT
---
# Test-Driven Development (TDD)

## Core Principle
Write the test first. Watch it fail. Write minimal code to pass.
If you didn't watch the test fail, you don't know if it tests the right thing.

## Verification Checklist
- Every bug fix ships with a failing regression test reproducing the exact crash input.
- Run isolated sandbox suite (Checkout, DB, Auth, Search) and confirm 100% pass.
- No skipped tests, no mocked-out core invariants.`,
  },
  {
    id: 'requesting-code-review',
    name: 'requesting-code-review',
    folder: 'nousresearch/hermes-agent/skills/software-development/requesting-code-review/SKILL.md',
    category: 'software-development',
    description: 'Pre-commit review: security scan, quality gates, independent reviewer.',
    version: '2.1.0',
    author: 'Hermes Agent (adapted from obra/superpowers + MorAlekss)',
    tags: ['code-review', 'security', 'verification', 'quality', 'pre-commit'],
    source: 'hermes-official',
    trustLevel: 'official',
    repoUrl: 'https://github.com/nousresearch/hermes-agent/tree/main/skills/software-development/requesting-code-review',
    enabled: true,
    triggersOn: ['checkout-tax-crash', 'neon-pool-leak', 'redis-cache-poison'],
    markdown: `---
name: requesting-code-review
description: "Pre-commit review: security scan, quality gates, auto-fix."
version: 2.1.0
author: Hermes Agent
license: MIT
---
# Pre-Commit Code Verification

## Core Principle
No agent should verify its own work. Fresh context finds what you miss.

## Required Review Gates
1. Inspect exact unified diff scope — reject unrelated edits.
2. Static & security scan: verify zero hardcoded secrets, zero SQL/command injection, zero unhandled edge cases.
3. Produce plain-English summary for the human approver before promotion.`,
  },
  {
    id: 'sdlc-review',
    name: 'sdlc-review',
    folder: 'nousresearch/hermes-agent/skills/devops/sdlc-review/SKILL.md',
    category: 'devops',
    description: 'Independently verify work handoffs and route verified outcomes.',
    version: '1.1.0',
    author: 'Jakub Wolniewicz (@frizikk) + Hermes Agent',
    tags: ['kanban', 'review', 'quality', 'verification', 'devops'],
    source: 'hermes-official',
    trustLevel: 'official',
    repoUrl: 'https://github.com/nousresearch/hermes-agent/tree/main/skills/devops/sdlc-review',
    enabled: true,
    triggersOn: ['neon-pool-leak'],
    markdown: `---
name: sdlc-review
description: Review Kanban handoffs and route verified outcomes.
version: 1.1.0
author: Jakub Wolniewicz (@frizikk) + Hermes Agent
license: MIT
---
# SDLC Review Skill

Independently verify work handed from an implementation agent to the review lane, then approve, request changes, or escalate.

## Decision Protocol
- Verify deliverable against original acceptance criteria and evidence logs.
- Never silently rubber-stamp missing tests or unverified database migrations.
- Surface explicit rollback steps alongside approval.`,
  },
  {
    id: 'simplify-code',
    name: 'simplify-code',
    folder: 'nousresearch/hermes-agent/skills/software-development/simplify-code/SKILL.md',
    category: 'software-development',
    description: 'Parallel 4-agent cleanup of recent code changes without behavior drift.',
    version: '1.1.0',
    author: 'Hermes Agent',
    tags: ['cleanup', 'refactor', 'delegation', 'parallel', 'simplify'],
    source: 'hermes-official',
    trustLevel: 'official',
    repoUrl: 'https://github.com/nousresearch/hermes-agent/tree/main/skills/software-development/simplify-code',
    enabled: false,
    triggersOn: [],
    markdown: `---
name: simplify-code
description: "Parallel 4-agent cleanup of recent code changes."
version: 1.1.0
author: Hermes Agent
license: MIT
---
# Simplify Code — Parallel Review & Cleanup

**Core principle:** Four narrow reviewers beat one broad reviewer.
Remove duplication, flatten needless nesting, tighten TypeScript types, and cut dead branches without altering observable behavior.`,
  },
  {
    id: 'architecture-diagram',
    name: 'architecture-diagram',
    folder: 'nousresearch/hermes-agent/skills/creative/architecture-diagram/SKILL.md',
    category: 'creative',
    description: 'Dark-themed technical architecture and cloud/infra topology blueprints.',
    version: '1.0.0',
    author: 'Cocoon AI, ported by Hermes Agent',
    tags: ['architecture', 'diagrams', 'infrastructure', 'cloud', 'topology'],
    source: 'hermes-official',
    trustLevel: 'official',
    repoUrl: 'https://github.com/nousresearch/hermes-agent/tree/main/skills/creative/architecture-diagram',
    enabled: false,
    triggersOn: [],
    markdown: `---
name: architecture-diagram
description: "Dark-themed SVG architecture/cloud/infra diagrams as HTML."
version: 1.0.0
author: Cocoon AI + Hermes Agent
license: MIT
---
# Architecture Diagram Skill

Produce clean, layered system topology blueprints mapping frontend, backend API gateways, distributed caches, database branches, and scaling tiers with explicit data-flow labels.`,
  },
  {
    id: 'grounded-citations',
    name: 'grounded-citations',
    folder: 'nousresearch/hermes-agent/skills/research/grounded-citations/SKILL.md',
    category: 'research',
    description: 'Ground technical reports and postmortems in verifiable evidence.',
    version: '1.2.0',
    author: 'Hermes Agent + Teknium',
    tags: ['research', 'citations', 'grounding', 'verification', 'reports'],
    source: 'hermes-official',
    trustLevel: 'official',
    repoUrl: 'https://github.com/nousresearch/hermes-agent/tree/main/skills/research/grounded-citations',
    enabled: false,
    triggersOn: [],
    markdown: `---
name: grounded-citations
description: "Ground answers and documents in cited, verifiable sources."
version: 1.2.0
author: Hermes Agent + Teknium
license: MIT
---
# Grounded Citations

Every technical claim must link directly to observed stack traces, file:line references, benchmark numbers, or verified test assertions. Flag unverified assumptions explicitly as [unverified].`,
  },
  {
    id: 'checkout-500-triage',
    name: 'checkout-500-triage',
    folder: 'skills/chimera-warroom/checkout-500-triage/SKILL.md',
    category: 'incident-runbook',
    description: 'Isolates HTTP 500 spikes on payment & tax endpoints without touching auth.',
    version: '2.0.0',
    author: 'ChimeraOps War Room',
    tags: ['checkout', 'http-500', 'payments', 'incident'],
    source: 'chimera-runbook',
    trustLevel: 'official',
    enabled: true,
    triggersOn: ['checkout-tax-crash'],
    markdown: `---
name: checkout-500-triage
description: Isolate HTTP 500 spikes on checkout routes safely
---
# Checkout 500 Triage Runbook
1. Query Redis Semantic Cache for prior stack trace fingerprints before calling LLM.
2. Verify /api/auth/session and /api/catalog/search return 200 OK.
3. Patch missing regional lookup keys with deterministic fallback rate (0.08).
4. Require 4/4 sandbox probes before OpenDots Human Approval Gate.`,
  },
];

/**
 * Fallback curated catalog mirroring the official Hermes Skills Hub & Anthropic Skills index
 * if the live upstream GitHub Pages index is unreachable or rate-limited.
 */
export const FALLBACK_HERMES_MARKETPLACE: HermesMarketplaceEntry[] = [
  {
    id: 'nousresearch/hermes-agent/skills/software-development/dogfood',
    name: 'dogfood',
    description: 'Systematic exploratory QA testing of live web apps and APIs before shipping.',
    category: 'software-development',
    source: 'hermes-official',
    identifier: 'nousresearch/hermes-agent/skills/software-development/dogfood',
    trustLevel: 'official',
    repo: 'nousresearch/hermes-agent',
    path: 'skills/software-development/dogfood/SKILL.md',
    tags: ['qa', 'testing', 'dogfood', 'browser'],
    rawUrl: 'https://raw.githubusercontent.com/nousresearch/hermes-agent/main/skills/software-development/dogfood/SKILL.md',
  },
  {
    id: 'nousresearch/hermes-agent/skills/software-development/codebase-inspection',
    name: 'codebase-inspection',
    description: 'Inspect codebases with pygount: LOC, languages, and code-to-comment ratios.',
    category: 'software-development',
    source: 'hermes-official',
    identifier: 'nousresearch/hermes-agent/skills/software-development/codebase-inspection',
    trustLevel: 'official',
    repo: 'nousresearch/hermes-agent',
    path: 'skills/software-development/codebase-inspection/SKILL.md',
    tags: ['loc', 'analysis', 'metrics', 'repository'],
    rawUrl: 'https://raw.githubusercontent.com/nousresearch/hermes-agent/main/skills/software-development/codebase-inspection/SKILL.md',
  },
  {
    id: 'nousresearch/hermes-agent/skills/software-development/github',
    name: 'github',
    description: 'End-to-end GitHub workflow via gh CLI: PRs, issues, code reviews, CI triage.',
    category: 'software-development',
    source: 'hermes-official',
    identifier: 'nousresearch/hermes-agent/skills/software-development/github',
    trustLevel: 'official',
    repo: 'nousresearch/hermes-agent',
    path: 'skills/software-development/github/SKILL.md',
    tags: ['github', 'pr', 'issues', 'ci'],
    rawUrl: 'https://raw.githubusercontent.com/nousresearch/hermes-agent/main/skills/software-development/github/SKILL.md',
  },
  {
    id: 'nousresearch/hermes-agent/skills/software-development/spike',
    name: 'spike',
    description: 'Time-boxed architectural feasibility spikes with hard pass/fail exit criteria.',
    category: 'software-development',
    source: 'hermes-official',
    identifier: 'nousresearch/hermes-agent/skills/software-development/spike',
    trustLevel: 'official',
    repo: 'nousresearch/hermes-agent',
    path: 'skills/software-development/spike/SKILL.md',
    tags: ['prototype', 'architecture', 'feasibility'],
    rawUrl: 'https://raw.githubusercontent.com/nousresearch/hermes-agent/main/skills/software-development/spike/SKILL.md',
  },
  {
    id: 'nousresearch/hermes-agent/skills/web/blocked-page-recovery',
    name: 'blocked-page-recovery',
    description: 'Multi-step fallback ladder when fetching blocked 403/429/WAF URLs.',
    category: 'web',
    source: 'hermes-official',
    identifier: 'nousresearch/hermes-agent/skills/web/blocked-page-recovery',
    trustLevel: 'official',
    repo: 'nousresearch/hermes-agent',
    path: 'skills/web/blocked-page-recovery/SKILL.md',
    tags: ['web', 'fallback', 'waf', 'scraping'],
    rawUrl: 'https://raw.githubusercontent.com/nousresearch/hermes-agent/main/skills/web/blocked-page-recovery/SKILL.md',
  },
  {
    id: 'nousresearch/hermes-agent/skills/autonomous-ai-agents/claude-code',
    name: 'claude-code',
    description: 'Delegate deep coding sub-tasks to autonomous CLI coding agents cleanly.',
    category: 'autonomous-ai-agents',
    source: 'hermes-official',
    identifier: 'nousresearch/hermes-agent/skills/autonomous-ai-agents/claude-code',
    trustLevel: 'official',
    repo: 'nousresearch/hermes-agent',
    path: 'skills/autonomous-ai-agents/claude-code/SKILL.md',
    tags: ['agents', 'delegation', 'coding'],
    rawUrl: 'https://raw.githubusercontent.com/nousresearch/hermes-agent/main/skills/autonomous-ai-agents/claude-code/SKILL.md',
  },
  {
    id: 'nousresearch/hermes-agent/skills/autonomous-ai-agents/computer-use',
    name: 'computer-use',
    description: 'Interactive browser & desktop automation verification patterns.',
    category: 'autonomous-ai-agents',
    source: 'hermes-official',
    identifier: 'nousresearch/hermes-agent/skills/autonomous-ai-agents/computer-use',
    trustLevel: 'official',
    repo: 'nousresearch/hermes-agent',
    path: 'skills/autonomous-ai-agents/computer-use/SKILL.md',
    tags: ['browser', 'automation', 'qa'],
    rawUrl: 'https://raw.githubusercontent.com/nousresearch/hermes-agent/main/skills/autonomous-ai-agents/computer-use/SKILL.md',
  },
  {
    id: 'nousresearch/hermes-agent/skills/research/arxiv',
    name: 'arxiv',
    description: 'Search, extract, and synthesize academic papers from arXiv.',
    category: 'research',
    source: 'hermes-official',
    identifier: 'nousresearch/hermes-agent/skills/research/arxiv',
    trustLevel: 'official',
    repo: 'nousresearch/hermes-agent',
    path: 'skills/research/arxiv/SKILL.md',
    tags: ['research', 'papers', 'arxiv'],
    rawUrl: 'https://raw.githubusercontent.com/nousresearch/hermes-agent/main/skills/research/arxiv/SKILL.md',
  },
  {
    id: 'anthropics/skills/skills/mcp-builder',
    name: 'mcp-builder',
    description: 'Build production Model Context Protocol (MCP) servers with typed tool schemas.',
    category: 'mcp-integrations',
    source: 'github',
    identifier: 'anthropics/skills/skills/mcp-builder',
    trustLevel: 'trusted',
    repo: 'anthropics/skills',
    path: 'skills/mcp-builder/SKILL.md',
    tags: ['mcp', 'tools', 'typescript', 'python'],
    rawUrl: 'https://raw.githubusercontent.com/anthropics/skills/main/skills/mcp-builder/SKILL.md',
  },
  {
    id: 'anthropics/skills/skills/webapp-testing',
    name: 'webapp-testing',
    description: 'End-to-end Playwright testing harness and DOM verification for web apps.',
    category: 'software-development',
    source: 'github',
    identifier: 'anthropics/skills/skills/webapp-testing',
    trustLevel: 'trusted',
    repo: 'anthropics/skills',
    path: 'skills/webapp-testing/SKILL.md',
    tags: ['playwright', 'testing', 'frontend'],
    rawUrl: 'https://raw.githubusercontent.com/anthropics/skills/main/skills/webapp-testing/SKILL.md',
  },
];
