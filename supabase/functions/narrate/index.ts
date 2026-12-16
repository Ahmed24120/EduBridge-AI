/** Edge Function entry point. Secrets: see ../_shared/setup.ts. */
import { depsFromEnv } from '../_shared/setup.ts';
import { AzureVoice, FUNCTION_NAME, handleNarrate } from './handler.ts';

const deps = {
  ...depsFromEnv(FUNCTION_NAME),
  voice: new AzureVoice(
    Deno.env.get('AZURE_SPEECH_REGION') ?? '',
    Deno.env.get('AZURE_SPEECH_KEY') ?? '',
  ),
};

Deno.serve((request) => handleNarrate(request, deps));
