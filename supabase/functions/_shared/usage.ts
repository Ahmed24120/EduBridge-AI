/**
 * Rate limit, daily cap and cache, stored in Supabase Postgres
 * (tables and SQL function in supabase/migrations). No personal data:
 * only a daily-salted hash of the caller's IP is stored.
 */
export type ConsumeResult = 'ok' | 'client-limit' | 'daily-cap';

export interface UsageLimits {
  /** Calls allowed per caller per hour. */
  perClientPerHour: number;
  /** Calls allowed per day for the whole app (all functions together). */
  dailyCap: number;
}

export interface UsageStore {
  /** Counts one LLM call if both limits allow it. */
  consume(clientHash: string, functionName: string, limits: UsageLimits): Promise<ConsumeResult>;
  getCached(key: string): Promise<unknown | null>;
  putCached(key: string, payload: unknown): Promise<void>;
}

type FetchFn = typeof fetch;

/** Talks to the Supabase REST API with the service key (only available inside Edge Functions). */
export class SupabaseUsageStore implements UsageStore {
  constructor(
    private readonly url: string,
    private readonly serviceKey: string,
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = { apikey: this.serviceKey, 'Content-Type': 'application/json', ...extra };
    // Legacy keys are JWTs and go in Authorization too; new secret keys only go in `apikey`.
    if (this.serviceKey.startsWith('eyJ')) headers['Authorization'] = `Bearer ${this.serviceKey}`;
    return headers;
  }

  async consume(clientHash: string, functionName: string, limits: UsageLimits): Promise<ConsumeResult> {
    const res = await this.fetchFn(`${this.url}/rest/v1/rpc/try_consume_llm_call`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        p_client_hash: clientHash,
        p_function: functionName,
        p_per_hour: limits.perClientPerHour,
        p_per_day: limits.dailyCap,
      }),
    });
    if (!res.ok) throw new Error(`Usage check failed (${res.status}).`);
    const result: unknown = await res.json();
    if (result === 'ok' || result === 'client-limit' || result === 'daily-cap') return result;
    throw new Error('Usage check returned an unknown value.');
  }

  async getCached(key: string): Promise<unknown | null> {
    const res = await this.fetchFn(
      `${this.url}/rest/v1/llm_cache?key=eq.${encodeURIComponent(key)}&select=payload`,
      { headers: this.headers() },
    );
    if (!res.ok) throw new Error(`Cache read failed (${res.status}).`);
    const rows: unknown = await res.json();
    if (Array.isArray(rows) && rows.length > 0 && typeof rows[0] === 'object' && rows[0] !== null) {
      return (rows[0] as { payload?: unknown }).payload ?? null;
    }
    return null;
  }

  async putCached(key: string, payload: unknown): Promise<void> {
    const res = await this.fetchFn(`${this.url}/rest/v1/llm_cache`, {
      method: 'POST',
      headers: this.headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ key, payload }),
    });
    if (!res.ok) throw new Error(`Cache write failed (${res.status}).`);
  }
}
