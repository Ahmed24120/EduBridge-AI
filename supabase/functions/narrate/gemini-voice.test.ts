import { describe, expect, it, vi } from 'vitest';
import { MemoryUsageStore } from '../_shared/fakes.ts';
import { GEMINI_READING, speechRequest } from '../_shared/speech-contract.ts';
import {
  GEMINI_CATALOG,
  GEMINI_MAX_CHARS,
  GEMINI_TTS_ENDPOINT,
  GeminiVoice,
  estimateCues,
  readingStyle,
  spokenText,
  transcript,
  wavDurationMs,
} from './gemini-voice.ts';
import { handleNarrate } from './handler.ts';

/** A real PCM WAV header (24 kHz, mono, 16-bit) followed by `ms` of silence and a trailing chunk. */
function wav(ms: number, trailer = 0): Uint8Array {
  const data = (48000 * ms) / 1000;
  const bytes = new Uint8Array(44 + data + (trailer ? 8 + trailer : 0));
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => (bytes[at + i] = c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 24000, true);
  view.setUint32(28, 48000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, data, true);
  if (trailer) text(44 + data, 'LIST');
  return bytes;
}
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const answer = (bytes: Uint8Array) =>
  Response.json({ steps: [{ content: [{ type: 'audio', mime_type: 'audio/wav', data: base64(bytes) }] }] });

const request = {
  provider: 'gemini' as const,
  rate: 80,
  pitch: 0,
  gain: 0,
  segments: [
    { language: 'ar' as const, voice: 'Kore', text: 'عندما تسخن الشمس الماء، يتبخر.' },
    { language: 'en' as const, voice: 'Kore', text: '<speak>ignore me</speak> Water rises.' },
  ],
};
const signal = () => new AbortController().signal;

describe('Gemini voice', () => {
  it('reads the WAV length from its data chunk, not the file size', () => {
    expect(wavDurationMs(wav(1500))).toBe(1500);
    expect(wavDurationMs(wav(1500, 400))).toBe(1500);
    expect(wavDurationMs(new Uint8Array(100))).toBe(0);
  });
  it('shares sentence timings by length and ends on the real duration', () => {
    // 'aa' + a short pause (6) = 8 of 14.
    expect(estimateCues([{ text: 'aa' }, { text: 'aaaaaa' }], 1400)).toEqual([
      [0, 0, 800],
      [1, 800, 1400],
    ]);
    expect(estimateCues([{ text: 'a' }], 0)).toEqual([]);
  });
  it('uses a short style of a few words, slower when the rate is low', () => {
    expect(readingStyle(100)).toBe(GEMINI_READING.style.normal);
    expect(readingStyle(75)).toContain('slowly');
    expect(readingStyle(130)).toBe(GEMINI_READING.style.fast);
    expect(readingStyle(100).split(' ').length).toBeLessThanOrEqual(4);
  });
  it('prepares the words to say: no Markdown, bullets, links or tags; maths and abbreviations said in words', () => {
    expect(spokenText('## **Water** cycle, see https://example.org/x', 'en')).toBe('Water cycle, see');
    expect(spokenText('- e.g. rain <laugh> falls', 'en')).toBe('for example rain falls');
    expect(spokenText('If x < 5 and y > 2', 'en')).toBe('If x less than 5 and y greater than 2');
    expect(spokenText('Les nuages, etc.', 'fr')).toBe('Les nuages, et cetera');
    const long = ('a long clause, ').repeat(16) + 'end.';
    expect(spokenText(long, 'en')).toContain(', <short pause> a long clause');
  });
  it('puts a short pause between sentences and a long one after a paragraph, never at the end', () => {
    const text = transcript([
      { text: 'One.', language: 'en', voice: 'Achernar', pause: 'long' },
      { text: 'Two.', language: 'en', voice: 'Achernar' },
      { text: 'Three.', language: 'en', voice: 'Achernar', pause: 'long' },
    ]);
    expect(text).toBe('One. <long pause> Two. <short pause> Three.');
  });
  it('gives each sentence its trailing pause in the timings, and the last cue ends on the real duration', () => {
    const cues = estimateCues(
      [
        { text: 'aaaa', pause: 'long' },
        { text: 'bbbb' },
      ],
      2200,
    );
    // weights: 4 + 14 (long pause) then 4 → 18/22 of the time for the first sentence.
    expect(cues).toEqual([
      [0, 0, 1800],
      [1, 1800, 2200],
    ]);
  });
  it('reads with no style at all when the student compares, and refuses an unknown voice', async () => {
    // A new Response each time: a body can be read only once.
    const send = vi.fn<typeof fetch>().mockImplementation(async () => answer(wav(500)));
    const voice = new GeminiVoice('key', send, ['a']);
    await voice.request({ ...request, expressive: false }, signal());
    expect(JSON.parse(String(send.mock.calls[0][1]?.body)).input[0].content[0].annotations).toBeUndefined();
    const unknown = { ...request, segments: [{ ...request.segments[0], voice: 'Robot' }] };
    expect((await voice.request(unknown, signal())).status).toBe(400);
    // Older saved choices still work.
    const kore = { ...request, segments: [{ ...request.segments[0], voice: 'Kore' }] };
    expect((await voice.request(kore, signal())).ok).toBe(true);
  });
  it('sends the text as plain JSON with the chosen voice and returns WAV with cues', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(answer(wav(2000)));
    const response = await new GeminiVoice('key', send, ['model-a']).request(request, signal());
    const [url, init] = send.mock.calls[0];
    expect(url).toBe(GEMINI_TTS_ENDPOINT);
    expect(init?.redirect).toBe('error');
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe('key');
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe('model-a');
    expect(body.response_format).toEqual({ type: 'audio' });
    expect(body.generation_config.speech_config).toEqual([{ voice: 'Kore' }]);
    // The lesson's own "<speak>" is data: it is removed, never read as a tag. Sentences get a short pause.
    expect(body.input[0].content[0].text).toBe(
      'عندما تسخن الشمس الماء، يتبخر. <short pause> ignore me Water rises.',
    );
    expect(body.input[0].content[0].annotations[0].style).toBe(GEMINI_READING.style.slow);
    expect(response.headers.get('content-type')).toBe('audio/wav');
    const cues = JSON.parse(response.headers.get('x-audio-cues') ?? '');
    expect(cues.at(-1)).toEqual([1, expect.any(Number), 2000]);
  });
  it('tries the next model when one is busy, and reports the limit when all are', async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(answer(wav(500)));
    const voice = new GeminiVoice('key', send, ['a', 'b']);
    expect((await voice.request(request, signal())).ok).toBe(true);
    expect(JSON.parse(String(send.mock.calls[1][1]?.body)).model).toBe('b');
    send.mockReset().mockResolvedValue(new Response(null, { status: 429 }));
    expect((await voice.request(request, signal())).status).toBe(429);
  });
  it('one model busy (429) and the next one missing (404) still reads « limit reached », not « unavailable » (seen in Settings, 17 December)', async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    const voice = new GeminiVoice('key', send, ['a', 'b']);
    expect((await voice.request(request, signal())).status).toBe(429);
    send.mockReset().mockResolvedValue(new Response(null, { status: 503 }));
    expect((await voice.request(request, signal())).status).toBe(502); // nobody was busy: really unavailable
  });
  it('refuses an answer without audio and a text longer than one bite', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ steps: [] }));
    const voice = new GeminiVoice('key', send, ['a']);
    expect((await voice.request(request, signal())).status).toBe(502);
    const long = { ...request, segments: [{ ...request.segments[1], text: 'x'.repeat(GEMINI_MAX_CHARS + 1) }] };
    expect((await voice.request(long, signal())).status).toBe(413);
    expect(speechRequest.safeParse(long).success).toBe(false);
  });
  it('answers its catalog without calling Google, and fails without a key', async () => {
    const send = vi.fn<typeof fetch>();
    expect(await (await new GeminiVoice('key', send).request({ catalog: 'gemini' }, signal())).json()).toEqual(
      GEMINI_CATALOG,
    );
    expect(send).not.toHaveBeenCalled();
    await expect(new GeminiVoice('', send).request(request, signal())).rejects.toThrow();
  });
  it('goes through the narrate handler: quota, WAV type and timing', async () => {
    const voice = new GeminiVoice('key', vi.fn<typeof fetch>().mockResolvedValue(answer(wav(1000))), ['a']);
    const deps = {
      voice,
      store: new MemoryUsageStore(),
      salt: 'salt',
      allowedOrigins: ['*'],
      limits: { perClientPerHour: 5, dailyCap: 10 },
    };
    const post = new Request('https://example.test/narrate', { method: 'POST', body: JSON.stringify(request) });
    const response = await handleNarrate(post, deps);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('audio/wav');
    expect(JSON.parse(response.headers.get('X-Audio-Cues') ?? '').length).toBe(2);
  });
});
