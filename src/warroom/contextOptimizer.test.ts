import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCavemanSystemDirective,
  buildGsdAtomicSpecDirective,
  compactConversationHistory,
  compressCavemanText,
  computeOptimizerTelemetry,
  DEFAULT_OPTIMIZER_SETTINGS,
  headroomSmartCrunch,
} from './contextOptimizer.ts';
import type { AgentMessage } from './types.ts';

test('compressCavemanText strips conversational filler while keeping fenced code intact', () => {
  const raw = [
    'Hello there, could you please help me to fix this bug in order to deploy as soon as possible?',
    '```ts',
    'const message = "could you please keep this exact string inside code";',
    '```',
  ].join('\n');

  const compressed = compressCavemanText(raw, 'full');
  assert.ok(!compressed.toLowerCase().includes('hello there'));
  assert.ok(!compressed.toLowerCase().includes('in order to'));
  assert.ok(
    compressed.includes('const message = "could you please keep this exact string inside code";')
  );
});

test('headroomSmartCrunch deduplicates repeated stack frames', () => {
  const stack = [
    'TypeError: Cannot read properties of undefined',
    '    at calculateOrderTotals (src/services/checkoutService.ts:42:37)',
    '    at calculateOrderTotals (src/services/checkoutService.ts:42:37)',
    '    at calculateOrderTotals (src/services/checkoutService.ts:42:37)',
  ].join('\n');

  const { crunchedText, dedupedFrames } = headroomSmartCrunch(stack);
  assert.equal(dedupedFrames, 2);
  assert.ok(crunchedText.includes('Headroom Smart Crunch: elided 2 duplicate stack frame(s)'));
});

test('compactConversationHistory distills older chat messages into a GSD snapshot', () => {
  const messages: AgentMessage[] = Array.from({ length: 7 }, (_, i) => ({
    id: `m-${i}`,
    agent: i % 2 === 0 ? 'human' : 'fixer',
    handle: i % 2 === 0 ? '@you' : '@senior_dev',
    originRepo: 'Chimera',
    timestamp: '03:00:00 UTC',
    headline: `Turn #${i + 1} headline`,
    routeBadge: 'CODE',
    body: `Detailed engineering payload for turn ${i + 1} with context window data.`,
  }));

  const { snapshot, compactedMessages } = compactConversationHistory(messages, 2);
  assert.equal(snapshot.turnsCompacted, 5);
  assert.ok(snapshot.tokensReclaimed > 0);
  assert.equal(compactedMessages.length, 3); // 1 snapshot + 2 recent
  assert.equal(compactedMessages[0].handle, '@gsd_compactor');
});

test('computeOptimizerTelemetry and directives report active savings across Caveman, Headroom, and GSD', () => {
  const directive = buildCavemanSystemDirective('ultra');
  assert.ok(directive.includes('ULTRACAVE'));

  const gsd = buildGsdAtomicSpecDirective({
    prompt: 'Build sliding window rate limiter',
    workflow: 'short_code',
    rootTopic: 'LIMITER',
  });
  assert.ok(gsd.includes('<gsd_atomic_spec'));

  const telemetry = computeOptimizerTelemetry({
    prompt: 'Could you please write a TypeScript rate limiter with Redis?',
    messages: [],
    settings: DEFAULT_OPTIMIZER_SETTINGS,
  });
  assert.ok(telemetry.savingsPercent > 25);
  assert.equal(telemetry.activeEngines.length, 3);
});
