import { Injectable, InjectionToken, OnDestroy, inject, signal } from '@angular/core';
import { AI_FETCH, AI_FUNCTIONS_URL } from './ai-api';
import { LessonLanguage } from '../shared/models';
import { SpeechService } from './speech.service';
import { detectLanguage } from '../shared/language';

export type AudioLanguage = LessonLanguage | 'auto';
export interface Track {
  key: string;
  text: string;
  language: LessonLanguage;
}
export interface Narrator {
  generate(track: Track, language: AudioLanguage, signal: AbortSignal): Promise<Blob>;
}

export const NARRATOR = new InjectionToken<Narrator>('Narrator', {
  providedIn: 'root',
  factory: () => {
    const send = inject(AI_FETCH);
    const url = inject(AI_FUNCTIONS_URL) + '/narrate';
    return {
      async generate(track, language, signal) {
        const response = await send(url, {
          method: 'POST',
          signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: track.text,
            auto: language === 'auto',
            language:
              language === 'auto' ? (detectLanguage(track.text) ?? track.language) : language,
          }),
        });
        if (response.status === 429) throw new Error('limit');
        if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/'))
          throw new Error('audio');
        const data = await response.blob();
        if (!data.size) throw new Error('empty');
        return data;
      },
    };
  },
});
export const AUDIO_ELEMENT = new InjectionToken<() => HTMLAudioElement>('Audio factory', {
  providedIn: 'root',
  factory: () => () => new Audio(),
});

/** One instance per reader. Media events are the only source of elapsed time. */
@Injectable()
export class AudioPlayer implements OnDestroy {
  private readonly narrator = inject(NARRATOR);
  private readonly create = inject(AUDIO_ELEMENT);
  private readonly device = inject(SpeechService);
  private track?: Track;
  private audio?: HTMLAudioElement;
  private request?: AbortController;
  private lastSaved = 0;
  private readonly onHide = () => this.checkpoint();
  readonly position = signal(0);
  readonly duration = signal(0);
  readonly playing = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly language = signal<AudioLanguage>('auto');
  readonly storageFailed = signal(false);
  readonly rate = this.device.rate;

  constructor() {
    window.addEventListener('pagehide', this.onHide);
    document.addEventListener('visibilitychange', this.onHide);
  }

  private get storageKey(): string {
    return 'edubridge.audio.' + this.track?.key + '.' + this.language();
  }

  open(track: Track, language?: AudioLanguage): void {
    this.release();
    this.track = track;
    try {
      const key = 'edubridge.voice.' + track.key;
      if (language) localStorage.setItem(key, language);
      const saved = localStorage.getItem(key);
      this.language.set(saved === 'en' || saved === 'ar' || saved === 'fr' ? saved : 'auto');
    } catch {
      this.language.set(language ?? 'auto');
    }
    this.position.set(0);
    this.duration.set(0);
    this.error.set('');
    try {
      const value = Number(localStorage.getItem(this.storageKey));
      if (Number.isFinite(value) && value > 0) this.position.set(value);
    } catch {
      this.storageFailed.set(true);
    }
  }

  switchLanguage(language: AudioLanguage): void {
    if (this.track) this.open(this.track, language);
  }

  async play(): Promise<void> {
    if (!this.track || this.loading() || this.playing()) return;
    this.device.stop();
    this.error.set('');
    if (this.audio) return this.resume(this.audio);
    const request = new AbortController();
    this.request = request;
    this.loading.set(true);
    try {
      const data = await this.narrator.generate(this.track, this.language(), request.signal);
      if (request.signal.aborted) return;
      const audio = this.create();
      this.audio = audio;
      audio.onloadedmetadata = () => {
        if (audio !== this.audio || !Number.isFinite(audio.duration) || audio.duration <= 0) {
          if (audio === this.audio) this.fail();
          return;
        }
        this.duration.set(audio.duration);
        this.seek(this.position());
        this.loading.set(false);
        void this.resume(audio);
      };
      audio.ontimeupdate = () => {
        if (this.audio !== audio || this.loading()) return;
        this.position.set(audio.currentTime);
        if (Math.abs(this.lastSaved - audio.currentTime) >= 2) this.checkpoint();
      };
      audio.onpause = () => {
        if (audio !== this.audio) return;
        this.playing.set(false);
        this.checkpoint();
      };
      audio.onended = () => {
        if (audio !== this.audio) return;
        this.playing.set(false);
        this.seek(0);
      };
      audio.onerror = () => {
        if (audio === this.audio) this.fail();
      };
      audio.preload = 'auto';
      audio.src = URL.createObjectURL(data);
    } catch (error) {
      if (!request.signal.aborted) this.fail(error instanceof Error && error.message === 'limit');
    }
  }

  private async resume(audio: HTMLAudioElement): Promise<void> {
    audio.playbackRate = this.rate();
    this.playing.set(true);
    try {
      await audio.play();
    } catch {
      if (audio !== this.audio || !this.playing()) return;
      this.playing.set(false);
      this.error.set('Playback was interrupted. Press play to resume.');
    }
  }

  pause(): void {
    this.audio?.pause();
    this.playing.set(false);
    this.checkpoint();
  }

  seek(seconds: number): void {
    if (!Number.isFinite(seconds)) return;
    const target = Math.max(0, Math.min(this.duration(), seconds));
    if (this.audio) this.audio.currentTime = target;
    this.position.set(target);
    this.checkpoint();
  }

  restart(): void {
    this.seek(0);
    void this.play();
  }

  speed(rate: number): void {
    this.device.setRate(rate);
    if (this.audio) this.audio.playbackRate = this.rate();
  }

  private checkpoint(): void {
    if (!this.track || this.loading()) return;
    const position = this.audio?.currentTime ?? this.position();
    if (!Number.isFinite(position)) return;
    this.position.set(position);
    this.lastSaved = position;
    try {
      localStorage.setItem(this.storageKey, String(position));
    } catch {
      this.storageFailed.set(true);
    }
  }

  private fail(limited = false): void {
    this.release();
    this.error.set(
      limited
        ? 'Audio limit reached. Try the device voice.'
        : 'Neural audio is unavailable. Retry or use the device voice.',
    );
  }

  private release(): void {
    this.checkpoint();
    this.request?.abort();
    const audio = this.audio;
    this.audio = undefined;
    if (audio) {
      audio.pause();
      URL.revokeObjectURL(audio.src);
    }
    this.playing.set(false);
    this.loading.set(false);
  }

  ngOnDestroy(): void {
    this.release();
    window.removeEventListener('pagehide', this.onHide);
    document.removeEventListener('visibilitychange', this.onHide);
  }
}
