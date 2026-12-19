/**
 * Tests for the serp module. Injects a fake fetch (no network).
 */

import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import { Eveses } from '../src/client';

function makeFetch(body: unknown) {
  const calls: string[] = [];
  const fn: typeof fetch = async (input) => {
    calls.push(String(input));
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  return { fn, calls };
}

test('serp.usage sends filters and maps rows, totals and cursor', async () => {
  const { fn, calls } = makeFetch({
    data: [{ id: 'r1', type: 'news', units: 2, cached: true, cost_micro_usd: 3000, created_at: '2026-12-19T10:00:00Z' }],
    summary: { today: { requests: 3, cost_micro_usd: 6000 }, last_30_days: { requests: 40, cost_micro_usd: 60000 } },
    meta: { next_cursor: '17', has_more: true, unbilled_micro_usd: 2000 },
  });
  const client = new Eveses({ apiKey: 'k', baseUrl: 'https://x.test', fetch: fn });

  const res = await client.serp.usage({ type: 'news', limit: 1 });

  const url = new URL(calls[0]);
  assert.equal(url.pathname, '/api/v1/serp/usage');
  assert.equal(url.searchParams.get('type'), 'news');
  assert.equal(url.searchParams.get('limit'), '1');
  assert.equal(url.searchParams.has('cursor'), false);
  assert.deepEqual(res.data[0], { id: 'r1', type: 'news', units: 2, cached: true, costMicroUsd: 3000, createdAt: '2026-12-19T10:00:00Z' });
  assert.deepEqual(res.today, { requests: 3, costMicroUsd: 6000 });
  assert.deepEqual(res.last30Days, { requests: 40, costMicroUsd: 60000 });
  assert.equal(res.nextCursor, '17');
  assert.equal(res.hasMore, true);
  assert.equal(res.unbilledMicroUsd, 2000);
});
