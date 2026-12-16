import { DestroyRef, Injectable, InjectionToken, computed, inject, signal } from '@angular/core';

/** fetch used by the reachability check, replaceable in tests. */
export const PROBE_FETCH = new InjectionToken<typeof fetch>('PROBE_FETCH', {
  providedIn: 'root',
  factory: () => (input, init) => fetch(input, init),
});

/** Seconds to wait between two checks while the site cannot be reached (2 → 4 → 8, then up to 30). */
export const PROBE_DELAYS_S = [2, 4, 8, 16, 30];
/** « You're back online. » stays this long. */
export const BACK_ONLINE_MS = 4000;
const PROBE_TIMEOUT_MS = 5000;

/**
 * Offline mode (PLAN-OFFLINE §4, OFF-1): does the student have a connection right now?
 *
 *  - `browserOnline` follows the browser (`online` / `offline` events, `navigator.onLine`).
 *  - `unreachable` is set when the browser says « online » but our own site cannot be reached
 *    (Wi-Fi without internet, captive portal): `navigator.onLine` can lie.
 *
 * The check is a light request to a file of our own site (`/release.json`, never cached). It runs
 * only after a network failure of an AI call, or when the browser says the connection is back,
 * and it repeats with a growing wait (2 s, 4 s, 8 s … at most 30 s) only while the site cannot
 * be reached. There is no permanent polling.
 *
 * A request is never blocked because of the check (a wrong check must not lock the student out):
 * only `navigator.onLine === false` makes the AI client answer « offline » at once.
 */
@Injectable({ providedIn: 'root' })
export class ConnectivityService {
  private readonly probeFetch = inject(PROBE_FETCH);
  private readonly browserOnline = signal(readOnline());
  private readonly unreachable = signal(false);

  /** True when AI actions cannot work right now. */
  readonly offline = computed(() => !this.browserOnline() || this.unreachable());
  /** True for a few seconds after the connection came back. */
  readonly backOnline = signal(false);
  /** Increases at every return of the connection (watched by the file queue and the update check). */
  readonly reconnected = signal(0);

  private wasOffline = !this.browserOnline();
  private verifying = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Ends the current wait between two checks (used when the loop must stop). */
  private wake: (() => void) | null = null;
  private backTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor() {
    const win = globalThis as unknown as Window;
    const onOffline = () => {
      this.browserOnline.set(false);
      this.stopVerifying();
      this.apply();
    };
    const onOnline = () => {
      this.browserOnline.set(true);
      // The browser says « back »: make sure our site answers before saying so.
      this.unreachable.set(true);
      this.apply();
      void this.verify();
    };
    win.addEventListener?.('offline', onOffline);
    win.addEventListener?.('online', onOnline);
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      win.removeEventListener?.('offline', onOffline);
      win.removeEventListener?.('online', onOnline);
      this.stopVerifying();
      if (this.backTimer) clearTimeout(this.backTimer);
    });
  }

  /** True when the browser itself says there is no connection. */
  browserOffline(): boolean {
    return !this.browserOnline();
  }

  /** An AI call failed on the network: check whether our own site still answers. */
  networkFailed(): void {
    if (this.browserOnline() && !this.verifying) void this.verify();
  }

  /** Light request to our own site. True only when the real `release.json` comes back. */
  async probe(): Promise<boolean> {
    try {
      const url = new URL('release.json', globalThis.document?.baseURI ?? globalThis.location?.href);
      url.searchParams.set('probe', String(Date.now()));
      const response = await this.probeFetch(url.href, {
        cache: 'no-store',
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
      if (!response.ok) return false;
      // A captive portal answers 200 with a page of its own: the content must be ours.
      const data: unknown = await response.json();
      return (data as { application?: unknown } | null)?.application === 'EduBridge AI';
    } catch {
      return false;
    }
  }

  private async verify(): Promise<void> {
    if (this.verifying) return;
    this.verifying = true;
    try {
      for (let attempt = 0; !this.destroyed && this.browserOnline(); attempt++) {
        const reachable = await this.probe();
        if (this.destroyed || !this.browserOnline()) return;
        this.unreachable.set(!reachable);
        this.apply();
        if (reachable) return;
        const seconds = PROBE_DELAYS_S[Math.min(attempt, PROBE_DELAYS_S.length - 1)];
        await new Promise<void>((resolve) => {
          this.wake = resolve;
          this.timer = setTimeout(resolve, seconds * 1000);
        });
        this.wake = null;
      }
    } finally {
      this.verifying = false;
      this.timer = null;
    }
  }

  private stopVerifying(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.wake?.();
    this.wake = null;
  }

  /** Offline → online starts the short « back online » notice; online → offline clears it. */
  private apply(): void {
    const off = this.offline();
    if (off) {
      this.wasOffline = true;
      this.backOnline.set(false);
      if (this.backTimer) clearTimeout(this.backTimer);
      return;
    }
    if (!this.wasOffline) return;
    this.wasOffline = false;
    this.reconnected.update((n) => n + 1);
    this.backOnline.set(true);
    if (this.backTimer) clearTimeout(this.backTimer);
    this.backTimer = setTimeout(() => this.backOnline.set(false), BACK_ONLINE_MS);
  }
}

function readOnline(): boolean {
  return (globalThis.navigator?.onLine ?? true) !== false;
}
