import * as z from 'zod';
import { guardedGenerate, generateWithRetry, readJsonBody, type GuardDeps } from '../_shared/guarded.ts';
import { corsHeaders, errorResponse, sha256Hex } from '../_shared/http.ts';
import type { LlmClient } from '../_shared/llm.ts';
import { realLanguage } from '../_shared/language.ts';
import { lessonLanguageSchema, MAX_LESSON_CHARS, MIN_LESSON_CHARS, parseLesson, type Lesson } from '../_shared/models.ts';
import { draftToLesson } from './build-lesson.ts';
import { splitLesson } from './paragraphs.ts';
import { ANALYZE_SYSTEM_PROMPT, buildRetryMessage, buildUserMessage, lessonDraftSchema } from './prompt.ts';

export const FUNCTION_NAME = 'analyze-lesson';
/** Bump when the prompt or the output changes, so old cached lessons are not reused. */
const CACHE_VERSION = 'analyze-v2';
const MAX_OUTPUT_TOKENS = 16_000;

export interface AnalyzeDeps extends GuardDeps {
  llm: LlmClient;
  allowedOrigins: readonly string[];
}

const requestSchema = z.object({
  text: z.string().trim().min(1).max(MAX_LESSON_CHARS),
  /** The student's guess of the text language: only a hint, the text itself decides. */
  language: lessonLanguageSchema,
});

/**
 * POST { text, language } → 200 { lesson } (sections + questions, validated).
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
      { code: 'bad_request', message: `Send a lesson text (up to ${MAX_LESSON_CHARS} characters) and its language (en, fr or ar).` },
      cors,
    );
  }
  const { text, language } = parsed.data;
  if (text.length < MIN_LESSON_CHARS) {
    return errorResponse(
      400,
      { code: 'too_short', message: 'This text is too short to make a lesson. Paste at least a few sentences.' },
      cors,
    );
  }

  const split = splitLesson(text);
  if (split.paragraphs.length === 0) {
    return errorResponse(400, { code: 'too_short', message: 'This text is too short to make a lesson. Paste at least a few sentences.' }, cors);
  }
  const hint = realLanguage(split.paragraphs.join(' '), language);
  const cacheKey = await sha256Hex(
    `${CACHE_VERSION}|${hint}|${split.title ?? ''}|${split.paragraphs.map((p, i) => `${split.headings[i] ?? ''}#${p}`).join('\n')}`,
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
        schema: lessonDraftSchema,
        maxTokens: MAX_OUTPUT_TOKENS,
        user: (problem) =>
          problem ? buildRetryMessage(split, hint, problem) : buildUserMessage(split, hint),
        build: (draft) => draftToLesson(draft, split, hint, lessonId),
        log: deps.log,
      }),
    toBody: (lesson, cached) => ({ lesson, cached }),
    messages: {
      failed: "We couldn't prepare this lesson right now. Please try again later, or use a demo lesson.",
      refused: 'We could not make a lesson from this text. Try another text, or use a demo lesson.',
      rateLimited: 'You have prepared many lessons in a short time. Please wait a while, or use a demo lesson.',
    },
  });
}
