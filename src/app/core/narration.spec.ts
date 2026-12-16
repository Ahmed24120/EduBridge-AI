import { TestBed } from '@angular/core/testing';
import { AI_FETCH } from './ai-api';
import { AudioCache, AudioAsset, validAudio } from './audio-cache';
import {
  DEFAULTS,
  LOCAL_SPEECH,
  SAMPLE,
  SpeechSource,
  prepare,
  sentences,
  VoicePreferences,
} from './narration';
import { Catalog, cuesSchema, speechRequest } from '../shared/speech-contract';

const track = { key: 's1', language: 'en' as const, text: SAMPLE.en };
const edge: Catalog = {
  id: 'edge',
  version: '1.0',
  online: true,
  pitch: true,
  rate: true,
  gain: true,
  format: 'mp3',
  timing: 'sentence-if-matched',
  voices: [
    { id: 'en-Test', language: 'en', version: 'a' },
    { id: 'en-Other', language: 'en', version: 'b' },
    { id: 'ar-Test', language: 'ar', version: 'a' },
    { id: 'fr-Test', language: 'fr', version: 'a' },
  ],
};
const piper: Catalog = {
  ...edge,
  id: 'piper',
  pitch: false,
  online: false,
  format: 'wav',
  timing: 'measured-sentence',
};
const mixed = { ...track, text: [SAMPLE.ar, SAMPLE.en, SAMPLE.fr].join(' ') };
const wav = () => new Blob(['RIFF1234WAVE', new Uint8Array(240)], { type: 'audio/wav' });
const mp3 = () => new Blob(['ID3', new Uint8Array(240)], { type: 'audio/mpeg' });

describe('voice contract', () => {
  it('selects the actual language of consecutive sentences without translating them', () => {
    expect(sentences(mixed, 'auto')).toEqual([
      { language: 'ar', text: SAMPLE.ar },
      { language: 'en', text: SAMPLE.en },
      { language: 'fr', text: SAMPLE.fr },
    ]);
    expect(prepare(mixed, DEFAULTS, edge).request.segments.map((s) => s.voice)).toEqual([
      'ar-Test',
      'en-Test',
      'fr-Test',
    ]);
  });
  it('respects a language override and uses only discovered voices', () => {
    const settings = { ...DEFAULTS, language: 'en' as const, voices: { 'edge-en': 'en-Other' } };
    expect(
      prepare(mixed, settings, edge).request.segments.every((s) => s.voice === 'en-Other'),
    ).toBe(true);
    expect(() => prepare(track, settings, { ...edge, voices: [edge.voices[0]] })).toThrow('voice');
  });
  it('does not expose unsupported pitch to Piper or accept malicious parameters', () => {
    const body = prepare(track, { ...DEFAULTS, pitch: 25 }, piper).request;
    expect(body.pitch).toBe(0);
    expect(speechRequest.safeParse({ ...body, pitch: 25 }).success).toBe(false);
    expect(
      speechRequest.safeParse({
        ...body,
        segments: [{ text: ' ', voice: '../../file', language: 'fr' }],
      }).success,
    ).toBe(false);
    expect(() => sentences({ ...track, text: 'a'.repeat(8001) }, 'en')).toThrow('length');
  });
  it('rejects overlaps, reversed times and regressions in sentence order', () => {
    for (const rows of [
      [[0, 20, 15]],
      [
        [0, 0, 100],
        [1, 80, 200],
      ],
      [
        [2, 0, 10],
        [1, 10, 20],
      ],
    ])
      expect(cuesSchema.safeParse(rows).success).toBe(false);
    expect(
      cuesSchema.parse([
        [0, 0, 500],
        [1, 500, 900],
      ]),
    ).toHaveLength(2);
  });
  it('rejects mislabeled and truncated assets', async () => {
    expect(await validAudio(wav())).toBe(true);
    expect(await validAudio(mp3())).toBe(true);
    expect(await validAudio(new Blob(['x'.repeat(100)], { type: 'audio/mpeg' }))).toBe(false);
    expect(await validAudio(new Blob(['ID3'], { type: 'audio/mpeg' }))).toBe(false);
  });
});

/** These cases check the Edge → Piper path; Gemini is the default for new students. */
const EDGE = { ...DEFAULTS, provider: 'edge' as const };

describe('speech discovery and synthesis with mock providers', () => {
  let source: SpeechSource;
  const send = vi.fn();
  const cache = new Map<string, AudioAsset>();
  const abort = () => new AbortController().signal;
  beforeEach(() => {
    localStorage.clear();
    cache.clear();
    send.mockReset().mockImplementation(async (_url: string, init: RequestInit) => {
      const input = JSON.parse(String(init.body));
      if (input.catalog)
        return Response.json({ edge, piper }[input.catalog as 'edge' | 'piper']);
      return {
        ok: true,
        headers: new Headers({ 'X-Audio-Cues': '[[0,0,500]]' }),
        blob: async () => (input.provider === 'edge' ? mp3() : wav()),
      };
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: AI_FETCH, useValue: send },
        { provide: LOCAL_SPEECH, useValue: false },
        {
          provide: AudioCache,
          useValue: {
            get: async (key: string) => cache.get(key),
            put: async (key: string, asset: AudioAsset) => {
              cache.set(key, asset);
              return true;
            },
          },
        },
      ],
    });
    source = TestBed.inject(SpeechSource);
  });
  it('coalesces concurrent catalog requests and validates capabilities', async () => {
    const [a, b] = await Promise.all([source.discover('edge'), source.discover('edge')]);
    expect(a).toEqual(b);
    expect(a.pitch).toBe(true);
    expect(send).toHaveBeenCalledOnce();
    expect((await source.discover('piper')).pitch).toBe(false);
  });
  it('reuses an identical recording with playback changes and isolates new voices, models, text, rate and pitch', async () => {
    const initial = await source.generate(track, EDGE, abort());
    const replay = await source.generate(
      track,
      { ...EDGE, playback: 2, volume: 0.5, highlight: false },
      abort(),
    );
    expect(replay.key).toBe(initial.key);
    expect(replay.cached).toBe(true);
    expect(send).toHaveBeenCalledTimes(2);
    for (const settings of [
      { voices: { 'edge-en': 'en-Other' } },
      { pitch: 5 },
      { rate: 120 },
      { gain: -20 },
    ]) {
      expect((await source.generate(track, { ...EDGE, ...settings }, abort())).key).not.toBe(
        initial.key,
      );
    }
    expect(
      (await source.generate({ ...track, text: 'The new text.' }, EDGE, abort())).key,
    ).not.toBe(initial.key);
    send.mockResolvedValueOnce(Response.json({ ...edge, version: 'next' }));
    await source.discover('edge', true);
    expect((await source.generate(track, EDGE, abort())).key).not.toBe(initial.key);
  });
  it('reads every language with the Gemini voice by default', async () => {
    expect(DEFAULTS.provider).toBe('gemini');
    const result = await source.generate(mixed, DEFAULTS, abort());
    expect(result.provider).toBe('gemini');
    expect(result.segments.map((s) => [s.language, s.voice])).toEqual([
      ['ar', 'Achernar'],
      ['en', 'Achernar'],
      ['fr', 'Achernar'],
    ]);
    // The voice list is part of the app: one call only, the audio itself (no quota for a list).
    expect(send).toHaveBeenCalledOnce();
    const body = JSON.parse(String(send.mock.calls.at(-1)?.[1].body));
    expect(body).toMatchObject({ provider: 'gemini', pitch: 0 });
    expect(body.expressive).toBeUndefined();
  });
  it('asks for a long pause between paragraphs and none after the last one', async () => {
    const two = { ...track, text: SAMPLE.en + '\n' + SAMPLE.en };
    await source.generate(two, DEFAULTS, abort());
    const body = JSON.parse(String(send.mock.calls.at(-1)?.[1].body));
    const pauses = body.segments.map((s: { pause?: string }) => s.pause ?? '');
    expect(pauses.at(-1)).toBe('');
    expect(pauses.filter((p: string) => p === 'long')).toHaveLength(1);
    expect(sentences(two, 'auto').every((s) => !('pause' in s))).toBe(true);
  });
  it('uses a saved Gemini voice, falls back to Achernar for an old one, and can drop the style', async () => {
    await source.generate(track, { ...DEFAULTS, voices: { 'gemini-en': 'Sulafat' } }, abort());
    expect(JSON.parse(String(send.mock.calls.at(-1)?.[1].body)).segments[0].voice).toBe('Sulafat');
    await source.generate(track, { ...DEFAULTS, voices: { 'gemini-en': 'Kore' }, expressive: false }, abort());
    const body = JSON.parse(String(send.mock.calls.at(-1)?.[1].body));
    expect(body.segments[0].voice).toBe('Achernar');
    expect(body.expressive).toBe(false);
  });
  it('never sends the passage to another online service when Gemini fails', async () => {
    send.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(source.generate(track, DEFAULTS, abort())).rejects.toThrow('offline');
    expect(send).toHaveBeenCalledOnce();
    expect(source.unavailable().gemini).toBe(true);
  });
  it('keeps a Gemini request to one bite of at most 4,000 characters', async () => {
    const long = { ...track, text: (SAMPLE.en + ' ').repeat(50) };
    await expect(source.generate(long, DEFAULTS, abort())).rejects.toThrow('length');
    expect(send).not.toHaveBeenCalled();
  });
  it('offers Piper for the same language when the online provider fails', async () => {
    send
      .mockResolvedValueOnce(Response.json(edge))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    const result = await source.generate(track, EDGE, abort());
    expect(result.provider).toBe('piper');
    expect(result.segments[0].language).toBe('en');
    expect(result.cues).toEqual([[0, 0, 500]]);
  });
  it('never falls back online when a private model is missing', async () => {
    send.mockResolvedValueOnce(Response.json({ ...piper, voices: [piper.voices[2]] }));
    await expect(
      source.generate(track, { ...EDGE, provider: 'piper' }, abort()),
    ).rejects.toThrow('voice');
    expect(send).toHaveBeenCalledOnce();
  });
  it('preserves a rate limit and does not submit a cancelled section', async () => {
    send.mockResolvedValueOnce(new Response(null, { status: 429 }));
    await expect(source.generate(track, EDGE, abort())).rejects.toThrow('limit');
    await expect(source.generate(track, EDGE, AbortSignal.abort())).rejects.toThrow();
    expect(send).toHaveBeenCalledOnce();
  });
  it('keeps audio when metadata is corrupt without manufacturing timing', async () => {
    send
      .mockResolvedValueOnce(Response.json(edge))
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'X-Audio-Cues': '[[9,0,700]]' }),
        blob: async () => mp3(),
      });
    expect((await source.generate(track, EDGE, abort())).cues).toEqual([]);
  });
  it('restores saved preferences and rejects out-of-range controls', () => {
    const settings = TestBed.inject(VoicePreferences);
    settings.set({ provider: 'piper', rate: 120, playback: 1.5, highlight: false });
    settings.set({ rate: 999 });
    expect(new VoicePreferences().values()).toMatchObject({
      provider: 'piper',
      rate: 120,
      playback: 1.5,
      highlight: false,
    });
  });
});
