import { OFFICIAL_HERMES_SKILLS } from './hermesCatalog';
import type {
  EndpointSpec,
  HermesPluginHook,
  HermesSkill,
  IncidentBlueprint,
  IncidentId,
  ProviderProfile,
} from './types';

export const FRANKENSTEIN_STICKER_IMAGE =
  '/src/assets/images/kiroween_frankenstein_ghost_1796395388374.jpg';
export const SKULL_PCB_STICKER_IMAGE =
  '/src/assets/images/kiroween_skeleton_ghost_1796395386343.jpg';
export const BRAIN_JAR_STICKER_IMAGE =
  '/src/assets/images/kiroween_classic_ghost_1796395386945.jpg';
export const TESLA_HAND_STICKER_IMAGE =
  '/src/assets/images/kiroween_skill_ghost_1796395388688.jpg';
export const STITCHED_HEART_STICKER_IMAGE =
  '/src/assets/images/kiroween_surgical_ghost_1796395393174.jpg';
export const LAB_COIL_STICKER_IMAGE =
  '/src/assets/images/kiroween_scientist_ghost_1796395392076.jpg';

/**
 * Maps any persona ID, legacy agent role, or schematic node ID to its matching
 * Kiroween 3D clay ghost mascot variant.
 */
export function getKiroweenGhostAvatar(idOrKey: string): string {
  const key = idOrKey.trim().toLowerCase().replace(/^@/, '');
  switch (key) {
    case 'frankenstein':
    case 'orchestrator':
    case 'eng_manager':
    case 'senior_dev':
    case 'fixer':
      return FRANKENSTEIN_STICKER_IMAGE;
    case 'skull':
    case 'security':
    case 'qa':
    case 'tester':
    case 'reviewer':
      return SKULL_PCB_STICKER_IMAGE;
    case 'brain':
    case 'senior_manager':
    case 'product_manager':
    case 'common_people':
    case 'tech_writer':
      return BRAIN_JAR_STICKER_IMAGE;
    case 'tesla':
    case 'skill_broker':
    case 'skill_bot':
    case 'hr_lead':
      return TESLA_HAND_STICKER_IMAGE;
    case 'surgical':
    case 'frontend':
    case 'backend':
      return STITCHED_HEART_STICKER_IMAGE;
    case 'scientist':
    case 'data_architect':
    case 'devops':
    case 'investigator':
    case 'redis':
    case 'neon':
      return LAB_COIL_STICKER_IMAGE;
    default:
      return FRANKENSTEIN_STICKER_IMAGE;
  }
}

export const PROVIDER_PROFILES: ProviderProfile[] = [
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    origin: 'Server Proxy (Live)',
    transport: 'Google GenAI SDK',
    latencyLabel: 'Live AI Route',
  },
  {
    id: 'claude-sonnet-adapter',
    name: 'Claude Sonnet (BYOM)',
    origin: 'Hermes Provider ABC',
    transport: 'Server Adapter',
    latencyLabel: 'Adapter Ready',
  },
  {
    id: 'openai-gpt4o-adapter',
    name: 'OpenAI GPT-4o (BYOM)',
    origin: 'Rakazo BYOM Router',
    transport: 'Server Adapter',
    latencyLabel: 'Adapter Ready',
  },
  {
    id: 'ollama-local-qwen',
    name: 'Local Ollama / Qwen',
    origin: 'OpenMausBot Local VM',
    transport: 'Local Loopback',
    latencyLabel: 'Offline Mode',
  },
];

export const PRODUCTION_ENDPOINTS: EndpointSpec[] = [
  {
    id: 'checkout-charge',
    method: 'POST',
    path: '/api/checkout/charge',
    service: 'checkout-service',
    description: 'Calculates regional tax, applies promo codes, and captures payment intent.',
    samplePayload: '{ "subtotalUsd": 420, "coupon": "FLASH30", "region": "EU-WEST" }',
  },
  {
    id: 'orders-reserve',
    method: 'POST',
    path: '/api/orders/reserve',
    service: 'neon-order-repo',
    description: 'Acquires a Neon Postgres pool connection and reserves stock transactionally.',
    samplePayload: '{ "sku": "SKU-9041", "qty": 2, "branch": "main" }',
  },
  {
    id: 'pricing-quote',
    method: 'GET',
    path: '/api/pricing/quote?sku=SKU-9041&coupon=FLASH30',
    service: 'redis-price-store',
    description: 'Resolves cached SKU pricing across coupon and region dimensions in Redis.',
    samplePayload: '{ "sku": "SKU-9041", "coupon": "FLASH30", "region": "EU-WEST" }',
  },
  {
    id: 'auth-session',
    method: 'POST',
    path: '/api/auth/session',
    service: 'auth-service',
    description: 'Validates JWT session claims and issues rotating refresh cookies.',
    samplePayload: '{ "email": "oncall@acme.dev", "grant": "password" }',
  },
  {
    id: 'catalog-search',
    method: 'GET',
    path: '/api/catalog/search?q=gateway',
    service: 'search-indexer',
    description: 'Executes low-latency full-text lookup across active service records.',
    samplePayload: '{ "q": "gateway", "limit": 10 }',
  },
];

export const INCIDENT_ORDER: IncidentId[] = [
  'checkout-tax-crash',
  'neon-pool-leak',
  'redis-cache-poison',
];

export const INCIDENTS: Record<IncidentId, IncidentBlueprint> = {
  'checkout-tax-crash': {
    id: 'checkout-tax-crash',
    code: 'INC-0304',
    title: 'Checkout Tax Profile Crash',
    detectedAt: '03:04:18 UTC',
    severity: 'SEV-1',
    affectedFile: 'src/services/checkoutService.ts',
    affectedLine: 42,
    revenueAtRiskPerMin: 1840,
    errorTitle: "TypeError: Cannot read properties of undefined (reading 'regionRate')",
    stackTrace: `TypeError: Cannot read properties of undefined (reading 'regionRate')
    at calculateOrderTotals (src/services/checkoutService.ts:42:37)
    at processCheckout (src/services/checkoutService.ts:68:18)
    at POST /api/checkout/charge (src/routes/checkout.ts:19:24)
    [request_id=req_9f41a2 | coupon=FLASH30 | region=EU-WEST]`,
    buggyCode: `export function calculateOrderTotals(subtotal: number, coupon: string, region: string) {
  const discount = coupon === 'FLASH30' ? subtotal * 0.30 : 0;
  // BUG: TAX_PROFILES only defines 'US-EAST' & 'US-WEST'; EU/APAC traffic hits undefined
  const taxProfile = TAX_PROFILES[region];
  const taxUsd = (subtotal - discount) * taxProfile.regionRate;
  return { subtotal, discount, taxUsd, total: subtotal - discount + taxUsd };
}`,
    patchedCode: `export function calculateOrderTotals(subtotal: number, coupon: string, region: string) {
  const discount = coupon === 'FLASH30' ? subtotal * 0.30 : 0;
  const DEFAULT_TAX_RATE = 0.08;
  const taxRate = TAX_PROFILES[region]?.regionRate ?? DEFAULT_TAX_RATE;
  const taxableBase = Math.max(0, subtotal - discount);
  const taxUsd = Number((taxableBase * taxRate).toFixed(2));
  return { subtotal, discount, taxUsd, total: Number((taxableBase + taxUsd).toFixed(2)) };
}`,
    unifiedDiff: `--- a/src/services/checkoutService.ts
+++ b/src/services/checkoutService.ts
@@ -39,5 +39,7 @@ export function calculateOrderTotals(subtotal: number, coupon: string, region: s
   const discount = coupon === 'FLASH30' ? subtotal * 0.30 : 0;
-  const taxProfile = TAX_PROFILES[region];
-  const taxUsd = (subtotal - discount) * taxProfile.regionRate;
-  return { subtotal, discount, taxUsd, total: subtotal - discount + taxUsd };
+  const DEFAULT_TAX_RATE = 0.08;
+  const taxRate = TAX_PROFILES[region]?.regionRate ?? DEFAULT_TAX_RATE;
+  const taxableBase = Math.max(0, subtotal - discount);
+  const taxUsd = Number((taxableBase * taxRate).toFixed(2));
+  return { subtotal, discount, taxUsd, total: Number((taxableBase + taxUsd).toFixed(2)) };
 }`,
    rootCauseSummary:
      'Traffic from international regions (EU-WEST / APAC) triggered an unguarded lookup on TAX_PROFILES[region], crashing checkoutService.ts:42 before payment capture.',
    plainEnglishReport:
      'POST /api/checkout/charge began returning HTTP 500 at 3:04 AM for non-US traffic because the tax helper assumed every region existed in a hardcoded lookup table. @fixer added a safe 8% fallback rate with clean rounding, and @tester verified all 4 sandbox checks—Checkout, Auth, and Search—on an isolated Neon branch before asking for your approval.',
    fixRationale:
      'Optional chaining with a deterministic DEFAULT_TAX_RATE fallback prevents uncaught TypeErrors while preserving exact US rates and never touching auth or search modules.',
    reviewerNotes:
      'Diff is strictly scoped to 5 lines inside calculateOrderTotals. Zero schema mutations, zero regressions across Auth and Search endpoints.',
    skillId: 'checkout-500-triage',
    semanticFingerprint: 'typeerror:checkoutservice:tax_profiles_regionrate_undefined',
  },
  'neon-pool-leak': {
    id: 'neon-pool-leak',
    code: 'INC-0319',
    title: 'Neon Postgres Pool Exhaustion',
    detectedAt: '03:19:44 UTC',
    severity: 'SEV-1',
    affectedFile: 'src/db/neonOrderRepo.ts',
    affectedLine: 29,
    revenueAtRiskPerMin: 2450,
    errorTitle: 'Error: Neon pool timeout exceeded (20/20 clients checked out, 0 idle)',
    stackTrace: `Error: timeout exceeded when trying to connect (max_clients=20)
    at NeonPool.connect (src/db/neonOrderRepo.ts:29:22)
    at reserveInventoryAndCharge (src/services/checkoutService.ts:84:15)
    at POST /api/orders/reserve (src/routes/orders.ts:19:24)
    [neon_branch=main | active_connections=20/20 | wait_queue=147]`,
    buggyCode: `export async function reserveInventoryAndCharge(sku: string, qty: number) {
  const client = await neonPool.connect();
  await client.query('BEGIN');
  // BUG: early return on validation leaks checked-out Neon client forever
  if (qty <= 0) return { ok: false, reason: 'invalid_qty' };
  await client.query('UPDATE inventory SET stock = stock - $1 WHERE sku = $2', [qty, sku]);
  await client.query('COMMIT');
  client.release();
}`,
    patchedCode: `export async function reserveInventoryAndCharge(sku: string, qty: number) {
  if (qty <= 0) return { ok: false, reason: 'invalid_qty' };
  const client = await neonPool.connect();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE inventory SET stock = stock - $1 WHERE sku = $2', [qty, sku]);
    await client.query('COMMIT');
    return { ok: true };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}`,
    unifiedDiff: `--- a/src/db/neonOrderRepo.ts
+++ b/src/db/neonOrderRepo.ts
@@ -26,8 +26,15 @@ export async function reserveInventoryAndCharge(sku: string, qty: number) {
+  if (qty <= 0) return { ok: false, reason: 'invalid_qty' };
   const client = await neonPool.connect();
-  await client.query('BEGIN');
-  if (qty <= 0) return { ok: false, reason: 'invalid_qty' };
-  await client.query('UPDATE inventory SET stock = stock - $1 WHERE sku = $2', [qty, sku]);
-  await client.query('COMMIT');
-  client.release();
+  try {
+    await client.query('BEGIN');
+    await client.query('UPDATE inventory SET stock = stock - $1 WHERE sku = $2', [qty, sku]);
+    await client.query('COMMIT');
+    return { ok: true };
+  } catch (err) {
+    await client.query('ROLLBACK');
+    throw err;
+  } finally {
+    client.release();
+  }
 }`,
    rootCauseSummary:
      'An early return inside reserveInventoryAndCharge skipped client.release(), leaking Neon PostgreSQL connections until all 20 pool slots deadlocked.',
    plainEnglishReport:
      'POST /api/orders/reserve stalled at 3:19 AM because invalid requests checked out Neon database clients and returned early without releasing them. @fixer moved validation before pool acquisition and wrapped the transaction in try/catch/finally so every lease is guaranteed to return.',
    fixRationale:
      'Validating inputs prior to pool checkout and guaranteeing client.release() inside finally{} eliminates connection leaks under both happy and error paths.',
    reviewerNotes:
      'Verified atomic ROLLBACK on exception and guaranteed release(). Neon branch stress probe confirmed 0 leaked clients across 50 concurrent requests.',
    skillId: 'skill-neon-pool-audit',
    semanticFingerprint: 'pgpool:neonorderrepo:client_release_leak_timeout',
  },
  'redis-cache-poison': {
    id: 'redis-cache-poison',
    code: 'INC-0341',
    title: 'Redis Price Cache Mismatch',
    detectedAt: '03:41:09 UTC',
    severity: 'SEV-2',
    affectedFile: 'src/cache/redisPriceStore.ts',
    affectedLine: 18,
    revenueAtRiskPerMin: 960,
    errorTitle: 'PricingError: Payment gateway rejected stale cached total ($420 vs $294)',
    stackTrace: `PricingError: Gateway price integrity mismatch (cached=420.00, expected=294.00)
    at verifyCartPricing (src/cache/redisPriceStore.ts:18:11)
    at GET /api/pricing/quote (src/routes/pricing.ts:14:9)
    [redis_key=price:SKU-9041 | missing_key_dims=coupon,region]`,
    buggyCode: `export function buildPriceCacheKey(sku: string, _coupon: string, _region: string) {
  // BUG: omits coupon and region from cache key, poisoning discounted quotes
  return \`price:\${sku}\`;
}`,
    patchedCode: `export function buildPriceCacheKey(sku: string, coupon: string, region: string) {
  const safeCoupon = (coupon || 'NONE').toUpperCase();
  const safeRegion = (region || 'US-EAST').toUpperCase();
  return \`price:v2:\${sku}:\${safeCoupon}:\${safeRegion}\`;
}`,
    unifiedDiff: `--- a/src/cache/redisPriceStore.ts
+++ b/src/cache/redisPriceStore.ts
@@ -15,4 +15,6 @@
-export function buildPriceCacheKey(sku: string, _coupon: string, _region: string) {
-  return \`price:\${sku}\`;
+export function buildPriceCacheKey(sku: string, coupon: string, region: string) {
+  const safeCoupon = (coupon || 'NONE').toUpperCase();
+  const safeRegion = (region || 'US-EAST').toUpperCase();
+  return \`price:v2:\${sku}:\${safeCoupon}:\${safeRegion}\`;
 }`,
    rootCauseSummary:
      'Redis cached quotes solely by SKU, serving stale full-price totals to FLASH30 requests and triggering payment gateway HTTP 409 rejections.',
    plainEnglishReport:
      'GET /api/pricing/quote returned HTTP 409 integrity mismatches because Redis shared a single key across discounted and full-price calls. @fixer versioned the key namespace to include SKU, coupon, and region so stale entries are bypassed cleanly without running FLUSHALL.',
    fixRationale:
      'Key-space versioning (price:v2:sku:coupon:region) atomically invalidates poisoned keys without a disruptive global Redis FLUSHALL.',
    reviewerNotes:
      'Zero-downtime cache migration via v2 prefix. No eviction impact on existing auth sessions or search index keys.',
    skillId: 'skill-redis-cache-hygiene',
    semanticFingerprint: 'redis:pricestore:cache_key_missing_coupon_dimension',
  },
};

export const INITIAL_HERMES_SKILLS: HermesSkill[] = [
  ...OFFICIAL_HERMES_SKILLS,
  {
    id: 'skill-neon-pool-audit',
    name: 'neon-pool-audit',
    folder: 'skills/chimera-warroom/neon-pool-audit/SKILL.md',
    category: 'incident-runbook',
    description: 'Detects unclosed PostgreSQL/Neon connection checkouts and enforces try/catch/finally release discipline.',
    version: '2.0.0',
    author: 'ChimeraOps War Room',
    tags: ['neon', 'postgres', 'pool', 'transactions'],
    source: 'chimera-runbook',
    trustLevel: 'official',
    enabled: true,
    triggersOn: ['neon-pool-leak'],
    markdown: `---
name: neon-pool-audit
description: Audit Neon PostgreSQL pool leases and transaction rollbacks
---

1. Inspect every pool.connect() call site for early returns or thrown promises before release().
2. Move pure argument validation above pool acquisition.
3. Wrap BEGIN/COMMIT in try/catch with ROLLBACK and release() strictly inside finally{}.
4. Verify zero leaked leases on a copy-on-write Neon sandbox branch.`,
  },
  {
    id: 'skill-redis-cache-hygiene',
    name: 'redis-cache-hygiene',
    folder: 'skills/chimera-warroom/redis-cache-hygiene/SKILL.md',
    category: 'incident-runbook',
    description: 'Resolves Redis key collisions and semantic cache poisoning via versioned composite keys instead of FLUSHALL.',
    version: '2.0.0',
    author: 'ChimeraOps War Room',
    tags: ['redis', 'cache', 'keys', 'incident'],
    source: 'chimera-runbook',
    trustLevel: 'official',
    enabled: true,
    triggersOn: ['redis-cache-poison'],
    markdown: `---
name: redis-cache-hygiene
description: Zero-downtime Redis key namespace versioning and semantic incident lookup
---

1. Audit cache key dimensions against all request inputs (SKU, coupon, currency, region).
2. Avoid FLUSHALL during peak traffic; bump key prefix (v2) to isolate fresh entries.
3. Record resolved stack-trace fingerprint into Redis Semantic Cache for sub-second recall.`,
  },
];

export const INITIAL_HERMES_PLUGINS: HermesPluginHook[] = [
  {
    id: 'plug-semantic-lookup',
    name: 'redis_semantic_recall',
    hookPhase: 'pre_investigate',
    enabled: true,
    summary: 'Queries Redis for prior incident stack-trace fingerprints before invoking LLM tokens.',
  },
  {
    id: 'plug-distributed-lock',
    name: 'redis_file_mutex',
    hookPhase: 'post_tool_call',
    enabled: true,
    summary: 'Acquires a 60s Redis lease on the target source file so two Fixer agents never collide.',
  },
  {
    id: 'plug-sandbox-gate',
    name: 'e2b_neon_sandbox_runner',
    hookPhase: 'sandbox_verify',
    enabled: true,
    summary: 'Forks a copy-on-write Neon branch and executes endpoint regression probes in isolation.',
  },
  {
    id: 'plug-opendots-approval',
    name: 'opendots_human_gate',
    hookPhase: 'post_deploy',
    enabled: true,
    summary: 'Blocks live production mutation until a human clicks Approve & Deploy on the verified diff.',
  },
];
