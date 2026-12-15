import { realLanguage } from '../_shared/language.ts';
import * as z from 'zod';
import { guardedGenerate, generateWithRetry, readJsonBody, type GuardDeps } from '../_shared/guarded.ts';
import { corsHeaders, errorResponse, sha256Hex } from '../_shared/http.ts';
import type { LlmClient } from '../_shared/llm.ts';
import { adaptationSchema, barrierTypeSchema, lessonLanguageSchema, type Adaptation } from '../_shared/models.ts';
import { draftToAdaptation } from './build-adaptation.ts';
import { draftSchemas, systemPrompt, userMessage } from './prompt.ts';

export const FUNCTION_NAME = 'adapt-section';
/** Bump when a prompt or the output changes, so old cached adaptations are not reused. */
const CACHE_VERSION = 'adapt-v3';
const MAX_OUTPUT_TOKENS = 8_000;

export interface AdaptDeps extends GuardDeps {
  llm: LlmClient;
  allowedOrigins: readonly string[];
}

const word = z.string().trim().min(1).max(120);
const requestSchema = z.object({
  language: lessonLanguageSchema,
  barrier: barrierTypeSchema,
  section: z.object({
    title: z.string().trim().min(1).max(200),
    paragraphs: z.array(z.string().trim().min(1).max(4_000)).min(1).max(40),
    keyTerms: z.array(word).max(12),
  }),
  markedWords: z.array(word).max(12).default([]),
});

/**
 * POST { language, barrier, section: { title, paragraphs, keyTerms }, markedWords }
 *   → 200 { adaptation } : the section presented another way for that barrier, validated.
 */
export async function handleAdapt(request: Request, deps: AdaptDeps): Promise<Response> {
  const cors = corsHeaders(request, deps.allowedOrigins);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') {
    return errorResponse(405, { code: 'method_not_allowed', message: 'Use POST.' }, cors);
  }

  const parsed = requestSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return errorResponse(400, { code: 'bad_request', message: 'Send a section, its language and a barrier type.' }, cors);
  }
  const { barrier, section, markedWords } = parsed.data;
  // The section's real language (its letters) wins over what the request says.
  const language = realLanguage(section.paragraphs.join(' '), parsed.data.language);
  if (section.paragraphs.join(' ').length > 12_000) {
    return errorResponse(400, { code: 'too_long', message: 'This section is too long to adapt.' }, cors);
  }

  // Marked words only change the VOCABULARY result.
  const words = barrier === 'VOCABULARY' ? [...markedWords].sort().join('|') : '';
  const cacheKey = await sha256Hex(
    `${CACHE_VERSION}|${language}|${barrier}|${section.title}|${section.paragraphs.join('\n')}|${section.keyTerms.join('|')}|${words}`,
  );
  const paragraphCount = section.paragraphs.length;

  return guardedGenerate<Adaptation>(request, deps, cors, {
    functionName: FUNCTION_NAME,
    cacheKey,
    readCache: (payload) => {
      const cached = adaptationSchema.safeParse(payload);
      return cached.success && cached.data.type === barrier ? cached.data : null;
    },
    generate: () =>
      generateWithRetry<unknown, Adaptation>({
        llm: deps.llm,
        system: systemPrompt(barrier, language, paragraphCount),
        schema: draftSchemas[barrier] as z.ZodType<unknown>,
        maxTokens: MAX_OUTPUT_TOKENS,
        user: (problem) => userMessage(section, language, markedWords, problem),
        build: (draft) => draftToAdaptation(barrier, draft, language, section.paragraphs),
        log: deps.log,
      }),
    toBody: (adaptation, cached) => ({ adaptation, cached }),
    messages: {
      failed: "We couldn't prepare another explanation right now. You can try again, or use a demo lesson.",
      refused: "We couldn't prepare another explanation for this section. You can use a demo lesson.",
      rateLimited: 'You have asked for many explanations in a short time. Please wait a while, or use a demo lesson.',
    },
  });
}
