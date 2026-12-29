# Changelog — @eveses/sdk (npm)

All notable changes to this SDK. Versions follow the API's own
[changelog](https://eveses.com/changelog/api); the SDK version and the API
version are deliberately not the same number.

## Unreleased

### Fixed

- `numbers` and `wallet.balance()` read the fields at the top level of the
  answer, where the API sends them. Until now `numbers.create()` returned an
  empty `orderId` for an order that was placed, and the balance was always 0.
- `numbers.batch()` sends `items`, as the API expects. An item that could not
  be bought comes back with status `failed` and the reason in `raw.message`.
- `emails.list()` and `emails.messages()` return their items, and `read` is
  right. Inbox methods take the order `uuid`, not the address.
- `trial.status()` and `trial.subscribe()` list the services of the trial.

### Changed

- `EmailMessage.id` and the `messageId` of `emails.markRead()` are strings.

### Added

- `code` on every message of `numbers.sms()`.

## 0.9.0

### Added

- `serp.usage()` — billed searches, newest first, with request counts and
  spend for today and the last 30 days (`GET /api/v1/serp/usage`). Filter by
  `type`, page with `nextCursor`.

## 0.8.0

### Added

- `browser` module — cloud Chrome over CDP: `rates()`, `start()`, `list()`,
  `release()`, `setProxy()` (another exit country, a fresh IP or no proxy
  for a running browser), `recording()` (MP4 bytes), `profiles()`,
  `createProfile()`, `deleteProfile()`. Wraps `/api/v1/browser/*`.
- `serp` module — `rates()` and `search()` over `/api/v1/serp/*`: live
  Google web, news, images and places results.
- Examples: `examples/cloud-browser.ts` (Playwright over CDP, residential
  proxy, profile, recording download) and `examples/serp-search.ts`.

## 0.7.3

### Fixed

- `proxy.resetSessions()` posted to `/api/v1/proxy/sessions-reset`, which the
  API does not serve (404). It now posts to `/api/v1/proxy/sessions/reset`,
  like the Python, PHP and Go SDKs.

### Added

- `proxy.quotas()` — `GET /api/v1/proxy/quotas`.
- `me.loyalty()` — `GET /api/v1/me/loyalty`.
- `numbers.summary()` — `GET /api/v1/numbers/orders/summary`.

## 0.7.2

### Fixed

- The default `User-Agent` still said 0.7.0; it now matches the package
  version. All four SDKs report the same version again.

## 0.7.1

### Changed

- Default base URL is now `https://api.eveses.com` (was `https://api.eveses.io`,
  a domain that was never ours). Pass `baseUrl` explicitly to target another host.

## 0.7.0

### Added

- **Billing.** `client.billing` covers the invoicing surface: read and update the billing
  profile, list, create, fetch and cancel invoices, download an invoice as a
  PDF, and raise an invoice against a deposit that has already settled.
- **Binary responses.** Downloading an invoice PDF returns bytes, not text.
  `RequestOptions.raw` returns a `Uint8Array` instead of parsed JSON.

## 0.6.0

### Added

- **Proxy paid extras.** `extra_requirements` (and its display labels) are
  carried on both the proxy quote and the proxy purchase, so an add-on a
  buyer paid for reaches the supplier instead of being dropped in transit.

## 0.5.1

### Changed

- README documents the marketplace module.

## 0.5.0

### Added

- **Marketplace module** — catalogue, quote, buy, orders, and credential reveal.
- **Proxy per-country geo drill-down** — state, city and ISP under a country.

## 0.4.0

### Changed

- **Moved to the `/api/v1` surface.** The `/api/account/*` prefix is gone.
- The numbers modules were merged into one.

### Added

- `orders`, `pricing`, `quotas` and account endpoints.

### Removed

- **Fingerprints**, withdrawn from the product with no replacement.

## 0.3.0

### Added

- Proxy, web-unblocker, emails, trial and captcha modules.
