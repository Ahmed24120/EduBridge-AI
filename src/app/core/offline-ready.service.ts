import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/** Right after the first install the worker needs a moment: a « not yet » is checked again a few times. */
const RETRY_MS = [1500, 4000, 8000, 15000];

/**
 * Settings → « Offline ready »: said only when it is true.
 *  - `ready`: the page is served by the service worker, the worker is in its normal state, and the
 *    start page and the app script are in its cache.
 *  - `reload`: the worker is installed and has the files, but this page was loaded before it took
 *    charge (the first page after an install, in some browsers). One reload finishes it.
 *  - `not-yet`: anything else (first visit, development, old browser): open the site once with internet.
 */
@Injectable({ providedIn: 'root' })
export class OfflineReadyService {
  readonly state = signal<'checking' | 'ready' | 'reload' | 'not-yet'>('checking');
  private timer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      if (this.timer) clearTimeout(this.timer);
    });
  }

  async refresh(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    const state = await this.check();
    this.state.set(state);
    if (state === 'not-yet') this.retry(0);
  }

  private retry(index: number): void {
    const wait = RETRY_MS[index];
    if (wait === undefined || this.destroyed) return;
    this.timer = setTimeout(async () => {
      const state = await this.check();
      if (state !== 'not-yet') this.state.set(state);
      else this.retry(index + 1);
    }, wait);
  }

  private async check(): Promise<'ready' | 'reload' | 'not-yet'> {
    try {
      const worker = navigator.serviceWorker;
      if (!worker || typeof caches === 'undefined') return 'not-yet';
      const main = document.querySelector<HTMLScriptElement>('script[src*="main-"]')?.getAttribute('src');
      const cached = await Promise.all([caches.match('/index.html'), main ? caches.match(main) : undefined]);
      const filesAreThere = !!cached[0] && !!cached[1];
      if (!worker.controller) {
        // Installed (a worker is active) and the files are cached, but this page is not served by it yet.
        const registration = await worker.getRegistration?.();
        return registration?.active && filesAreThere ? 'reload' : 'not-yet';
      }
      const response = await fetch('/ngsw/state', { cache: 'no-store' });
      if (!response.ok || !/Driver state: NORMAL/.test(await response.text())) return 'not-yet';
      return filesAreThere ? 'ready' : 'not-yet';
    } catch {
      return 'not-yet';
    }
  }
}
