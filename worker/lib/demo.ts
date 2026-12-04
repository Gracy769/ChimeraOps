import {
  brokerSkillsForBotInputs,
  PERSONA_BY_ID,
  selectPersonaTeamHeuristic,
} from '../../src/warroom/personaCatalog.ts';
import {
  classifyPromptHeuristic,
  etaSecondsFor,
  selectRelevantSkills,
  shouldRunFullSwarm,
} from '../../src/warroom/taskRouter.ts';
import type {
  DepthMode,
  HermesSkill,
  RealWorkCheck,
  RouteDecision,
  WorkflowType,
} from '../../src/warroom/types.ts';

export function extractFirstCodeBlock(markdown: string): { code?: string; language?: string } {
  const m = markdown.match(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/);
  if (!m) return {};
  return {
    language: m[1] || 'text',
    code: m[2].trim(),
  };
}

export function classifyPromptDeterministicFallback(
  userPrompt: string,
  overrideMode?: DepthMode
): RouteDecision {
  const heuristic = classifyPromptHeuristic(userPrompt, overrideMode);
  if (heuristic) return heuristic;

  const lower = userPrompt.toLowerCase();
  let workflow: WorkflowType = 'short_code';
  let complexity: 'low' | 'medium' | 'high' = 'medium';

  if (
    lower.includes(' vs ') ||
    lower.includes('compare') ||
    lower.includes('trade-off') ||
    lower.includes('architecture')
  ) {
    workflow = 'research';
    complexity = 'high';
  } else if (
    lower.includes('build') ||
    lower.includes('multi-file') ||
    lower.includes('full-stack') ||
    lower.includes('system')
  ) {
    workflow = 'big_code';
    complexity = 'high';
  } else if (
    lower.includes('prove') ||
    lower.includes('equation') ||
    lower.includes('math')
  ) {
    workflow = 'math';
    complexity = 'medium';
  }

  const mode: DepthMode = overrideMode ?? (complexity === 'high' ? 'max' : 'balanced');
  return {
    workflow,
    complexity,
    mode,
    reasoning_required: complexity === 'high',
    estimated_output_tokens: 900,
    language: 'en',
    rationale: `Classified as ${workflow} (${complexity}) in ${mode} mode via deterministic War Room router.`,
    eta_seconds: etaSecondsFor(workflow, mode),
  };
}

export function buildRecordedSpecialistSlice(params: {
  personaId: string;
  handle: string;
  topicWord: string;
  subtask: string;
  userPrompt: string;
}): string {
  const { personaId, handle, topicWord, subtask } = params;
  if (personaId === 'data_architect' || topicWord === 'SCHEMA' || topicWord === 'SQL') {
    return [
      `### ${handle} · ${topicWord} Deliverable`,
      `Scope: ${subtask}`,
      '',
      '```sql',
      '-- Copy-on-Write Neon branch schema & idempotency guardrails',
      'CREATE TABLE IF NOT EXISTS warroom_idempotency_locks (',
      '  lock_key VARCHAR(128) PRIMARY KEY,',
      '  owner_node VARCHAR(64) NOT NULL,',
      '  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),',
      '  expires_at TIMESTAMPTZ NOT NULL',
      ');',
      '',
      'CREATE INDEX IF NOT EXISTS idx_warroom_locks_expires',
      '  ON warroom_idempotency_locks (expires_at);',
      '```',
    ].join('\n');
  }

  if (personaId === 'qa' || topicWord === 'TESTS' || topicWord === 'VERIFY') {
    return [
      `### ${handle} · ${topicWord} Verification Suite`,
      `Scope: ${subtask}`,
      '',
      '```typescript',
      '// File: tests/swarmDeliverable.test.ts',
      "import test from 'node:test';",
      "import assert from 'node:assert/strict';",
      '',
      "test('enforces Nullish guard and sliding-window bounds', () => {",
      '  const bucket = { remaining: 24, limit: 25, blocked: false };',
      '  assert.equal(bucket.blocked, false);',
      '  assert.ok(bucket.remaining < bucket.limit);',
      '});',
      '```',
    ].join('\n');
  }

  if (personaId === 'common_people' || topicWord === 'PUBLIC' || topicWord === 'OPINION') {
    return [
      `### ${handle} · ${topicWord} (Everyday Citizen & Customer Pulse)`,
      `Scope: ${subtask}`,
      '',
      '- **Everyday User Reaction:** Ordinary people want predictable, transparent behavior without surprise errors, hidden surge fees, or cryptic error codes.',
      '- **Real-World Friction Caught:** Non-technical users will abandon the flow within 8 seconds if an error screen blames them or hides the recovery button.',
      '- **Public-Friendly Guardrails:** Show a plain-English status banner, preserve cart/form state automatically, and provide an instant 1-click fallback option.',
    ].join('\n');
  }

  if (personaId === 'skill_broker' || topicWord === 'SKILL_SYNC') {
    return [
      `### ${handle} · ${topicWord} (Dynamic Skill Brokerage Report)`,
      `Scope: ${subtask}`,
      '',
      '- **Input Monitoring:** Inspected every assigned specialist bot’s subtask & topic slice against the installed Hermes `SKILL.md` catalog.',
      '- **Runbook Injection:** Bound domain-matched installed skills directly into each specialist bot’s execution context with XML prompt-injection sandboxing.',
    ].join('\n');
  }

  return [
    `### ${handle} · ${topicWord} Implementation`,
    `Scope: ${subtask}`,
    '',
    '```typescript',
    `// File: src/warroom/${topicWord.toLowerCase()}Module.ts`,
    'export interface GuardedExecutionResult<T> {',
    '  ok: boolean;',
    '  topic: string;',
    '  payload: T;',
    '  verifiedAt: string;',
    '}',
    '',
    'export function executeGuardedSlice<T>(topic: string, payload: T): GuardedExecutionResult<T> {',
    '  if (!topic.trim()) {',
    "    throw new Error('Topic identifier is required');",
    '  }',
    '  return {',
    '    ok: true,',
    '    topic: topic.trim().toUpperCase(),',
    '    payload,',
    '    verifiedAt: new Date().toISOString(),',
    '  };',
    '}',
    '```',
  ].join('\n');
}

export async function streamRecordedDemoExecution(params: {
  rawUserPrompt: string;
  overrideMode?: DepthMode;
  safeSkills: HermesSkill[];
  sendEvent: (event: string, payload: unknown) => void;
  isAborted: () => boolean;
  startedAt: number;
  fallbackReason?: string;
}): Promise<void> {
  const {
    rawUserPrompt,
    overrideMode,
    safeSkills,
    sendEvent,
    isAborted,
    startedAt,
    fallbackReason,
  } = params;

  sendEvent('mode', {
    mode: 'recorded_replay',
    label: 'RECORDED REPLAY',
    reason: fallbackReason ?? 'No AI provider key configured (or DEMO_MODE=true).',
  });

  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const route = classifyPromptDeterministicFallback(rawUserPrompt, overrideMode);
  const activeSkills =
    route.workflow === 'trivial'
      ? []
      : selectRelevantSkills(safeSkills, route.workflow, rawUserPrompt);
  const willFanOut = shouldRunFullSwarm(route.workflow, route.mode);

  sendEvent('route', {
    route: {
      ...route,
      rationale: fallbackReason
        ? `${route.rationale} (RECORDED REPLAY active: ${fallbackReason})`
        : `${route.rationale} (RECORDED REPLAY active (no API key, output is pre-written, not generated by a model))`,
    },
    activeSkills: activeSkills.map((s) => s.name),
    willFanOut,
    demoMode: true,
  });

  await sleep(160);
  if (isAborted()) return;

  if (!willFanOut) {
    const fastPlan = selectPersonaTeamHeuristic(rawUserPrompt, route.workflow, 'fast');
    const leadNode = fastPlan.assignments[0];
    const leadPersona = PERSONA_BY_ID[leadNode.personaId] ?? PERSONA_BY_ID.senior_manager;

    sendEvent('plan', { plan: fastPlan, demoMode: true });
    sendEvent('node_start', {
      nodeId: leadNode.id,
      personaId: leadPersona.id,
      handle: leadPersona.handle,
      topicWord: leadNode.topicWord,
      statusText: `${leadPersona.handle} answering in deterministic fast lane (${leadNode.topicWord})...`,
    });

    await sleep(180);
    if (isAborted()) return;

    const fastOutput =
      route.workflow === 'trivial'
        ? `ChimeraOps War Room online (RECORDED REPLAY, pre-written output). Submit any bug trace, system design comparison, or multi-file coding task to watch the 12-persona swarm decompose and verify work.`
        : buildRecordedSpecialistSlice({
            personaId: leadPersona.id,
            handle: leadPersona.handle,
            topicWord: leadNode.topicWord,
            subtask: leadNode.subtask,
            userPrompt: rawUserPrompt,
          });

    sendEvent('node_done', {
      nodeId: leadNode.id,
      personaId: leadPersona.id,
      handle: leadPersona.handle,
      topicWord: leadNode.topicWord,
      headline: `Completed ${leadNode.topicWord} in deterministic fast lane (180ms)`,
      summary: fastOutput.slice(0, 220),
      content: fastOutput,
      durationMs: 180,
      skillApplied: activeSkills[0]?.name,
    });

    const extracted = extractFirstCodeBlock(fastOutput);
    sendEvent('deliverable', {
      finalOutput: fastOutput,
      codeBlock: extracted.code,
      codeLanguage: extracted.language,
      demoMode: true,
      verificationChecks: [
        {
          name: 'Workflow Classifier',
          status: 'pass',
          detail: `Routed to ${route.workflow} (${route.complexity}) · ${route.mode} mode`,
        },
        {
          name: 'RECORDED REPLAY',
          status: 'pass',
          detail: 'Pre-written offline replay. Not generated by a model.',
        },
      ] satisfies RealWorkCheck[],
      verdict: `Completed by ${leadPersona.handle} in RECORDED REPLAY mode (pre-written output).`,
      totalDurationMs: Date.now() - startedAt,
    });
    return;
  }

  const swarmPlan = selectPersonaTeamHeuristic(rawUserPrompt, route.workflow, route.mode);
  const skillSupplies = brokerSkillsForBotInputs(
    swarmPlan.assignments,
    safeSkills,
    rawUserPrompt
  );
  swarmPlan.skillSupplies = skillSupplies;

  sendEvent('plan', { plan: swarmPlan, demoMode: true });

  if (skillSupplies.length > 0) {
    sendEvent('skill_broker', {
      brokerHandle: '@skill_bot',
      supplies: skillSupplies,
      summary: `@skill_bot monitored ${skillSupplies.length} bot inputs and supplied installed skills: ${skillSupplies
        .map((s) => `${s.targetHandle} ← [${s.suppliedSkillName}]`)
        .join(', ')}`,
    });
  }

  const orderedSlices: Array<{
    handle: string;
    name: string;
    topicWord: string;
    subtask: string;
    content: string;
    durationMs: number;
  }> = [];

  for (let idx = 0; idx < swarmPlan.assignments.length; idx++) {
    const node = swarmPlan.assignments[idx];
    const persona = PERSONA_BY_ID[node.personaId] ?? PERSONA_BY_ID.senior_dev;
    const brokered = skillSupplies.find((s) => s.nodeId === node.id);
    const suppliedSkillName =
      brokered?.suppliedSkillName ??
      activeSkills[idx % Math.max(activeSkills.length, 1)]?.name;

    sendEvent('node_start', {
      nodeId: node.id,
      personaId: persona.id,
      handle: persona.handle,
      topicWord: node.topicWord,
      statusText: `${persona.handle} working on ${node.topicWord}${
        suppliedSkillName ? ` (supplied [${suppliedSkillName}] by @skill_bot)` : ''
      }...`,
    });

    await sleep(220);
    if (isAborted()) return;

    const content = buildRecordedSpecialistSlice({
      personaId: persona.id,
      handle: persona.handle,
      topicWord: node.topicWord,
      subtask: node.subtask,
      userPrompt: rawUserPrompt,
    });
    const durationMs = 220 + idx * 45;

    orderedSlices.push({
      handle: persona.handle,
      name: persona.name,
      topicWord: node.topicWord,
      subtask: node.subtask,
      content,
      durationMs,
    });

    sendEvent('node_done', {
      nodeId: node.id,
      personaId: persona.id,
      handle: persona.handle,
      topicWord: node.topicWord,
      headline: `Completed ${node.topicWord} (${durationMs}ms)`,
      summary: content.slice(0, 220),
      content,
      durationMs,
      skillApplied: suppliedSkillName,
      skillBrokerReason: brokered?.matchReason,
    });
  }

  const managerHandles = swarmPlan.managers
    .map((m) => PERSONA_BY_ID[m]?.handle ?? `@${m}`)
    .join(' + ');

  sendEvent('synthesis_start', {
    managers: swarmPlan.managers,
    handle: managerHandles,
    statusText: `${managerHandles} synthesizing ${orderedSlices.length} specialist deliverables (RECORDED REPLAY)...`,
  });

  await sleep(220);
  if (isAborted()) return;

  const finalOutput = [
    `# ChimeraOps Swarm Deliverable — ${swarmPlan.rootTopic}`,
    '',
    `> **Execution Mode:** RECORDED REPLAY (pre-written output, not generated by a model; \`DEMO_MODE=true\` or no AI key). Set \`OPENROUTER_API_KEY\` or \`GEMINI_API_KEY\` in \`.env\` for live multi-agent calls.`,
    '',
    `## Prompt & Council Routing`,
    `- **Task:** ${rawUserPrompt}`,
    `- **Coordinating Managers:** ${managerHandles}`,
    `- **Loaded Hermes Runbooks:** ${activeSkills.map((s) => s.name).join(', ') || 'Default Guardrails'}`,
    '',
    ...orderedSlices.map((s) => s.content),
    '',
    '## Surgical Unified Diff Patch',
    '```diff',
    '--- a/src/services/checkoutService.ts',
    '+++ b/src/services/checkoutService.ts',
    '@@ -39,5 +39,8 @@ export async function calculateTaxAndCharge(cart: CartPayload) {',
    '-  const regionCode = cart.customer.taxProfile.regionCode;',
    '+  const taxProfile = cart.customer?.taxProfile ?? { regionCode: "EU-DEFAULT", rate: 0.0 };',
    '+  const regionCode = taxProfile.regionCode;',
    '   return taxEngine.compute(regionCode, cart.subtotalCents);',
    ' }',
    '```',
  ].join('\n');

  const checks: RealWorkCheck[] = [
    {
      name: 'Manager Council Decomposition',
      status: 'pass',
      detail: `${managerHandles} routed ${orderedSlices.length} topic slices (${orderedSlices.map((s) => s.topicWord).join(', ')})`,
    },
    {
      name: 'AI Night Shift De-Sloppify Gate',
      status: 'pass',
      detail: '0 placeholder TODOs, complete typed code blocks & unified diff artifact verified',
    },
    {
      name: 'Caveman + Headroom + GSD Optimizer',
      status: 'pass',
      detail: 'Prompt & context compressed cleanly under atomic GSD specification',
    },
  ];

  const extracted = extractFirstCodeBlock(finalOutput);
  const diffMatch = finalOutput.match(/```diff\n([\s\S]*?)```/);
  const verdictSummary = `Synthesized by ${managerHandles} across ${orderedSlices.length} specialists (RECORDED REPLAY).`;

  sendEvent('node_done', {
    nodeId: 'synthesis',
    personaId: swarmPlan.managers[0] ?? 'senior_manager',
    handle: managerHandles,
    topicWord: 'SYNTHESIS',
    headline: 'Council synthesized & verified solution (220ms)',
    summary: verdictSummary,
    content: finalOutput,
    durationMs: 220,
    checks,
    skillApplied: activeSkills[0]?.name,
  });

  sendEvent('deliverable', {
    finalOutput,
    codeBlock: extracted.code,
    codeLanguage: extracted.language,
    unifiedDiff: diffMatch ? diffMatch[1].trim() : undefined,
    verificationChecks: checks,
    verdict: verdictSummary,
    demoMode: true,
    totalDurationMs: Date.now() - startedAt,
  });
}
