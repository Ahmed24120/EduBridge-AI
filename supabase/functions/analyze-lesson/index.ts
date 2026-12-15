/**
 * Edge Function entry point: reads the secrets, then hands every request to handleAnalyze.
 * Secrets (set with `supabase secrets set`, never in the repo):
 *   GEMINI_API_KEY         key of the LLM provider (Google AI Studio, free tier available)
 *   GEMINI_MODELS          optional, models to try in order, comma separated
 *   ANTHROPIC_API_KEY      alternative provider, used only when GEMINI_API_KEY is not set
 *   IP_HASH_SALT           any long random string (anonymous rate limit)
 *   ALLOWED_ORIGINS        e.g. https://your-site.netlify.app (comma separated, "*" = any)
 *   ANALYZE_PER_HOUR       optional, default 10 calls per caller per hour
 *   LLM_DAILY_CAP          optional, default 200 AI calls per day for the whole app
 * SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
 */
import { ClaudeLlm, MISSING_KEY_LLM } from '../_shared/claude.ts';
import { GeminiLlm } from '../_shared/gemini.ts';
import type { LlmClient } from '../_shared/llm.ts';
import { intSetting } from '../_shared/http.ts';
import { SupabaseUsageStore } from '../_shared/usage.ts';
import { handleAnalyze } from './handler.ts';

const env = (name: string): string => Deno.env.get(name) ?? '';

function chooseLlm(): LlmClient {
  const geminiKey = env('GEMINI_API_KEY');
  if (geminiKey) {
    const models = env('GEMINI_MODELS').split(',').map((m) => m.trim()).filter(Boolean);
    return new GeminiLlm({ apiKey: geminiKey, models });
  }
  const claudeKey = env('ANTHROPIC_API_KEY');
  // Without a key the function still answers (with a clear error) instead of crashing.
  return claudeKey ? ClaudeLlm.fromApiKey(claudeKey) : MISSING_KEY_LLM;
}

const deps = {
  llm: chooseLlm(),
  store: new SupabaseUsageStore(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY')),
  limits: {
    perClientPerHour: intSetting(Deno.env.get('ANALYZE_PER_HOUR'), 10),
    dailyCap: intSetting(Deno.env.get('LLM_DAILY_CAP'), 200),
  },
  salt: env('IP_HASH_SALT'),
  allowedOrigins: (Deno.env.get('ALLOWED_ORIGINS') ?? '*').split(',').map((o) => o.trim()).filter(Boolean),
  log: (message: string) => console.warn(`[analyze-lesson] ${message}`),
};

Deno.serve((request) => handleAnalyze(request, deps));
