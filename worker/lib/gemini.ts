import { GoogleGenAI } from '@google/genai';
import { getFallbackModel, getPrimaryModel, type Env } from '../env.ts';

type TextResponse = { text?: string };
type GenerateRequest = {
  contents: string;
  config?: Record<string, unknown>;
};

function validKey(value: string | undefined): boolean {
  const key = (value ?? '').trim();
  return Boolean(key) && key !== 'MY_GEMINI_API_KEY';
}

export type AIProvider = 'openrouter' | 'gemini' | 'none';

// Keep a stalled upstream model from leaving the SSE run in a permanent "Working" state.
const AI_REQUEST_TIMEOUT_MS = 45_000;

/** OpenRouter is the preferred provider when configured; direct Gemini remains the fallback. */
export function getAIProvider(env: Env): AIProvider {
  if (String(env.DEMO_MODE ?? '').toLowerCase() === 'true') return 'none';
  if (validKey(env.OPENROUTER_API_KEY)) return 'openrouter';
  if (validKey(env.GEMINI_API_KEY)) return 'gemini';
  return 'none';
}

export function isDemoModeEnabled(env: Env): boolean {
  return getAIProvider(env) === 'none';
}

/** A null client is valid when OpenRouter is the configured provider. */
export function getGeminiClient(env: Env): GoogleGenAI | null {
  const apiKey = (env.GEMINI_API_KEY ?? '').trim();
  return validKey(apiKey)
    ? new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout: AI_REQUEST_TIMEOUT_MS,
          // A second long wait plus exponential backoff is not useful for an interactive run.
          retryOptions: { attempts: 1 },
        },
      })
    : null;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function textFromInstruction(value: unknown): string {
  if (typeof value === 'string') return value;
  const instruction = asRecord(value);
  const parts = Array.isArray(instruction?.parts) ? instruction.parts : [];
  return parts
    .map((part) => asRecord(part)?.text)
    .filter((text): text is string => typeof text === 'string')
    .join('\n');
}

/** Gemini's SDK schemas use uppercase enum values; OpenRouter expects JSON Schema types. */
function toJsonSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toJsonSchema);
  const record = asRecord(value);
  if (!record) return value;

  return Object.fromEntries(
    Object.entries(record).map(([key, entry]) => [
      key,
      key === 'type' && typeof entry === 'string' ? entry.toLowerCase() : toJsonSchema(entry),
    ])
  );
}

function openRouterRequestBody(env: Env, request: GenerateRequest): Record<string, unknown> {
  const config = request.config ?? {};
  const schema = config.responseSchema;
  const body: Record<string, unknown> = {
    model: env.OPENROUTER_MODEL || 'google/gemini-3.8-flash',
    messages: [
      ...(textFromInstruction(config.systemInstruction)
        ? [{ role: 'system', content: textFromInstruction(config.systemInstruction) }]
        : []),
      { role: 'user', content: request.contents },
    ],
  };

  if (typeof config.temperature === 'number') body.temperature = config.temperature;
  if (typeof config.topP === 'number') body.top_p = config.topP;
  if (typeof config.topK === 'number') body.top_k = config.topK;
  if (typeof config.maxOutputTokens === 'number') body.max_tokens = config.maxOutputTokens;

  const thinking = asRecord(config.thinkingConfig);
  const thinkingLevel = String(thinking?.thinkingLevel ?? '').toLowerCase();
  if (['minimal', 'low', 'medium', 'high'].includes(thinkingLevel)) {
    body.reasoning_effort = thinkingLevel === 'minimal' ? 'low' : thinkingLevel;
  }

  if (schema) {
    body.response_format = {
      type: 'json_schema',
      json_schema: {
        name: 'chimeraops_response',
        strict: false,
        schema: toJsonSchema(schema),
      },
    };
  } else if (config.responseMimeType === 'application/json') {
    body.response_format = { type: 'json_object' };
  }

  return body;
}

async function generateWithOpenRouter(
  env: Env,
  request: GenerateRequest
): Promise<TextResponse> {
  const apiKey = (env.OPENROUTER_API_KEY ?? '').trim();
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'X-Title': 'ChimeraOps',
    },
    body: JSON.stringify(openRouterRequestBody(env, request)),
    signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 1_000);
    throw new Error(`OpenRouter request failed (${response.status}): ${detail}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> | null } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  const text =
    typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content.map((part) => part.text ?? '').join('')
        : '';
  if (!text) throw new Error('OpenRouter returned no text content.');
  return { text };
}

export function formatFriendlyApiError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : fallback;
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string; code?: number } };
    if (parsed?.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // not JSON
  }
  return raw || fallback;
}

async function generateWithGeminiFallback(
  env: Env,
  ai: GoogleGenAI | null,
  request: GenerateRequest
): Promise<TextResponse> {
  if (!ai) throw new Error('No AI provider is available. Configure OPENROUTER_API_KEY or GEMINI_API_KEY.');
  try {
    return await ai.models.generateContent({
      model: getPrimaryModel(env),
      contents: request.contents,
      config: request.config,
    });
  } catch {
    const fallbackConfig = { ...(request.config ?? {}) };
    delete fallbackConfig.thinkingConfig;
    return await ai.models.generateContent({
      model: getFallbackModel(env),
      contents: request.contents,
      config: fallbackConfig,
    });
  }
}

export async function generateWithFallback(
  env: Env,
  ai: GoogleGenAI | null,
  request: GenerateRequest
): Promise<TextResponse> {
  if (validKey(env.OPENROUTER_API_KEY)) {
    try {
      return await generateWithOpenRouter(env, request);
    } catch (openRouterError) {
      if (!ai) throw openRouterError;
    }
  }
  return generateWithGeminiFallback(env, ai, request);
}
