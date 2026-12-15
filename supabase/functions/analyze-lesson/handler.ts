import * as z from 'zod';
import { clientHash, corsHeaders, errorResponse, json, sha256Hex } from '../_shared/http.ts';
import type { LlmClient, LlmOutcome } from '../_shared/llm.ts';
import { lessonLanguageSchema, MAX_LESSON_CHARS, parseLesson, type Lesson } from '../_shared/models.ts';
import type { UsageLimits, UsageStore } from '../_shared/usage.ts';
import { draftToLesson } from './build-lesson.ts';
import { splitParagraphs } from './paragraphs.ts';
import { ANALYZE_SYSTEM_PROMPT, buildRetryMessage, buildUserMessage, lessonDraftSchema, type LessonDraft } from './prompt.ts';

export const FUNCTION_NAME = 'analyze-lesson';
/** Bump when the prompt or the output changes, so old cached lessons are not reused. */
const CACHE_VERSION = 'analyze-v1';
/** Below this, there is not enough text to make sections and questions. */
export const MIN_LESSON_CHARS = 120;
const MAX_OUTPUT_TOKENS = 16_000;

export interface AnalyzeDeps {
  llm: LlmClient;
  store: UsageStore;
  limits: UsageLimits;
  /** Secret salt for the anonymous caller hash. */
  salt: string;
  allowedOrigins: readonly string[];
  log?: (message: string) => void;
}

const requestSchema = z.object({
  text: z.string().trim().min(1).max(MAX_LESSON_CHARS),
  language: lessonLanguageSchema,
});

/** Asks the model, checks the answer, and asks once more with the problem if it is not valid. */
async function generateLesson(
  deps: AnalyzeDeps,
  paragraphs: string[],
  language: Lesson['language'],
  lessonId: string,
): Promise<{ ok: true; lesson: Lesson } | { ok: false; refused: boolean }> {
  let problem: string | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const outcome: LlmOutcome<LessonDraft> = await deps.llm.generate({
      system: ANALYZE_SYSTEM_PROMPT,
      user: problem ? buildRetryMessage(paragraphs, language, problem) : buildUserMessage(paragraphs, language),
      schema: lessonDraftSchema,
      maxTokens: MAX_OUTPUT_TOKENS,
    });
    if (!outcome.ok) {
      deps.log?.(`LLM attempt ${attempt + 1} failed: ${outcome.reason} (${outcome.detail})`);
      if (outcome.reason === 'refused' || outcome.reason === 'unavailable') {
        return { ok: false, refused: outcome.reason === 'refused' };
      }
      problem = outcome.detail;
      continue;
    }
    const result = draftToLesson(outcome.value, paragraphs, language, lessonId);
    if (result.ok) return { ok: true, lesson: result.value };
    deps.log?.(`LLM attempt ${attempt + 1} gave an invalid lesson: ${result.error}`);
    problem = result.error;
  }
  return { ok: false, refused: false };
}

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const parsed = requestSchema.safeParse(body);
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

  const paragraphs = splitParagraphs(text);
  const cacheKey = await sha256Hex(`${CACHE_VERSION}|${language}|${paragraphs.join('\n')}`);

  // 1. Same text already analysed: answer from the cache (no AI call, no quota used).
  try {
    const cached = parseLesson(await deps.store.getCached(cacheKey));
    if (cached.ok) return json({ lesson: cached.value, cached: true }, 200, cors);
  } catch (error) {
    deps.log?.(`Cache read skipped: ${String(error)}`);
  }

  // 2. Rate limit per caller + daily cap for the whole app. If we cannot check, we do not call the AI.
  let usage;
  try {
    usage = await deps.store.consume(await clientHash(request, deps.salt), FUNCTION_NAME, deps.limits);
  } catch (error) {
    deps.log?.(`Usage check failed: ${String(error)}`);
    return errorResponse(503, { code: 'unavailable', message: 'The AI service is not available right now. Please use a demo lesson.' }, cors);
  }
  if (usage === 'client-limit') {
    return errorResponse(429, { code: 'rate_limited', message: 'You have prepared many lessons in a short time. Please wait a while, or use a demo lesson.' }, cors);
  }
  if (usage === 'daily-cap') {
    return errorResponse(503, { code: 'daily_cap', message: 'The AI service has reached its limit for today. Please use a demo lesson.' }, cors);
  }

  // 3. Ask the model, validate, keep in cache.
  const lessonId = `pasted-${cacheKey.slice(0, 12)}`;
  const result = await generateLesson(deps, paragraphs, language, lessonId);
  if (!result.ok) {
    return result.refused
      ? errorResponse(422, { code: 'not_a_lesson', message: 'We could not make a lesson from this text. Try another text, or use a demo lesson.' }, cors)
      : errorResponse(502, { code: 'ai_failed', message: "We couldn't prepare this lesson right now. Please try again later, or use a demo lesson." }, cors);
  }
  try {
    await deps.store.putCached(cacheKey, result.lesson);
  } catch (error) {
    deps.log?.(`Cache write skipped: ${String(error)}`);
  }
  return json({ lesson: result.lesson, cached: false }, 200, cors);
}
