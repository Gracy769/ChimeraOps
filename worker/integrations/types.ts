export type IntegrationProvider = 'github' | 'slack' | 'discord' | 'linear';
export type IntegrationStatus = 'delivered' | 'not_configured' | 'failed';

/** Typed receipt returned by every connector. Never contains secret values. */
export interface IntegrationResult {
  status: IntegrationStatus;
  provider: IntegrationProvider;
  externalUrl: string | null;
  detail: string;
  /** Name of the missing secret when status is not_configured. */
  missing?: string;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface DispatchInput {
  title: string;
  summary?: string;
  codeSnippet?: string;
  target?: string;
  webhookUrl?: string;
}

export const notConfigured = (
  provider: IntegrationProvider,
  missing: string,
  extra = ''
): IntegrationResult => ({
  status: 'not_configured',
  provider,
  externalUrl: null,
  missing,
  detail: `Not configured: set ${missing}.${extra ? ' ' + extra : ''}`,
});

export const failed = (provider: IntegrationProvider, detail: string): IntegrationResult => ({
  status: 'failed',
  provider,
  externalUrl: null,
  detail,
});

/** Reads a short, single-line error excerpt from a failed response. */
export async function errorExcerpt(res: Response): Promise<string> {
  try {
    return (await res.text()).replace(/\s+/g, ' ').slice(0, 200);
  } catch {
    return '';
  }
}

export function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
