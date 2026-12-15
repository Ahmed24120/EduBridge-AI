import { TestBed } from '@angular/core/testing';
import { THEME_STORAGE_KEY, ThemeService } from './theme.service';

describe('ThemeService', () => {
  const originalMatchMedia = window.matchMedia;

  function mockMedia(matching: string[]): void {
    window.matchMedia = ((query: string) =>
      ({ matches: matching.includes(query), media: query }) as MediaQueryList) as typeof window.matchMedia;
  }

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('defaults to light and sets data-theme on <html>', () => {
    mockMedia([]);
    const service = TestBed.inject(ThemeService);
    expect(service.theme()).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('follows prefers-color-scheme: dark', () => {
    mockMedia(['(prefers-color-scheme: dark)']);
    expect(TestBed.inject(ThemeService).theme()).toBe('dark');
  });

  it('prefers-contrast: more wins over dark', () => {
    mockMedia(['(prefers-contrast: more)', '(prefers-color-scheme: dark)']);
    expect(TestBed.inject(ThemeService).theme()).toBe('high-contrast');
  });

  it('restores and saves the chosen theme', () => {
    mockMedia(['(prefers-color-scheme: dark)']);
    localStorage.setItem(THEME_STORAGE_KEY, 'high-contrast');
    const service = TestBed.inject(ThemeService);
    expect(service.theme()).toBe('high-contrast');

    service.setTheme('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('ignores an invalid saved value', () => {
    mockMedia([]);
    localStorage.setItem(THEME_STORAGE_KEY, 'neon');
    expect(TestBed.inject(ThemeService).theme()).toBe('light');
  });
});
