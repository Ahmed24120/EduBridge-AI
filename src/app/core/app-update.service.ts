import { DestroyRef, Injectable, InjectionToken, computed, effect, inject, signal, untracked } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs';
import { ConnectivityService } from './connectivity.service';

/** Reloads the page; replaced in tests. (Not shared with device-data.ts: that file pulls the audio player into the first download.) */
export const RELOAD_PAGE = new InjectionToken<() => void>('Reload the page for a new version', {
  providedIn: 'root',
  factory: () => () => location.reload(),
});

/** A visit to the tab never asks the server more often than this. */
export const UPDATE_CHECK_GAP_MS = 5 * 60_000;

/**
 * Offline mode (PLAN-OFFLINE §4.3 point 5): a new version of the site is downloaded in the
 * background by the service worker. This service only tells the student and reloads at a SAFE
 * moment: never by itself during a question or a reading. It reloads
 *   - when the student presses « Reload » in the banner, or
 *   - when the student goes back to the Learn screen (the home page), where nothing is in progress.
 * A broken running version (a file it needs is gone) is reported the same way.
 * Without the service worker (development, unsupported browser) it does nothing.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly updates = inject(SwUpdate, { optional: true });
  private readonly router = inject(Router);
  private readonly connection = inject(ConnectivityService);
  private readonly reloadPage = inject(RELOAD_PAGE);
  private readonly newVersion = signal(false);
  private readonly broken = signal(false);
  private lastCheck = 0;
  private navigations = 0;

  /** `ready`: a new version is installed and waits for a reload. `broken`: this version cannot go on. */
  readonly status = computed<'ready' | 'broken' | null>(() =>
    this.broken() ? 'broken' : this.newVersion() ? 'ready' : null,
  );

  constructor() {
    const updates = this.updates;
    if (!updates?.isEnabled) return;
    const destroy = inject(DestroyRef);

    const ready = updates.versionUpdates.subscribe((event) => {
      // VERSION_INSTALLATION_FAILED is not an error for the student: the version that runs keeps running,
      // the next check tries again. Reloading would change nothing.
      if (event.type === 'VERSION_READY') this.newVersion.set(true);
    });
    const unrecoverable = updates.unrecoverable.subscribe(() => this.broken.set(true));
    const nav = this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)).subscribe((e) => {
      this.navigations++;
      // Back to Learn (not the first screen of the visit): nothing is in progress, a reload is safe.
      if (this.navigations > 1 && this.status() && e.urlAfterRedirects.split(/[?#]/)[0] === '/') this.reload();
    });
    const onVisible = () => {
      if (globalThis.document?.visibilityState === 'visible') this.check();
    };
    globalThis.document?.addEventListener('visibilitychange', onVisible);
    destroy.onDestroy(() => {
      ready.unsubscribe();
      unrecoverable.unsubscribe();
      nav.unsubscribe();
      globalThis.document?.removeEventListener('visibilitychange', onVisible);
    });

    // A tab opened at the very first visit is only linked to a version by the worker when the tab asks
    // it for a file. Without that link it would never hear about a new version, so do it as soon as
    // the worker controls the page.
    const worker = globalThis.navigator?.serviceWorker;
    void worker?.ready.then(() => {
      if (worker.controller) return this.touch();
      // The worker is active but has not taken the page yet (first visit): link the tab as soon as it does.
      worker.addEventListener('controllerchange', () => void this.touch(), { once: true });
      return undefined;
    });

    // The connection is back: ask once whether a new version came out meanwhile.
    effect(() => {
      if (this.connection.reconnected() === 0) return;
      untracked(() => this.check(true));
    });
  }

  /** Asks the service worker to look for a new version (never offline, never more than every 5 minutes). */
  check(force = false, now = Date.now()): void {
    if (!this.updates?.isEnabled || this.connection.offline()) return;
    if (!force && now - this.lastCheck < UPDATE_CHECK_GAP_MS) return;
    this.lastCheck = now;
    void this.touch()
      .then(() => this.updates?.checkForUpdate())
      // « true »: a new version was found and is installed. The answer itself is used, not only the
      // events: Safari forgets which version a tab runs when it restarts the worker, and then sends no event.
      .then((found) => {
        if (found) this.newVersion.set(true);
      })
      .catch(() => undefined);
  }

  /** A tiny request to our own site, answered through the worker: it links this tab to the running version. */
  private async touch(): Promise<void> {
    try {
      if (!globalThis.navigator?.serviceWorker?.controller) return;
      await fetch(new URL('manifest.webmanifest', globalThis.document?.baseURI), { cache: 'no-store' });
    } catch {
      /* offline or blocked: the next check tries again */
    }
  }

  /** Reload to run the new version (the service worker serves it as soon as it is installed). */
  reload(): void {
    this.reloadPage();
  }
}
