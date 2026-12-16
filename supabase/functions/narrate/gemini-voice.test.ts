import { describe, expect, it, vi } from 'vitest';
import { MemoryUsageStore } from '../_shared/fakes.ts';
import { speechRequest } from '../_shared/speech-contract.ts';
import {
  GEMINI_CATALOG,
  GEMINI_MAX_CHARS,
  GEMINI_TTS_ENDPOINT,
  GeminiVoice,
  estimateCues,
  readingStyle,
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
    expect(estimateCues([{ text: 'aa' }, { text: 'aaaaaa' }], 800)).toEqual([
      [0, 0, 200],
      [1, 200, 800],
    ]);
    expect(estimateCues([{ text: 'a' }], 0)).toEqual([]);
  });
  it('asks for a slower reading in words when the rate is low', () => {
    expect(readingStyle(75)).toContain('slowly');
    expect(readingStyle(130)).toContain('lively');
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
    expect(body.input[0].content[0].text).toBe(request.segments.map((s) => s.text).join('\n'));
    expect(body.input[0].content[0].annotations[0].style).toContain('slowly');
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
