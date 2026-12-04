import { Hono } from 'hono';
import type { AppEnv } from '../env.ts';
import { readBody } from '../lib/http.ts';
import { rateLimitMiddleware } from '../lib/rateLimit.ts';

const app = new Hono<AppEnv>();


app.post('/api/apps/dispatch', rateLimitMiddleware, async (c) => {
  const env = c.env;
  const body = await readBody(c);
  try {
    const {
      provider,
      target,
      title,
      summary,
      codeSnippet,
      webhookUrl,
      accountHandle,
    } = (body) as {
      provider?: 'github' | 'slack' | 'discord' | 'linear';
      target?: string;
      title?: string;
      summary?: string;
      codeSnippet?: string;
      webhookUrl?: string;
      accountHandle?: string;
    };

    if (!provider || !title) {
      return c.json({ error: 'Provider and title are required for dispatch.' }, 400);
    }

    const cleanWebhook = String(webhookUrl ?? '').trim();
    let liveWebhookDelivered = false;

    if (
      cleanWebhook &&
      (cleanWebhook.startsWith('https://hooks.slack.com/') ||
        cleanWebhook.startsWith('https://discord.com/api/webhooks/') ||
        cleanWebhook.startsWith('https://discordapp.com/api/webhooks/'))
    ) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      const bodyPayload =
        provider === 'discord'
          ? {
              username: 'ChimeraOps Council',
              content: `**${title}**\n${summary || ''}\n${
                codeSnippet ? `\`\`\`\n${codeSnippet.slice(0, 900)}\n\`\`\`` : ''
              }`,
            }
          : {
              text: `*${title}*\n${summary || ''}`,
            };

      try {
        const webhookResp = await fetch(cleanWebhook, {
          method: 'POST',
          redirect: 'error',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
        });
        liveWebhookDelivered = webhookResp.ok;
      } finally {
        clearTimeout(timeout);
      }
    }

    const dispatchId = `DSP-${globalThis.crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const timestamp = new Date().toISOString().slice(11, 19) + ' UTC';
    const targetName =
      target?.trim() ||
      (provider === 'github'
        ? 'chimera-org/production-core'
        : provider === 'slack'
          ? '#ai-war-room'
          : provider === 'discord'
            ? '#swarm-ops-feed'
            : 'ENG-402');

    const delivered = liveWebhookDelivered;
    const simulated = !delivered;

    const receiptNote = delivered
      ? `Delivered live payload to ${provider.toUpperCase()} (${targetName}) via verified HTTPS webhook.`
      : provider === 'github'
        ? `Simulated dry-run receipt for ${targetName} — no external GitHub API call made (use "Copy gh CLI" or "Download .patch" below to open a real PR).`
        : provider === 'slack' || provider === 'discord'
          ? `Simulated dry-run receipt for ${targetName} — paste a live ${provider === 'slack' ? 'hooks.slack.com' : 'discord.com/api/webhooks'} URL in the Broadcaster tab to send a real message.`
          : `Simulated dry-run ticket receipt for Linear (${targetName}) — payload staged locally for export.`;

    return c.json({
      ok: true,
      dispatchId,
      provider,
      target: targetName,
      accountHandle: accountHandle || '@chimera-bot',
      timestamp,
      delivered,
      simulated,
      liveWebhookDelivered,
      externalUrl: null,
      receiptNote,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Failed to dispatch payload to external connector.';
    return c.json({ error: message }, 502);
  }
});
export default app;
