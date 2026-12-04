import { GoogleGenAI } from '@google/genai';
import { getFallbackModel, getPrimaryModel, type Env } from '../env.ts';

export function isDemoModeEnabled(env: Env): boolean {
  if (String(env.DEMO_MODE ?? '').toLowerCase() === 'true') {
    return true;
  }
  const apiKey = (env.GEMINI_API_KEY ?? '').trim();
  return !apiKey || apiKey === 'MY_GEMINI_API_KEY';
}

export function getGeminiClient(env: Env): GoogleGenAI {
  const apiKey = (env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Set GEMINI_API_KEY in .env (see README.md) or run with DEMO_MODE=true.'
    );
  }
  return new GoogleGenAI({ apiKey });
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

export async function generateWithFallback(
  env: Env,
  ai: GoogleGenAI,
  request: {
    contents: string;
    config?: Record<string, unknown>;
  }
) {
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
