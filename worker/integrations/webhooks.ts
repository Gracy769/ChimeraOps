import {
  errorExcerpt,
  failed,
  notConfigured,
  type DispatchInput,
  type FetchLike,
  type IntegrationResult,
} from './types.ts';

type Chat = 'slack' | 'discord';

const RULES: Record<Chat, { hosts: string[]; prefix: string }> = {
  slack: { hosts: ['hooks.slack.com'], prefix: '/services/' },
  discord: { hosts: ['discord.com', 'discordapp.com'], prefix: '/api/webhooks/' },
};

/** Returns true only for https URLs on the provider's webhook host and path. */
export function isAllowedWebhook(provider: Chat, raw: string): boolean {
  try {
    const u = new URL(raw);
    const rule = RULES[provider];
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.port &&
      rule.hosts.includes(u.hostname) &&
      u.pathname.startsWith(rule.prefix)
    );
  } catch {
    return false;
  }
}

export async function sendWebhook(
  provider: Chat,
  cfg: { envUrl?: string },
  input: DispatchInput,
  fetchImpl: FetchLike
): Promise<IntegrationResult> {
  const url = (input.webhookUrl ?? '').trim() || (cfg.envUrl ?? '').trim();
  if (!url) {
    return notConfigured(
      provider,
      provider === 'slack' ? 'SLACK_WEBHOOK_URL' : 'DISCORD_WEBHOOK_URL',
      'Alternatively paste a webhook URL in the Broadcaster tab.'
    );
  }
  if (!isAllowedWebhook(provider, url)) {
    return failed(
      provider,
      `Webhook URL rejected: must be an https ${RULES[provider].hosts[0]}${RULES[provider].prefix}... URL.`
    );
  }
  const payload =
    provider === 'discord'
      ? {
          username: 'ChimeraOps Council',
          content: `**${input.title}**\n${input.summary ?? ''}${
            input.codeSnippet ? `\n\`\`\`\n${input.codeSnippet.slice(0, 900)}\n\`\`\`` : ''
          }`.slice(0, 1900),
        }
      : { text: `*${input.title}*\n${input.summary ?? ''}` };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      redirect: 'error',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return failed(provider, `${provider} webhook returned ${res.status}: ${await errorExcerpt(res)}`);
    }
    return {
      status: 'delivered',
      provider,
      externalUrl: null,
      detail: `Message delivered via ${provider} webhook.`,
    };
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return failed(
      provider,
      aborted ? `${provider} webhook timed out after 6s.` : `${provider} webhook request failed.`
    );
  } finally {
    clearTimeout(timeout);
  }
}
