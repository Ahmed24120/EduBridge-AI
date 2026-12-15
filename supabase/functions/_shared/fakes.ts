/** Test doubles (used by the *.test.ts files only, never deployed). */
import type { LlmClient, LlmOutcome, LlmRequest } from './llm.ts';
import type { ConsumeResult, UsageLimits, UsageStore } from './usage.ts';

/** Fake LLM: returns the queued outcomes in order and records each request. */
export class FakeLlm implements LlmClient {
  readonly requests: LlmRequest<unknown>[] = [];
  constructor(private readonly outcomes: LlmOutcome<unknown>[]) {}

  generate<T>(request: LlmRequest<T>): Promise<LlmOutcome<T>> {
    this.requests.push(request as LlmRequest<unknown>);
    const next = this.outcomes.shift();
    if (!next) return Promise.resolve({ ok: false, reason: 'unavailable', detail: 'No fake answer left.' });
    if (!next.ok) return Promise.resolve(next);
    // Like the real client: the answer must match the requested schema.
    const parsed = request.schema.safeParse(next.value);
    return Promise.resolve(
      parsed.success ? { ok: true, value: parsed.data } : { ok: false, reason: 'invalid', detail: parsed.error.message },
    );
  }
}

/** In-memory version of the Postgres usage tables. */
export class MemoryUsageStore implements UsageStore {
  readonly calls: { clientHash: string; functionName: string }[] = [];
  readonly cache = new Map<string, unknown>();
  failConsume = false;

  consume(clientHash: string, functionName: string, limits: UsageLimits): Promise<ConsumeResult> {
    if (this.failConsume) return Promise.reject(new Error('database down'));
    if (this.calls.length >= limits.dailyCap) return Promise.resolve('daily-cap');
    if (this.calls.filter((c) => c.clientHash === clientHash).length >= limits.perClientPerHour) {
      return Promise.resolve('client-limit');
    }
    this.calls.push({ clientHash, functionName });
    return Promise.resolve('ok');
  }

  getCached(key: string): Promise<unknown | null> {
    return Promise.resolve(this.cache.get(key) ?? null);
  }

  putCached(key: string, payload: unknown): Promise<void> {
    this.cache.set(key, payload);
    return Promise.resolve();
  }
}
