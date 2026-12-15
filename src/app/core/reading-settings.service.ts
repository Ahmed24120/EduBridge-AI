import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

export interface ReadingSettings {
  /** Text size of lesson text, in px (18–26). */
  size: number;
  /** Line spacing of lesson text (1.5–2.1). */
  leading: number;
}

export const READING_LIMITS = {
  size: { min: 18, max: 26, step: 1 },
  leading: { min: 1.5, max: 2.1, step: 0.1 },
} as const;

export const DEFAULT_READING: ReadingSettings = { size: 20, leading: 1.6 };
export const READING_STORAGE_KEY = 'edubridge.reading';

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

/** Student reading settings, applied at once to every reading surface through CSS variables. */
@Injectable({ providedIn: 'root' })
export class ReadingSettingsService {
  private readonly document = inject(DOCUMENT);
  private readonly storage = this.document.defaultView?.localStorage ?? null;
  private readonly current = signal<ReadingSettings>(this.load());

  readonly settings = this.current.asReadonly();

  constructor() {
    this.apply(this.current());
  }

  setSize(size: number): void {
    this.update({ ...this.current(), size });
  }

  setLeading(leading: number): void {
    this.update({ ...this.current(), leading });
  }

  reset(): void {
    this.update(DEFAULT_READING);
  }

  private update(next: ReadingSettings): void {
    const safe = this.sanitize(next);
    this.current.set(safe);
    this.apply(safe);
    try {
      this.storage?.setItem(READING_STORAGE_KEY, JSON.stringify(safe));
    } catch {
      // blocked storage: settings still apply for this visit
    }
  }

  private sanitize(value: Partial<ReadingSettings>): ReadingSettings {
    const { size, leading } = READING_LIMITS;
    return {
      size: Math.round(clamp(value.size, size.min, size.max, DEFAULT_READING.size)),
      leading: Math.round(clamp(value.leading, leading.min, leading.max, DEFAULT_READING.leading) * 10) / 10,
    };
  }

  private load(): ReadingSettings {
    try {
      const raw = this.storage?.getItem(READING_STORAGE_KEY);
      return raw ? this.sanitize(JSON.parse(raw) as Partial<ReadingSettings>) : DEFAULT_READING;
    } catch {
      return DEFAULT_READING;
    }
  }

  private apply(settings: ReadingSettings): void {
    const style = this.document.documentElement.style;
    style.setProperty('--reading-size', `${settings.size}px`);
    style.setProperty('--reading-leading', String(settings.leading));
  }
}
