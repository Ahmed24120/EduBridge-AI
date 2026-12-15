import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';
import { LessonLanguage } from '../shared/models';

const LANGUAGE_NAMES: Record<LessonLanguage, string> = { en: 'English', fr: 'French', ar: 'Arabic' };

/** What is being read right now: which block (key) and which paragraph/step in it. */
export interface SpeechPosition {
  key: string;
  index: number;
}

/**
 * Read aloud with the browser's free speechSynthesis (PROJECT.md §6).
 * Reads a list of texts in order, exposes the current position for highlighting,
 * and never fails silently: `problem()` explains when audio cannot be used.
 */
@Injectable({ providedIn: 'root' })
export class SpeechService {
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly synth: SpeechSynthesis | null =
    this.window && 'speechSynthesis' in this.window ? this.window.speechSynthesis : null;

  private readonly voices = signal<SpeechSynthesisVoice[]>([]);
  private readonly positionSignal = signal<SpeechPosition | null>(null);
  /** Increases at each start/stop so callbacks of an old reading are ignored. */
  private run = 0;

  readonly supported = this.synth !== null;
  readonly position = this.positionSignal.asReadonly();
  readonly speaking = computed(() => this.positionSignal() !== null);

  constructor() {
    if (this.synth) {
      const load = () => this.voices.set(this.synth?.getVoices() ?? []);
      load();
      this.synth.addEventListener?.('voiceschanged', load);
    }
  }

  /** A voice for this language, if the device has one. */
  voiceFor(lang: LessonLanguage): SpeechSynthesisVoice | null {
    return this.voices().find((v) => v.lang.toLowerCase().startsWith(lang)) ?? null;
  }

  /** Null when audio works for this language, else a short message for the student. */
  problem(lang: LessonLanguage): string | null {
    if (!this.supported) {
      return 'Reading aloud is not available in this browser.';
    }
    // Some browsers load voices late; only complain once the list is known.
    if (this.voices().length > 0 && !this.voiceFor(lang)) {
      return `No ${LANGUAGE_NAMES[lang]} voice on this device.`;
    }
    return null;
  }

  /** Reads `texts` one after the other. `key` identifies the block, for highlighting. */
  speak(key: string, texts: readonly string[], lang: LessonLanguage, startIndex = 0): void {
    if (!this.synth || this.problem(lang) || texts.length === 0) {
      return;
    }
    this.stop();
    const run = ++this.run;
    const voice = this.voiceFor(lang);

    const readFrom = (index: number) => {
      if (run !== this.run) return;
      if (index >= texts.length) {
        this.positionSignal.set(null);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(texts[index]);
      utterance.lang = voice?.lang ?? lang;
      if (voice) utterance.voice = voice;
      utterance.rate = 0.95;
      utterance.onend = () => readFrom(index + 1);
      utterance.onerror = () => {
        if (run === this.run) this.positionSignal.set(null);
      };
      this.positionSignal.set({ key, index });
      this.synth?.speak(utterance);
    };
    readFrom(startIndex);
  }

  stop(): void {
    this.run++;
    this.positionSignal.set(null);
    this.synth?.cancel();
  }

  isReading(key: string, index?: number): boolean {
    const p = this.positionSignal();
    return p !== null && p.key === key && (index === undefined || p.index === index);
  }
}
