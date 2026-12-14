/**
 * serp-search.ts — Live Google results as JSON.
 *
 * Run me
 * ------
 *   cd sdk/js
 *   npm install
 *   export EVESES_API_KEY=sk_live_xxx
 *   # Run via tsx:  npx tsx examples/serp-search.ts "best coffee grinder"
 *
 * What it does
 * ------------
 * 1. Prints the per-request prices.
 * 2. Searches from the US and prints the organic results.
 * 3. Asks for places (maps) results for the same query in one city.
 */

import { Eveses, EvesesError } from '../src/index';

const API_KEY = process.env.EVESES_API_KEY ?? 'sk_test_placeholder';
const QUERY = process.argv[2] ?? 'best coffee grinder';

async function main(): Promise<void> {
  const client = new Eveses({ apiKey: API_KEY });

  const rates = await client.serp.rates();
  console.log('Prices (µUSD per request):', rates.pricesMicroUsd);

  const web = await client.serp.search(QUERY, { country: 'us', lang: 'en', num: 10 });
  console.log(`${web.results.length} results` + (web.cached ? ' (cached)' : '') + `, $${(web.retailMicroUsd / 1e6).toFixed(4)}`);
  for (const r of web.results) {
    console.log(`  ${String(r.position)}. ${String(r.title)} — ${String(r.url)}`);
  }

  const places = await client.serp.search(QUERY, { type: 'places', location: 'Austin, Texas, United States' });
  for (const p of places.results.slice(0, 5)) {
    console.log(`  ${String(p.title)} · ${String(p.address)} · ${String(p.rating ?? '-')}`);
  }
}

try {
  await main();
} catch (err) {
  if (err instanceof EvesesError) {
    console.error(`SDK error (${err.status}): ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
