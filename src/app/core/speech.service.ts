import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';
import { LessonLanguage } from '../shared/models';

const LANGUAGE_NAMES: Record<LessonLanguage, string> = { en: 'English', fr: 'French', ar: 'Arabic' };

export const SPEECH_RATE_STORAGE_KEY = 'edubridge.speech-rate';
/** Reading speeds the student can choose (Settings). "Normal" is the browser rate we always used. */
export const SPEECH_RATES = [
  { value: 0.75, label: 'Slower' },
  { value: 0.95, label: 'Normal' },
  { value: 1.2, label: 'Faster' },
] as const;
const DEFAULT_RATE = 0.95;

/** macOS joke voices: they speak the language but are not meant for reading a lesson. */
const NOVELTY_VOICES =
  /\b(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/i;

/** Score of a voice: neural and online voices are much clearer than the old local ones. */
function voiceScore(voice: SpeechSynthesisVoice): number {
  const name = voice.name;
  if (NOVELTY_VOICES.test(name)) return -10;
  let score = 0;
  if (/natural|neural/i.test(name)) score += 8; // Edge, Windows 11 "Natural" voices
  if (/online/i.test(name)) score += 6; // Edge "Microsoft … Online (Natural)"
  if (/premium|enhanced/i.test(name)) score += 5; // Apple downloaded voices
  if (/google/i.test(name)) score += 4; // Chrome's Google voices
  if (!voice.localService) score += 2;
  if (voice.default) score += 1;
  return score;
}

/**
 * The clearest voice for a language: only voices of that language, best score first; on a tie the
 * device's own order wins (it usually lists its preferred voice first). Null when there is none.
 */
export function pickVoice(voices: readonly SpeechSynthesisVoice[], lang: LessonLanguage): SpeechSynthesisVoice | null {
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -Infinity;
  for (const voice of voices) {
    if (!voice.lang.toLowerCase().replace('_', '-').startsWith(lang)) continue;
    const score = voiceScore(voice);
    if (score > bestScore) {
      best = voice;
      bestScore = score;
    }
  }
  return best;
}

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
  private readonly rateSignal = signal<number>(this.loadRate());
  private readonly failureSignal = signal<string | null>(null);
  /** Increases at each start/stop so callbacks of an old reading are ignored. */
  private run = 0;

  readonly paused = signal(false);
  readonly supported = this.synth !== null;
  readonly position = this.positionSignal.asReadonly();
  readonly speaking = computed(() => this.positionSignal() !== null);
  /** Reading speed, chosen in Settings and kept on this device. It applies from the next paragraph. */
  readonly rate = this.rateSignal.asReadonly();
  /** Set when the browser could not read the text (a real error, not a Stop): never a silent failure. */
  readonly failure = this.failureSignal.asReadonly();

  constructor() {
    if (this.synth) {
      const load = () => this.voices.set(this.synth?.getVoices() ?? []);
      load();
      this.synth.addEventListener?.('voiceschanged', load);
    }
  }

  /** The clearest voice for this language on this device, if it has one (see `pickVoice`). */
  voiceFor(lang: LessonLanguage): SpeechSynthesisVoice | null {
    return pickVoice(this.voices(), lang);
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
    this.failureSignal.set(null);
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
      utterance.rate = this.rateSignal();
      utterance.onend = () => readFrom(index + 1);
      utterance.onerror = (event) => {
        if (run !== this.run) return;
        this.positionSignal.set(null);
        // "canceled" / "interrupted" are what a Stop or a new reading looks like: not a failure.
        const reason = (event as SpeechSynthesisErrorEvent | undefined)?.error;
        if (reason !== 'canceled' && reason !== 'interrupted') {
          this.failureSignal.set('Reading aloud did not work on this device. You can still read the text.');
        }
      };
      this.positionSignal.set({ key, index });
      this.synth?.speak(utterance);
    };
    readFrom(startIndex);
  }

  setRate(rate: number): void {
    if (!SPEECH_RATES.some((r) => r.value === rate)) return;
    this.rateSignal.set(rate);
    try {
      this.window?.localStorage.setItem(SPEECH_RATE_STORAGE_KEY, String(rate));
    } catch {
      // Private mode or full storage: the choice still works for this visit.
    }
  }

  pause(): void {
    if (!this.synth || !this.speaking() || this.paused()) return;
    this.synth.pause();
    this.paused.set(true);
  }

  resume(): void {
    if (!this.synth || !this.paused()) return;
    this.synth.resume();
    this.paused.set(false);
  }

  stop(): void {
    const wasPaused = this.paused();
    this.paused.set(false);
    this.run++;
    this.positionSignal.set(null);
    this.synth?.cancel();
    if (wasPaused) this.synth?.resume();
  }

  isReading(key: string, index?: number): boolean {
    const p = this.positionSignal();
    return p !== null && p.key === key && (index === undefined || p.index === index);
  }

  private loadRate(): number {
    try {
      const saved = Number(this.window?.localStorage.getItem(SPEECH_RATE_STORAGE_KEY));
      return SPEECH_RATES.some((r) => r.value === saved) ? saved : DEFAULT_RATE;
    } catch {
      return DEFAULT_RATE;
    }
  }
}
