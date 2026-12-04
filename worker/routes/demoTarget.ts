import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../env.ts';

/**
 * Self-hosted example target for the endpoint probes. These handlers run the real (buggy or patched)
 * code paths of the three demo incidents, so a probe that fails here fails because the code threw or
 * the invariant broke, not because a status code was scripted.
 *
 * Bug selection: the `x-chimera-incident` request header picks the active incident and
 * `x-chimera-patched: true` switches the endpoint to its patched implementation.
 */
const app = new Hono<AppEnv>();

const TAX_PROFILES: Record<string, { regionRate: number }> = {
  'US-EAST': { regionRate: 0.07 },
  'US-WEST': { regionRate: 0.09 },
};

function mode(c: Context<AppEnv>, incident: string): { buggy: boolean } {
  const active = c.req.header('x-chimera-incident') === incident;
  const patched = c.req.header('x-chimera-patched') === 'true';
  return { buggy: active && !patched };
}

// INC-0304: unguarded tax profile lookup (src/services/checkoutService.ts:42)
function calculateOrderTotals(subtotal: number, coupon: string, region: string, buggy: boolean) {
  const discount = coupon === 'FLASH30' ? subtotal * 0.3 : 0;
  const taxRate = buggy
    ? // BUG: throws TypeError for any region without a profile.
      TAX_PROFILES[region].regionRate
    : (TAX_PROFILES[region]?.regionRate ?? 0.08);
  const base = Math.max(0, subtotal - discount);
  const taxUsd = Number((base * taxRate).toFixed(2));
  return { taxRateApplied: taxRate, totalUsd: Number((base + taxUsd).toFixed(2)) };
}

app.post('/api/demo-target/api/checkout/charge', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    subtotalUsd?: number;
    coupon?: string;
    region?: string;
  };
  try {
    const totals = calculateOrderTotals(
      Number(body.subtotalUsd ?? 420),
      String(body.coupon ?? ''),
      String(body.region ?? 'EU-WEST'),
      mode(c, 'checkout-tax-crash').buggy
    );
    return c.json({ ok: true, region: body.region ?? 'EU-WEST', ...totals });
  } catch (err) {
    const e = err as Error;
    return c.json({ ok: false, error: `${e.name}: ${e.message}`, stack: e.stack?.split('\n').slice(0, 4).join('\n') }, 500);
  }
});

// INC-0419: connections are acquired and never released (src/db/neonOrderRepo.ts:29)
class Pool {
  private inUse = 0;
  constructor(private readonly max: number) {}
  acquire(): boolean {
    if (this.inUse >= this.max) return false;
    this.inUse += 1;
    return true;
  }
  release(): void {
    this.inUse = Math.max(0, this.inUse - 1);
  }
  stats() {
    return { checkedOut: this.inUse, idle: this.max - this.inUse, max: this.max };
  }
}

app.post('/api/demo-target/api/orders/reserve', async (c) => {
  const { buggy } = mode(c, 'neon-pool-leak');
  const pool = new Pool(20);
  let failed = 0;
  // 25 concurrent reservations against a 20 connection pool.
  await Promise.all(
    Array.from({ length: 25 }, async () => {
      if (buggy) {
        if (!pool.acquire()) {
          failed += 1;
          return;
        }
      } else {
        // Patched path: wait for a released connection instead of failing.
        while (!pool.acquire()) await Promise.resolve();
      }
      try {
        await Promise.resolve();
      } finally {
        // BUG: the early-return path in the original repo skipped release().
        if (!buggy) pool.release();
      }
    })
  );
  if (failed > 0) {
    return c.json(
      { ok: false, error: 'Error: Neon pool timeout exceeded (20/20 clients checked out, 0 idle)', neonPool: pool.stats(), waitQueue: failed },
      503
    );
  }
  return c.json({ ok: true, reserved: true, neonPool: { ...pool.stats(), leaked: 0 } });
});

// INC-0512: cache key omits the coupon dimension, serving a stale total (src/cache/redisPriceStore.ts:18)
app.get('/api/demo-target/api/pricing/quote', (c) => {
  const { buggy } = mode(c, 'redis-cache-poison');
  const sku = c.req.query('sku') ?? 'SKU-9041';
  const coupon = c.req.query('coupon') ?? '';
  const cache = new Map<string, number>();
  const keyFor = (s: string, cp: string) => (buggy ? `price:${s}` : `price:v2:${s}:${cp}`);
  // Earlier un-discounted request populated the cache.
  cache.set(keyFor(sku, ''), 420);
  const expectedUsd = coupon === 'FLASH30' ? 294 : 420;
  const cachedUsd = cache.get(keyFor(sku, coupon));
  const quotedUsd = cachedUsd ?? expectedUsd;
  if (quotedUsd !== expectedUsd) {
    return c.json(
      { ok: false, error: `PricingError: Payment gateway rejected stale cached total ($${quotedUsd} vs $${expectedUsd})`, redisKey: keyFor(sku, coupon), cachedUsd: quotedUsd, expectedUsd },
      409
    );
  }
  return c.json({ ok: true, redisKey: keyFor(sku, coupon), quotedUsd, cacheHit: cachedUsd !== undefined });
});

app.post('/api/demo-target/api/auth/session', (c) => c.json({ ok: true, session: 'active', regressions: 0 }));

app.get('/api/demo-target/api/catalog/search', (c) => {
  const q = (c.req.query('q') ?? '').toLowerCase();
  const records = ['gateway', 'checkout', 'orders', 'pricing', 'gateway-edge'];
  const matches = records.filter((r) => r.includes(q));
  return c.json({ ok: true, matches: matches.length, indexState: 'healthy' });
});

export default app;
