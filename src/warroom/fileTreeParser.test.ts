import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNightShiftBriefing,
  extractVirtualFiles,
  groupFilesByFolder,
} from './fileTreeParser';
import { createInitialWarRoomState } from './warRoomEngine';

test('extractVirtualFiles builds multi-file tree from real work markdown fences and shift handoff', () => {
  const state = createInitialWarRoomState('checkout-tax-crash', 'gemini-4-hydrogen');
  state.activeWork = {
    id: 'work-test-1',
    prompt: 'Fix inventory concurrency and checkout DB schema',
    createdAt: '10:00:00 UTC',
    status: 'completed',
    route: {
      workflow: 'big_code',
      complexity: 'high',
      mode: 'balanced',
      reasoning_required: true,
      estimated_output_tokens: 900,
      language: 'ts',
      rationale: 'Multi-file engineering deliverable',
      eta_seconds: 8,
    },
    swarmPlan: {
      rootTopic: 'CHECKOUT',
      managers: ['senior_manager'],
      coordinationNote: 'Splitting DB and service layers',
      assignments: [],
    },
    synthesisStatus: 'done',
    activeSkills: ['neon-pool-audit'],
    stages: [
      {
        role: 'backend',
        handle: '@backend',
        headline: 'Database Schema & Guardrails',
        summary: 'Created idempotent SQL tables',
        content: '',
        durationMs: 420,
        topicWord: 'SCHEMA',
      },
      {
        role: 'senior_dev',
        handle: '@senior_dev',
        headline: 'Checkout Service Implementation',
        summary: 'Implemented atomic stock decrement',
        content: '',
        durationMs: 510,
        topicWord: 'SERVICE',
      },
    ],
    verificationChecks: [
      {
        name: 'SQL Idempotency',
        status: 'pass',
        detail: 'All CREATE TABLE statements use IF NOT EXISTS',
      },
    ],
    finalOutput: [
      '## 1. Database Schema & Guardrails',
      '```sql',
      'CREATE TABLE IF NOT EXISTS products (id UUID PRIMARY KEY, stock INT NOT NULL);',
      '```',
      '## 2. Checkout Service Patch',
      '```ts',
      '// src/services/inventoryLock.ts',
      'export async function reserveStock(productId: string, qty: number) {',
      '  return { productId, qty, reserved: true };',
      '}',
      '```',
    ].join('\n'),
  };

  const files = extractVirtualFiles(state, false);
  assert.equal(files.length, 3);
  assert.equal(files[0].language, 'sql');
  assert.ok(files[0].addedLines >= 1);
  assert.equal(files[1].path, 'src/services/inventoryLock.ts');
  assert.equal(files[2].fileName, 'SHIFT_HANDOFF.md');

  const groups = groupFilesByFolder(files);
  assert.ok(groups.length >= 2);

  const briefing = buildNightShiftBriefing(state, false, files);
  assert.equal(briefing.deSloppifyStatus, 'SURGICAL');
  assert.equal(briefing.handoffs.length, 2);
});

test('extractVirtualFiles builds incident file tree when showIncidentSim is true', () => {
  const state = createInitialWarRoomState('checkout-tax-crash', 'gemini-4-hydrogen');
  const files = extractVirtualFiles(state, true);
  assert.equal(files.length, 3);
  assert.equal(files[0].path, 'src/services/checkoutService.ts');
  assert.ok(files[0].addedLines >= 1);
  assert.ok(files[0].removedLines >= 1);
});

test('extractVirtualFiles returns empty array by default when no code has been generated', () => {
  const state = createInitialWarRoomState('checkout-tax-crash', 'gemini-4-hydrogen');
  const files = extractVirtualFiles(state, false);
  assert.equal(files.length, 0);
  const briefing = buildNightShiftBriefing(state, false, files);
  assert.equal(briefing.atomicCommits, 0);
  assert.equal(briefing.handoffs.length, 0);
});
