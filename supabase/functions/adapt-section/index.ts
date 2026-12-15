/** Edge Function entry point. Secrets: see ../_shared/setup.ts. */
import { depsFromEnv } from '../_shared/setup.ts';
import { FUNCTION_NAME, handleAdapt } from './handler.ts';

const deps = depsFromEnv(FUNCTION_NAME);

Deno.serve((request) => handleAdapt(request, deps));
