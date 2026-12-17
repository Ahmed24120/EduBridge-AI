import {
  GEMINI_ALL_VOICES,
  GEMINI_CATALOG,
  GEMINI_MAX_CHARS,
  GEMINI_READING,
  type SpeechRequest,
} from '../_shared/speech-contract.ts';

/**
 * Natural voices from Gemini text-to-speech, through the same Gemini key as the other functions:
 * no speech server to host. Docs (checked 2026-12-16): POST /v1beta/interactions with
 * response_format { type: "audio" } and generation_config.speech_config [{ voice }]; the answer is a
 * complete WAV (24 kHz, mono, 16-bit) in base64. The text field is a verbatim transcript; the style goes in
 * an annotation { type: "speech_metadata", style } and pauses are inline tags such as <short pause>.
 */
export const GEMINI_TTS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
export const GEMINI_TTS_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview'] as const;
export { GEMINI_CATALOG, GEMINI_MAX_CHARS };

/** Pause tags between sentences and after a paragraph (tags stay in English, as the docs advise). */
export const PAUSE_TAG = { short: '<short pause>', long: '<long pause>' } as const;

/** A short style, never a long instruction (the docs: keep it short; it is never read aloud). */
export function readingStyle(rate: number): string {
  const style = GEMINI_READING.style;
  if (rate <= 85) return style.slow;
  if (rate >= 120) return style.fast;
  return style.normal;
}

/** "<" and ">" left in a lesson (maths) are said in words, so they can never form a tag. */
const COMPARE: Record<string, [string, string]> = {
  en: ['less than', 'greater than'],
  fr: ['inférieur à', 'supérieur à'],
  ar: ['أصغر من', 'أكبر من'],
};

const ABBREVIATIONS: Record<string, [RegExp, string][]> = {
  en: [
    [/\be\.g\./giu, 'for example'],
    [/\bi\.e\./giu, 'that is'],
    [/\betc\./giu, 'and so on'],
    [/\bvs\./giu, 'versus'],
  ],
  fr: [
    [/\bex\./giu, 'par exemple'],
    [/\bp\. ?ex\./giu, 'par exemple'],
    [/\betc\./giu, 'et cetera'],
  ],
  ar: [],
};

/**
 * The words to say for one sentence: no Markdown, no bullets, no URL, no tag of our own inside the course text
 * (the text is data: a "<laugh>" written in a lesson must not become a sound), readable abbreviations, and a
 * small pause at the commas of a very long sentence.
 */
export function spokenText(text: string, language: string): string {
  const [less, more] = COMPARE[language] ?? COMPARE['en'];
  let out = text
    .replace(/<\/?[a-zA-Z][^<>]{0,60}>/gu, ' ')
    .replace(/https?:\/\/\S+|www\.\S+/giu, ' ')
    .replace(/^\s{0,3}(?:#{1,6}|[-*•·]|\d+[.)])\s+/gmu, '')
    .replace(/[*_`~]+/gu, '')
    .replace(/\s*<\s*/gu, ' ' + less + ' ')
    .replace(/\s*>\s*/gu, ' ' + more + ' ');
  for (const [pattern, words] of ABBREVIATIONS[language] ?? []) out = out.replace(pattern, words);
  out = out.replace(/\s+/gu, ' ').trim();
  if (out.length > 220) out = out.replace(/([,،;؛])\s+/gu, '$1 ' + PAUSE_TAG.short + ' ');
  return out;
}

/** The transcript sent to Gemini: sentences joined with pause tags. Tags are never shown or counted in cues. */
export function transcript(segments: SpeechRequest['segments']): string {
  return segments
    .map((s, i) => {
      const words = spokenText(s.text, s.language);
      if (i === segments.length - 1) return words;
      return words + ' ' + PAUSE_TAG[s.pause ?? 'short'];
    })
    .join(' ');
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

/** A pause weighs like this many characters when timings are shared out (end of the sentence before it). */
const PAUSE_WEIGHT = { short: 6, long: 14 } as const;

/** Sentence timings shared out by length (the model gives no word timing): good enough to follow along. */
export function estimateCues(
  segments: readonly { text: string; pause?: 'short' | 'long' }[],
  durationMs: number,
): [number, number, number][] {
  const weight = (s: { text: string; pause?: 'short' | 'long' }, last: boolean) =>
    s.text.length + (last ? 0 : PAUSE_WEIGHT[s.pause ?? 'short']);
  const total = segments.reduce((n, s, i) => n + weight(s, i === segments.length - 1), 0);
  if (!total || durationMs <= 0) return [];
  const cues: [number, number, number][] = [];
  let start = 0;
  segments.forEach((s, i) => {
    const last = i === segments.length - 1;
    const end = last ? durationMs : Math.round(start + (weight(s, last) / total) * durationMs);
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
    if (input.segments.reduce((n, s) => n + s.text.length, 0) > GEMINI_MAX_CHARS)
      return new Response(null, { status: 413 });
    const voice = input.segments[0].voice;
    if (!GEMINI_ALL_VOICES.includes(voice)) return new Response(null, { status: 400 });
    const text = transcript(input.segments);
    const content =
      input.expressive === false
        ? { type: 'text', text }
        : { type: 'text', text, annotations: [{ type: 'speech_metadata', style: readingStyle(input.rate) }] };
    let busy = false;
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
              content: [content],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: { speech_config: [{ voice }] },
        }),
      });
      // Busy or not available on this key: try the next model. A busy model (429) is remembered: if no model
      // can answer, the student must read « limit reached » (try later), not a vague « unavailable ».
      if (response.status === 429) busy = true;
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
    return new Response(null, { status: busy ? 429 : 502 });
  }
}
