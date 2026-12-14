import type { Eveses } from '../client';
import type { SerpRates, SerpResult, SerpSearchOptions } from '../types';

/**
 * Search API namespace — live Google results as JSON (web, news, images,
 * places). Billed per request from the wallet; a request that fails
 * upstream is not charged. Hits `/api/v1/serp/*`.
 */
export class Serp {
  constructor(private readonly client: Eveses) {}

  /** Per-request prices in µUSD for each result type. */
  async rates(): Promise<SerpRates> {
    const r = await this.client.request<Record<string, unknown>>({ method: 'GET', path: '/api/v1/serp/rates' });
    return {
      pricesMicroUsd: (r.prices_micro_usd as Record<string, number> | undefined) ?? {},
      largePageUnits: typeof r.large_page_units === 'number' ? r.large_page_units : 1,
      cacheSeconds: typeof r.cache_seconds === 'number' ? r.cache_seconds : 0,
      raw: r,
    };
  }

  /**
   * Search Google. `results` rows differ by `type`: organic results for
   * `search`, articles for `news`, pictures for `images`, businesses for
   * `places`. `search` may also carry `answer_box`, `knowledge_graph`,
   * `people_also_ask` and `related_searches` — read them from `raw`.
   */
  async search(q: string, opts: SerpSearchOptions = {}): Promise<SerpResult> {
    const body: Record<string, unknown> = { q };
    if (opts.type !== undefined) body.type = opts.type;
    if (opts.country !== undefined) body.country = opts.country;
    if (opts.lang !== undefined) body.lang = opts.lang;
    if (opts.location !== undefined) body.location = opts.location;
    if (opts.num !== undefined) body.num = opts.num;
    if (opts.page !== undefined) body.page = opts.page;
    if (opts.noCache !== undefined) body.no_cache = opts.noCache;

    const r = await this.client.request<Record<string, unknown>>({ method: 'POST', path: '/api/v1/serp/search', body });
    return {
      id: typeof r.id === 'string' ? r.id : '',
      type: typeof r.type === 'string' ? r.type : opts.type ?? 'search',
      cached: r.cached === true,
      retailMicroUsd: typeof r.retail_micro_usd === 'number' ? r.retail_micro_usd : 0,
      results: Array.isArray(r.results) ? (r.results as Record<string, unknown>[]) : [],
      raw: r,
    };
  }
}
