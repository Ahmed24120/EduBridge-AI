import { GEMINI_MAX_CHARS, type Catalog, type SpeechRequest } from '../_shared/speech-contract.ts';

/**
 * Natural voices from Gemini text-to-speech, through the same Gemini key as the other functions:
 * no speech server to host. Docs (checked 2026-12-16): POST /v1beta/interactions with
 * response_format { type: "audio" } and generation_config.speech_config [{ voice }]; the answer is a
 * complete WAV (24 kHz, mono, 16-bit) in base64. English, French and Standard Arabic are supported,
 * and the language of the text is detected by the model.
 */
export const GEMINI_TTS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
export const GEMINI_TTS_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview'] as const;
export { GEMINI_MAX_CHARS };

/** A few calm prebuilt voices (they read the three languages). */
const VOICES: { id: string; gender: 'Male' | 'Female' }[] = [
  { id: 'Kore', gender: 'Female' },
  { id: 'Charon', gender: 'Male' },
  { id: 'Aoede', gender: 'Female' },
  { id: 'Puck', gender: 'Male' },
  { id: 'Sulafat', gender: 'Female' },
];

export const GEMINI_CATALOG: Catalog = {
  id: 'gemini',
  version: GEMINI_TTS_MODELS[0],
  online: true,
  pitch: false,
  rate: true,
  gain: false,
  format: 'wav',
  timing: 'sentence-if-matched',
  voices: (['en', 'fr', 'ar'] as const).flatMap((language) =>
    VOICES.map((v) => ({ id: v.id, language, version: GEMINI_TTS_MODELS[0], gender: v.gender })),
  ),
};

/** The speed is asked in words (the model has no rate number). */
export function readingStyle(rate: number): string {
  if (rate <= 85) return 'Read slowly and clearly, like a patient teacher, with short pauses between sentences.';
  if (rate >= 120) return 'Read clearly at a lively pace, like a friendly teacher.';
  return 'Read clearly and warmly, like a friendly teacher, at a calm pace.';
}

function decodeBase64(data: string): Uint8Array<ArrayBuffer> {
  const bin = atob(data);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const ascii = (bytes: Uint8Array) => String.fromCharCode(...bytes);

/** Duration of a PCM WAV in milliseconds: size of its "data" chunk divided by the byte rate of "fmt ". */
export function wavDurationMs(wav: Uint8Array): number {
  if (wav.byteLength < 44 || ascii(wav.subarray(0, 4)) + ascii(wav.subarray(8, 12)) !== 'RIFFWAVE') return 0;
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  let byteRate = 0;
  for (let at = 12; at + 8 <= wav.byteLength; ) {
    const id = ascii(wav.subarray(at, at + 4));
    const size = view.getUint32(at + 4, true);
    if (id === 'fmt ' && at + 20 <= wav.byteLength) byteRate = view.getUint32(at + 16, true);
    if (id === 'data') {
      const bytes = Math.min(size, wav.byteLength - at - 8);
      return byteRate > 0 ? Math.round((bytes * 1000) / byteRate) : 0;
    }
    at += 8 + size + (size % 2);
  }
  return 0;
}

/** Sentence timings shared out by length (the model gives no word timing): good enough to follow along. */
export function estimateCues(segments: readonly { text: string }[], durationMs: number): [number, number, number][] {
  const total = segments.reduce((n, s) => n + s.text.length, 0);
  if (!total || durationMs <= 0) return [];
  const cues: [number, number, number][] = [];
  let start = 0;
  segments.forEach((s, i) => {
    const end = i === segments.length - 1 ? durationMs : Math.round(start + (s.text.length / total) * durationMs);
    if (end > start) cues.push([i, start, end]);
    start = end;
  });
  return cues;
}

/** Finds the base64 audio in an Interactions answer (steps[].content[].data). */
export function readAudio(answer: unknown): string | null {
  const steps = (answer as { steps?: { content?: { data?: unknown }[] }[] } | null)?.steps ?? [];
  for (const step of steps) for (const part of step.content ?? []) if (typeof part.data === 'string') return part.data;
  return null;
}

export class GeminiVoice {
  constructor(
    private readonly apiKey: string,
    private readonly send: typeof fetch = fetch,
    private readonly models: readonly string[] = GEMINI_TTS_MODELS,
  ) {}

  async request(input: SpeechRequest | { catalog: string }, signal: AbortSignal): Promise<Response> {
    if (!this.apiKey) throw new Error('Gemini voice unavailable');
    if ('catalog' in input) return Response.json(GEMINI_CATALOG);
    const text = input.segments.map((s) => s.text).join('\n');
    if (text.length > GEMINI_MAX_CHARS) return new Response(null, { status: 413 });
    const voice = input.segments[0].voice;
    let last = 0;
    for (const model of this.models) {
      const response = await this.send(GEMINI_TTS_ENDPOINT, {
        method: 'POST',
        signal: AbortSignal.any([signal, AbortSignal.timeout(50_000)]),
        redirect: 'error',
        headers: { 'x-goog-api-key': this.apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          input: [
            {
              type: 'user_input',
              content: [
                { type: 'text', text, annotations: [{ type: 'speech_metadata', style: readingStyle(input.rate) }] },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: { speech_config: [{ voice }] },
        }),
      });
      last = response.status;
      // Busy or not available on this key: try the next model.
      if (response.status === 429 || response.status === 404 || response.status >= 500) continue;
      if (!response.ok) break;
      const data = readAudio(await response.json());
      if (!data) break;
      const wav = decodeBase64(data);
      const duration = wavDurationMs(wav);
      if (!duration) break;
      return new Response(wav, {
        headers: { 'content-type': 'audio/wav', 'x-audio-cues': JSON.stringify(estimateCues(input.segments, duration)) },
      });
    }
    return new Response(null, { status: last === 429 ? 429 : 502 });
  }
}
