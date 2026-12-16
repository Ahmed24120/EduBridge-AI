import { serveAllowed } from '../_shared/http.ts';
/** Edge Function entry point. Secrets: see ../_shared/setup.ts. */
import { depsFromEnv } from '../_shared/setup.ts';
import { FUNCTION_NAME, handleAsk } from './handler.ts';

const deps = depsFromEnv(FUNCTION_NAME);

Deno.serve((request) => serveAllowed(request, deps.allowedOrigins, () => handleAsk(request, deps)));
