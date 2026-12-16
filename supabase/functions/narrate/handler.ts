import * as z from 'zod';
import { clientHash, corsHeaders, errorResponse } from '../_shared/http.ts';
import { readJsonBody, type GuardDeps } from '../_shared/guarded.ts';
import { detectLanguage } from '../_shared/language.ts';
import { lessonLanguageSchema, type LessonLanguage } from '../_shared/models.ts';

export const FUNCTION_NAME = 'narrate';
export const voices = {
  ar: 'ar-SA-HamedNeural',
  fr: 'fr-FR-DeniseNeural',
  en: 'en-US-JennyNeural',
};
const payload = z.object({
  text: z.string().trim().min(1).max(8000),
  language: lessonLanguageSchema,
  auto: z.boolean(),
});
type Narration = z.infer<typeof payload>;

export interface VoiceProvider {
  synthesize(input: Narration): Promise<Blob>;
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function ssml(input: Narration): string {
  const groups: { language: LessonLanguage; text: string }[] = [];
  for (const sentence of input.text.split(/(?<=[.!?؟])\s+|\n+/u)) {
    if (!sentence.trim()) continue;
    const language = input.auto ? (detectLanguage(sentence) ?? input.language) : input.language;
    const last = groups.at(-1);
    if (last && last.language === language) last.text += ' ' + sentence;
    else groups.push({ language, text: sentence });
  }
  const body = groups
    .map(
      (group) =>
        '<voice name="' + voices[group.language] + '">' + escapeXml(group.text) + '</voice>',
    )
    .join('');
  return (
    '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="' +
    voices[input.language].slice(0, 5) +
    '">' +
    body +
    '</speak>'
  );
}

export class AzureVoice implements VoiceProvider {
  constructor(
    private readonly region: string,
    private readonly key: string,
    private readonly send: typeof fetch = fetch,
  ) {}

  async synthesize(input: Narration): Promise<Blob> {
    if (!this.key || !/^[a-z0-9]+$/.test(this.region)) throw new Error('Speech unavailable');
    const response = await this.send(
      'https://' + this.region + '.tts.speech.microsoft.com/cognitiveservices/v1',
      {
        method: 'POST',
        signal: AbortSignal.timeout(45000),
        headers: {
          'Ocp-Apim-Subscription-Key': this.key,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
          'User-Agent': 'EduBridge',
        },
        body: ssml(input),
      },
    );
    if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/'))
      throw new Error('Speech unavailable');
    return response.blob();
  }
}

interface Dependencies extends GuardDeps {
  voice: VoiceProvider;
  allowedOrigins: readonly string[];
}

export async function handleNarrate(request: Request, deps: Dependencies): Promise<Response> {
  const cors = corsHeaders(request, deps.allowedOrigins);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST')
    return errorResponse(405, { code: 'method_not_allowed', message: 'Use POST.' }, cors);
  const input = payload.safeParse(await readJsonBody(request));
  if (!input.success)
    return errorResponse(
      400,
      { code: 'bad_request', message: 'Choose a section up to 8,000 characters.' },
      cors,
    );
  try {
    const result = await deps.store.consume(
      await clientHash(request, deps.salt),
      FUNCTION_NAME,
      deps.limits,
    );
    if (result !== 'ok')
      return errorResponse(
        429,
        { code: 'rate_limited', message: 'Audio limit reached. Try the device voice.' },
        cors,
      );
    const audio = await deps.voice.synthesize(input.data);
    if (!audio.size) throw new Error('Empty recording');
    return new Response(audio, {
      headers: { ...cors, 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' },
    });
  } catch {
    return errorResponse(
      503,
      { code: 'unavailable', message: 'Neural audio is unavailable. Try the device voice.' },
      cors,
    );
  }
}
