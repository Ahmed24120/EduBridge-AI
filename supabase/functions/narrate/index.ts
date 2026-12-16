import { serveAllowed } from '../_shared/http.ts';
import { depsFromEnv } from '../_shared/setup.ts';
import { GeminiVoice } from './gemini-voice.ts';
import { SpeechGateway, FUNCTION_NAME, handleNarrate, type VoiceProvider } from './handler.ts';

const gateway = new SpeechGateway(Deno.env.get('TTS_SERVICE_URL') ?? '', Deno.env.get('TTS_SERVICE_TOKEN') ?? '');
const gemini = new GeminiVoice(Deno.env.get('GEMINI_API_KEY') ?? '');

/** Gemini voices need only the Gemini key; Edge and Piper go to the speech server (tts/), when there is one. */
const voice: VoiceProvider = {
  request: (input, signal) =>
    ('catalog' in input ? input.catalog : input.provider) === 'gemini' ? gemini.request(input, signal) : gateway.request(input, signal),
};

const deps = { ...depsFromEnv(FUNCTION_NAME), voice };

Deno.serve((request) => serveAllowed(request, deps.allowedOrigins, () => handleNarrate(request, deps)));
