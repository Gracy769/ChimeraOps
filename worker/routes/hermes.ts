import { Hono } from 'hono';
import type { AppEnv } from '../env.ts';
import { parseHermesSkillMarkdown, validateSafeSkillUrl } from '../../src/warroom/taskRouter.ts';
import type { HermesSkill } from '../../src/warroom/types.ts';
import { fetchHermesMarketplaceIndex, fetchSkillMarkdownWithSafeRedirect } from '../lib/hermes.ts';
import { readBody } from '../lib/http.ts';
import { checkRateLimit, getClientIp, rateLimitMiddleware } from '../lib/rateLimit.ts';

const app = new Hono<AppEnv>();


app.get('/api/hermes/marketplace', async (c) => {
  const env = c.env;
  try {
    const q = String(c.req.query('q') ?? '').trim().toLowerCase();
    const category = String(c.req.query('category') ?? 'all').trim().toLowerCase();
    const forceRefresh = c.req.query('refresh') === '1';
    if (forceRefresh && !(await checkRateLimit(env ?? {}, getClientIp(c))).allowed) {
      return c.json({ error: 'Rate limit exceeded for marketplace refresh. Retry shortly.' }, 429);
    }

    const index = await fetchHermesMarketplaceIndex(env, forceRefresh);
    let filtered = index.entries;

    if (category && category !== 'all') {
      filtered = filtered.filter((s) => s.category.toLowerCase() === category);
    }
    if (q) {
      filtered = filtered.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          s.tags.some((t) => t.toLowerCase().includes(q)) ||
          s.repo.toLowerCase().includes(q)
      );
    }

    const categories = Array.from(new Set(index.entries.map((e) => e.category))).sort();

    return c.json({
      source: index.source,
      syncedAt: new Date(index.fetchedAt).toISOString(),
      totalIndexed: index.entries.length,
      categories,
      skills: filtered.slice(0, 60),
    });
  } catch (err: unknown) {
    // Log the cause server-side only. Upstream error text is not echoed to the client.
    console.error('Hermes marketplace sync failed:', err);
    return c.json({ error: 'Hermes Marketplace sync failed.' }, 502);
  }
});

app.post('/api/hermes/install', rateLimitMiddleware, async (c) => {
  const env = c.env;
  const body = await readBody(c);
  try {
    const { urlOrSlug, name, category, trustLevel } = body;
    const validated = validateSafeSkillUrl(String(urlOrSlug ?? ''));
    if (!validated.ok) {
      return c.json({ error: validated.error }, 400);
    }

    const fetched = await fetchSkillMarkdownWithSafeRedirect(validated.fetchUrl);
    if (!fetched.ok) {
      return c.json({ error: fetched.error }, fetched.status as 400 | 404);
    }

    const markdown = fetched.markdown;
    if (!markdown.trim()) {
      return c.json({ error: 'Fetched SKILL.md file was empty.' }, 400);
    }

    const fallbackName =
      String(name || '').trim() ||
      validated.repoPath.split('/').filter((s) => s !== 'SKILL.md').pop() ||
      'imported-skill';

    const parsed = parseHermesSkillMarkdown(markdown, {
      id: validated.repoPath,
      name: fallbackName,
      folder: validated.repoPath,
      category: typeof category === 'string' ? category : undefined,
    });

    const skill: HermesSkill = {
      id: `hub-${parsed.name.toLowerCase().replace(/[^a-z0-9-_]+/g, '-')}`,
      name: parsed.name,
      folder: validated.repoPath,
      category: parsed.category,
      description: parsed.description,
      version: parsed.version,
      author: parsed.author,
      tags: parsed.tags,
      source: validated.repoPath.startsWith('nousresearch/hermes-agent')
        ? 'hermes-official'
        : 'github-import',
      trustLevel:
        validated.repoPath.startsWith('nousresearch/hermes-agent')
          ? 'official'
          : trustLevel === 'trusted' || validated.repoPath.startsWith('anthropics/')
            ? 'trusted'
            : 'community',
      repoUrl: validated.fetchUrl,
      enabled: true,
      triggersOn: [],
      markdown,
    };

    return c.json({ skill });
  } catch (err: unknown) {
    console.error('Hermes SKILL.md import failed:', err);
    return c.json({ error: 'Failed to import Hermes SKILL.md.' }, 502);
  }
});
export default app;
