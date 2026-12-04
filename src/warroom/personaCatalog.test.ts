import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PERSONA_ROSTER,
  brokerSkillsForBotInputs,
  extractOneWordTopic,
  normalizeSwarmPlan,
  sanitizeTopicWord,
  selectPersonaTeamHeuristic,
} from './personaCatalog';
import { validateAttachmentFile } from './taskRouter';
import { createInitialWarRoomState } from './warRoomEngine';

test('PERSONA_ROSTER contains 14 personas with 4 managers and 10 specialists (including @skill_bot and @common_people)', () => {
  assert.equal(PERSONA_ROSTER.length, 14);
  const managers = PERSONA_ROSTER.filter((p) => p.tier === 'manager');
  const specialists = PERSONA_ROSTER.filter((p) => p.tier === 'specialist');
  assert.equal(managers.length, 4);
  assert.equal(specialists.length, 10);
  assert.ok(specialists.some((p) => p.id === 'skill_broker' && p.handle === '@skill_bot'));
  assert.ok(specialists.some((p) => p.id === 'common_people' && p.handle === '@common_people'));
});

test('React + Stripe API prompt selects engineering bots and NEVER assigns HR', () => {
  const plan = selectPersonaTeamHeuristic(
    'Build a React checkout form and Express Stripe webhook API with unit tests',
    'big_code',
    'balanced'
  );
  assert.ok(plan.managers.includes('eng_manager'));
  const assignedIds = plan.assignments.map((a) => a.personaId);
  assert.ok(assignedIds.includes('frontend'), `expected frontend in ${assignedIds.join(',')}`);
  assert.ok(assignedIds.includes('backend'), `expected backend in ${assignedIds.join(',')}`);
  assert.ok(!assignedIds.includes('hr_lead'), 'hr_lead should not be assigned to React + Stripe API');
  for (const node of plan.assignments) {
    assert.ok(!/\s/.test(node.topicWord), `topicWord must be 1 word: ${node.topicWord}`);
    assert.ok(node.topicWord.length >= 2 && node.topicWord.length <= 12);
  }
});

test('Public input / everyday citizen prompt automatically assigns @common_people', () => {
  const plan = selectPersonaTeamHeuristic(
    'Evaluate how everyday people, customers, and public opinion will react to dynamic surge pricing on grocery checkout',
    'research',
    'balanced'
  );
  const assignedIds = plan.assignments.map((a) => a.personaId);
  assert.ok(
    assignedIds.includes('common_people'),
    `expected common_people in ${assignedIds.join(',')}`
  );
  const commonNode = plan.assignments.find((a) => a.personaId === 'common_people');
  assert.ok(commonNode?.topicWord === 'OPINION' || commonNode?.topicWord === 'PUBLIC');
});

test('@skill_bot (brokerSkillsForBotInputs) monitors each bot input and supplies the matching installed Hermes skill', () => {
  const initialSkills = createInitialWarRoomState().skills;
  const plan = selectPersonaTeamHeuristic(
    'Design a Neon Postgres database schema, Redis mutex cache lock, and unit regression test suite',
    'big_code',
    'max'
  );
  const supplies = brokerSkillsForBotInputs(
    plan.assignments,
    initialSkills,
    'Design a Neon Postgres database schema, Redis mutex cache lock, and unit regression test suite'
  );

  assert.equal(supplies.length, plan.assignments.length);
  for (const match of supplies) {
    assert.ok(match.suppliedSkillName.length > 0);
    assert.ok(match.matchReason.includes('@skill_bot monitored'));
  }

  const dataMatch = supplies.find((s) => s.targetPersonaId === 'data_architect');
  if (dataMatch) {
    const lowerName = dataMatch.suppliedSkillName.toLowerCase();
    assert.ok(
      lowerName.includes('neon') || lowerName.includes('redis'),
      `Expected Neon or Redis skill for @data_architect, got ${dataMatch.suppliedSkillName}`
    );
  }

  const qaMatch = supplies.find((s) => s.targetPersonaId === 'qa');
  if (qaMatch) {
    assert.ok(
      qaMatch.suppliedSkillName.toLowerCase().includes('test-driven'),
      `Expected test-driven-development skill for @qa, got ${qaMatch.suppliedSkillName}`
    );
  }
});

test('validateAttachmentFile strictly rejects .zip and compressed archives while accepting code and text files', () => {
  assert.equal(validateAttachmentFile({ name: 'bundle.zip', type: 'application/zip' }).ok, false);
  assert.equal(validateAttachmentFile({ name: 'ARCHIVE.ZIP' }).ok, false);
  assert.equal(validateAttachmentFile({ name: 'backup.tar.gz' }).ok, false);
  assert.equal(validateAttachmentFile({ name: 'release.rar' }).ok, false);
  assert.equal(validateAttachmentFile({ name: 'pack.7z' }).ok, false);

  assert.equal(validateAttachmentFile({ name: 'checkoutService.ts', size: 2048 }).ok, true);
  assert.equal(validateAttachmentFile({ name: 'production.log', size: 8192 }).ok, true);
  assert.equal(validateAttachmentFile({ name: 'schema.sql', size: 1024 }).ok, true);
});

test('HR hiring prompt assigns HR Lead and does NOT assign Frontend Engineer', () => {
  const plan = selectPersonaTeamHeuristic(
    'Create a Senior Backend Engineer hiring rubric, candidate interview scorecard, and 30-60-90 onboarding policy',
    'deep_reasoning',
    'balanced'
  );
  assert.ok(plan.managers.includes('hr_lead'));
  const assignedIds = plan.assignments.map((a) => a.personaId);
  assert.ok(assignedIds.includes('hr_lead'), `expected hr_lead in ${assignedIds.join(',')}`);
  assert.ok(!assignedIds.includes('frontend'), 'frontend should not be assigned to HR hiring rubric');
});

test('Cross-functional SaaS launch activates a group of managers', () => {
  const plan = selectPersonaTeamHeuristic(
    'Plan a SaaS launch with pricing tiers, hiring roadmap, and Kubernetes deployment architecture',
    'deep_reasoning',
    'max'
  );
  assert.ok(plan.managers.length >= 2, `expected manager council (>=2), got ${plan.managers.join(',')}`);
  assert.ok(plan.managers.includes('senior_manager'));
});

test('Trivial greeting fast-lanes directly to senior_manager with 1 node', () => {
  const plan = selectPersonaTeamHeuristic('hi', 'trivial', 'fast');
  assert.deepEqual(plan.managers, ['senior_manager']);
  assert.equal(plan.assignments.length, 1);
  assert.equal(plan.assignments[0].personaId, 'senior_manager');
});

test('normalizeSwarmPlan filters unknown persona IDs and enforces 1-word uppercase topics', () => {
  const plan = normalizeSwarmPlan(
    {
      rootTopic: 'checkout flow extra words',
      managers: ['@eng_manager', 'nonexistent_boss'],
      coordinationNote: 'Split checkout into UI and API.',
      assignments: [
        {
          personaId: 'frontend',
          managerId: 'eng_manager',
          topicWord: 'checkout ui extra',
          subtask: 'Build the React form',
        },
        {
          personaId: 'fake_bot_999',
          managerId: 'eng_manager',
          topicWord: 'FAKE',
          subtask: 'Should be dropped',
        },
        {
          personaId: 'backend',
          managerId: 'invalid_mgr',
          topicWord: 'webhook/api',
          subtask: 'Build the Stripe webhook handler',
        },
      ],
    },
    'Build a checkout form and Stripe webhook',
    'big_code',
    'balanced'
  );

  assert.equal(plan.rootTopic, 'CHECKOUT');
  assert.deepEqual(plan.managers, ['eng_manager']);
  assert.equal(plan.assignments.length, 2);
  assert.equal(plan.assignments[0].topicWord, 'CHECKOUT');
  assert.equal(plan.assignments[1].topicWord, 'WEBHOOK');
  assert.equal(plan.assignments[1].managerId, 'eng_manager');
  assert.equal(sanitizeTopicWord('  hello world  ', 'TASK'), 'HELLO');
  assert.equal(extractOneWordTopic('Build a React checkout modal'), 'REACT');
});
