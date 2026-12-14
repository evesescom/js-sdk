/**
 * cloud-browser.ts — Drive a cloud Chrome with Playwright.
 *
 * Run me
 * ------
 *   cd sdk/js
 *   npm install
 *   npm install playwright-core   # the client library only; Chrome runs in the cloud
 *   export EVESES_API_KEY=sk_live_xxx
 *   # Type-check:   npx tsc --noEmit -p examples/tsconfig.json
 *   # Run via tsx:  npx tsx examples/cloud-browser.ts
 *
 * What it does
 * ------------
 * 1. Prints the per-minute and proxy prices.
 * 2. Creates a profile, so logins and cookies survive to the next session.
 * 3. Starts a browser behind a residential proxy in Germany, with recording on.
 * 4. Connects Playwright over CDP, opens a page and prints its title and
 *    the exit IP the site saw.
 * 5. Switches the exit to France without restarting the browser.
 * 6. Releases the browser in `finally`, so it never bills past its use.
 * 7. Downloads the recording (ready shortly after the session ends).
 * 8. Deletes the profile.
 */

import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

import { Eveses, EvesesError, EvesesNotFoundError } from '../src/index';

const API_KEY = process.env.EVESES_API_KEY ?? 'sk_test_placeholder';

function usd(micro: number): string {
  return `$${(micro / 1e6).toFixed(4)}`;
}

async function main(): Promise<void> {
  const client = new Eveses({ apiKey: API_KEY });

  const rates = await client.browser.rates();
  console.log(
    `Browser: ${usd(rates.pricePerMinuteMicroUsd)}/min, ` +
      `proxy: $${((rates.proxyPerMbMicroUsd * 1024) / 1e6).toFixed(1)}/GB, ` +
      `up to ${rates.maxConcurrent} at once`,
  );

  const profile = await client.browser.createProfile('example');

  const session = await client.browser.start({
    minutes: 10,
    useProxy: true,
    proxyCountry: 'de',
    proxyMbLimit: 100,
    record: true,
    profileId: profile.id,
  });
  console.log(`Started ${session.id}` + (session.liveViewUrl ? `, watch at ${session.liveViewUrl}` : ''));

  try {
    const browser = await chromium.connectOverCDP(session.websocketUrl!);
    const context = browser.contexts()[0] ?? (await browser.newContext());
    const page = context.pages()[0] ?? (await context.newPage());

    await page.goto('https://example.com');
    console.log('Title:', await page.title());

    await page.goto('https://api.ipify.org?format=json');
    console.log('Exit IP (de):', await page.textContent('body'));

    // Another country, same browser: tabs, cookies and storage stay.
    const exit = await client.browser.setProxy(session.id, { country: 'fr' });
    console.log(`Exit now ${exit.country} ${exit.exitIp ?? ''}`);

    await browser.close();
  } finally {
    const done = await client.browser.release(session.id);
    console.log(`Released: ${done.minutesBilled} min, ${done.proxyMb ?? 0} MB, ${usd(done.retailMicroUsd ?? 0)}`);
  }

  // The video is ready shortly after the session ends; until then: 404.
  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      const video = await client.browser.recording(session.id);
      await writeFile(`browser-${session.id}.mp4`, video);
      console.log(`Saved browser-${session.id}.mp4 (${video.byteLength} bytes)`);
      break;
    } catch (err) {
      if (!(err instanceof EvesesNotFoundError) || attempt === 10) throw err;
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }

  await client.browser.deleteProfile(profile.id);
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
