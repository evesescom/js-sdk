import type { Eveses } from '../client';
import type {
  BrowserProfile,
  BrowserProxyOptions,
  BrowserProxyState,
  BrowserRates,
  BrowserSession,
  BrowserStartOptions,
} from '../types';

/**
 * Cloud browser namespace — a real Chrome in the cloud for agents and
 * scrapers. Start one, connect Playwright, Puppeteer or any CDP client to
 * `websocketUrl`, release it when done. Billed per started minute from the
 * wallet, plus proxy traffic per MB when the residential proxy is on.
 * Hits `/api/v1/browser/*`.
 */
export class Browser {
  constructor(private readonly client: Eveses) {}

  /** Per-minute and per-MB prices, limits and which extras are available. */
  async rates(): Promise<BrowserRates> {
    const r = await this.client.request<Record<string, unknown>>({ method: 'GET', path: '/api/v1/browser/rates' });
    return {
      pricePerMinuteMicroUsd: num(r.price_micro_usd_per_minute) ?? 0,
      captchaPerMinuteMicroUsd: num(r.captcha_micro_usd_per_minute) ?? 0,
      proxyPerMbMicroUsd: num(r.proxy_micro_usd_per_mb) ?? 0,
      maxMinutes: num(r.max_minutes) ?? 0,
      maxConcurrent: num(r.max_concurrent) ?? 0,
      ownProxy: r.own_proxy === true,
      profiles: r.profiles === true,
      recording: r.recording === true,
      proxySwitch: r.proxy_switch === true,
      raw: r,
    };
  }

  /**
   * Start a browser. The returned session carries `websocketUrl` (the CDP
   * address) and, where offered, `liveViewUrl`. Always `release()` it when
   * done, or it runs (and bills) until `minutes` is up.
   */
  async start(opts: BrowserStartOptions = {}): Promise<BrowserSession> {
    const body: Record<string, unknown> = {};
    put(body, 'minutes', opts.minutes);
    put(body, 'use_proxy', opts.useProxy);
    put(body, 'proxy_country', opts.proxyCountry);
    put(body, 'proxy_mb_limit', opts.proxyMbLimit);
    put(body, 'proxy_url', opts.proxyUrl);
    put(body, 'solve_captcha', opts.solveCaptcha);
    put(body, 'block_ads', opts.blockAds);
    put(body, 'profile_id', opts.profileId);
    put(body, 'record', opts.record);
    put(body, 'width', opts.width);
    put(body, 'height', opts.height);

    const headers: Record<string, string> = {};
    if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;

    const r = await this.client.request<Record<string, unknown>>({
      method: 'POST',
      path: '/api/v1/browser/sessions',
      body,
      headers,
    });
    return mapSession(r);
  }

  /** Your latest 100 browser sessions, newest first. */
  async list(): Promise<BrowserSession[]> {
    const r = await this.client.request<Record<string, unknown>>({ method: 'GET', path: '/api/v1/browser/sessions' });
    return Array.isArray(r.sessions) ? (r.sessions as Record<string, unknown>[]).map(mapSession) : [];
  }

  /** Stop a browser now and bill the minutes used. Releasing twice is harmless. */
  async release(id: string): Promise<BrowserSession> {
    const r = await this.client.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/browser/sessions/${encodeURIComponent(id)}/release`,
    });
    return mapSession(r);
  }

  /**
   * Change a running browser's proxy without restarting it: another exit
   * country, a fresh IP (`rotate`), no proxy (`off`), or a higher traffic cap.
   */
  async setProxy(id: string, opts: BrowserProxyOptions): Promise<BrowserProxyState> {
    const body: Record<string, unknown> = {};
    put(body, 'country', opts.country);
    put(body, 'rotate', opts.rotate);
    put(body, 'off', opts.off);
    put(body, 'proxy_mb_limit', opts.proxyMbLimit);

    const r = await this.client.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/browser/sessions/${encodeURIComponent(id)}/proxy`,
      body,
    });
    return {
      country: str(r.country) ?? null,
      exitIp: str(r.exit_ip) ?? null,
      proxyLimitMb: num(r.proxy_limit_mb) ?? null,
      raw: r,
    };
  }

  /**
   * The MP4 video of a session started with `record: true`. It is ready
   * shortly after the session ends; until then the API answers 404
   * (EvesesNotFoundError).
   */
  async recording(id: string): Promise<Uint8Array> {
    return this.client.request<Uint8Array>({
      method: 'GET',
      path: `/api/v1/browser/sessions/${encodeURIComponent(id)}/recording`,
      raw: true,
    });
  }

  /** Saved profiles (logins, cookies and storage kept between sessions). */
  async profiles(): Promise<BrowserProfile[]> {
    const r = await this.client.request<Record<string, unknown>>({ method: 'GET', path: '/api/v1/browser/profiles' });
    return Array.isArray(r.profiles) ? (r.profiles as Record<string, unknown>[]).map(mapProfile) : [];
  }

  /** Create a profile; pass its `id` as `profileId` to `start()`. Free. */
  async createProfile(name: string): Promise<BrowserProfile> {
    const r = await this.client.request<Record<string, unknown>>({
      method: 'POST',
      path: '/api/v1/browser/profiles',
      body: { name },
    });
    return mapProfile(r);
  }

  /** Delete a profile with its logins and storage, for good. */
  async deleteProfile(id: string): Promise<void> {
    await this.client.request({ method: 'DELETE', path: `/api/v1/browser/profiles/${encodeURIComponent(id)}` });
  }
}

function mapSession(r: Record<string, unknown>): BrowserSession {
  return {
    id: str(r.id) ?? '',
    status: str(r.status) ?? '',
    websocketUrl: str(r.websocket_url),
    liveViewUrl: str(r.live_view_url),
    expiresAt: str(r.expires_at),
    startedAt: str(r.started_at),
    releasedAt: str(r.released_at),
    minutesBilled: num(r.minutes_billed),
    proxyMb: num(r.proxy_mb),
    proxyLimitMb: num(r.proxy_limit_mb),
    retailMicroUsd: num(r.retail_micro_usd),
    record: r.record === true,
    raw: r,
  };
}

function mapProfile(r: Record<string, unknown>): BrowserProfile {
  return {
    id: str(r.id) ?? '',
    name: str(r.name) ?? '',
    lastUsedAt: str(r.last_used_at),
    createdAt: str(r.created_at),
  };
}

function put(body: Record<string, unknown>, key: string, value: unknown): void {
  if (value !== undefined) body[key] = value;
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

function num(v: unknown): number | undefined {
  return typeof v === 'number' ? v : undefined;
}
