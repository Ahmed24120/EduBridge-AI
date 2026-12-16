import type * as z from 'zod';
import { clientHash, errorResponse, json } from './http.ts';
import type { LlmAttachment, LlmClient, LlmOutcome } from './llm.ts';
import type { ParseResult } from './models.ts';
import type { UsageLimits, UsageStore } from './usage.ts';

/**
 * The path every AI function follows (shared by analyze-lesson and adapt-section):
 *   1. same input already done → answer from the cache (no AI call, no quota used);
 *   2. rate limit per caller + daily cap (if the database cannot answer, no AI call);
 *   3. ask the model, check the answer, ask once more with the problem if it is not valid;
 *   4. keep the result in the cache.
 */
export interface GuardDeps {
  store: UsageStore;
  limits: UsageLimits;
  /** Secret salt for the anonymous caller hash. */
  salt: string;
  log?: (message: string) => void;
}

export type GenerateResult<T> = { ok: true; value: T } | { ok: false; refused: boolean };

export interface GuardOptions<T> {
  functionName: string;
  /** null = never cached (extract-text: nothing from the student's file is kept). */
  cacheKey: string | null;
  /** Reads a cached payload; null when it is missing or no longer valid. */
  readCache: (payload: unknown) => T | null;
  generate: () => Promise<GenerateResult<T>>;
  toBody: (value: T, cached: boolean) => unknown;
  /** Messages shown to the student (simple English, they say what to do next). */
  messages: { failed: string; refused: string; rateLimited: string };
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function guardedGenerate<T>(
  request: Request,
  deps: GuardDeps,
  cors: Record<string, string>,
  options: GuardOptions<T>,
): Promise<Response> {
  const cacheKey = options.cacheKey;
  if (cacheKey !== null) {
    try {
      const cached = options.readCache(await deps.store.getCached(cacheKey));
      if (cached !== null) return json(options.toBody(cached, true), 200, cors);
    } catch (error) {
      deps.log?.(`Cache read skipped: ${String(error)}`);
    }
  }

  let usage;
  try {
    usage = await deps.store.consume(await clientHash(request, deps.salt), options.functionName, deps.limits);
  } catch (error) {
    deps.log?.(`Usage check failed: ${String(error)}`);
    return errorResponse(503, { code: 'unavailable', message: 'The AI service is not available right now. Please use a demo lesson.' }, cors);
  }
  if (usage === 'client-limit') {
    return errorResponse(429, { code: 'rate_limited', message: options.messages.rateLimited }, cors);
  }
  if (usage === 'daily-cap') {
    return errorResponse(503, { code: 'daily_cap', message: 'The AI service has reached its limit for today. Please use a demo lesson.' }, cors);
  }

  const result = await options.generate();
  if (!result.ok) {
    return result.refused
      ? errorResponse(422, { code: 'refused', message: options.messages.refused }, cors)
      : errorResponse(502, { code: 'ai_failed', message: options.messages.failed }, cors);
  }
  if (cacheKey !== null) {
    try {
      await deps.store.putCached(cacheKey, result.value);
    } catch (error) {
      deps.log?.(`Cache write skipped: ${String(error)}`);
    }
  }
  return json(options.toBody(result.value, false), 200, cors);
}

export interface RetryOptions<D, T> {
  llm: LlmClient;
  system: string;
  schema: z.ZodType<D>;
  maxTokens: number;
  /** Optional file sent with every attempt. */
  attachment?: LlmAttachment;
  /** The user message; `problem` is the reason the previous answer was rejected (null the first time). */
  user: (problem: string | null) => string;
  /** Turns the model's draft into the final value and validates it. */
  build: (draft: D) => ParseResult<T>;
  log?: (message: string) => void;
}

/** Asks the model; if the answer is not valid, asks once more with the reason. No retry when the AI is down or declines. */
export async function generateWithRetry<D, T>(options: RetryOptions<D, T>): Promise<GenerateResult<T>> {
  let problem: string | null = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const outcome: LlmOutcome<D> = await options.llm.generate({
      system: options.system,
      user: options.user(problem),
      schema: options.schema,
      maxTokens: options.maxTokens,
      ...(options.attachment ? { attachment: options.attachment } : {}),
    });
    if (!outcome.ok) {
      const status = outcome.reason === 'unavailable' ? /: (HTTP [45]\d{2})$/.exec(outcome.detail)?.[1] : undefined;
      options.log?.(`LLM attempt ${attempt} failed: ${outcome.reason}${status ? ' ' + status : ''}`);
      if (outcome.reason === 'refused' || outcome.reason === 'unavailable') {
        return { ok: false, refused: outcome.reason === 'refused' };
      }
      problem = outcome.detail;
      continue;
    }
    const built = options.build(outcome.value);
    if (built.ok) return { ok: true, value: built.value };
    options.log?.(`LLM attempt ${attempt} gave an invalid result`);
    problem = built.error;
  }
  return { ok: false, refused: false };
}
