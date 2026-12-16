import * as z from 'zod';
import { guardedGenerate, generateWithRetry, readJsonBody, type GuardDeps } from '../_shared/guarded.ts';
import { corsHeaders, errorResponse, sha256Hex } from '../_shared/http.ts';
import type { LlmClient } from '../_shared/llm.ts';
import { realLanguage } from '../_shared/language.ts';
import {
  lessonLanguageSchema,
  MAX_LESSON_CHARS,
  MAX_SOURCE_CHARS,
  MIN_LESSON_CHARS,
  parseLesson,
  type Lesson,
} from '../_shared/models.ts';
import { draftToLesson } from './build-lesson.ts';
import { splitIntoParts, splitLesson } from './paragraphs.ts';
import { ANALYZE_SYSTEM_PROMPT, bankDraftSchema, buildRetryMessage, buildUserMessage, lessonDraftSchema } from './prompt.ts';

export const FUNCTION_NAME = 'analyze-lesson';
/** Bump when the prompt or the output changes, so old cached lessons are not reused. */
const CACHE_VERSION = 'analyze-v4';
const MAX_OUTPUT_TOKENS = 32_000;

export interface AnalyzeDeps extends GuardDeps {
  llm: LlmClient;
  allowedOrigins: readonly string[];
}

const requestSchema = z.object({
  text: z.string().trim().min(1).max(MAX_SOURCE_CHARS),
  /** The student's guess of the text language: only a hint, the text itself decides. */
  language: lessonLanguageSchema,
  /** Long texts are split into parts of at most MAX_LESSON_CHARS characters: which one to prepare (0 = first). */
  bankVersion: z.literal(5).optional(),
  part: z.number().int().min(0).max(100).default(0),
});

/**
 * POST { text, language, part? } → 200 { lesson, part: { index, count } } (sections + questions, validated).
 * A text longer than MAX_LESSON_CHARS is split into parts; only the asked part is prepared (one AI call).
 * Any error says what to do next; the front end then offers the demo lessons.
 */
export async function handleAnalyze(request: Request, deps: AnalyzeDeps): Promise<Response> {
  const cors = corsHeaders(request, deps.allowedOrigins);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') {
    return errorResponse(405, { code: 'method_not_allowed', message: 'Use POST.' }, cors);
  }

  const parsed = requestSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return errorResponse(
      400,
      { code: 'bad_request', message: `Send a lesson text (up to ${MAX_SOURCE_CHARS} characters) and its language (en, fr or ar).` },
      cors,
    );
  }
  const { text, language, part, bankVersion } = parsed.data;
  if (text.length < MIN_LESSON_CHARS) {
    return errorResponse(
      400,
      { code: 'too_short', message: 'This text is too short to make a lesson. Paste at least a few sentences.' },
      cors,
    );
  }

  const whole = splitLesson(text);
  if (whole.paragraphs.length === 0) {
    return errorResponse(400, { code: 'too_short', message: 'This text is too short to make a lesson. Paste at least a few sentences.' }, cors);
  }
  // The whole text decides the language; then only the asked part goes to the model.
  const hint = realLanguage(whole.paragraphs.join(' '), language);
  const parts = splitIntoParts(whole, MAX_LESSON_CHARS);
  if (part >= parts.length) {
    return errorResponse(400, { code: 'bad_request', message: 'This part of the lesson does not exist.' }, cors);
  }
  const split = parts[part];
  const partInfo = { index: part, count: parts.length };
  const cacheKey = await sha256Hex(
    `${bankVersion ? "analyze-v5.1" : CACHE_VERSION}|${hint}|${split.title ?? ''}|${split.paragraphs.map((p, i) => `${split.headings[i] ?? ''}#${p}`).join('\n')}`,
  );
  const lessonId = `pasted-${cacheKey.slice(0, 12)}`;

  return guardedGenerate<Lesson>(request, deps, cors, {
    functionName: FUNCTION_NAME,
    cacheKey,
    readCache: (payload) => {
      const cached = parseLesson(payload);
      return cached.ok ? cached.value : null;
    },
    generate: () =>
      generateWithRetry({
        llm: deps.llm,
        system: ANALYZE_SYSTEM_PROMPT,
        schema: bankVersion ? bankDraftSchema : lessonDraftSchema,
        maxTokens: MAX_OUTPUT_TOKENS,
        user: (problem) =>
          problem ? buildRetryMessage(split, hint, problem) : buildUserMessage(split, hint),
        build: (draft) => draftToLesson(draft, split, hint, lessonId),
        log: deps.log,
      }),
    toBody: (lesson, cached) => ({ lesson, cached, part: partInfo }),
    messages: {
      failed: "We couldn't prepare this lesson right now. Please try again later, or use a demo lesson.",
      refused: 'We could not make a lesson from this text. Try another text, or use a demo lesson.',
      rateLimited: 'You have prepared many lessons in a short time. Please wait a while, or use a demo lesson.',
    },
  });
}
