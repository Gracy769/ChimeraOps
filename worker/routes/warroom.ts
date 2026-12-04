import { Hono } from 'hono';
import type { AppEnv } from '../env.ts';
import { Type } from '@google/genai';
import { streamSSE } from 'hono/streaming';
import { MAX_PROMPT_CHARS } from '../env.ts';
import { runExecution } from '../lib/execute.ts';
import { generateWithFallback, getGeminiClient, isDemoModeEnabled } from '../lib/gemini.ts';
import { readBody } from '../lib/http.ts';
import { rateLimitMiddleware } from '../lib/rateLimit.ts';
import { buildCacheKey, SemanticCache, type CachedEvent } from '../services/semanticCache.ts';

const app = new Hono<AppEnv>();

/** SSE comment frames keep proxies and browsers from closing an idle stream. */
let heartbeatMs = 15_000;
export function setSseHeartbeatMsForTests(ms: number): void {
  heartbeatMs = ms;
}


/**
 * Streaming Multi-Agent Execution Endpoint (SSE).
 * Wire format per event: `event: <name>\ndata: <json>\n\n` (parsed by src/App.tsx).
 * Falls back to deterministic Demo Replay when DEMO_MODE=true or neither AI key is configured.
 */
app.post('/api/warroom/execute-stream', rateLimitMiddleware, async (c) => {
  const env = c.env;
  const body = await readBody(c);

  return streamSSE(c, async (stream) => {
    let aborted = false;
    stream.onAbort(() => {
      aborted = true;
    });

    // Serialize writes so events keep their emit order.
    let chain: Promise<unknown> = Promise.resolve();
    const sendEvent = (event: string, payload: unknown) => {
      if (aborted) return;
      chain = chain
        .then(() => stream.writeSSE({ event, data: JSON.stringify(payload) }))
        .catch(() => {
          aborted = true;
        });
    };

    const heartbeat = setInterval(() => {
      if (aborted) return;
      chain = chain.then(() => stream.write(': keep-alive\n\n')).catch(() => {
        aborted = true;
      });
    }, heartbeatMs);

    const live = !isDemoModeEnabled(env);
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const cache = new SemanticCache(env?.KV);
    const key = prompt
      ? await buildCacheKey({
          prompt,
          depthMode: typeof body.depthMode === 'string' ? body.depthMode : undefined,
          skills: Array.isArray(body.enabledSkills)
            ? body.enabledSkills.filter((x: any) => x?.enabled).map((x: any) => String(x.name))
            : [],
          memoryFacts: Array.isArray(body.memoryFacts) ? body.memoryFacts.map(String) : [],
          // Both change the model input (see runExecution), so both belong in the key.
          extra: {
            history: Array.isArray(body.conversationHistory)
              ? body.conversationHistory.map((h: any) => [String(h?.role ?? ''), String(h?.text ?? '')])
              : [],
            optimizer: body.optimizerSettings ?? null,
          },
        })
      : null;

    try {
      if (live && key) {
        const hit = await cache.lookup(key);
        if (hit) {
          sendEvent('mode', { mode: 'live', label: 'LIVE (CACHED)' });
          sendEvent('cache_hit', {
            kind: cache.kind,
            storedAt: hit.storedAt,
            semantic: false,
            note: 'Exact match on a normalized prompt. No model call was made.',
          });
          for (const e of hit.events) sendEvent(e.event, e.payload);
          return;
        }
        sendEvent('mode', { mode: 'live', label: 'LIVE' });
      }

      // Record events so a clean live run can be cached. A recorded replay is never cached.
      const recorded: CachedEvent[] = [];
      let sawRecordedReplay = false;
      let sawError = false;
      let sawDeliverable = false;
      await runExecution(
        env,
        body,
        (event, payload) => {
          if (event === 'mode') {
            if ((payload as { mode?: string }).mode === 'recorded_replay') sawRecordedReplay = true;
          } else {
            recorded.push({ event, payload });
            if (event === 'error') sawError = true;
            if (event === 'deliverable') sawDeliverable = true;
          }
          sendEvent(event, payload);
        },
        () => aborted
      );
      if (live && key && sawDeliverable && !sawError && !sawRecordedReplay && !aborted) {
        await cache.store(key, prompt, recorded);
      }
    } finally {
      clearInterval(heartbeat);
      await chain;
    }
  });
});

app.post('/api/warroom/analyze', rateLimitMiddleware, async (c) => {
  const env = c.env;
  const body = await readBody(c);
  const {
    incidentTitle,
    affectedFile,
    stackTrace,
    unifiedDiff,
    enabledSkills,
    sandboxSummary,
  } = body;

  if (!incidentTitle || !stackTrace) {
    return c.json({ error: 'Missing incident context for War Room audit.' }, 400);
  }

  const demoFallbackPayload = {
    rootCauseBrief: `Unchecked nested property dereference in ${affectedFile || 'service handler'} triggered by missing payload profile under concurrent load.`,
    patchVerificationNote:
      'Surgical nullish-coalescing guard and schema fallback verified against regression probes without expanding blast radius.',
    executiveSummary: `3:00 AM Summary: ${incidentTitle} was isolated to ${affectedFile || 'the target service'} and patched with an atomic guard; checkout/API probes are green.`,
    hardeningAction:
      'Enforce runtime Zod schema validation at the ingress boundary and keep the regression test in CI.',
    demoMode: true,
    mode: 'recorded_replay',
  };

  if (isDemoModeEnabled(env)) {
    return c.json(demoFallbackPayload);
  }

  try {
    const ai = getGeminiClient(env);

    const response = await generateWithFallback(env, ai, {
      contents: [
        `Incident: ${incidentTitle}`,
        `File: ${affectedFile}`,
        `Stack Trace:\n${stackTrace}`,
        `Proposed Unified Diff:\n${unifiedDiff}`,
        `Loaded Hermes Skills: ${(enabledSkills ?? []).join(', ') || 'None'}`,
        `Sandbox Regression Results: ${sandboxSummary || 'Pending sandbox run'}`,
      ].join('\n\n'),
      config: {
        systemInstruction:
          'You are the Senior Peer-Reviewer inside ChimeraOps AI War Room. Produce a razor-sharp, plain-English 4-field engineering audit verifying the root cause, patch safety, non-technical executive summary for a founder waking up at 3:00 AM, and one concrete follow-up hardening step. Keep every field concise (1-2 sentences).',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            rootCauseBrief: { type: Type.STRING },
            patchVerificationNote: { type: Type.STRING },
            executiveSummary: { type: Type.STRING },
            hardeningAction: { type: Type.STRING },
          },
          required: [
            'rootCauseBrief',
            'patchVerificationNote',
            'executiveSummary',
            'hardeningAction',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return c.json(parsed);
  } catch (err) {
    console.error('AI audit failed:', err);
    return c.json({ error: 'AI audit failed. No recorded fallback was substituted.' }, 502);
  }
});

app.post('/api/warroom/diagnose', rateLimitMiddleware, async (c) => {
  const env = c.env;
  const body = await readBody(c);
  const { bugDescription, stackTrace, memoryFacts } = body;
  if (!bugDescription && !stackTrace) {
    return c.json({ error: 'Provide a bug description or stack trace to diagnose.' }, 400);
  }

  const demoDiagnosis = {
    title: String(bugDescription || 'Custom Production Exception').slice(0, 64),
    affectedFile: 'src/services/runtimeHandler.ts',
    affectedLine: 48,
    rootCauseSummary:
      'Unvalidated upstream payload field dereferenced before null/schema guard check.',
    fixRationale:
      'Introduce explicit nullish fallback and early schema assertion before invoking downstream transaction logic.',
    unifiedDiff: [
      '--- a/src/services/runtimeHandler.ts',
      '+++ b/src/services/runtimeHandler.ts',
      '@@ -45,4 +45,6 @@ export async function handleRequest(payload: Record<string, unknown>) {',
      '-  return processRecord(payload.profile.id);',
      '+  const profile = (payload?.profile as { id?: string } | undefined) ?? { id: "fallback-id" };',
      '+  return processRecord(profile.id ?? "fallback-id");',
      ' }',
    ].join('\n'),
    plainEnglishReport:
      'Isolated the crash to an unguarded nested property access and generated a minimal 2-line defensive patch.',
    reviewerNotes: 'Verified minimal diff blast radius and zero placeholder TODOs.',
    demoMode: true,
    mode: 'recorded_replay',
  };

  if (isDemoModeEnabled(env)) {
    return c.json(demoDiagnosis);
  }

  try {
    const ai = getGeminiClient(env);

    const response = await generateWithFallback(env, ai, {
      contents: [
        `User Incident Report:\n${String(bugDescription || '').slice(0, MAX_PROMPT_CHARS)}`,
        `Raw Stack Trace / Logs:\n${String(stackTrace || 'Not provided').slice(0, MAX_PROMPT_CHARS)}`,
        `Team Memory Guardrails:\n${(memoryFacts ?? []).join('\n') || 'None'}`,
      ].join('\n\n'),
      config: {
        systemInstruction:
          'You are the ChimeraOps Autonomous War Room (@investigator + @fixer + @reviewer). Diagnose the user-submitted production bug or stack trace and produce a surgical, minimal unified diff, concise root cause, plain-English 3:00 AM summary, and review verification notes.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            affectedFile: { type: Type.STRING },
            affectedLine: { type: Type.INTEGER },
            rootCauseSummary: { type: Type.STRING },
            fixRationale: { type: Type.STRING },
            unifiedDiff: { type: Type.STRING },
            plainEnglishReport: { type: Type.STRING },
            reviewerNotes: { type: Type.STRING },
          },
          required: [
            'title',
            'affectedFile',
            'affectedLine',
            'rootCauseSummary',
            'fixRationale',
            'unifiedDiff',
            'plainEnglishReport',
            'reviewerNotes',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return c.json(parsed);
  } catch (err) {
    console.error('AI diagnosis failed:', err);
    return c.json({ error: 'AI diagnosis failed. No recorded fallback was substituted.' }, 502);
  }
});

app.post('/api/warroom/chat', rateLimitMiddleware, async (c) => {
  const env = c.env;
  const body = await readBody(c);
  const {
    message,
    incidentTitle,
    affectedFile,
    currentStage,
    livePatched,
    memoryFacts,
  } = body;

  if (!message || typeof message !== 'string') {
    return c.json({ error: 'Please enter a message for the Chimera Orchestrator.' }, 400);
  }

  const demoChatReply = {
    reply: `Chimera Core acknowledged "${message.slice(0, 80)}". Routed context for ${incidentTitle || 'active session'} (${affectedFile || 'workspace'}) across the specialist swarm.`,
    assignedAgent: currentStage || 'investigator',
    dispatchNote: 'RECORDED REPLAY: pre-written reply, not generated by a model. Configure OpenRouter or Gemini for live chat.',
    demoMode: true,
  };

  if (isDemoModeEnabled(env)) {
    return c.json({ ...demoChatReply, mode: 'recorded_replay' });
  }

  const cache = new SemanticCache(env?.KV);
  const cacheKey = await buildCacheKey({
    prompt: `chat|${incidentTitle ?? ''}|${currentStage ?? ''}|${message}`,
    memoryFacts: Array.isArray(memoryFacts) ? memoryFacts.map(String) : [],
    // Every context field sent to the model below.
    extra: { affectedFile: affectedFile ?? null, livePatched: Boolean(livePatched) },
  });
  const hit = await cache.lookup(cacheKey);
  if (hit) {
    const reply = hit.events[0]?.payload as Record<string, unknown> | undefined;
    if (reply) return c.json({ ...reply, mode: 'live', cached: true, cacheKind: cache.kind });
  }

  try {
    const ai = getGeminiClient(env);

    const response = await generateWithFallback(env, ai, {
      contents: [
        `User message: ${message.slice(0, MAX_PROMPT_CHARS)}`,
        `Active Incident: ${incidentTitle || 'Checkout Crash'} (${affectedFile || 'checkoutService.ts'})`,
        `Current Swarm Stage: ${currentStage || 'investigator'} | Live Patched: ${Boolean(livePatched)}`,
        `Persistent Memory Facts:\n${(memoryFacts ?? []).join('\n') || 'None'}`,
      ].join('\n\n'),
      config: {
        systemInstruction:
          'You are the ChimeraOps Monster Orchestrator coordinating four specialist AI teammates (@investigator, @fixer, @tester, @reviewer) across OpenDots approval gates, Rakazo BYOM routing, Hermes skills, Neon Postgres branches, and Redis Semantic Cache. Reply concisely in plain, confident engineering prose (2-3 sentences max) explaining how you distributed or answered the user request.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            assignedAgent: { type: Type.STRING },
            dispatchNote: { type: Type.STRING },
          },
          required: ['reply', 'assignedAgent', 'dispatchNote'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    await cache.store(cacheKey, message, [{ event: 'chat', payload: parsed }]);
    return c.json({ ...parsed, mode: 'live', cached: false });
  } catch {
    return c.json({ ...demoChatReply, mode: 'recorded_replay' });
  }
});
export default app;
