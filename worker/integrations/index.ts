import type { Env } from '../env.ts';
import { createGithubPullRequest } from './github.ts';
import { createLinearIssue } from './linear.ts';
import type { DispatchInput, FetchLike, IntegrationProvider, IntegrationResult } from './types.ts';
import { sendWebhook } from './webhooks.ts';

export const PROVIDERS: IntegrationProvider[] = ['github', 'slack', 'discord', 'linear'];

export function dispatchIntegration(
  provider: IntegrationProvider,
  input: DispatchInput,
  env: Env,
  fetchImpl: FetchLike
): Promise<IntegrationResult> {
  switch (provider) {
    case 'github':
      return createGithubPullRequest(
        { token: env.GITHUB_TOKEN, allowedRepos: env.GITHUB_ALLOWED_REPOS },
        input,
        fetchImpl
      );
    case 'linear':
      return createLinearIssue({ apiKey: env.LINEAR_API_KEY }, input, fetchImpl);
    case 'slack':
      return sendWebhook('slack', { envUrl: env.SLACK_WEBHOOK_URL }, input, fetchImpl);
    case 'discord':
      return sendWebhook('discord', { envUrl: env.DISCORD_WEBHOOK_URL }, input, fetchImpl);
  }
}

/** Booleans only: which secrets are present. Never returns values. */
export function integrationStatus(env: Env) {
  return {
    github: {
      configured: Boolean(env.GITHUB_TOKEN && env.GITHUB_ALLOWED_REPOS?.trim()),
      secret: 'GITHUB_TOKEN, GITHUB_ALLOWED_REPOS',
    },
    linear: { configured: Boolean(env.LINEAR_API_KEY), secret: 'LINEAR_API_KEY' },
    slack: { configured: Boolean(env.SLACK_WEBHOOK_URL), secret: 'SLACK_WEBHOOK_URL' },
    discord: { configured: Boolean(env.DISCORD_WEBHOOK_URL), secret: 'DISCORD_WEBHOOK_URL' },
  };
}

/** True when dispatching would use a server credential or webhook, so it needs the admin token. */
export function dispatchUsesCredentials(
  provider: IntegrationProvider,
  env: Env,
  webhookUrl?: string
): boolean {
  switch (provider) {
    case 'github':
      return Boolean(env.GITHUB_TOKEN);
    case 'linear':
      return Boolean(env.LINEAR_API_KEY);
    case 'slack':
      return Boolean(env.SLACK_WEBHOOK_URL || webhookUrl?.trim());
    case 'discord':
      return Boolean(env.DISCORD_WEBHOOK_URL || webhookUrl?.trim());
  }
}
