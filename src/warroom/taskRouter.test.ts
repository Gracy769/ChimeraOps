import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAgentSystemPrompt,
  classifyPromptHeuristic,
  normalizeRouteDecision,
  parseHermesSkillMarkdown,
  selectRelevantSkills,
  shouldPrefetchSwarmPlan,
  shouldRunFullSwarm,
  validateSafeSkillUrl,
} from './taskRouter';
import { OFFICIAL_HERMES_SKILLS } from './hermesCatalog';
import {
  createInitialWarRoomState,
  installHermesSkill,
  removeHermesSkill,
} from './warRoomEngine';

test('classifyPromptHeuristic fast-lanes greetings, banter, identity, and char-counting cleanly', () => {
  const hi = classifyPromptHeuristic('hi');
  assert.ok(hi);
  assert.equal(hi.workflow, 'trivial');
  assert.equal(hi.mode, 'fast');
  assert.equal(hi.shortcut, 'greeting');

  const banter = classifyPromptHeuristic('really?');
  assert.ok(banter);
  assert.equal(banter.workflow, 'trivial');
  assert.equal(banter.shortcut, 'banter');

  const identity = classifyPromptHeuristic('who are you?');
  assert.ok(identity);
  assert.equal(identity.workflow, 'trivial');
  assert.equal(identity.shortcut, 'identity');

  const count = classifyPromptHeuristic("how many r's in strawberry");
  assert.ok(count);
  assert.equal(count.workflow, 'short_code');
  assert.equal(count.shortcut, 'char_count');

  const followup = classifyPromptHeuristic('tell me more about that patch');
  assert.ok(followup);
  assert.equal(followup.workflow, 'chat');
  assert.equal(followup.shortcut, 'followup');

  const liveWeatherFollowup = classifyPromptHeuristic('tell me more about the weather today');
  assert.equal(liveWeatherFollowup, null);

  const realEngineeringTask = classifyPromptHeuristic(
    'Write a TypeScript sliding-window rate limiter middleware for Express backed by Redis'
  );
  assert.equal(realEngineeringTask, null);
});

test('shouldRunFullSwarm routes trivial/fast to direct lane and substantive tasks to 4-agent swarm', () => {
  assert.equal(shouldRunFullSwarm('trivial', 'balanced'), false);
  assert.equal(shouldRunFullSwarm('trivial', 'max'), false);
  assert.equal(shouldRunFullSwarm('big_code', 'fast'), false);
  assert.equal(shouldRunFullSwarm('big_code', 'balanced'), true);
  assert.equal(shouldRunFullSwarm('short_code', 'balanced'), true);
  assert.equal(shouldRunFullSwarm('research', 'balanced'), true);
  assert.equal(shouldRunFullSwarm('chat', 'balanced'), false);
  assert.equal(shouldRunFullSwarm('chat', 'max'), true);
});

test('shouldPrefetchSwarmPlan overlaps only explicit technical work outside fast mode', () => {
  assert.equal(shouldPrefetchSwarmPlan('build a 3d model of a car', 'balanced'), true);
  assert.equal(shouldPrefetchSwarmPlan('debug the checkout API timeout', 'max'), true);
  assert.equal(shouldPrefetchSwarmPlan('build a 3d model of a car', 'fast'), false);
  assert.equal(shouldPrefetchSwarmPlan('write a poem about a car', 'balanced'), false);
  assert.equal(shouldPrefetchSwarmPlan('tell me about your day', 'balanced'), false);
});

test('normalizeRouteDecision sanitizes unknown workflows and preserves embedded code prompts', () => {
  const sanitized = normalizeRouteDecision(
    {
      workflow: 'nonexistent_lane',
      complexity: 'extreme',
      estimated_output_tokens: 999999,
      refined_prompt: 'Rewritten prompt',
    },
    'Fix this ```ts\nconst x = 1;\n```'
  );
  assert.equal(sanitized.workflow, 'chat');
  assert.equal(sanitized.complexity, 'medium');
  assert.equal(sanitized.estimated_output_tokens, 8000);
  assert.equal(sanitized.refined_prompt, undefined);
});

test('validateSafeSkillUrl enforces HTTPS GitHub/Hermes allowlist and blocks SSRF/traversal', () => {
  const slug = validateSafeSkillUrl('nousresearch/hermes-agent/skills/software-development/dogfood');
  assert.equal(slug.ok, true);
  if (slug.ok) {
    assert.equal(
      slug.fetchUrl,
      'https://raw.githubusercontent.com/nousresearch/hermes-agent/main/skills/software-development/dogfood/SKILL.md'
    );
  }

  const githubBlob = validateSafeSkillUrl(
    'https://github.com/nousresearch/hermes-agent/blob/main/skills/software-development/dogfood/SKILL.md'
  );
  assert.equal(githubBlob.ok, true);
  if (githubBlob.ok) {
    assert.equal(
      githubBlob.fetchUrl,
      'https://raw.githubusercontent.com/nousresearch/hermes-agent/main/skills/software-development/dogfood/SKILL.md'
    );
  }

  assert.equal(validateSafeSkillUrl('http://raw.githubusercontent.com/a/b/main/SKILL.md').ok, false);
  assert.equal(validateSafeSkillUrl('https://127.0.0.1/SKILL.md').ok, false);
  assert.equal(validateSafeSkillUrl('https://evil.example.com/SKILL.md').ok, false);
  assert.equal(validateSafeSkillUrl('nousresearch/hermes-agent/skills/../secret').ok, false);
});

test('parseHermesSkillMarkdown extracts YAML frontmatter and skill engine installs/removes cleanly', () => {
  const parsed = parseHermesSkillMarkdown(
    `---
name: dogfood
description: "Exploratory QA skill"
version: 1.4.0
author: NousResearch
tags: [qa, browser, testing]
---
# Dogfood
Run thorough verification.`,
    { id: 'dogfood', name: 'fallback', folder: 'skills/dogfood/SKILL.md' }
  );
  assert.equal(parsed.name, 'dogfood');
  assert.equal(parsed.description, 'Exploratory QA skill');
  assert.equal(parsed.version, '1.4.0');
  assert.deepEqual(parsed.tags, ['qa', 'browser', 'testing']);

  let state = createInitialWarRoomState();
  const initialCount = state.skills.length;
  state = installHermesSkill(state, {
    id: 'custom-dogfood',
    name: 'dogfood',
    folder: 'nousresearch/hermes-agent/skills/software-development/dogfood/SKILL.md',
    category: 'software-development',
    description: 'QA skill',
    version: '1.4.0',
    author: 'NousResearch',
    tags: ['qa'],
    source: 'hermes-marketplace',
    trustLevel: 'official',
    enabled: true,
    triggersOn: [],
    markdown: '# Dogfood',
  });
  assert.equal(state.skills.length, initialCount + 1);
  assert.equal(state.skills[0].id, 'custom-dogfood');

  state = removeHermesSkill(state, 'custom-dogfood');
  assert.equal(state.skills.length, initialCount);

  const selected = selectRelevantSkills(OFFICIAL_HERMES_SKILLS, 'short_code', 'debug checkout 500 error');
  assert.equal(selected.length > 0, true);
  const prompt = buildAgentSystemPrompt({
    workflow: 'short_code',
    role: 'fixer',
    mode: 'balanced',
    activeSkills: selected,
    memoryFacts: ['Never run FLUSHALL'],
  });
  assert.equal(prompt.includes('LOADED HERMES SKILL.MD RUNBOOKS'), true);
  assert.equal(prompt.includes('Never run FLUSHALL'), true);
});
