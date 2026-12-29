import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Eveses } from '../src';

// The answers below have the shape the API sends today: fields at the top
// level, not under `data`.
function client(body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), init: init ?? {} });
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  return { c: new Eveses({ apiKey: 'k', baseUrl: 'https://x.test', fetch: fetchImpl }), calls };
}

const order = { order_id: 'o-1', status: 'waiting_sms', phone: '+15550100', price_cents: 45 };

test('every order call returns the order the API sent', async () => {
  const { c } = client(order);
  const got = [
    await c.numbers.create({ country: 'us', service: 'telegram' }),
    await c.numbers.get('o-1'),
    await c.numbers.finish('o-1'),
    await c.numbers.autoRenew('o-1', true),
  ];
  for (const o of got) {
    assert.equal(o.orderId, 'o-1');
    assert.equal(o.phone, '+15550100');
    assert.equal(o.priceCents, 45);
  }
});

test('numbers.sms returns the message and its code', async () => {
  const { c } = client({ order_id: 'o-1', stored: [{ id: 1, text: 'Your code: 123456', code: '123456' }], fresh_error: null, fresh: [] });
  const sms = await c.numbers.sms('o-1');
  assert.equal(sms.stored[0].text, 'Your code: 123456');
  assert.equal(sms.stored[0].code, '123456');
});

test('numbers.batch sends items and tells a failed one apart', async () => {
  const { c, calls } = client({
    results: [
      { ok: true, order_id: 'o-1', status: 'waiting_sms', phone: '+15550100', price_cents: 45 },
      { ok: false, error_code: 'no_providers', message: 'No provider' },
    ],
    summary: { total: 2, ok: 1, failed: 1 },
  });
  const [a, b] = await c.numbers.batch([
    { country: 'us', service: 'telegram', maxPriceCents: 50 },
    { country: 'pl', service: 'whatsapp' },
  ]);
  assert.deepEqual(JSON.parse(String(calls[0].init.body)).items[0], {
    mode: 'activation', country: 'us', service: 'telegram', maxPriceCents: 50,
  });
  assert.equal(a.orderId, 'o-1');
  assert.equal(b.orderId, '');
  assert.equal(b.status, 'failed');
  assert.equal(b.raw?.message, 'No provider');
});

test('the catalog lists what the API sent', async () => {
  const { c } = client({
    mode: 'activation', country: 'us', countries: ['us'], products: ['telegram'],
    services: [{ name: 'telegram', durations: [{ duration_minutes: 20, price_cents: 45 }] }],
  });
  assert.deepEqual((await c.numbers.countries()).countries, ['us']);
  assert.deepEqual((await c.numbers.products()).services, ['telegram']);
  assert.equal((await c.numbers.pricing({ country: 'us', service: 'telegram' })).services.length, 1);
});

test('wallet.balance returns the balance', async () => {
  const { c } = client({ balance: 12500, held_balance: 250, available_balance: 12250, currency: 'USD' });
  assert.deepEqual(await c.wallet.balance(), { balance: 12500, heldBalance: 250, availableBalance: 12250, currency: 'USD' });
});

test('emails.list and emails.messages return their items', async () => {
  const list = client({ emails: [{ uuid: 'e-1', address: 'a@example.com', status: 'active' }] });
  assert.equal((await list.c.emails.list())[0].uuid, 'e-1');

  const inbox = client({
    messages: [{ id: 'abc', from: 'a@example.com', subject: 'Hi', body: 'x', is_read: true }],
    page: 2, per_page: 20, total: 21, has_more: false,
  });
  const page = await inbox.c.emails.messages('e-1', { page: 2 });
  assert.equal(page.items[0].id, 'abc');
  assert.equal(page.items[0].read, true);
  assert.equal(page.currentPage, 2);
  assert.equal(page.total, 21);
});

test('trial.status lists the services of the trial', async () => {
  const { c } = client({ enabled: true, claimed: true, grants: [{ service: 'sms', active: true, expires_at: '2026-07-17T00:00:00+00:00' }] });
  assert.deepEqual((await c.trial.status()).services, [{ service: 'sms', active: true, expiresAt: '2026-07-17T00:00:00+00:00' }]);
});
