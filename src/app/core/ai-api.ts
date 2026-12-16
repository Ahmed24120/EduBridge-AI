import { Injectable, InjectionToken, inject } from '@angular/core';
import { ConnectivityService } from './connectivity.service';

/**
 * Base URL of the Supabase Edge Functions (analyze-lesson, adapt-section).
 * Not a secret: the functions are public and protected by their own limits (supabase/README.md).
 */
export const AI_FUNCTIONS_URL = new InjectionToken<string>('AI_FUNCTIONS_URL', {
  providedIn: 'root',
  factory: () => 'https://gtmxwdoscijeurysabpe.supabase.co/functions/v1',
});

/** fetch, replaceable in tests. */
export const AI_FETCH = new InjectionToken<typeof fetch>('AI_FETCH', {
  providedIn: 'root',
  factory: () => (input, init) => fetch(input, init),
});

/**
 * What went wrong, in words a student understands. The screens never show raw technical errors:
 * they show `message` and offer the demo lessons.
 */
export type AiErrorKind = 'too-short' | 'busy' | 'refused' | 'unavailable' | 'offline';

export class AiError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'AiError';
  }
}

const UNAVAILABLE = 'The AI service is not available right now. You can still use a demo lesson.';
export const CANCELLED = 'Stopped.';
/** v3 (PLAN-V3 §4.7): the same calm words everywhere, with the way out. */
export const LIMIT_MESSAGE = "You've reached the limit for now. Try again in a few minutes. Demo lessons still work.";
/** The device has no connection (airplane mode, no Wi-Fi): the text typed is kept, nothing is lost. */
export const OFFLINE_MESSAGE = "You're offline. Try again when you're back online.";
/** The next part or another explanation is not prepared yet and there is no connection. */
export const PART_NEEDS_INTERNET = 'This part needs internet. Your progress is saved. You can review what you already have.';
export const NETWORK_MESSAGE = "We couldn't reach the AI. Your text is safe.";

/** Calls one Edge Function, with a time limit, and turns every failure into an AiError. */
@Injectable({ providedIn: 'root' })
export class AiApi {
  private readonly baseUrl = inject(AI_FUNCTIONS_URL);
  private readonly fetchFn = inject(AI_FETCH);
  private readonly connectivity = inject(ConnectivityService);

  async post<T>(
    fn: string,
    body: unknown,
    read: (data: unknown) => T | null,
    timeoutMs: number,
    cancel?: AbortSignal,
  ): Promise<T> {
    let response: Response;
    // No connection at all: no request, no waiting for a time limit.
    if (this.connectivity.browserOffline()) throw new AiError('offline', OFFLINE_MESSAGE);
    const timeout = AbortSignal.timeout(timeoutMs);
    try {
      response = await this.fetchFn(`${this.baseUrl}/${fn}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: cancel ? AbortSignal.any([timeout, cancel]) : timeout,
      });
    } catch {
      if (cancel?.aborted) throw new AiError('refused', CANCELLED);
      // Too slow: the connection exists, the service is slow.
      if (timeout.aborted) throw new AiError('unavailable', NETWORK_MESSAGE);
      // The connection dropped during the request, or the AI cannot be reached: check our own site.
      this.connectivity.networkFailed();
      if (this.connectivity.browserOffline()) throw new AiError('offline', OFFLINE_MESSAGE);
      throw new AiError('unavailable', NETWORK_MESSAGE);
    }

    // With the service worker, a request that cannot reach the network comes back as 504 (Gateway
    // Timeout) instead of an error: same meaning as a failed fetch.
    if (response.status === 504) {
      this.connectivity.networkFailed();
      if (this.connectivity.browserOffline()) throw new AiError('offline', OFFLINE_MESSAGE);
      throw new AiError('unavailable', NETWORK_MESSAGE);
    }

    // Not JSON (a gateway page, a cut connection): treated like an empty answer.
    const data: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const error = (data as { error?: { code?: unknown; message?: unknown } } | null)?.error;
      // Our functions write their messages for students; anything else gets a generic one.
      const message = typeof error?.message === 'string' && error.message ? error.message : UNAVAILABLE;
      if (error?.code === 'too_short') throw new AiError('too-short', message);
      if (response.status === 429) throw new AiError('busy', LIMIT_MESSAGE);
      // The whole app reached its daily cap: the function says so honestly (« for today »).
      if (error?.code === 'daily_cap') throw new AiError('busy', message);
      if (response.status === 422) throw new AiError('refused', message);
      throw new AiError('unavailable', message);
    }

    const value = read(data);
    if (value === null) {
      throw new AiError('unavailable', UNAVAILABLE);
    }
    return value;
  }
}
