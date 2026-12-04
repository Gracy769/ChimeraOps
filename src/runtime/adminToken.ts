/**
 * Optional admin token for routes that spend server credentials (E2B, Neon, dispatch).
 * Kept in sessionStorage only, so it disappears when the tab closes.
 */
const KEY = 'chimeraops_admin_token_v1';

export function getAdminToken(): string {
  try {
    return window.sessionStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function setAdminToken(token: string): void {
  try {
    if (token) window.sessionStorage.setItem(KEY, token);
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // sessionStorage unavailable: the token simply is not remembered.
  }
}

export const adminHeaders = (): Record<string, string> => {
  const token = getAdminToken();
  return token ? { 'x-admin-token': token } : {};
};

/** Human readable message for the Worker's auth failures, or null for any other response. */
export function adminFailureMessage(data: { status?: string; error?: string }): string | null {
  if (data.status === 'unauthorized') {
    return 'Unauthorized: the admin token is missing or wrong. Enter it above and retry.';
  }
  if (data.status === 'admin_not_configured') {
    return 'Disabled: this deployment has no ADMIN_TOKEN secret, so real-credential actions are off.';
  }
  return null;
}
