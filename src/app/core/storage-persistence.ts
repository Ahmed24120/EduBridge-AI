import { Injectable, signal } from '@angular/core';

/**
 * Offline mode, safe storage (PLAN-OFFLINE §4.4): after the first lesson is saved on the device, the
 * browser is asked, once and without any dialog of ours, to keep this site's data. The answer is not
 * needed (a browser can say no, and Safari can still clear a site after a week without use), so
 * nothing here promises that data will stay. Settings shows the browser's own estimate of what is used.
 */
@Injectable({ providedIn: 'root' })
export class StoragePersistence {
  /** True only when the browser said yes; null when unknown. Never shown as a promise. */
  readonly persisted = signal<boolean | null>(null);
  /** The browser's estimate, in bytes (null when the browser gives none). */
  readonly usage = signal<{ used: number; quota: number | null } | null>(null);
  private asked = false;

  /** Asks the browser to keep the data, one time per visit. Errors and refusals are ignored. */
  request(): void {
    if (this.asked) return;
    this.asked = true;
    try {
      void globalThis.navigator?.storage?.persist?.().then(
        (granted) => this.persisted.set(granted),
        () => undefined,
      );
    } catch {
      /* no storage manager in this browser */
    }
  }

  /** Reads what the browser says about this site (for Settings). */
  async refresh(): Promise<void> {
    try {
      const storage = globalThis.navigator?.storage;
      if (!storage) return;
      this.persisted.set((await storage.persisted?.()) ?? null);
      const estimate = await storage.estimate?.();
      if (estimate?.usage !== undefined) this.usage.set({ used: estimate.usage, quota: estimate.quota ?? null });
    } catch {
      /* the estimate is optional */
    }
  }
}

/** « 4.1 MB », « 820 KB »: sizes for the student, never more precise than the estimate. */
export function sizeLabel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`;
}
