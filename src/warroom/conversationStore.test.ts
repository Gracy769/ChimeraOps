import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatConversationTitle,
  removeConversation,
  resolveConversationToOpen,
  upsertConversation,
} from './conversationStore';
import type { ConversationSummary, RealWorkExecution } from './types';

function makeWork(id: string, prompt: string, output = ''): RealWorkExecution {
  return {
    id,
    prompt,
    createdAt: '12:00:00 UTC',
    status: output ? 'completed' : 'running',
    route: null,
    swarmPlan: null,
    synthesisStatus: output ? 'done' : 'idle',
    activeSkills: [],
    stages: [],
    verificationChecks: [],
    finalOutput: output,
  };
}

test('upsertConversation inserts new real conversations at the top and updates without duplicating', () => {
  const initial: ConversationSummary[] = [
    {
      id: 'conv-inc-0304',
      title: 'INC-0304 Checkout Tax Crash',
      kind: 'incident',
      incidentId: 'checkout-tax-crash',
      updatedAt: '03:12 UTC',
      status: 'active',
    },
  ];

  const work = makeWork('work-1', 'Build a Redis rate limiter for Express');
  const afterInsert = upsertConversation(initial, {
    id: 'conv-work-1',
    title: formatConversationTitle(work.prompt),
    kind: 'real',
    incidentId: 'checkout-tax-crash',
    workId: work.id,
    updatedAt: '12:00:00 UTC',
    status: 'working',
    messages: [
      {
        id: 'm1',
        agent: 'human',
        handle: '@you',
        originRepo: 'Chimera Prompt',
        timestamp: '12:00:00 UTC',
        headline: 'Submitted task',
        body: work.prompt,
      },
    ],
    work,
  });

  assert.equal(afterInsert.length, 2);
  assert.equal(afterInsert[0].id, 'conv-work-1');
  assert.equal(afterInsert[0].kind, 'real');

  const completedWork = makeWork(
    'work-1',
    'Build a Redis rate limiter for Express',
    '## Final Deliverable\n```ts\nexport const ok = true;\n```'
  );
  const afterUpdate = upsertConversation(afterInsert, {
    ...afterInsert[0],
    status: 'resolved',
    work: completedWork,
  });

  assert.equal(afterUpdate.length, 2);
  assert.equal(afterUpdate[0].status, 'resolved');
  assert.ok(afterUpdate[0].work?.finalOutput.includes('export const ok = true'));
});

test('resolveConversationToOpen restores real conversation messages, activeWork, and opens Output tab when deliverable exists', () => {
  const work = makeWork(
    'work-42',
    'Compare Neon Postgres vs AWS RDS',
    '## Verdict\nUse Neon Postgres CoW branching for ephemeral CI.'
  );
  const conversations: ConversationSummary[] = [
    {
      id: 'conv-work-42',
      title: 'Compare Neon Postgres vs AWS RDS',
      kind: 'real',
      incidentId: 'checkout-tax-crash',
      workId: work.id,
      updatedAt: '12:05:00 UTC',
      status: 'resolved',
      messages: [
        {
          id: 'u1',
          agent: 'human',
          handle: '@you',
          originRepo: 'Chimera Prompt',
          timestamp: '12:05:00 UTC',
          headline: 'Submitted task',
          body: work.prompt,
        },
      ],
      work,
    },
    {
      id: 'conv-inc-0304',
      title: 'INC-0304 Checkout Tax Crash',
      kind: 'incident',
      incidentId: 'checkout-tax-crash',
      updatedAt: '03:12 UTC',
      status: 'active',
    },
  ];

  const openedReal = resolveConversationToOpen(conversations, [work], 'conv-work-42');
  assert.ok(openedReal);
  assert.equal(openedReal.kind, 'real');
  assert.equal(openedReal.showIncidentSim, false);
  assert.equal(openedReal.targetTab, 'output');
  assert.equal(openedReal.activeWork?.id, 'work-42');
  assert.equal(openedReal.messages?.length, 1);

  const openedIncident = resolveConversationToOpen(conversations, [work], 'conv-inc-0304');
  assert.ok(openedIncident);
  assert.equal(openedIncident.kind, 'incident');
  assert.equal(openedIncident.showIncidentSim, true);
  assert.equal(openedIncident.targetTab, 'orchestrator');
  assert.equal(openedIncident.activeWork, null);
  assert.equal(
    resolveConversationToOpen(
      [{ ...conversations[1], incidentId: null }],
      [],
      'conv-inc-0304'
    ),
    null
  );

  const afterDelete = removeConversation(conversations, 'conv-work-42');
  assert.equal(afterDelete.length, 1);
  assert.equal(afterDelete[0].id, 'conv-inc-0304');
});
