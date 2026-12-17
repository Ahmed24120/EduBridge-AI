import {
  Injectable,
  InjectionToken,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { SpeechService } from './speech.service';
import { AudioCache } from './audio-cache';
import { ConnectivityService } from './connectivity.service';
import {
  AudioLanguage,
  DEFAULTS,
  NARRATOR,
  Recording,
  Track,
  VoicePreferences,
  VoiceSettings,
} from './narration';
import { ProviderId } from '../shared/speech-contract';

export { NARRATOR };
export type { AudioLanguage, Track, Narrator } from './narration';
export const AUDIO_ELEMENT = new InjectionToken<() => HTMLAudioElement>('Audio factory', {
  providedIn: 'root',
  factory: () => () => new Audio(),
});

interface AudioPlaybackState {
  documentId: string;
  lessonId: string;
  sectionId: string;
  audioCacheKey: string;
  providerId: ProviderId;
  voiceId: string;
  language: AudioLanguage;
  currentTime: number;
  duration: number;
  playbackRate: number;
  updatedAt: string;
  completed: boolean;
}

/**
 * 30 ms of silent WAV. Playing it inside the click "unlocks" the shared element: Safari then lets the same
 * element play the real recording later, after the asynchronous download.
 */
const SILENCE_WAV =
  'UklGRhQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YfAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIA=';
// As a blob: URL, because the site's Content-Security-Policy allows media from 'self' and blob: only (a data: URL
// is blocked there, which silently broke the unlock). Made once, on the first click.
let silenceUrl: string | null = null;
function silence(): string {
  if (!silenceUrl) {
    const bytes = Uint8Array.from(atob(SILENCE_WAV), (c) => c.charCodeAt(0));
    silenceUrl = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
  }
  return silenceUrl;
}

// A compact synchronous index for a resume hint. Only the full SHA-256 recording key authorizes a seek.
function index(track: Track, settings: VoiceSettings) {
  let hash = 2166136261;
  for (const ch of JSON.stringify([
    track.key,
    track.documentId,
    track.lessonId,
    track.sectionId,
    track.text,
    track.language,
    settings.language,
    settings.provider,
    settings.voices,
    settings.rate,
    settings.gain,
    settings.provider === 'edge' ? settings.pitch : 0,
    settings.provider === 'gemini' ? settings.expressive : true,
  ])) {
    hash = Math.imul(hash ^ ch.codePointAt(0)!, 16777619);
  }
  return 'edubridge.playback.v2.' + (hash >>> 0).toString(36);
}

/** Only one active clock in the whole application, including chat and review snippets. */
/** No connection and this recording is not on the device: the device voice is in the « ⋯ » menu. */
export const AUDIO_NEEDS_INTERNET =
  'Audio for this part needs internet. Open the ⋯ menu to use the device voice, or try again when you are back online.';

@Injectable({ providedIn: 'root' })
export class AudioPlaybackService implements OnDestroy {
  private readonly narrator = inject(NARRATOR);
  private readonly create = inject(AUDIO_ELEMENT);
  private readonly device = inject(SpeechService);
  private readonly cache = inject(AudioCache);
  private readonly connection = inject(ConnectivityService);
  readonly preferences = inject(VoicePreferences);
  readonly settings = this.preferences.values;
  readonly track = signal<Track | undefined>(undefined);
  readonly recording = signal<Recording | undefined>(undefined);
  /** The one element of the app, created on the first Play and reused for every track. */
  private element?: HTMLAudioElement;
  private unlocked = false;
  /** Bumped at each new track: events of an older track are ignored. */
  private session = 0;
  private url = '';
  private audio?: HTMLAudioElement;
  private request?: AbortController;
  private lastSaved = 0;
  private saved?: AudioPlaybackState;
  private storageKey = '';
  private timeout?: ReturnType<typeof setTimeout>;
  private readonly onHide = () => this.checkpoint();
  readonly position = signal(0);
  readonly duration = signal(0);
  readonly playing = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');
  /** The browser refused to start playing on its own (Safari): one more press on Play is enough. */
  readonly blocked = signal(false);
  readonly notice = signal('');
  readonly storageFailed = signal(false);
  readonly rate = computed(() => this.settings().playback);
  /** idle → preparing → ready → playing ↔ paused; error only for a real failure. */
  readonly state = computed(() =>
    this.error()
      ? 'error'
      : this.loading()
        ? 'preparing'
        : this.playing()
          ? 'playing'
          : this.blocked()
            ? 'ready'
            : this.position() > 0
              ? 'paused'
              : this.duration()
                ? 'ready'
                : 'idle',
  );
  readonly language = computed(() => this.settings().language);
  readonly sentence = computed(() => {
    const data = this.recording();
    if (!data || !this.settings().highlight || !this.duration()) return;
    const ms = this.position() * 1000;
    const cue = data.cues.find(
      ([, from, to]) => from <= ms && ms < to && to <= this.duration() * 1000 + 50,
    );
    return cue ? data.segments[cue[0]] : undefined;
  });
  readonly voices = computed(() =>
    [...new Set(this.recording()?.segments.map((s) => s.voice))].join(' · '),
  );

  constructor() {
    window.addEventListener('pagehide', this.onHide);
    document.addEventListener('visibilitychange', this.onHide);
    effect(() => {
      if (this.device.speaking() && (this.playing() || this.loading()))
        untracked(() => this.pause());
    });
  }

  open(track: Track, language?: AudioLanguage) {
    const current = this.track();
    if (
      !language &&
      current?.key === track.key &&
      current.text === track.text &&
      current.language === track.language &&
      current.documentId === track.documentId &&
      this.storageKey === index(track, this.settings())
    )
      return;
    this.release();
    if (language) this.preferences.set({ language });
    this.track.set(track);
    this.restore(track);
  }

  private restore(track: Track) {
    this.storageKey = index(track, this.settings());
    this.position.set(0);
    this.duration.set(0);
    this.saved = undefined;
    this.lastSaved = 0;
    this.notice.set('');
    this.error.set('');
    try {
      const state = JSON.parse(
        localStorage.getItem(this.storageKey) || 'null',
      ) as AudioPlaybackState | null;
      if (
        state &&
        !state.completed &&
        typeof state.audioCacheKey === 'string' &&
        ['gemini', 'edge', 'piper'].includes(state.providerId) &&
        Number.isFinite(state.currentTime) &&
        state.currentTime > 0 &&
        state.currentTime < state.duration
      ) {
        this.position.set(state.currentTime);
        this.saved = state;
      }
    } catch {
      this.storageFailed.set(true);
    }
  }

  configure(changes: Partial<VoiceSettings>) {
    const track = this.track();
    const next = { ...this.settings(), ...changes };
    const changed = track && index(track, next) !== this.storageKey;
    if (changed) this.release();
    this.preferences.set(changes);
    if (changed) this.restore(track);
    if (this.audio) {
      this.audio.playbackRate = this.rate();
      this.audio.volume = this.settings().volume;
    }
  }
  switchLanguage(language: AudioLanguage) {
    this.configure({ language });
  }
  speed(playback: number) {
    this.configure({ playback });
  }
  reset() {
    this.configure(DEFAULTS);
  }

  async play(): Promise<void> {
    const track = this.track();
    if (!track || this.loading() || this.playing()) return;
    this.device.stop();
    this.error.set('');
    if (this.audio) return this.resume(this.audio);
    // Everything up to the first await runs inside the click: unlock the element now.
    const session = ++this.session;
    const audio = this.media();
    this.unlock(audio);
    const request = new AbortController();
    this.request = request;
    this.loading.set(true);
    try {
      const asset = await this.narrator.generate(
        track,
        this.settings(),
        request.signal,
        this.saved?.providerId,
      );
      if (request.signal.aborted || session !== this.session) return;
      const different = !!this.saved && this.saved.audioCacheKey !== asset.key;
      const fallback = !asset.bundled && asset.provider !== this.settings().provider;
      if (different) this.position.set(0);
      this.recording.set(asset);
      if (!asset.stored) this.storageFailed.set(true);
      this.notice.set(
        fallback
          ? 'Online voice unavailable. Piper is ready with a different voice.'
          : different
            ? 'The recording changed. Start from the beginning.'
            : '',
      );
      this.audio = audio;
      const current = () => session === this.session && audio === this.audio;
      this.timeout = setTimeout(() => {
        if (current() && this.loading()) this.fail('invalid');
      }, 15000);
      audio.onloadedmetadata = () => {
        if (!current() || !this.loading()) return;
        clearTimeout(this.timeout);
        if (!Number.isFinite(audio.duration) || audio.duration <= 0) {
          this.fail('invalid');
          return;
        }
        this.duration.set(audio.duration);
        const position = this.position();
        this.loading.set(false);
        this.seek(position >= audio.duration ? 0 : position);
        if (!different && (!fallback || (this.saved?.providerId === 'piper' && position > 0)))
          void this.resume(audio);
      };
      audio.ontimeupdate = () => {
        if (!current() || this.loading()) return;
        this.position.set(audio.currentTime);
        if (Math.abs(this.lastSaved - audio.currentTime) >= 2) this.checkpoint();
      };
      audio.onpause = () => {
        if (!current() || !audio.paused) return;
        this.playing.set(false);
        this.checkpoint();
      };
      audio.onended = () => {
        if (!current()) return;
        this.playing.set(false);
        this.checkpoint(true);
        this.position.set(0);
      };
      audio.onerror = () => {
        if (current()) this.fail('invalid');
      };
      audio.preload = 'auto';
      this.url = URL.createObjectURL(asset.data);
      audio.src = this.url;
    } catch (error) {
      if (!request.signal.aborted) this.fail(error instanceof Error ? error.message : 'offline');
    }
  }
  private async resume(audio: HTMLAudioElement) {
    if (audio.ended || audio.currentTime >= audio.duration) audio.currentTime = 0;
    audio.playbackRate = this.rate();
    audio.volume = this.settings().volume;
    this.playing.set(true);
    this.blocked.set(false);
    try {
      await audio.play();
    } catch {
      if (audio !== this.audio || !this.playing()) return;
      // Not an error: the browser wants one more press on Play (Safari autoplay rule).
      this.playing.set(false);
      this.blocked.set(true);
    }
  }

  private media(): HTMLAudioElement {
    return (this.element ??= this.create());
  }
  private unlock(audio: HTMLAudioElement) {
    if (this.unlocked) return;
    this.unlocked = true;
    try {
      audio.src = silence();
      void audio.play()?.catch(() => undefined);
    } catch {
      /* The real play() below still works in most browsers. */
    }
  }

  pause() {
    if (this.loading()) {
      this.release();
      return;
    }
    this.audio?.pause();
    this.playing.set(false);
    this.checkpoint();
  }
  seek(seconds: number) {
    if (!Number.isFinite(seconds) || this.loading()) return;
    const target = Math.max(0, Math.min(this.duration(), seconds));
    if (this.audio) this.audio.currentTime = target;
    this.position.set(target);
    this.checkpoint();
  }
  restart() {
    this.seek(0);
    void this.play();
  }
  private checkpoint(completed = false) {
    const track = this.track();
    const asset = this.recording();
    if (!track || !asset || this.loading() || !this.audio) return;
    const currentTime = this.audio.currentTime;
    if (!Number.isFinite(currentTime)) return;
    this.position.set(completed || this.audio.ended ? 0 : currentTime);
    this.lastSaved = currentTime;
    this.saved = {
      documentId: track.documentId ?? track.lessonId ?? track.key,
      lessonId: track.lessonId ?? track.key,
      sectionId: track.sectionId ?? track.key,
      audioCacheKey: asset.key,
      providerId: asset.provider,
      voiceId: this.voices(),
      language: asset.bundled ? track.language : this.language(),
      currentTime,
      duration: this.duration(),
      playbackRate: this.rate(),
      updatedAt: new Date().toISOString(),
      completed: completed || !!this.audio.ended,
    };
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.saved));
    } catch {
      this.storageFailed.set(true);
    }
  }
  private fail(reason: string) {
    const asset = this.recording();
    if (asset && reason === 'invalid') void this.cache.remove(asset.key);
    this.release();
    this.duration.set(0);
    this.error.set(
      // Offline mode: a track that is not on the device cannot be made now. Say so, and show the way out.
      this.connection.offline() && reason !== 'invalid' && reason !== 'length'
        ? AUDIO_NEEDS_INTERNET
        : reason === 'limit'
        ? 'Audio limit reached. Try later or use the device voice.'
        : reason === 'length'
          ? 'This section is too long or changes languages too often. Use the device voice.'
          : this.settings().provider === 'piper'
            ? 'Piper or a required local voice is unavailable. Retry or use the device voice.'
            : 'Neural audio is unavailable. Retry, check voice settings or use the device voice.',
    );
  }
  private release() {
    this.checkpoint();
    clearTimeout(this.timeout);
    this.request?.abort();
    this.session++;
    const audio = this.audio;
    this.audio = undefined;
    this.recording.set(undefined);
    if (audio) audio.pause();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = '';
    this.playing.set(false);
    this.loading.set(false);
    this.blocked.set(false);
  }
  async clear() {
    this.release();
    this.track.set(undefined);
    try {
      for (const key of Object.keys(localStorage))
        if (key.startsWith('edubridge.playback.v2.')) localStorage.removeItem(key);
    } catch {
      this.storageFailed.set(true);
    }
    return this.cache.remove();
  }
  ngOnDestroy() {
    this.release();
    window.removeEventListener('pagehide', this.onHide);
    document.removeEventListener('visibilitychange', this.onHide);
  }
}

export { AudioPlaybackService as AudioPlayer };
