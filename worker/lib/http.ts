import type { Context } from 'hono';
import type { AppEnv } from '../env.ts';

/** Parses a JSON body, returning an empty object for missing or malformed bodies. */
export async function readBody(c: Context<AppEnv>): Promise<Record<string, any>> {
  try {
    const parsed = await c.req.json();
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, any>) : {};
  } catch {
    return {};
  }
}
