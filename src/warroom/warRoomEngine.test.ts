import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMemoryFact,
  applyCustomGeminiDiagnosis,
  approveAndDeployFix,
  createInitialWarRoomState,
  dispatchPromptToWarRoom,
  executeEndpointProbe,
  executeSandboxRegressionSuite,
  generatePostmortemMarkdown,
  inferIncidentFromPrompt,
  rejectAndRerunFix,
  removeMemoryFact,
  runAllEndpointProbes,
  runFullWarRoomPipeline,
  runSingleEndpointProbe,
  stepWarRoomAgent,
  toggleRoutineJob,
} from './warRoomEngine';

test('unpatched production endpoints return exact failure codes while Auth and Search stay 200 OK', () => {
  const crash = executeEndpointProbe('checkout-tax-crash', false, 'checkout-charge');
  assert.equal(crash.ok, false);
  assert.equal(crash.httpStatus, 500);

  const auth = executeEndpointProbe('checkout-tax-crash', false, 'auth-session');
  assert.equal(auth.ok, true);
  assert.equal(auth.httpStatus, 200);

  const search = executeEndpointProbe('checkout-tax-crash', false, 'catalog-search');
  assert.equal(search.ok, true);
  assert.equal(search.httpStatus, 200);
});

test('running live endpoint probes records error spikes when unpatched and heals all 5 endpoints after deploy', () => {
  const initial = createInitialWarRoomState('checkout-tax-crash');
  const probedFail = runSingleEndpointProbe(initial, 'checkout-charge');
  assert.equal(probedFail.lastProbe?.httpStatus, 500);
  assert.equal(probedFail.errorSpikeCount, initial.errorSpikeCount + 1);

  const verified = runFullWarRoomPipeline(probedFail);
  const deployed = approveAndDeployFix(verified);
  const swept = runAllEndpointProbes(deployed);

  assert.equal(
    Object.values(swept.probeResults).every((r) => r.ok && r.httpStatus === 200),
    true
  );
  assert.equal(
    swept.redisCache.some((r) => r.fingerprint.includes('tax_profiles_regionrate')),
    true
  );
});

test('sandbox regression suite verifies all 4 isolated checks cleanly', () => {
  const tests = executeSandboxRegressionSuite('neon-pool-leak');
  assert.equal(tests.length, 4);
  assert.equal(tests.every((t) => t.passed), true);
});

test('4-agent War Room pipeline steps cleanly to awaiting-human and blocks live deploy until approved', () => {
  let state = createInitialWarRoomState('checkout-tax-crash');
  assert.equal(state.livePatched, false);

  state = stepWarRoomAgent(state);
  assert.equal(state.stageStatuses.investigator, 'passed');
  assert.equal(state.currentStage, 'fixer');
  assert.equal(state.activeWire, 'orch->fix');

  state = stepWarRoomAgent(state);
  assert.equal(state.stageStatuses.fixer, 'passed');
  assert.equal(state.currentStage, 'tester');

  state = stepWarRoomAgent(state);
  assert.equal(state.stageStatuses.tester, 'passed');
  assert.equal(state.sandboxTests.length, 4);
  assert.equal(state.neonBranches.some((b) => b.branchName.startsWith('sandbox/')), true);

  state = stepWarRoomAgent(state);
  assert.equal(state.stageStatuses.reviewer, 'passed');
  assert.equal(state.currentStage, 'awaiting-human');
  assert.equal(state.livePatched, false);
});

test('human rejection routes back to @fixer and increments attempt count', () => {
  const verified = runFullWarRoomPipeline(createInitialWarRoomState('neon-pool-leak'));
  const rejected = rejectAndRerunFix(verified, 'Tighten rollback error guard.');

  assert.equal(rejected.attemptNumber, 2);
  assert.equal(rejected.currentStage, 'fixer');
  assert.equal(rejected.stageStatuses.reviewer, 'rejected');
  assert.equal(rejected.livePatched, false);
});

test('prompt router maps natural prompts, custom diagnosis overrides active file, and postmortem exports markdown', () => {
  assert.equal(inferIncidentFromPrompt('Neon postgres connection pool exhausted'), 'neon-pool-leak');
  assert.equal(inferIncidentFromPrompt('Redis cache serving stale prices'), 'redis-cache-poison');
  assert.equal(inferIncidentFromPrompt('Checkout endpoint throwing 500'), 'checkout-tax-crash');

  let state = dispatchPromptToWarRoom(
    createInitialWarRoomState(),
    'Fix our Neon database connection pool timeout'
  );
  assert.equal(state.incidentId, 'neon-pool-leak');
  assert.equal(state.stageStatuses.investigator, 'active');

  state = applyCustomGeminiDiagnosis(state, {
    title: 'Webhook Signature Crash',
    affectedFile: 'src/webhooks/stripe.ts',
    affectedLine: 71,
    rootCauseSummary: 'Missing raw body buffer guard on webhook parser.',
    fixRationale: 'Check Buffer.isBuffer(req.body) before HMAC comparison.',
    unifiedDiff: '--- a/src/webhooks/stripe.ts\n+++ b/src/webhooks/stripe.ts',
    plainEnglishReport: 'Webhook verification crashed on empty payloads.',
    reviewerNotes: 'Clean 3-line guard.',
    rawStackTrace: 'TypeError: rawBody is undefined',
  });
  assert.equal(state.sessionTitle, 'Webhook Signature Crash');

  const md = generatePostmortemMarkdown(runFullWarRoomPipeline(state));
  assert.equal(md.includes('Webhook Signature Crash'), true);
  assert.equal(md.includes('src/webhooks/stripe.ts'), true);
});

test('memory facts and routines update state immutably', () => {
  let state = createInitialWarRoomState();
  assert.equal(state.memoryFacts.length, 0);

  state = addMemoryFact(state, 'Never run Redis FLUSHALL during flash sales', 'Cache Rule');
  assert.equal(state.memoryFacts.length, 1);
  const factId = state.memoryFacts[0].id;

  state = removeMemoryFact(state, factId);
  assert.equal(state.memoryFacts.length, 0);

  const firstRoutine = state.routines[0];
  state = toggleRoutineJob(state, firstRoutine.id);
  assert.equal(state.routines[0].enabled, !firstRoutine.enabled);
});
