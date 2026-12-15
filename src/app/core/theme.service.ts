import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

export type Theme = 'light' | 'dark' | 'high-contrast';

export const THEMES: readonly { value: Theme; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'high-contrast', label: 'High contrast' },
];

export const THEME_STORAGE_KEY = 'edubridge.theme';

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark' || value === 'high-contrast';
}

/**
 * Single source of truth for the colour theme (nav switch + reading settings share it).
 * Initial value: saved choice, else `prefers-contrast: more` → high contrast,
 * else `prefers-color-scheme: dark` → dark, else light.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly window = this.document.defaultView;

  private readonly current = signal<Theme>(this.initialTheme());
  readonly theme = this.current.asReadonly();

  constructor() {
    this.apply(this.current());
  }

  setTheme(theme: Theme): void {
    this.current.set(theme);
    this.apply(theme);
    try {
      this.window?.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Storage can be blocked (private mode): the theme still applies for this visit.
    }
  }

  private apply(theme: Theme): void {
    this.document.documentElement.setAttribute('data-theme', theme);
  }

  private initialTheme(): Theme {
    try {
      const saved = this.window?.localStorage.getItem(THEME_STORAGE_KEY);
      if (isTheme(saved)) {
        return saved;
      }
    } catch {
      // Ignore blocked storage.
    }
    if (this.matches('(prefers-contrast: more)')) {
      return 'high-contrast';
    }
    if (this.matches('(prefers-color-scheme: dark)')) {
      return 'dark';
    }
    return 'light';
  }

  private matches(query: string): boolean {
    return typeof this.window?.matchMedia === 'function' && this.window.matchMedia(query).matches;
  }
}
