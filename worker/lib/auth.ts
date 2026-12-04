import type { Context, MiddlewareHandler } from 'hono';
import type { AppEnv, Env } from '../env.ts';

/** Constant-time string comparison (length is not secret here). */
function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

function presentedToken(c: Context<AppEnv>): string {
  const direct = c.req.header('x-admin-token')?.trim();
  if (direct) return direct;
  const bearer = c.req.header('authorization')?.match(/^Bearer\s+(.+)$/i);
  return bearer ? bearer[1].trim() : '';
}

export type AdminCheck = 'ok' | 'admin_not_configured' | 'unauthorized';

export function checkAdmin(c: Context<AppEnv>): AdminCheck {
  const expected = c.env?.ADMIN_TOKEN?.trim();
  if (!expected) return 'admin_not_configured';
  const given = presentedToken(c);
  return given && safeEqual(given, expected) ? 'ok' : 'unauthorized';
}

/** JSON error for a failed admin check, or null when the caller is authorized. */
export function adminDenied(c: Context<AppEnv>): Response | null {
  const result = checkAdmin(c);
  if (result === 'ok') return null;
  if (result === 'admin_not_configured') {
    return c.json(
      {
        status: 'admin_not_configured',
        error:
          'This action spends real credentials and is disabled until ADMIN_TOKEN is set on the server.',
      },
      403
    );
  }
  return c.json(
    {
      status: 'unauthorized',
      error: 'Unauthorized: enter the admin token (sent as x-admin-token) to use this action.',
    },
    401
  );
}

/**
 * Gate for routes that spend credentials. When the underlying integration is not configured the
 * request passes through (the handler answers not_configured and nothing is spent). When it is
 * configured, ADMIN_TOKEN must be set (fail closed) and presented.
 */
export function requireAdminWhenConfigured(
  isConfigured: (env: Env) => boolean
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (isConfigured(c.env ?? {})) {
      const denied = adminDenied(c);
      if (denied) return denied;
    }
    await next();
  };
}
