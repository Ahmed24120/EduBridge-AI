import { serveAllowed } from '../_shared/http.ts';
/** Edge Function entry point. Secrets: see ../_shared/setup.ts. */
import { depsFromEnv } from '../_shared/setup.ts';
import { FUNCTION_NAME, handleExtractText } from './handler.ts';

// Reading a long PDF takes longer than a word: one call may use most of the 150 s the worker has.
const deps = depsFromEnv(FUNCTION_NAME, { callTimeoutMs: 110_000, totalBudgetMs: 115_000 });

Deno.serve((request) => serveAllowed(request, deps.allowedOrigins, () => handleExtractText(request, deps)));
