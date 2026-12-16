import { depsFromEnv } from '../_shared/setup.ts';
import { SpeechGateway, FUNCTION_NAME, handleNarrate } from './handler.ts';

const deps = {
  ...depsFromEnv(FUNCTION_NAME),
  voice: new SpeechGateway(
    Deno.env.get('TTS_SERVICE_URL') ?? '',
    Deno.env.get('TTS_SERVICE_TOKEN') ?? '',
  ),
};

Deno.serve((request) => handleNarrate(request, deps));
