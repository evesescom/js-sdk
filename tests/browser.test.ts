/**
 * Tests for the cloud browser and Search API modules. Injects a fake fetch (no network).
 */

import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import { Eveses } from '../src/client';
import { EvesesNotFoundError } from '../src/errors';

interface FakeCall {
  url: string;
  init: RequestInit;
}

type Fake = { status: number; body?: unknown; bytes?: Uint8Array; headers?: Record<string, string> };

function makeFetch(responses: Fake[]) {
  const calls: FakeCall[] = [];
  const queue = [...responses];
  const fn: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), init: init ?? {} });
    const next = queue.shift();
    if (!next) throw new Error('fake fetch: no more responses queued');
    if (next.bytes) {
      return new Response(next.bytes as unknown as BodyInit, { status: next.status, headers: { 'Content-Type': 'video/mp4' } });
    }
    const headers = new Headers({ 'Content-Type': 'application/json', ...(next.headers ?? {}) });
    return new Response(next.body === undefined ? '' : JSON.stringify(next.body), { status: next.status, headers });
  };
  return { fn, calls };
}

const ID = '0c9a1b2c-0000-4000-8000-000000000001';

test('browser.start sends only the options given and maps the session', async () => {
  const { fn, calls } = makeFetch([
    {
      status: 201,
      body: {
        id: ID,
        status: 'live',
        websocket_url: 'wss://cdp.test/x',
        live_view_url: 'https://live.test/x',
        expires_at: '2026-12-14T10:10:00+00:00',
        record: true,
      },
    },
  ]);
  const client = new Eveses({ apiKey: 'k', baseUrl: 'https://x.test', fetch: fn });
  const s = await client.browser.start({ minutes: 5, useProxy: true, proxyCountry: 'de', record: true, idempotencyKey: 'run-1' });

  assert.equal(calls[0].url, 'https://x.test/api/v1/browser/sessions');
  assert.equal(calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { minutes: 5, use_proxy: true, proxy_country: 'de', record: true });
  assert.equal(new Headers(calls[0].init.headers).get('Idempotency-Key'), 'run-1');
  assert.equal(s.id, ID);
  assert.equal(s.websocketUrl, 'wss://cdp.test/x');
  assert.equal(s.liveViewUrl, 'https://live.test/x');
  assert.equal(s.record, true);
});

test('browser.list unwraps sessions; release posts to the session', async () => {
  const { fn, calls } = makeFetch([
    { status: 200, body: { sessions: [{ id: ID, status: 'released', minutes_billed: 3, retail_micro_usd: 4200 }] } },
    { status: 200, body: { id: ID, status: 'released', minutes_billed: 3, proxy_mb: 1.5 } },
  ]);
  const client = new Eveses({ apiKey: 'k', baseUrl: 'https://x.test', fetch: fn });

  const list = await client.browser.list();
  assert.equal(list.length, 1);
  assert.equal(list[0].minutesBilled, 3);
  assert.equal(list[0].retailMicroUsd, 4200);

  const r = await client.browser.release(ID);
  assert.equal(calls[1].url, `https://x.test/api/v1/browser/sessions/${ID}/release`);
  assert.equal(calls[1].init.method, 'POST');
  assert.equal(r.proxyMb, 1.5);
});

test('browser.setProxy sends the change and maps the exit', async () => {
  const { fn, calls } = makeFetch([{ status: 200, body: { country: 'fr', exit_ip: '203.0.113.7', proxy_limit_mb: 500 } }]);
  const client = new Eveses({ apiKey: 'k', baseUrl: 'https://x.test', fetch: fn });
  const p = await client.browser.setProxy(ID, { country: 'fr', proxyMbLimit: 500 });

  assert.equal(calls[0].url, `https://x.test/api/v1/browser/sessions/${ID}/proxy`);
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { country: 'fr', proxy_mb_limit: 500 });
  assert.deepEqual({ country: p.country, exitIp: p.exitIp, proxyLimitMb: p.proxyLimitMb }, { country: 'fr', exitIp: '203.0.113.7', proxyLimitMb: 500 });
});

test('browser.recording returns the video bytes untouched, 404 until ready', async () => {
  const video = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0xff, 0xfe]);
  const { fn, calls } = makeFetch([
    { status: 404, body: { message: 'No recording for this session yet' } },
    { status: 200, bytes: video },
  ]);
  const client = new Eveses({ apiKey: 'k', baseUrl: 'https://x.test', fetch: fn });

  await assert.rejects(client.browser.recording(ID), EvesesNotFoundError);
  const bytes = await client.browser.recording(ID);
  assert.equal(calls[1].url, `https://x.test/api/v1/browser/sessions/${ID}/recording`);
  assert.deepEqual(Array.from(bytes), Array.from(video));
});

test('browser profiles: list, create, delete', async () => {
  const PID = '7d1e2f30-0000-4000-8000-000000000001';
  const { fn, calls } = makeFetch([
    { status: 200, body: { profiles: [{ id: PID, name: 'shop', last_used_at: null, created_at: '2026-12-12T10:00:00+00:00' }] } },
    { status: 201, body: { id: PID, name: 'shop', last_used_at: null, created_at: '2026-12-12T10:00:00+00:00' } },
    { status: 200, body: { deleted: true } },
  ]);
  const client = new Eveses({ apiKey: 'k', baseUrl: 'https://x.test', fetch: fn });

  const list = await client.browser.profiles();
  assert.equal(list[0].id, PID);
  const p = await client.browser.createProfile('shop');
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), { name: 'shop' });
  assert.equal(p.name, 'shop');
  await client.browser.deleteProfile(PID);
  assert.equal(calls[2].url, `https://x.test/api/v1/browser/profiles/${PID}`);
  assert.equal(calls[2].init.method, 'DELETE');
});

test('serp.search sends the query and keeps extra blocks in raw', async () => {
  const { fn, calls } = makeFetch([
    {
      status: 200,
      body: {
        id: '5b1',
        type: 'search',
        cached: false,
        retail_micro_usd: 1500,
        results: [{ position: 1, title: 'Example', url: 'https://example.com/' }],
        related_searches: ['example two'],
      },
    },
    { status: 200, body: { prices_micro_usd: { search: 1500, places: 3000 }, large_page_units: 2, cache_seconds: 3600 } },
  ]);
  const client = new Eveses({ apiKey: 'k', baseUrl: 'https://x.test', fetch: fn });

  const r = await client.serp.search('coffee', { country: 'us', num: 10, noCache: true });
  assert.equal(calls[0].url, 'https://x.test/api/v1/serp/search');
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { q: 'coffee', country: 'us', num: 10, no_cache: true });
  assert.equal(r.results[0].title, 'Example');
  assert.equal(r.retailMicroUsd, 1500);
  assert.deepEqual(r.raw.related_searches, ['example two']);

  const rates = await client.serp.rates();
  assert.equal(calls[1].url, 'https://x.test/api/v1/serp/rates');
  assert.equal(rates.pricesMicroUsd.places, 3000);
  assert.equal(rates.largePageUnits, 2);
});
