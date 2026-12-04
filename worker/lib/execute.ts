import { ThinkingLevel, Type } from '@google/genai';
import {
  brokerSkillsForBotInputs,
  MANAGER_DECOMPOSITION_SYSTEM_PROMPT,
  normalizeSwarmPlan,
  PERSONA_BY_ID,
  selectPersonaTeamHeuristic,
} from '../../src/warroom/personaCatalog.ts';
import {
  buildAgentSystemPrompt,
  buildPersonaSystemPrompt,
  CHIMERA_ROUTER_SYSTEM_PROMPT,
  classifyPromptHeuristic,
  normalizeRouteDecision,
  selectRelevantSkills,
  shouldPrefetchSwarmPlan,
  shouldRunFullSwarm,
} from '../../src/warroom/taskRouter.ts';
import {
  buildCavemanSystemDirective,
  buildGsdAtomicSpecDirective,
  compressCavemanText,
  headroomSmartCrunch,
  type CavemanLevel,
} from '../../src/warroom/contextOptimizer.ts';
import type {
  DepthMode,
  HermesSkill,
  RealWorkCheck,
  RouteDecision,
  SwarmExecutionPlan,
} from '../../src/warroom/types.ts';
import { MAX_PROMPT_CHARS, type Env } from '../env.ts';
import {
  buildRecordedSpecialistSlice,
  extractFirstCodeBlock,
  streamRecordedDemoExecution,
} from './demo.ts';
import {
  formatFriendlyApiError,
  generateWithFallback,
  getGeminiClient,
  isDemoModeEnabled,
} from './gemini.ts';

export type SendEvent = (event: string, payload: unknown) => void;

type GeneratedText = { text?: string };

function requestManagerPlan(
  env: Env,
  ai: ReturnType<typeof getGeminiClient>,
  prompt: string,
  route?: RouteDecision
): Promise<GeneratedText> {
  const contents = [
    `${prompt ? `USER REQUEST:\n${prompt}` : ''}`,
    route
      ? `Classified workflow: ${route.workflow} (${route.complexity}, ${route.mode} mode).`
      : '',
    'Decompose this request into a root 1-word topic, pick 1-3 relevant managers, and assign ONLY the 2-4 truly relevant specialist personas with crisp 1-word topicWord tags.',
  ]
    .filter(Boolean)
    .join('\n\n');

  return generateWithFallback(env, ai, {
    contents,
    config: {
      systemInstruction: MANAGER_DECOMPOSITION_SYSTEM_PROMPT,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          rootTopic: { type: Type.STRING },
          managers: { type: Type.ARRAY, items: { type: Type.STRING } },
          coordinationNote: { type: Type.STRING },
          assignments: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                personaId: { type: Type.STRING },
                managerId: { type: Type.STRING },
                topicWord: { type: Type.STRING },
                subtask: { type: Type.STRING },
              },
              required: ['personaId', 'managerId', 'topicWord', 'subtask'],
            },
          },
        },
        required: ['rootTopic', 'managers', 'coordinationNote', 'assignments'],
      },
    },
  });
}

/**
 * Multi-agent execution pipeline. Emits SSE events through `sendEvent` (route, plan, skill_broker,
 * node_start, node_done, synthesis_start, deliverable, error). Transport-agnostic.
 */
export async function runExecution(
  env: Env,
  body: Record<string, any>,
  sendEvent: SendEvent,
  isAborted: () => boolean
): Promise<void> {
  const startedAt = Date.now();

  const {
    prompt,
    depthMode,
    enabledSkills,
    memoryFacts,
    conversationHistory,
    optimizerSettings,
  } = body as {
    prompt?: string;
    depthMode?: DepthMode;
    enabledSkills?: HermesSkill[];
    memoryFacts?: string[];
    conversationHistory?: Array<{ role: string; text: string }>;
    optimizerSettings?: {
      cavemanLevel?: CavemanLevel;
      headroomCrunch?: boolean;
      gsdSpecDriven?: boolean;
    };
  };

  const rawUserPrompt = String(prompt ?? '').trim();
  if (!rawUserPrompt) {
    sendEvent('error', { error: 'Enter a prompt or task for ChimeraOps to execute.' });
    return;
  }

  if (rawUserPrompt.length > MAX_PROMPT_CHARS) {
    sendEvent('error', {
      error: `Prompt exceeds maximum length of ${MAX_PROMPT_CHARS} characters.`,
    });
    return;
  }

  const overrideMode: DepthMode | undefined =
    depthMode === 'fast' || depthMode === 'balanced' || depthMode === 'max'
      ? depthMode
      : undefined;

  const safeMemory: string[] = Array.isArray(memoryFacts)
    ? memoryFacts.map((m) => String(m).slice(0, 240)).slice(0, 12)
    : [];
  const safeSkills: HermesSkill[] = Array.isArray(enabledSkills)
    ? enabledSkills.filter((s) => s && typeof s.name === 'string' && s.enabled)
    : [];

  if (isDemoModeEnabled(env)) {
    await streamRecordedDemoExecution({
      rawUserPrompt,
      overrideMode,
      safeSkills,
      sendEvent,
      isAborted,
      startedAt,
    });
    return;
  }

  try {
    const cavemanLevel: CavemanLevel =
      optimizerSettings?.cavemanLevel === 'off' ||
      optimizerSettings?.cavemanLevel === 'lite' ||
      optimizerSettings?.cavemanLevel === 'full' ||
      optimizerSettings?.cavemanLevel === 'ultra'
        ? optimizerSettings.cavemanLevel
        : 'full';
    const useHeadroom = optimizerSettings?.headroomCrunch ?? true;
    const useGsdSpec = optimizerSettings?.gsdSpecDriven ?? true;

    const crunchedPrompt = useHeadroom
      ? headroomSmartCrunch(rawUserPrompt).crunchedText
      : rawUserPrompt;
    const userPrompt =
      cavemanLevel !== 'off'
        ? compressCavemanText(crunchedPrompt, cavemanLevel)
        : crunchedPrompt;

    const cavemanDirective = buildCavemanSystemDirective(cavemanLevel);
    const ai = getGeminiClient(env);

    const recentContext =
      Array.isArray(conversationHistory) && conversationHistory.length > 0
        ? `RECENT CONVERSATION CONTEXT (GSD AUTO-COMPACT):\n${conversationHistory
            .slice(-4)
            .map((m) => `${m.role}: ${String(m.text ?? '').slice(0, 350)}`)
            .join('\n')}\n\n`
        : '';

    // ── STAGE 0: 12-WORKFLOW REQUEST CLASSIFIER ─────────────────────────────
    let route: RouteDecision | null = classifyPromptHeuristic(userPrompt, overrideMode);
    let prefetchedPlan: Promise<
      { response: GeneratedText; error?: never } | { response?: never; error: unknown }
    > | null = null;

    if (!route) {
      const routerRequest = generateWithFallback(env, ai, {
        contents: userPrompt,
        config: {
          systemInstruction: CHIMERA_ROUTER_SYSTEM_PROMPT,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              workflow: { type: Type.STRING },
              complexity: { type: Type.STRING },
              reasoning_required: { type: Type.BOOLEAN },
              estimated_output_tokens: { type: Type.INTEGER },
              language: { type: Type.STRING },
              rationale: { type: Type.STRING },
              refined_prompt: { type: Type.STRING },
            },
            required: [
              'workflow',
              'complexity',
              'reasoning_required',
              'estimated_output_tokens',
              'language',
              'rationale',
            ],
          },
        },
      });
      // For explicit technical build/fix prompts, overlap manager planning with routing.
      // Both model calls and their quality settings stay unchanged; only the wait is shorter.
      if (shouldPrefetchSwarmPlan(userPrompt, overrideMode ?? 'balanced')) {
        prefetchedPlan = requestManagerPlan(env, ai, `${recentContext}${userPrompt}`)
          .then((response) => ({ response }))
          .catch((error: unknown) => ({ error }));
      }
      const routerResp = await routerRequest;
      const parsedRoute = JSON.parse((routerResp.text ?? '{}').trim()) as Record<string, unknown>;
      route = normalizeRouteDecision(parsedRoute, userPrompt, overrideMode);
    }

    if (isAborted()) return;

    const activeSkills =
      route.workflow === 'trivial'
        ? []
        : selectRelevantSkills(safeSkills, route.workflow, userPrompt);

    sendEvent('route', {
      route,
      activeSkills: activeSkills.map((s) => s.name),
      willFanOut: shouldRunFullSwarm(route.workflow, route.mode),
    });

    const effectivePrompt = route.refined_prompt || userPrompt;
    const gsdDirective = useGsdSpec
      ? buildGsdAtomicSpecDirective({
          prompt: effectivePrompt,
          workflow: route.workflow,
        })
      : '';
    const optimizerAppendix = [cavemanDirective, gsdDirective].filter(Boolean).join('\n\n');
    const runFullSwarm = shouldRunFullSwarm(route.workflow, route.mode);

    // ── FAST LANE: Trivial or Fast Mode -> Direct Execution ─────────────────
    if (!runFullSwarm) {
      const fastPlan = selectPersonaTeamHeuristic(effectivePrompt, route.workflow, 'fast');
      const leadNode = fastPlan.assignments[0];
      const leadPersona = PERSONA_BY_ID[leadNode.personaId] ?? PERSONA_BY_ID.senior_manager;

      sendEvent('plan', { plan: fastPlan });

      sendEvent('node_start', {
        nodeId: leadNode.id,
        personaId: leadPersona.id,
        handle: leadPersona.handle,
        topicWord: leadNode.topicWord,
        statusText:
          route.workflow === 'trivial'
            ? `${leadPersona.handle} answering in fast lane (${leadNode.topicWord})...`
            : `${leadPersona.handle} executing ${leadNode.topicWord} in fast lane...`,
      });

      const stageStart = Date.now();
      const baseSystem = buildPersonaSystemPrompt({
        personaBio: leadPersona.bio,
        personaVoice: leadPersona.persona,
        personaHandle: leadPersona.handle,
        topicWord: leadNode.topicWord,
        workflow: route.workflow,
        mode: route.mode,
        activeSkills,
        memoryFacts: safeMemory,
      });
      const directResp = await generateWithFallback(env, ai, {
        contents: `${recentContext}USER REQUEST:\n${effectivePrompt}`,
        config: {
          systemInstruction: optimizerAppendix
            ? `${baseSystem}\n\n${optimizerAppendix}`
            : baseSystem,
          thinkingConfig: {
            thinkingLevel: route.workflow === 'trivial' ? ThinkingLevel.LOW : ThinkingLevel.MEDIUM,
          },
        },
      });

      if (isAborted()) return;

      const finalText = (directResp.text ?? '').trim();
      const stageMs = Date.now() - stageStart;
      const extracted = extractFirstCodeBlock(finalText);

      sendEvent('node_done', {
        nodeId: leadNode.id,
        personaId: leadPersona.id,
        handle: leadPersona.handle,
        topicWord: leadNode.topicWord,
        headline:
          route.workflow === 'trivial'
            ? `Fast lane (${route.shortcut ?? 'trivial'}) answered in ${stageMs}ms`
            : `Completed ${leadNode.topicWord} directly in ${stageMs}ms`,
        summary: finalText.slice(0, 220),
        content: finalText,
        durationMs: stageMs,
        skillApplied: activeSkills[0]?.name,
      });

      sendEvent('deliverable', {
        finalOutput: finalText,
        codeBlock: extracted.code,
        codeLanguage: extracted.language,
        verificationChecks: [
          {
            name: 'Workflow Classifier',
            status: 'pass',
            detail: `Routed to ${route.workflow} (${route.complexity}) · ${route.mode} mode`,
          },
          {
            name: 'Direct Fast-Lane Execution',
            status: 'pass',
            detail: `${leadPersona.handle} delivered answer in ${stageMs}ms without waking unneeded bots`,
          },
        ] satisfies RealWorkCheck[],
        verdict:
          route.workflow === 'trivial'
            ? 'Trivial prompt fast-laned cleanly.'
            : `Completed by ${leadPersona.handle} in fast lane.`,
        totalDurationMs: Date.now() - startedAt,
      });
      return;
    }

    // ── STAGE 1: MANAGER COUNCIL DECOMPOSITION (Select ONLY Relevant Bots) ──
    let swarmPlan: SwarmExecutionPlan;
    try {
      const planResult = prefetchedPlan
        ? await prefetchedPlan
        : { response: await requestManagerPlan(env, ai, `${recentContext}${effectivePrompt}`, route) };
      if (planResult.error) throw planResult.error;
      if (!planResult.response) throw new Error('Manager planning returned no response.');
      const planResp = planResult.response;
      const parsedPlan = JSON.parse((planResp.text ?? '{}').trim()) as Record<string, unknown>;
      swarmPlan = normalizeSwarmPlan(parsedPlan, effectivePrompt, route.workflow, route.mode);
    } catch {
      swarmPlan = selectPersonaTeamHeuristic(effectivePrompt, route.workflow, route.mode);
    }

    if (isAborted()) return;

    // ── STAGE 1.5: @SKILL_BOT MONITORS EACH BOT'S INPUT & SUPPLIES RELEVANT INSTALLED SKILL ──
    const skillSupplies = brokerSkillsForBotInputs(
      swarmPlan.assignments,
      safeSkills,
      effectivePrompt
    );
    swarmPlan.skillSupplies = skillSupplies;

    sendEvent('plan', { plan: swarmPlan });

    if (skillSupplies.length > 0) {
      sendEvent('skill_broker', {
        brokerHandle: '@skill_bot',
        supplies: skillSupplies,
        summary: `@skill_bot monitored ${skillSupplies.length} bot inputs and supplied installed skills: ${skillSupplies
          .map((s) => `${s.targetHandle} ← [${s.suppliedSkillName}]`)
          .join(', ')}`,
      });
    }

    // ── STAGE 2: PARALLEL EXECUTION OF ONLY THE ASSIGNED SPECIALIST BOTS ────
    const specialistOutputs: Array<{
      orderIndex: number;
      personaId: string;
      handle: string;
      name: string;
      topicWord: string;
      subtask: string;
      content: string;
      durationMs: number;
    }> = [];

    await Promise.allSettled(
      swarmPlan.assignments.map(async (node, idx) => {
        const persona = PERSONA_BY_ID[node.personaId] ?? PERSONA_BY_ID.senior_dev;
        const brokered = skillSupplies.find((s) => s.nodeId === node.id);
        const suppliedSkill =
          (brokered
            ? safeSkills.find((s) => s.id === brokered.suppliedSkillId)
            : undefined) ?? activeSkills[idx % Math.max(activeSkills.length, 1)];

        sendEvent('node_start', {
          nodeId: node.id,
          personaId: persona.id,
          handle: persona.handle,
          topicWord: node.topicWord,
          statusText: `${persona.handle} working on ${node.topicWord}${
            suppliedSkill ? ` (supplied [${suppliedSkill.name}] by @skill_bot)` : ''
          }...`,
        });

        const tNode = Date.now();
        let content = '';
        try {
          const botResp = await generateWithFallback(env, ai, {
            contents: [
              `${recentContext}OVERALL USER REQUEST:\n${effectivePrompt}`,
              `YOUR ASSIGNED TOPIC SLICE (${node.topicWord}):\n${node.subtask}`,
              `COORDINATING MANAGER(S): ${swarmPlan.managers.map((m) => PERSONA_BY_ID[m]?.handle ?? `@${m}`).join(', ')}`,
              brokered
                ? `SUPPLIED BY @skill_bot (Hermes Skill Broker): ${brokered.matchReason}`
                : '',
              'Deliver concrete, complete work strictly for your assigned slice (real code, schema, rubric, architecture, public sentiment, or verification matrix — zero filler, zero placeholders).',
            ]
              .filter(Boolean)
              .join('\n\n'),
            config: {
              systemInstruction: buildPersonaSystemPrompt({
                personaBio: persona.bio,
                personaVoice: persona.persona,
                personaHandle: persona.handle,
                topicWord: node.topicWord,
                workflow: route.workflow,
                mode: route.mode,
                activeSkills: suppliedSkill ? [suppliedSkill] : activeSkills.slice(0, 1),
                memoryFacts: safeMemory,
              }),
              thinkingConfig: {
                thinkingLevel: route.mode === 'max' ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
              },
            },
          });
          content = (botResp.text ?? '').trim();
        } catch {
          sendEvent('mode', {
            mode: 'recorded_replay',
            label: 'RECORDED REPLAY · specialist fallback',
          });
          content = buildRecordedSpecialistSlice({
            personaId: persona.id,
            handle: persona.handle,
            topicWord: node.topicWord,
            subtask: node.subtask,
            userPrompt: rawUserPrompt,
          });
        }

        if (isAborted()) return;
        const durationMs = Date.now() - tNode;

        specialistOutputs.push({
          orderIndex: idx,
          personaId: persona.id,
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
          skillApplied: suppliedSkill?.name,
          skillBrokerReason: brokered?.matchReason,
        });
      })
    );

    if (isAborted()) return;

    // Sort specialistOutputs deterministically in original assignment order
    specialistOutputs.sort((a, b) => a.orderIndex - b.orderIndex);

    // ── STAGE 3: MANAGER COUNCIL SYNTHESIS & VERIFICATION ───────────────────
    const managerHandles = swarmPlan.managers
      .map((m) => PERSONA_BY_ID[m]?.handle ?? `@${m}`)
      .join(' + ');

    sendEvent('synthesis_start', {
      managers: swarmPlan.managers,
      handle: managerHandles,
      statusText: `${managerHandles} reviewing ${specialistOutputs.length} specialist outputs & synthesizing final solution...`,
    });

    const tSynth = Date.now();
    const contributionsBlock = specialistOutputs
      .map(
        (o) =>
          `### ${o.handle} (${o.name}) — Topic: ${o.topicWord}\nTask: ${o.subtask}\n\n${o.content}`
      )
      .join('\n\n---\n\n');

    const synthResp = await generateWithFallback(env, ai, {
      contents: [
        `ORIGINAL USER REQUEST:\n${effectivePrompt}`,
        `MANAGER COUNCIL: ${managerHandles}`,
        `SPECIALIST DELIVERABLES TO MERGE & VERIFY:\n${contributionsBlock}`,
        'Synthesize ONE cohesive, complete, verified final solution merging every specialist’s best work without duplication, contradictions, or AI filler. Return strict JSON with finalOutput (complete clean Markdown with full fenced code blocks where applicable), verdictSummary (1 sentence), and checks (3-4 concrete verification checks across the specialist deliverables).',
      ].join('\n\n'),
      config: {
        systemInstruction: buildAgentSystemPrompt({
          workflow: route.workflow,
          role: 'reviewer',
          mode: route.mode,
          activeSkills,
          memoryFacts: safeMemory,
        }),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            finalOutput: { type: Type.STRING },
            verdictSummary: { type: Type.STRING },
            checks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  status: { type: Type.STRING },
                  detail: { type: Type.STRING },
                },
                required: ['name', 'status', 'detail'],
              },
            },
          },
          required: ['finalOutput', 'verdictSummary', 'checks'],
        },
      },
    });

    if (isAborted()) return;

    const synthMs = Date.now() - tSynth;
    let finalOutput = contributionsBlock;
    let verdictSummary = `Synthesized by ${managerHandles} across ${specialistOutputs.length} specialists.`;
    let checks: RealWorkCheck[] = [];

    try {
      const parsedSynth = JSON.parse((synthResp.text ?? '{}').trim()) as {
        finalOutput?: string;
        verdictSummary?: string;
        checks?: Array<{ name?: string; status?: string; detail?: string }>;
      };
      if (parsedSynth.finalOutput?.trim()) {
        finalOutput = parsedSynth.finalOutput.trim();
      }
      if (parsedSynth.verdictSummary?.trim()) {
        verdictSummary = parsedSynth.verdictSummary.trim();
      }
      checks = (parsedSynth.checks ?? []).slice(0, 6).map((c) => ({
        name: String(c.name ?? 'Council check'),
        status: c.status === 'fail' ? 'fail' : c.status === 'warn' ? 'warn' : 'pass',
        detail: String(c.detail ?? 'Verified'),
      }));
    } catch {
      const rawText = (synthResp.text ?? '').trim();
      if (rawText) finalOutput = rawText;
      checks = specialistOutputs.map((o) => ({
        name: `${o.handle} · ${o.topicWord}`,
        status: 'pass',
        detail: `Delivered ${o.topicWord.toLowerCase()} stream in ${o.durationMs}ms`,
      }));
    }

    const extracted = extractFirstCodeBlock(finalOutput);
    const diffMatch = finalOutput.match(/```diff\n([\s\S]*?)```/);

    sendEvent('node_done', {
      nodeId: 'synthesis',
      personaId: swarmPlan.managers[0] ?? 'senior_manager',
      handle: managerHandles,
      topicWord: 'SYNTHESIS',
      headline: `Council synthesized & verified solution (${synthMs}ms)`,
      summary: verdictSummary,
      content: finalOutput,
      durationMs: synthMs,
      checks,
      skillApplied: activeSkills.find((s) => s.name.includes('review'))?.name,
    });

    sendEvent('deliverable', {
      finalOutput,
      codeBlock: extracted.code,
      codeLanguage: extracted.language,
      unifiedDiff: diffMatch ? diffMatch[1].trim() : undefined,
      verificationChecks: checks,
      verdict: verdictSummary,
      totalDurationMs: Date.now() - startedAt,
    });
  } catch (err: unknown) {
    // Graceful fallback to Deterministic Demo Replay if live model call fails
    if (!isAborted()) {
      await streamRecordedDemoExecution({
        rawUserPrompt,
        overrideMode,
        safeSkills,
        sendEvent,
        isAborted,
        startedAt,
        fallbackReason: formatFriendlyApiError(err, 'Live model unavailable'),
      });
    }
  }
}
