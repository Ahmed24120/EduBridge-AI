/**
 * Builds the dependencies of an AI function from the Supabase secrets.
 * Secrets (set with `npx supabase secrets set`, never in the repo):
 *   GEMINI_API_KEY      key of the LLM provider (Google AI Studio, free tier available)
 *   GEMINI_MODELS       optional, models to try in order, comma separated
 *   ANTHROPIC_API_KEY   alternative provider, used only when GEMINI_API_KEY is not set
 *   IP_HASH_SALT        any long random string (anonymous rate limit)
 *   ALLOWED_ORIGINS     e.g. https://your-site.netlify.app (comma separated, "*" = any)
 *   LLM_PER_HOUR        optional, default 40 AI calls per visitor per hour (all functions)
 *   LLM_DAILY_CAP       optional, default 200 AI calls per day for the whole app
 * SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
 */
import { ClaudeLlm, MISSING_KEY_LLM } from './claude.ts';
import { GeminiLlm } from './gemini.ts';
import { intSetting } from './http.ts';
import type { LlmClient } from './llm.ts';
import { SupabaseUsageStore } from './usage.ts';

const env = (name: string): string => Deno.env.get(name) ?? '';

/** Time limits of one AI call; a long file needs more than a short word. */
export interface LlmTiming {
  callTimeoutMs?: number;
  totalBudgetMs?: number;
}

function chooseLlm(timing: LlmTiming): LlmClient {
  const geminiKey = env('GEMINI_API_KEY');
  if (geminiKey) {
    const models = env('GEMINI_MODELS').split(',').map((m) => m.trim()).filter(Boolean);
    return new GeminiLlm({ apiKey: geminiKey, models, ...timing });
  }
  const claudeKey = env('ANTHROPIC_API_KEY');
  // Without a key the function still answers (with a clear error) instead of crashing.
  return claudeKey ? ClaudeLlm.fromApiKey(claudeKey) : MISSING_KEY_LLM;
}

export function depsFromEnv(functionName: string, timing: LlmTiming = {}) {
  return {
    llm: chooseLlm(timing),
    store: new SupabaseUsageStore(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY')),
    limits: {
      perClientPerHour: intSetting(Deno.env.get('LLM_PER_HOUR'), 40),
      dailyCap: intSetting(Deno.env.get('LLM_DAILY_CAP'), 200),
    },
    salt: env('IP_HASH_SALT'),
    allowedOrigins: (Deno.env.get('ALLOWED_ORIGINS') ?? '*').split(',').map((o) => o.trim()).filter(Boolean),
    log: (message: string) => console.warn(`[${functionName}] ${message}`),
  };
}
