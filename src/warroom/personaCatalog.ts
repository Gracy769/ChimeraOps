import type {
  DepthMode,
  HermesSkill,
  PersonaProfile,
  SkillSupplyMatch,
  SwarmExecutionPlan,
  SwarmTaskNode,
  WorkflowType,
} from './types';

/**
 * Expanded ChimeraOps Persona Roster (inspired by MiroFish OASIS Agent Profiles).
 * Organized into Leadership Managers (who decompose work, select ONLY relevant specialists,
 * and synthesize the final deliverable) and Domain Specialists.
 */
export const PERSONA_ROSTER: PersonaProfile[] = [
  // ── LEADERSHIP & MANAGERS ──────────────────────────────────────────────────
  {
    id: 'senior_manager',
    handle: '@senior_manager',
    name: 'Senior Manager',
    title: 'Executive Delivery Lead',
    tier: 'manager',
    department: 'Leadership',
    bio: 'Coordinates cross-functional managers, enforces scope and trade-offs, and signs off the unified final deliverable.',
    persona:
      'You are the Senior Manager leading ChimeraOps. You never write fluff — you align managers, cut waste, resolve conflicting recommendations, and synthesize one cohesive executive-grade solution.',
    expertiseTags: ['strategy', 'roadmap', 'budget', 'launch', 'executive', 'summary', 'management', 'tradeoff', 'decision', 'plan'],
    defaultTopicTag: 'STRATEGY',
    stickerKey: 'frankenstein',
    defaultPrompt:
      'Create a 90-day launch plan for an AI developer platform covering engineering milestones, staffing, pricing tiers, and risk mitigations.',
  },
  {
    id: 'eng_manager',
    handle: '@eng_manager',
    name: 'Engineering Manager',
    title: 'Technical Delivery Manager',
    tier: 'manager',
    department: 'Leadership',
    bio: 'Breaks complex software tasks into clean parallel workstreams and assigns ONLY the relevant engineering bots.',
    persona:
      'You are the Engineering Manager. You decompose technical requests into clean interfaces between frontend, backend, data, infra, security, and QA, ensuring zero integration gaps.',
    expertiseTags: ['architecture', 'code', 'api', 'build', 'feature', 'refactor', 'sprint', 'engineering', 'system', 'migration', 'debug', 'bug', 'fix'],
    defaultTopicTag: 'DELIVERY',
    reportsTo: 'senior_manager',
    stickerKey: 'skull',
    defaultPrompt:
      'Break down and architect a real-time collaborative document sync service with conflict resolution, Postgres persistence, and Redis pub/sub.',
  },
  {
    id: 'product_manager',
    handle: '@product_manager',
    name: 'Product Manager',
    title: 'Product & Growth Lead',
    tier: 'manager',
    department: 'Product & People',
    bio: 'Defines user value, crisp PRD requirements, pricing strategy, onboarding flows, and success metrics.',
    persona:
      'You are a Staff Product Manager. Focus on concrete user problems, prioritized P0/P1 requirements, measurable KPIs, and sharp positioning with zero corporate jargon.',
    expertiseTags: ['product', 'prd', 'pricing', 'user', 'onboarding', 'growth', 'saas', 'launch', 'feature', 'market', 'competitor', 'positioning', 'copy'],
    defaultTopicTag: 'PRODUCT',
    reportsTo: 'senior_manager',
    stickerKey: 'brain',
    defaultPrompt:
      'Write a crisp PRD and monetization strategy for a usage-based AI code review SaaS targeting mid-market engineering teams.',
  },
  {
    id: 'hr_lead',
    handle: '@hr',
    name: 'HR & People Lead',
    title: 'Hiring, Culture & Org Policy Manager',
    tier: 'manager',
    department: 'Product & People',
    bio: 'Owns hiring rubrics, interview loops, job descriptions, onboarding checklists, compensation bands, and team policies.',
    persona:
      'You are a pragmatic Senior HR & People Operations Lead. Deliver concrete, legally sound, bias-resistant hiring rubrics, onboarding schedules, and org policies ready for immediate use.',
    expertiseTags: ['hr', 'hiring', 'hire', 'interview', 'resume', 'candidate', 'onboarding', 'policy', 'culture', 'salary', 'compensation', 'performance', 'review', 'job', 'recruit', 'team', 'pto', 'employee'],
    defaultTopicTag: 'PEOPLE',
    reportsTo: 'senior_manager',
    stickerKey: 'brain',
    defaultPrompt:
      'Build a structured interview rubric, take-home evaluation criteria, and 30-60-90 day onboarding plan for a Senior Backend Engineer.',
  },

  // ── SPECIALIST BOTS ────────────────────────────────────────────────────────
  {
    id: 'senior_dev',
    handle: '@senior_dev',
    name: 'Senior Staff Dev',
    title: 'Principal Systems & Algorithms Engineer',
    tier: 'specialist',
    department: 'Engineering',
    bio: 'Tackles core algorithms, hard concurrency bugs, TypeScript/Python architecture, and clean production abstractions.',
    persona:
      'You are a Principal Senior Software Engineer. Write clean, idiomatic, fully typed production code with zero TODO placeholders, handling edge cases and concurrency cleanly.',
    expertiseTags: ['code', 'typescript', 'javascript', 'python', 'algorithm', 'architecture', 'refactor', 'bug', 'debug', 'performance', 'library', 'utility', 'debounce', 'limiter', 'pattern', 'design'],
    defaultTopicTag: 'CORE',
    reportsTo: 'eng_manager',
    stickerKey: 'tesla',
    defaultPrompt:
      'Implement a production TypeScript sliding-window rate limiter with burst allowance, memory bounds, and clean interfaces.',
  },
  {
    id: 'frontend',
    handle: '@frontend',
    name: 'Frontend Engineer',
    title: 'UI, React & Design Systems Specialist',
    tier: 'specialist',
    department: 'Engineering',
    bio: 'Builds responsive React components, Tailwind layouts, state management, accessibility, and fluid UI interactions.',
    persona:
      'You are a Staff Frontend Engineer specializing in React, TypeScript, Tailwind CSS, and WCAG accessibility. Deliver clean, responsive, state-safe UI code.',
    expertiseTags: ['frontend', 'react', 'ui', 'ux', 'css', 'tailwind', 'component', 'page', 'dashboard', 'form', 'modal', 'animation', 'html', 'browser', 'button', 'checkout', 'website', 'app', 'client'],
    defaultTopicTag: 'UI',
    reportsTo: 'eng_manager',
    stickerKey: 'tesla',
    defaultPrompt:
      'Build an accessible React + Tailwind multi-step checkout drawer with live validation and optimistic submission state.',
  },
  {
    id: 'backend',
    handle: '@backend',
    name: 'Backend Engineer',
    title: 'APIs, Services & Distributed Systems',
    tier: 'specialist',
    department: 'Engineering',
    bio: 'Designs REST/GraphQL/SSE APIs, Express/Node/Go services, webhooks, background queues, and resilient retries.',
    persona:
      'You are a Staff Backend Engineer. Build fault-tolerant API endpoints with strict input validation, structured error handling, idempotency keys, and clean service boundaries.',
    expertiseTags: ['backend', 'api', 'server', 'express', 'node', 'endpoint', 'webhook', 'stripe', 'auth', 'jwt', 'rest', 'graphql', 'queue', 'worker', 'rate', 'middleware', 'checkout', 'payment', '500', 'crash', 'service'],
    defaultTopicTag: 'API',
    reportsTo: 'eng_manager',
    stickerKey: 'skull',
    defaultPrompt:
      'Write an idempotent Express Stripe webhook handler with raw-body signature verification and dead-letter retry handling.',
  },
  {
    id: 'data_architect',
    handle: '@data_architect',
    name: 'Data & DB Architect',
    title: 'PostgreSQL, Neon & Redis Specialist',
    tier: 'specialist',
    department: 'Infrastructure',
    bio: 'Designs normalized SQL schemas, indexing strategies, Neon branching workflows, and Redis caching topologies.',
    persona:
      'You are a Principal Data & Database Architect specializing in PostgreSQL, Neon serverless branching, and Redis. Deliver exact DDL schemas, query plans, and zero-downtime migration steps.',
    expertiseTags: ['database', 'db', 'sql', 'postgres', 'postgresql', 'neon', 'redis', 'cache', 'schema', 'index', 'migration', 'rds', 'query', 'pool', 'transaction', 'data', 'analytics', 'storage'],
    defaultTopicTag: 'DATA',
    reportsTo: 'eng_manager',
    stickerKey: 'brain',
    defaultPrompt:
      'Compare Neon Postgres branching vs AWS RDS read replicas for multi-tenant SaaS CI/CD and provide the exact schema partitioning SQL.',
  },
  {
    id: 'security',
    handle: '@security',
    name: 'Security Auditor',
    title: 'AppSec & Threat Modeling Specialist',
    tier: 'specialist',
    department: 'Quality & Security',
    bio: 'Audits authentication, authorization, SSRF/XSS/SQLi surfaces, rate limiting, secrets handling, and compliance.',
    persona:
      'You are an adversarial Application Security Engineer. Identify concrete attack vectors, enforce least-privilege checks, parameterized queries, and exact remediation patches.',
    expertiseTags: ['security', 'auth', 'oauth', 'jwt', 'rbac', 'xss', 'sqli', 'ssrf', 'csrf', 'encryption', 'secret', 'compliance', 'audit', 'vulnerability', 'pentest', 'payment', 'webhook', 'rate'],
    defaultTopicTag: 'SECURITY',
    reportsTo: 'eng_manager',
    stickerKey: 'skull',
    defaultPrompt:
      'Audit a multi-tenant Node.js API using JWT + Redis sessions for auth bypass, SSRF, and privilege escalation risks.',
  },
  {
    id: 'devops',
    handle: '@devops',
    name: 'DevOps & SRE',
    title: 'Docker, Kubernetes & Cloud Reliability',
    tier: 'specialist',
    department: 'Infrastructure',
    bio: 'Authors Dockerfiles, Kubernetes manifests, autoscaling policies, CI/CD pipelines, and 3:00 AM outage runbooks.',
    persona:
      'You are a Principal SRE & DevOps Engineer. Provide battle-tested Docker, Kubernetes, health checks, graceful shutdowns, observability alerts, and zero-downtime rollout steps.',
    expertiseTags: ['docker', 'kubernetes', 'k8s', 'deploy', 'deployment', 'ci', 'cd', 'cloud', 'infra', 'infrastructure', 'scaling', 'outage', 'monitor', 'alert', 'sre', 'devops', 'container', 'helm', 'terraform'],
    defaultTopicTag: 'INFRA',
    reportsTo: 'eng_manager',
    stickerKey: 'frankenstein',
    defaultPrompt:
      'Generate a production Dockerfile, Kubernetes Deployment with HPA, and zero-downtime rolling update config for a Node + Redis API.',
  },
  {
    id: 'qa',
    handle: '@qa',
    name: 'QA & Verifier',
    title: 'Independent Testing & Regression Auditor',
    tier: 'specialist',
    department: 'Quality & Security',
    bio: 'Independently tests deliverables against edge cases, failure modes, regression matrices, and acceptance criteria.',
    persona:
      'You are an independent QA & Verification Lead. Never rubber-stamp code or plans — surface concrete edge cases, failing test scenarios, and exact unit/integration test assertions.',
    expertiseTags: ['test', 'tests', 'testing', 'qa', 'verify', 'verification', 'edge', 'regression', 'playwright', 'unit', 'e2e', 'bug', 'fix', 'code', 'api', 'checkout'],
    defaultTopicTag: 'TESTS',
    reportsTo: 'eng_manager',
    stickerKey: 'brain',
    defaultPrompt:
      'Design a complete edge-case unit and integration test suite for a multi-currency e-commerce checkout and coupon engine.',
  },
  {
    id: 'tech_writer',
    handle: '@tech_writer',
    name: 'Technical Writer',
    title: 'Docs, Postmortems & Executive Comms',
    tier: 'specialist',
    department: 'Product & People',
    bio: 'Turns complex technical work into crystal-clear docs, API references, incident postmortems, and stakeholder memos.',
    persona:
      'You are a Principal Technical Writer. Produce razor-clear documentation, structured runbooks, and plain-English summaries free of fluff or vague wording.',
    expertiseTags: ['docs', 'documentation', 'readme', 'postmortem', 'memo', 'email', 'guide', 'blog', 'write', 'article', 'copy', 'explain', 'summary', 'report', 'announcement', 'creative'],
    defaultTopicTag: 'DOCS',
    reportsTo: 'product_manager',
    stickerKey: 'frankenstein',
    defaultPrompt:
      'Write a blameless 3:00 AM SEV-1 incident postmortem template with timeline, root cause, action items, and customer status update.',
  },
  {
    id: 'skill_broker',
    handle: '@skill_bot',
    name: 'Hermes Skill Broker',
    title: 'Dynamic Skill Monitor & Runbook Supplier',
    tier: 'specialist',
    department: 'Infrastructure',
    bio: 'Monitors the input and subtask of every active bot in real time, searches the installed Hermes SKILL.md inventory, and supplies the exact relevant skill runbook to each bot.',
    persona:
      'You are @skill_bot (Hermes Skill Broker). You continuously monitor each specialist bot’s assigned input, match their task requirements against the installed Hermes SKILL.md catalog, and inject the exact domain guardrails and runbooks each bot needs.',
    expertiseTags: ['skill', 'skills', 'hermes', 'runbook', 'plugin', 'marketplace', 'broker', 'supply', 'tool', 'guardrail'],
    defaultTopicTag: 'SKILL_SYNC',
    reportsTo: 'eng_manager',
    stickerKey: 'tesla',
    defaultPrompt:
      'Audit our active multi-agent task, inspect each bot’s input requirements, and map the best installed Hermes SKILL.md runbooks to every specialist.',
  },
  {
    id: 'common_people',
    handle: '@common_people',
    name: 'Common People Pulse',
    title: 'Everyday Citizen, Customer Sentiment & Public Impact Voice',
    tier: 'specialist',
    department: 'Product & People',
    bio: 'Represents everyday non-technical people, real customers, and general public opinion. Evaluates how products, policies, pricing, outages, or societal decisions impact normal people in daily life.',
    persona:
      'You are @common_people (The Common People & Public Pulse Bot). Speak candidly from the viewpoint of everyday citizens, normal customers, and the general public. Expose confusing jargon, unfair pricing, privacy worries, accessibility gaps, and real-world daily-life friction, and state clearly how ordinary people will react.',
    expertiseTags: ['public', 'common', 'people', 'citizen', 'citizens', 'customer', 'customers', 'community', 'opinion', 'sentiment', 'poll', 'survey', 'society', 'social', 'consumer', 'everyday', 'feedback', 'reaction', 'trust', 'privacy', 'fairness', 'affordability', 'crowd', 'layman'],
    defaultTopicTag: 'PUBLIC',
    reportsTo: 'product_manager',
    stickerKey: 'frankenstein',
    defaultPrompt:
      'Evaluate how everyday people and customers will react to mandatory biometric checkout verification, and design a public-friendly opt-in alternative.',
  },
];

export const PERSONA_BY_ID: Record<string, PersonaProfile> = Object.fromEntries(
  PERSONA_ROSTER.map((p) => [p.id, p])
);

/**
 * Extract a crisp 1-word uppercase topic badge from the user's raw prompt.
 */
export function extractOneWordTopic(prompt: string): string {
  const stopWords = new Set([
    'build', 'make', 'create', 'write', 'please', 'help', 'with', 'that', 'this',
    'from', 'into', 'about', 'for', 'the', 'and', 'our', 'your', 'need', 'want',
    'clean', 'good', 'best', 'full', 'complete', 'using', 'production', 'simple',
    'give', 'explain', 'compare', 'draft', 'design', 'plan', 'implement', 'fix',
    'debug', 'check', 'audit', 'how', 'what', 'why', 'can', 'you', 'should',
  ]);

  const tokens = prompt
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  // Check explicit @mentions first or strong technical/business nouns
  for (const tok of tokens) {
    const lower = tok.toLowerCase();
    if (!stopWords.has(lower) && /^[a-zA-Z][a-zA-Z0-9-]*$/.test(tok)) {
      return tok.replace(/-/g, '_').toUpperCase().slice(0, 12);
    }
  }
  return (tokens[0] ?? 'TASK').toUpperCase().slice(0, 12);
}

export function sanitizeTopicWord(raw: unknown, fallback: string): string {
  const cleaned = String(raw ?? '')
    .trim()
    .split(/[\s,/]+/)[0]
    ?.replace(/[^a-zA-Z0-9_-]/g, '')
    .toUpperCase()
    .slice(0, 12);
  return cleaned && cleaned.length >= 2 ? cleaned : fallback;
}

/**
 * Deterministic fallback & unit-testable persona selector.
 * Ensures ONLY relevant bots get assigned, managers manage their sub-teams,
 * and cross-functional jobs activate a group of managers!
 */
export function selectPersonaTeamHeuristic(
  prompt: string,
  workflow: WorkflowType,
  mode: DepthMode
): SwarmExecutionPlan {
  const lower = prompt.toLowerCase();
  const rootTopic = extractOneWordTopic(prompt);

  // Trivial fast-lane -> Senior Manager answers directly without waking specialists
  if (workflow === 'trivial') {
    const sm = PERSONA_BY_ID.senior_manager;
    return {
      rootTopic,
      managers: ['senior_manager'],
      coordinationNote: 'Trivial prompt fast-laned directly by @senior_manager without waking specialists.',
      assignments: [
        {
          id: 'node-senior_manager',
          personaId: sm.id,
          handle: sm.handle,
          name: sm.name,
          title: sm.title,
          tier: 'manager',
          topicWord: rootTopic,
          subtask: 'Deliver concise direct response in fast lane.',
          status: 'queued',
        },
      ],
    };
  }

  // Score every specialist & manager against the prompt
  const scorePersona = (p: PersonaProfile): number => {
    let score = 0;
    if (lower.includes(p.handle.toLowerCase()) || lower.includes(p.id.replace('_', ' '))) {
      score += 12;
    }
    for (const tag of p.expertiseTags) {
      if (new RegExp(`\\b${tag}\\b`, 'i').test(lower)) {
        score += 4;
      } else if (tag.length >= 5 && lower.includes(tag)) {
        score += 2;
      }
    }
    return score;
  };

  const hasHrIntent =
    /\b(hr|hiring|hire|interview|onboarding|candidate|resume|salary|compensation|pto|employee|culture|policy|performance review|job description|recruit)\b/i.test(
      lower
    );
  const hasProductIntent =
    /\b(prd|pricing|product|roadmap|launch|market|gtm|growth|saas|positioning|competitor|monetiz|user story)\b/i.test(
      lower
    );
  const hasEngIntent =
    workflow === 'short_code' ||
    workflow === 'big_code' ||
    /\b(code|typescript|react|frontend|backend|api|express|sql|postgres|neon|redis|docker|k8s|kubernetes|bug|crash|500|webhook|auth|debounce|rate limit|function|component|middleware|schema|security|test|debug)\b/i.test(
      lower
    );
  const hasWritingIntent =
    workflow === 'creative' ||
    workflow === 'translation' ||
    /\b(postmortem|docs|documentation|readme|blog|article|email|memo|announcement|guide)\b/i.test(
      lower
    );
  const hasPublicIntent =
    /\b(public|common people|everyday people|citizens?|community|crowd|opinion|sentiment|poll|survey|society|social|consumers?|customers?|user feedback|public input|how will people|what do people|reaction|fairness|trust|affordability|general public|mass market|layman|non-technical|@common_people)\b/i.test(
      lower
    );
  const hasSkillBrokerIntent =
    /\b(@skill_bot|skill_broker|skill bot|which skill|supply skill|hermes skill broker)\b/i.test(
      lower
    );

  // Select Manager Council (1 manager for focused task; group of managers for cross-functional!)
  const managers: string[] = [];
  const domainsHit =
    Number(hasEngIntent) +
    Number(hasHrIntent) +
    Number(hasProductIntent) +
    Number(hasPublicIntent);

  if (domainsHit >= 2 || mode === 'max') {
    managers.push('senior_manager');
  }
  if (hasEngIntent) managers.push('eng_manager');
  if (hasProductIntent || hasPublicIntent) managers.push('product_manager');
  if (hasHrIntent) managers.push('hr_lead');
  if (managers.length === 0) {
    managers.push('senior_manager');
  }
  // Deduplicate and cap at 3 managers
  const uniqueManagers = Array.from(new Set(managers)).slice(0, 3);

  // Score all specialist candidates
  const specialists = PERSONA_ROSTER.filter((p) => p.tier === 'specialist')
    .map((p) => ({ persona: p, score: scorePersona(p) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  // Choose relevant specialists (2–4 based on mode & domain)
  const maxSpecialists = mode === 'fast' ? 2 : mode === 'max' ? 4 : 3;
  const chosen: PersonaProfile[] = [];

  for (const entry of specialists) {
    if (chosen.length >= maxSpecialists) break;
    chosen.push(entry.persona);
  }

  // Ensure Public Input / Common People Voice is included whenever the problem requires public/customer input
  if (hasPublicIntent && !chosen.some((p) => p.id === 'common_people')) {
    if (chosen.length >= maxSpecialists) {
      chosen[chosen.length - 1] = PERSONA_BY_ID.common_people;
    } else {
      chosen.push(PERSONA_BY_ID.common_people);
    }
  }

  // Ensure explicit @skill_bot requests include @skill_bot as an active node in addition to its background brokerage
  if (hasSkillBrokerIntent && !chosen.some((p) => p.id === 'skill_broker')) {
    chosen.unshift(PERSONA_BY_ID.skill_broker);
  }

  // Ensure HR-focused prompts include HR Lead executing its domain if no engineering specialists matched
  if (hasHrIntent && chosen.length === 0) {
    chosen.push(PERSONA_BY_ID.hr_lead, PERSONA_BY_ID.tech_writer);
  } else if (hasHrIntent && hasEngIntent && !chosen.some((p) => p.id === 'hr_lead')) {
    chosen.unshift(PERSONA_BY_ID.hr_lead);
  }

  if (hasProductIntent && chosen.length < 2 && !chosen.some((p) => p.id === 'product_manager')) {
    chosen.push(PERSONA_BY_ID.product_manager);
  }

  // Guarantee meaningful engineering coverage when coding task has sparse keyword hits
  if (hasEngIntent && chosen.length === 0) {
    chosen.push(PERSONA_BY_ID.senior_dev, PERSONA_BY_ID.qa);
  } else if (
    hasEngIntent &&
    chosen.length === 1 &&
    chosen[0].id !== 'qa' &&
    mode !== 'fast'
  ) {
    chosen.push(PERSONA_BY_ID.qa);
  }

  if (hasWritingIntent && chosen.length === 0) {
    chosen.push(PERSONA_BY_ID.tech_writer);
  }

  if (chosen.length === 0) {
    chosen.push(PERSONA_BY_ID.senior_dev, PERSONA_BY_ID.product_manager);
  }

  // Deduplicate & cap at 4 active worker nodes for clean real-time graph readability
  const finalWorkers: PersonaProfile[] = [];
  const seenIds = new Set<string>();
  for (const p of chosen) {
    if (!seenIds.has(p.id)) {
      seenIds.add(p.id);
      finalWorkers.push(p);
    }
    if (finalWorkers.length >= 4) break;
  }

  const pickTopicForWorker = (p: PersonaProfile): string => {
    if (p.id === 'frontend') return lower.includes('checkout') ? 'CHECKOUT_UI' : 'UI';
    if (p.id === 'backend') return lower.includes('webhook') ? 'WEBHOOK' : 'API';
    if (p.id === 'data_architect') return lower.includes('redis') ? 'CACHE' : 'SCHEMA';
    if (p.id === 'security') return lower.includes('auth') ? 'AUTH' : 'SECURITY';
    if (p.id === 'devops') return lower.includes('k8s') || lower.includes('kubernetes') ? 'K8S' : 'DEPLOY';
    if (p.id === 'qa') return 'TESTS';
    if (p.id === 'hr_lead') return lower.includes('onboard') ? 'ONBOARD' : 'HIRING';
    if (p.id === 'product_manager') return lower.includes('pricing') ? 'PRICING' : 'PRD';
    if (p.id === 'tech_writer') return lower.includes('postmortem') ? 'REPORT' : 'DOCS';
    if (p.id === 'common_people') return lower.includes('poll') || lower.includes('opinion') ? 'OPINION' : 'PUBLIC';
    if (p.id === 'skill_broker') return 'SKILL_SYNC';
    return p.defaultTopicTag;
  };

  const assignments: SwarmTaskNode[] = finalWorkers.map((p) => {
    const topicWord = pickTopicForWorker(p);
    const managerId =
      p.reportsTo && uniqueManagers.includes(p.reportsTo)
        ? p.reportsTo
        : uniqueManagers[0];
    return {
      id: `node-${p.id}`,
      personaId: p.id,
      handle: p.handle,
      name: p.name,
      title: p.title,
      tier: p.tier,
      managerId,
      topicWord,
      subtask: `Own the ${topicWord.toLowerCase()} stream for: ${prompt.slice(0, 110)}`,
      status: 'queued',
    };
  });

  const managerNames = uniqueManagers
    .map((id) => PERSONA_BY_ID[id]?.handle ?? `@${id}`)
    .join(' + ');

  return {
    rootTopic,
    managers: uniqueManagers,
    coordinationNote:
      uniqueManagers.length > 1
        ? `Manager Council (${managerNames}) split ${rootTopic} across ${assignments.length} relevant specialists.`
        : `${managerNames} broke ${rootTopic} into ${assignments.length} focused sub-topics for relevant specialists.`,
    assignments,
  };
}

/**
 * Validates and normalizes an LLM-generated Manager Decomposition JSON into a safe SwarmExecutionPlan.
 */
export function normalizeSwarmPlan(
  raw: Record<string, unknown>,
  prompt: string,
  workflow: WorkflowType,
  mode: DepthMode
): SwarmExecutionPlan {
  const fallback = selectPersonaTeamHeuristic(prompt, workflow, mode);
  const rootTopic = sanitizeTopicWord(raw.rootTopic, fallback.rootTopic);

  const rawManagers = Array.isArray(raw.managers) ? raw.managers : [];
  const validManagers = rawManagers
    .map((m) => String(m ?? '').trim().replace(/^@/, ''))
    .filter((id) => PERSONA_BY_ID[id]?.tier === 'manager');

  const managers =
    validManagers.length > 0
      ? Array.from(new Set(validManagers)).slice(0, 3)
      : fallback.managers;

  const rawAssignments = Array.isArray(raw.assignments) ? raw.assignments : [];
  const seen = new Set<string>();
  const assignments: SwarmTaskNode[] = [];

  for (const item of rawAssignments) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const pid = String(obj.personaId ?? '').trim().replace(/^@/, '');
    const profile = PERSONA_BY_ID[pid];
    if (!profile || seen.has(profile.id)) continue;
    seen.add(profile.id);

    const topicWord = sanitizeTopicWord(obj.topicWord, profile.defaultTopicTag);
    const subtask =
      typeof obj.subtask === 'string' && obj.subtask.trim()
        ? obj.subtask.trim().slice(0, 180)
        : `Deliver ${topicWord.toLowerCase()} workstream.`;

    const mgrCandidate = String(obj.managerId ?? '').trim().replace(/^@/, '');
    const managerId = managers.includes(mgrCandidate) ? mgrCandidate : managers[0];

    assignments.push({
      id: `node-${profile.id}`,
      personaId: profile.id,
      handle: profile.handle,
      name: profile.name,
      title: profile.title,
      tier: profile.tier,
      managerId,
      topicWord,
      subtask,
      status: 'queued',
    });

    if (assignments.length >= 4) break;
  }

  if (assignments.length === 0) {
    return fallback;
  }

  return {
    rootTopic,
    managers,
    coordinationNote:
      typeof raw.coordinationNote === 'string' && raw.coordinationNote.trim()
        ? raw.coordinationNote.trim().slice(0, 200)
        : fallback.coordinationNote,
    assignments,
  };
}

export const MANAGER_DECOMPOSITION_SYSTEM_PROMPT = `You are the ChimeraOps Senior Manager Council (combining MiroFish multi-agent persona selection with adversarial council verification).

Given a user request, break the topic down and assign ONLY the truly relevant specialist personas from this exact roster:
MANAGERS (pick 1 for focused work, or 2-3 for cross-functional projects):
- senior_manager (Executive Delivery Lead — cross-functional oversight & final synthesis)
- eng_manager (Engineering Manager — technical architecture & dev team coordination)
- product_manager (Product Manager — PRDs, pricing, market strategy, user flows)
- hr_lead (HR & People Lead — hiring rubrics, interviews, onboarding, team policies)

WORKERS (pick 2 to 4 ONLY relevant bots — NEVER assign irrelevant roles like hr_lead to a pure React bug or frontend to a pure HR policy!):
- senior_dev (Core algorithms, architecture, TypeScript/Python systems)
- frontend (React, UI/UX, Tailwind CSS, forms, dashboards)
- backend (APIs, Express/Node, webhooks, auth services, business logic)
- data_architect (PostgreSQL, Neon branching, SQL schemas, Redis caching)
- security (AppSec, auth hardening, threat modeling, SSRF/XSS/rate-limiting)
- devops (Docker, Kubernetes, CI/CD, scaling, SRE runbooks)
- qa (Edge-case verification, unit/integration tests, adversarial review)
- tech_writer (Docs, postmortems, executive memos, copy)
- common_people (Common People & Public Pulse — assign whenever the problem involves public opinion, everyday user/customer reaction, societal impact, pricing fairness, consumer trust, or non-technical usability!)
- skill_broker (Hermes Skill Broker @skill_bot — assign when the user explicitly requests skill auditing or runbook mapping)
- hr_lead (Can also act as an assigned worker on HR/hiring/onboarding deliverables)
- product_manager (Can also act as an assigned worker on PRD/pricing/strategy deliverables)

Return STRICT JSON with:
- rootTopic: ONE uppercase word (max 12 chars) summarizing the user's request (e.g. CHECKOUT, HIRING, DEBOUNCE, LAUNCH, AUTH, PUBLIC)
- managers: array of 1-3 manager IDs from MANAGERS
- coordinationNote: 1 crisp sentence describing how the manager(s) split the job
- assignments: array of 2-4 objects, each with:
  - personaId: exact ID from WORKERS
  - managerId: exact ID from your chosen managers
  - topicWord: ONE uppercase word (max 12 chars) naming the exact slice this bot works on (e.g. UI, API, SCHEMA, TESTS, RUBRIC, PRICING, SECURITY, DOCKER, PUBLIC)
  - subtask: 1 concrete sentence telling that bot exactly what to build/analyze`;

/**
 * @skill_bot (Hermes Skill Broker) Dynamic Per-Bot Input Monitor & Skill Supplier.
 * Monitors the input/subtask of each assigned bot, searches the installed Hermes SKILL.md catalog,
 * and supplies the most relevant installed skill to each specialist bot.
 */
export function brokerSkillsForBotInputs(
  assignments: SwarmTaskNode[],
  installedSkills: HermesSkill[],
  overallPrompt: string
): SkillSupplyMatch[] {
  const availableSkills = installedSkills.filter((s) => s && s.enabled);
  const pool = availableSkills.length > 0 ? availableSkills : installedSkills;
  if (pool.length === 0 || assignments.length === 0) {
    return [];
  }

  const supplies: SkillSupplyMatch[] = [];

  for (const node of assignments) {
    const botOwnInput = `${node.personaId} ${node.handle} ${node.topicWord} ${node.subtask}`.toLowerCase();
    const botInputContext = `${botOwnInput} ${overallPrompt}`.toLowerCase();

    let bestSkill: HermesSkill = pool[0];
    let bestScore = -1;
    let bestReason = `Matched installed skill [${pool[0].name}] to ${node.handle} (${node.topicWord})`;

    for (const skill of pool) {
      let score = 1;
      const reasons: string[] = [];
      const skillHay = `${skill.id} ${skill.name} ${skill.folder} ${skill.category} ${skill.description} ${(skill.tags ?? []).join(' ')}`.toLowerCase();

      // 1. Primary Persona Specialty & TopicWord Affinity (ensures each specialist gets their domain skill first)
      if (
        (node.personaId === 'data_architect' || node.topicWord === 'SCHEMA') &&
        /\b(neon|postgres|sql|branch|database)\b/.test(skillHay)
      ) {
        score += 32;
        reasons.push('detected SQL/Postgres/Neon schema input');
      }

      if (
        (node.personaId === 'data_architect' || node.topicWord === 'CACHE') &&
        /\b(redis|cache|mutex|semantic)\b/.test(skillHay)
      ) {
        score += 34;
        reasons.push('detected Redis cache/mutex concurrency input');
      }

      if (
        (node.personaId === 'qa' || node.topicWord === 'TESTS') &&
        /\b(test|tdd|driven|verify)\b/.test(skillHay)
      ) {
        score += 36;
        reasons.push('detected test/verification input');
      }

      if (
        (node.personaId === 'security' || node.topicWord === 'SECURITY' || node.topicWord === 'AUTH') &&
        /\b(review|quality|security|gate|audit)\b/.test(skillHay)
      ) {
        score += 34;
        reasons.push('detected security/code-review gate input');
      }

      if (
        (node.personaId === 'frontend' ||
          node.personaId === 'common_people' ||
          node.topicWord === 'UI' ||
          node.topicWord === 'CHECKOUT_UI' ||
          node.topicWord === 'PUBLIC' ||
          node.topicWord === 'OPINION') &&
        /\b(dogfood|ui|ux|bug hunt|checkout)\b/.test(skillHay)
      ) {
        score += 32;
        reasons.push('detected user-journey/UI dogfooding input');
      }

      if (
        (node.personaId === 'senior_dev' ||
          node.personaId === 'backend' ||
          node.topicWord === 'API' ||
          node.topicWord === 'WEBHOOK' ||
          node.topicWord === 'ARCH') &&
        /\b(debug|incident|checkout|systematic)\b/.test(skillHay)
      ) {
        score += 30;
        reasons.push('detected root-cause debugging/API input');
      }

      if (
        (node.personaId === 'tech_writer' ||
          node.personaId === 'product_manager' ||
          node.topicWord === 'DOCS' ||
          node.topicWord === 'REPORT' ||
          node.topicWord === 'PRD') &&
        /\b(citation|research|inspect|validator)\b/.test(skillHay)
      ) {
        score += 32;
        reasons.push('detected research/documentation citation input');
      }

      // 2. Secondary Subtask & Custom Hermes Marketplace Skill Keyword Matching
      const skillTokens = [
        ...skill.name.toLowerCase().split(/[^a-z0-9]+/),
        ...(skill.tags ?? []).map((t) => t.toLowerCase()),
      ].filter((t) => t.length >= 3);

      for (const tok of skillTokens) {
        if (botOwnInput.includes(tok)) {
          score += 4;
          if (reasons.length === 0) {
            reasons.push(`matched keyword "${tok}" in bot subtask`);
          }
        } else if (botInputContext.includes(tok)) {
          score += 2;
          if (reasons.length === 0) {
            reasons.push(`matched keyword "${tok}" in mission context`);
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestSkill = skill;
        const why = reasons[0] ?? `matched ${node.topicWord.toLowerCase()} domain`;
        bestReason = `@skill_bot monitored ${node.handle} (${node.topicWord}) → ${why} → supplied [${skill.name}]`;
      }
    }

    node.skillApplied = bestSkill.name;
    node.skillBrokerReason = bestReason;

    supplies.push({
      nodeId: node.id,
      targetPersonaId: node.personaId,
      targetHandle: node.handle,
      topicWord: node.topicWord,
      monitoredInput: node.subtask.slice(0, 120),
      suppliedSkillId: bestSkill.id,
      suppliedSkillName: bestSkill.name,
      suppliedSkillFolder: bestSkill.folder,
      matchReason: bestReason,
      confidenceScore: Math.min(99, 72 + bestScore * 2),
    });
  }

  return supplies;
}
