import * as z from 'zod';
import { guardedGenerate, generateWithRetry, readJsonBody, type GuardDeps } from '../_shared/guarded.ts';
import { corsHeaders, errorResponse, sha256Hex } from '../_shared/http.ts';
import { explanationProblem, realLanguage } from '../_shared/language.ts';
import type { LlmClient } from '../_shared/llm.ts';
import {
  EXPLAIN_KINDS,
  explanationSchema,
  lessonLanguageSchema,
  MAX_EXPLAIN_CHARS,
  type Explanation,
  type ParseResult,
} from '../_shared/models.ts';
import { explainSystemPrompt, explainUserMessage, explanationDraftSchema, type ExplanationDraft } from './prompt.ts';

export const FUNCTION_NAME = 'explain';
/** Bump when the prompt or the output changes, so old cached explanations are not reused. */
const CACHE_VERSION = 'explain-v1';
/** Short answers keep the bubble fast. */
const MAX_OUTPUT_TOKENS = 1_200;

export interface ExplainDeps extends GuardDeps {
  llm: LlmClient;
  allowedOrigins: readonly string[];
}

const requestSchema = z.object({
  kind: z.enum(EXPLAIN_KINDS),
  /** The word, sentence or selection the student chose. */
  text: z.string().trim().min(1).max(MAX_EXPLAIN_CHARS),
  /** The paragraph around it: the meaning depends on it. */
  context: z.string().trim().min(1).max(4_000),
  textLanguage: lessonLanguageSchema,
  helpLanguage: lessonLanguageSchema,
});

/** Builds the Explanation from the model's draft and checks its languages. */
export function draftToExplanation(
  draft: ExplanationDraft,
  request: { kind: Explanation['kind']; text: string },
  textLanguage: Explanation['language'],
  helpLanguage: Explanation['language'],
): ParseResult<Explanation> {
  const translation = helpLanguage === textLanguage ? null : (draft.translation?.trim() || null);
  const value = { translation, meaning: draft.meaning.trim() };
  const problem = explanationProblem(value, textLanguage, helpLanguage);
  if (problem) return { ok: false, error: problem };
  const result = explanationSchema.safeParse({ kind: request.kind, text: request.text, language: helpLanguage, ...value });
  return result.success ? { ok: true, value: result.data } : { ok: false, error: z.prettifyError(result.error) };
}

/**
 * POST { kind, text, context, textLanguage, helpLanguage }
 *   → 200 { explanation }: translation + meaning in this context, in the help language.
 * Same word in the same paragraph = served from the cache (no AI call, no quota).
 */
export async function handleExplain(request: Request, deps: ExplainDeps): Promise<Response> {
  const cors = corsHeaders(request, deps.allowedOrigins);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') {
    return errorResponse(405, { code: 'method_not_allowed', message: 'Use POST.' }, cors);
  }

  const parsed = requestSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return errorResponse(400, { code: 'bad_request', message: 'Choose a word or a short passage to explain.' }, cors);
  }
  const { kind, text, context, helpLanguage } = parsed.data;
  // The context's letters decide its language, not the request.
  const textLanguage = realLanguage(context, parsed.data.textLanguage);

  const cacheKey = await sha256Hex(
    `${CACHE_VERSION}|${kind}|${textLanguage}|${helpLanguage}|${text.toLowerCase()}|${context}`,
  );

  return guardedGenerate<Explanation>(request, deps, cors, {
    functionName: FUNCTION_NAME,
    cacheKey,
    readCache: (payload) => {
      const cached = explanationSchema.safeParse(payload);
      return cached.success ? cached.data : null;
    },
    generate: () =>
      generateWithRetry<ExplanationDraft, Explanation>({
        llm: deps.llm,
        system: explainSystemPrompt,
        schema: explanationDraftSchema,
        maxTokens: MAX_OUTPUT_TOKENS,
        user: (problem) => explainUserMessage({ kind, text, context, textLanguage, helpLanguage }, problem),
        build: (draft) => draftToExplanation(draft, { kind, text }, textLanguage, helpLanguage),
        log: deps.log,
      }),
    toBody: (explanation, cached) => ({ explanation, cached }),
    messages: {
      failed: "We couldn't explain this right now. Please try again in a moment.",
      refused: "We couldn't explain this part. Try another word.",
      rateLimited: 'You have asked for many explanations in a short time. Please wait a while.',
    },
  });
}
