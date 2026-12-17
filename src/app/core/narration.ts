import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import demos from './demo-audio.json';
import { speechHost } from './speech-host';
import * as z from 'zod';
import { LessonLanguage } from '../shared/models';
import { detectLanguage } from '../shared/language';
import {
  Catalog,
  GEMINI_CATALOG,
  GEMINI_READING,
  ProviderId,
  SpeechRequest,
  catalogSchema,
  cuesSchema,
  providerId,
  speechRequest,
  voiceId,
} from '../shared/speech-contract';
import { AI_FETCH, AI_FUNCTIONS_URL } from './ai-api';
import { AudioCache, AudioAsset, sha256, validAudio } from './audio-cache';

export type AudioLanguage = LessonLanguage | 'auto';
export interface Track {
  key: string;
  text: string;
  language: LessonLanguage;
  demoAudio?: string;
  documentId?: string;
  lessonId?: string;
  sectionId?: string;
}
const settingsSchema = z.object({
  provider: providerId,
  language: z.enum(['auto', 'ar', 'fr', 'en']),
  voices: z.record(z.string().regex(/^(gemini|edge|piper)-(ar|fr|en)$/), voiceId),
  rate: z.int().min(70).max(140),
  pitch: z.int().min(-30).max(30),
  gain: z.int().min(-50).max(0),
  volume: z.number().min(0).max(1),
  playback: z.number().min(0.5).max(2),
  highlight: z.boolean(),
  /** Gemini: a gentle teacher style (true) or no style at all, to compare. Older saved settings: true. */
  expressive: z.boolean().default(true),
});
export type VoiceSettings = z.infer<typeof settingsSchema>;
export const DEFAULTS: VoiceSettings = {
  provider: 'gemini',
  language: 'auto',
  voices: {},
  rate: 100,
  pitch: 0,
  gain: 0,
  volume: 1,
  playback: 1,
  highlight: true,
  expressive: true,
};
/** True when a prepared demo recording exists for this id (lesson-section-language). */
export function hasDemoRecording(id: string): boolean {
  return Object.hasOwn(demos, id);
}

export const SAMPLE = {
  ar: 'تساعدنا الشبكات الحاسوبية على تبادل المعلومات والموارد بين الأجهزة بطريقة منظمة وآمنة.',
  fr: 'Un réseau informatique permet aux appareils de communiquer et de partager des ressources.',
  en: 'A computer network allows connected devices to exchange information and share resources.',
};

function readSettings() {
  try {
    return settingsSchema.parse(JSON.parse(localStorage.getItem('edubridge.voice-settings') || ''));
  } catch {
    return DEFAULTS;
  }
}

@Injectable({ providedIn: 'root' })
export class VoicePreferences {
  readonly values = signal(readSettings());
  readonly failed = signal(false);
  set(changes: Partial<VoiceSettings>) {
    const next = settingsSchema.safeParse({ ...this.values(), ...changes });
    if (!next.success) return;
    this.values.set(next.data);
    try {
      localStorage.setItem('edubridge.voice-settings', JSON.stringify(next.data));
    } catch {
      this.failed.set(true);
    }
  }
}

export function sentences(track: Track, override: AudioLanguage) {
  return sentenceList(track, override).map(({ language, text }) => ({ language, text }));
}

/** Sentences with a mark on the last one of each paragraph (for a longer pause there). */
function sentenceList(track: Track, override: AudioLanguage) {
  const list: { language: LessonLanguage; text: string; paragraphEnd?: boolean }[] = [];
  const splitter = new Intl.Segmenter(track.language, { granularity: 'sentence' });
  for (const line of track.text.split(/\n+/u)) {
    for (const { segment } of splitter.segment(line)) {
      const text = segment.trim();
      if (!text) continue;
      let language = override;
      if (language === 'auto') {
        language = detectLanguage(text) ?? track.language;
        if (
          language === 'en' &&
          !/\b(the|in|a|is|and|an|of|to|from|for|you|that|are|this|it|can|with)\b/iu.test(text) &&
          (/[àâçéèêëîïôûùüœ]/iu.test(text) || track.language === 'fr')
        )
          language = 'fr';
      }
      list.push({ language, text });
    }
    if (list.length) list[list.length - 1].paragraphEnd = true;
  }
  if (
    !list.length ||
    list.length > 120 ||
    list.some((s) => s.text.length > 1600) ||
    track.text.length > 8000
  )
    throw new Error('length');
  return list;
}

const preferred: Record<ProviderId, Record<LessonLanguage, string>> = {
  gemini: GEMINI_READING.voice,
  edge: { en: 'en-US-JennyNeural', fr: 'fr-FR-YvetteNeural', ar: 'ar-SA-HamedNeural' },
  piper: { en: 'en_US-ljspeech-medium', fr: 'fr_FR-siwis-medium', ar: 'ar_JO-clartts-medium' },
};

export function prepare(track: Track, settings: VoiceSettings, catalog: Catalog) {
  const versions = new Map<string, string>();
  const gemini = catalog.id === 'gemini';
  const list = sentenceList(track, settings.language);
  const segments = list.map(({ text, language, paragraphEnd }, i) => {
    const available = catalog.voices.filter((v) => v.language === language);
    const selected = settings.voices[catalog.id + '-' + language];
    const voice =
      available.find((v) => v.id === (selected || preferred[catalog.id][language])) ??
      // Gemini: a voice saved before the list changed (Kore) falls back to the default soft voice.
      (gemini ? available.find((v) => v.id === preferred.gemini[language]) : undefined) ??
      (!selected ? available[0] : undefined);
    if (!voice) throw new Error('voice');
    versions.set(voice.id, voice.version);
    const pause = gemini && paragraphEnd && i < list.length - 1 ? { pause: 'long' as const } : {};
    return { text, language, voice: voice.id, ...pause };
  });
  const request = speechRequest.safeParse({
    provider: catalog.id,
    rate: settings.rate,
    gain: settings.gain,
    pitch: catalog.pitch ? settings.pitch : 0,
    segments,
    ...(gemini && !settings.expressive ? { expressive: false } : {}),
  });
  if (!request.success) throw new Error('length');
  return { request: request.data, versions: [...versions], engine: catalog.version };
}

export interface Recording extends AudioAsset {
  key: string;
  provider: ProviderId;
  segments: SpeechRequest['segments'];
  bundled?: boolean;
  cached: boolean;
  stored: boolean;
}
export interface Narrator {
  generate(
    track: Track,
    settings: VoiceSettings,
    signal: AbortSignal,
    lastProvider?: ProviderId,
  ): Promise<Recording>;
}
export const LOCAL_SPEECH = new InjectionToken<boolean>('Loopback speech', {
  providedIn: 'root',
  factory: () => !!speechHost,
});

@Injectable({ providedIn: 'root' })
export class SpeechSource implements Narrator {
  private readonly send = inject(AI_FETCH);
  private readonly gateway = inject(AI_FUNCTIONS_URL) + '/narrate';
  private readonly local = inject(LOCAL_SPEECH);
  private readonly cache = inject(AudioCache);
  private readonly pending = new Map<ProviderId, Promise<Catalog>>();
  readonly catalogs = signal<Partial<Record<ProviderId, Catalog>>>({ gemini: GEMINI_CATALOG });
  readonly unavailable = signal<Partial<Record<ProviderId, boolean>>>({});

  private async call(payload: SpeechRequest | { catalog: ProviderId }, signal: AbortSignal) {
    const lookup = 'catalog' in payload;
    const get = lookup && this.local;
    const url = this.local
      ? speechHost + (get ? '/voices?provider=' + payload.catalog : '/synthesize')
      : this.gateway;
    const response = await this.send(url, {
      method: get ? 'GET' : 'POST',
      signal: AbortSignal.any([signal, AbortSignal.timeout(lookup ? 11000 : 60000)]),
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      ...(get
        ? {}
        : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
    });
    if (!response.ok) throw new Error(response.status === 429 ? 'limit' : 'offline');
    return response;
  }

  discover(id: ProviderId, refresh = false): Promise<Catalog> {
    // Gemini's list is part of the app (same file as the function): no download, no quota.
    if (id === 'gemini') return Promise.resolve(GEMINI_CATALOG);
    const pending = this.pending.get(id);
    if (pending) return pending;
    const current = this.catalogs()[id];
    if (current && !refresh) return Promise.resolve(current);
    const job = this.call({ catalog: id }, new AbortController().signal)
      .then(async (response) => {
        const c = catalogSchema.parse(await response.json());
        if (c.id !== id || !c.voices.length) throw new Error('voice');
        this.catalogs.update((all) => ({ ...all, [id]: c }));
        this.unavailable.update((all) => ({ ...all, [id]: false }));
        try {
          localStorage.setItem('edubridge.catalog.' + id, JSON.stringify(c));
        } catch {
          /* in-memory catalog */
        }
        return c;
      })
      .catch((error) => {
        this.unavailable.update((all) => ({ ...all, [id]: true }));
        throw error;
      })
      .finally(() => this.pending.delete(id));
    this.pending.set(id, job);
    return job;
  }

  private previous(id: ProviderId) {
    // Never an old saved Gemini list (it had other voices): the app's own list is the truth.
    if (id === 'gemini') return GEMINI_CATALOG;
    if (this.catalogs()[id]) return this.catalogs()[id];
    try {
      const c = catalogSchema.parse(
        JSON.parse(localStorage.getItem('edubridge.catalog.' + id) || ''),
      );
      return c.id === id ? c : undefined;
    } catch {
      return undefined;
    }
  }

  private async resolve(
    track: Track,
    settings: VoiceSettings,
    provider: ProviderId,
    signal: AbortSignal,
  ) {
    const plan = async (catalog: Catalog) => {
      const prepared = prepare(track, settings, catalog);
      const key = await sha256(JSON.stringify(['speech-v1', track.text, prepared]));
      return { key, request: prepared.request };
    };
    const previous = this.previous(provider);
    let prior = '';
    if (previous) {
      try {
        const { key, request } = await plan(previous);
        prior = key;
        const asset = await this.cache.get(key);
        if (asset)
          return {
            ...asset,
            key,
            segments: request.segments,
            provider,
            stored: true,
            cached: true,
          };
      } catch {
        /* The selected voice may have been newly installed. */
      }
    }
    signal.throwIfAborted();
    const catalog = await this.discover(provider, !!this.unavailable()[provider]);
    const { key, request } = await plan(catalog);
    signal.throwIfAborted();
    const existing = key !== prior && (await this.cache.get(key));
    if (existing)
      return { ...existing, key, segments: request.segments, provider, stored: true, cached: true };
    const response = await this.call(request, signal);
    const data = await response.blob();
    if (
      !(await validAudio(data)) ||
      data.type !== (provider === 'edge' ? 'audio/mpeg' : 'audio/wav')
    )
      throw new Error('invalid');
    let cues: AudioAsset['cues'] = [];
    try {
      const result = cuesSchema.parse(JSON.parse(response.headers.get('X-Audio-Cues') || '[]'));
      if (result.every(([i]) => i < request.segments.length)) cues = result;
    } catch {
      /* Audio is still usable without reliable timing. */
    }
    signal.throwIfAborted();
    const stored = await this.cache.put(key, { data, cues });
    this.unavailable.update((all) => ({ ...all, [provider]: false }));
    return { key, data, cues, segments: request.segments, provider, cached: false, stored };
  }

  private async demo(track: Track, id: string, signal: AbortSignal): Promise<Recording> {
    if (!Object.hasOwn(demos, id)) throw new Error('invalid');
    const entry = demos[id as keyof typeof demos];
    if ((await sha256(track.text)) !== entry.source) throw new Error('invalid');
    const segments = track.text.split(/(?<=[.!?؟])\s+|\n+/u).map((text) => ({
      text,
      language: track.language,
      voice: entry.voice,
    }));
    const cues = cuesSchema.parse(entry.cues);
    if (segments.length !== cues.length) throw new Error('invalid');
    const key = entry.digest;
    const cached = await this.cache.get(key);
    signal.throwIfAborted();
    let data = cached?.data;
    if (!data) {
      const response = await this.send('/demo-audio/' + id + '.mp3?v=' + key, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
        credentials: 'omit',
        redirect: 'error',
      });
      if (!response.ok) throw new Error('offline');
      data = await response.blob();
    }
    if (!(await validAudio(data)) || (await sha256(data)) !== key) throw new Error('invalid');
    signal.throwIfAborted();
    const stored = !!cached || (await this.cache.put(key, { data, cues }));
    return {
      key,
      data,
      cues,
      segments,
      provider: 'piper',
      bundled: true,
      cached: !!cached,
      stored,
    };
  }

  async generate(
    track: Track,
    settings: VoiceSettings,
    signal: AbortSignal,
    lastProvider?: ProviderId,
  ): Promise<Recording> {
    if (track.demoAudio) return this.demo(track, track.demoAudio, signal);
    const first =
      settings.provider === 'edge' && lastProvider === 'piper' ? 'piper' : settings.provider;
    try {
      return await this.resolve(track, settings, first, signal);
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof Error && ['limit', 'length'].includes(error.message)) throw error;
      this.unavailable.update((all) => ({ ...all, [first]: true }));
      // Gemini never falls back to another online service in silence: the device voice stays one tap away.
      if (first !== 'edge') throw error;
      return this.resolve(track, settings, 'piper', signal);
    }
  }
}
export const NARRATOR = new InjectionToken<Narrator>('Narrator', {
  providedIn: 'root',
  factory: () => inject(SpeechSource),
});
