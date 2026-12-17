import * as z from 'zod';
import { clientHash, corsHeaders, errorResponse, json } from '../_shared/http.ts';
import { type GuardDeps } from '../_shared/guarded.ts';
import {
  catalogSchema,
  cuesSchema,
  providerId,
  speechRequest,
  type SpeechRequest,
} from '../_shared/speech-contract.ts';

export const FUNCTION_NAME = 'narrate';
const inputSchema = z.union([z.strictObject({ catalog: providerId }), speechRequest]);
type Input = z.infer<typeof inputSchema>;

export interface VoiceProvider {
  request(input: Input, signal: AbortSignal): Promise<Response>;
}

/** No caller-supplied URL, cookies or credentials cross the boundary. */
export class SpeechGateway implements VoiceProvider {
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly send: typeof fetch = fetch,
  ) {}
  request(input: Input, signal: AbortSignal) {
    const base = new URL(this.url);
    if (base.protocol !== 'https:' || base.username || base.password || this.token.length < 32)
      throw new Error('Speech gateway unavailable');
    const catalog = 'catalog' in input;
    const path = catalog ? '/voices?provider=' + input.catalog : '/synthesize';
    return this.send(new URL(path, base), {
      method: catalog ? 'GET' : 'POST',
      signal: AbortSignal.any([signal, AbortSignal.timeout(catalog ? 10000 : 57000)]),
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + this.token, 'Content-Type': 'application/json' },
      body: catalog ? undefined : JSON.stringify(input),
    });
  }
}

interface Dependencies extends GuardDeps {
  voice: VoiceProvider;
  allowedOrigins: readonly string[];
}

async function recording(response: Response, input: SpeechRequest, cors: Record<string, string>) {
  const type = input.provider === 'edge' ? 'audio/mpeg' : 'audio/wav';
  if (response.headers.get('content-type')?.split(';')[0] !== type) throw new Error();
  const timing = cuesSchema.safeParse(JSON.parse(response.headers.get('x-audio-cues') || '[]'));
  const blob = await response.blob();
  if (blob.size < 45 || blob.size > 24 * 1024 * 1024) throw new Error();
  return new Response(blob, {
    headers: {
      ...cors,
      'Content-Type': type,
      'X-Audio-Cues': JSON.stringify(timing.success ? timing.data : []),
      'Access-Control-Expose-Headers': 'X-Audio-Cues',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function boundedBody(request: Request): Promise<unknown> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const buffer = new Uint8Array(48000);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > buffer.length) {
        await reader.cancel();
        return null;
      }
      buffer.set(value, size);
      size += value.length;
    }
    return JSON.parse(new TextDecoder().decode(buffer.subarray(0, size)));
  } catch {
    return null;
  }
}

export async function handleNarrate(request: Request, deps: Dependencies): Promise<Response> {
  const cors = corsHeaders(request, deps.allowedOrigins);
  const error = (status: number, code: string, message: string) =>
    errorResponse(status, { code, message }, cors);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return error(405, 'method_not_allowed', 'Use POST.');
  if (Number(request.headers.get('content-length')) > 48000)
    return error(413, 'too_large', 'Choose a shorter section.');
  const input = inputSchema.safeParse(await boundedBody(request));
  if (!input.success)
    return error(400, 'bad_request', 'Choose a supported voice and a shorter section.');
  const limited = () => error(429, 'rate_limited', 'Audio limit reached. Try the device voice.');
  try {
    if (
      (await deps.store.consume(
        await clientHash(request, deps.salt),
        FUNCTION_NAME,
        deps.limits,
      )) !== 'ok'
    )
      return limited();
    const response = await deps.voice.request(input.data, request.signal);
    if (response.status === 429) return limited();
    if (!response.ok) throw new Error();
    if ('catalog' in input.data) {
      const data = catalogSchema.parse(await response.json());
      if (data.id !== input.data.catalog) throw new Error();
      return json(data, 200, { ...cors, 'Cache-Control': 'no-store' });
    }
    return await recording(response, input.data, cors);
  } catch {
    return error(503, 'unavailable', 'Neural audio is unavailable. Retry or use the device voice.');
  }
}
