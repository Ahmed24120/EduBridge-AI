import { Injectable, signal } from '@angular/core';

/**
 * Settings → « Offline ready »: said only when it is true. The page must be served by the service
 * worker, the worker must be in its normal state, and the start page and the app script must be
 * in its cache. Anything else is « not yet » (the first visit installs it; open the site once online).
 */
@Injectable({ providedIn: 'root' })
export class OfflineReadyService {
  readonly state = signal<'checking' | 'ready' | 'not-yet'>('checking');

  async refresh(): Promise<void> {
    this.state.set((await this.isReady()) ? 'ready' : 'not-yet');
  }

  private async isReady(): Promise<boolean> {
    try {
      if (!navigator.serviceWorker?.controller || typeof caches === 'undefined') return false;
      const response = await fetch('/ngsw/state', { cache: 'no-store' });
      if (!response.ok || !/Driver state: NORMAL/.test(await response.text())) return false;
      const main = document.querySelector<HTMLScriptElement>('script[src*="main-"]')?.getAttribute('src');
      const cached = await Promise.all([caches.match('/index.html'), main ? caches.match(main) : undefined]);
      return !!cached[0] && !!cached[1];
    } catch {
      return false;
    }
  }
}
