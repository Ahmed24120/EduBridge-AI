import * as z from 'zod';
import { guardedGenerate, generateWithRetry, readJsonBody, type GuardDeps } from '../_shared/guarded.ts';
import { corsHeaders, errorResponse } from '../_shared/http.ts';
import { detectLanguage, isInScriptOf, scriptShares } from '../_shared/language.ts';
import type { LlmClient } from '../_shared/llm.ts';
import {
  askAnswerSchema,
  lessonLanguageSchema,
  MAX_ASK_CHARS,
  type AskAnswer,
  type LessonLanguage,
  type ParseResult,
} from '../_shared/models.ts';
import { ASK_SYSTEM_PROMPT, askDraftSchema, askUserMessage, type AskDraft } from './prompt.ts';

export const FUNCTION_NAME = 'ask';
/** Short answers keep the helper fast. */
const MAX_OUTPUT_TOKENS = 1_200;
const LANGUAGE_NAMES: Record<LessonLanguage, string> = { en: 'English', fr: 'French', ar: 'Arabic' };

export interface AskDeps extends GuardDeps {
  llm: LlmClient;
  allowedOrigins: readonly string[];
}

const line = (max: number) => z.string().trim().min(1).max(max);
const requestSchema = z.object({
  question: z.string().trim().min(2).max(MAX_ASK_CHARS),
  lessonTitle: line(300),
  outline: z.array(line(300)).min(1).max(60),
  current: z.number().int().min(0),
  bite: z.object({ title: line(300), text: line(8_000) }),
  focus: z.object({ question: line(600), chosen: line(400), correct: line(400) }).optional(),
  history: z.array(z.object({ q: line(MAX_ASK_CHARS), a: line(1_500) })).max(3).default([]),
  textLanguage: lessonLanguageSchema,
  helpLanguage: lessonLanguageSchema,
});

/** The answer is written in the language of the student's question; when unsure, in "My language". */
export function answerLanguageOf(question: string, helpLanguage: LessonLanguage): LessonLanguage {
  const shares = scriptShares(question);
  if (shares.letters > 0 && shares.arabic >= 0.5) return 'ar';
  // A question is short: a few common words and French accents tell French from English better than
  // the lesson-text detector, which needs longer texts.
  const words = question.toLowerCase().match(/[a-zà-ÿ']+/g) ?? [];
  const fr = words.filter((w) => FRENCH_CUES.has(w) || /^[a-z]+'/.test(w)).length + (/[éèêàùçôîâû]/i.test(question) ? 2 : 0);
  const en = words.filter((w) => ENGLISH_CUES.has(w)).length;
  if (fr > en) return 'fr';
  if (en > fr) return 'en';
  // The text detector is only trusted on longer questions (it guesses on one or two words).
  const detected = words.length >= 6 ? detectLanguage(question) : null;
  if (detected === 'en' || detected === 'fr') return detected;
  if (shares.letters > 0 && helpLanguage === 'ar') return 'en'; // Latin letters: not Arabic
  return helpLanguage;
}

const FRENCH_CUES = new Set(['pourquoi', 'comment', 'quoi', 'quel', 'quelle', 'est', 'le', 'la', 'les', 'des', 'du', 'dans', 'une', 'un', 'et', 'que', 'qui', 'elle', 'il', 'sont', 'veut', 'dire']);
const ENGLISH_CUES = new Set(['why', 'what', 'how', 'the', 'is', 'are', 'does', 'do', 'of', 'in', 'a', 'an', 'and', 'which', 'who', 'mean', 'means']);

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Checks the model's answer: language, real quote, lengths. */
export function draftToAnswer(draft: AskDraft, biteText: string, language: LessonLanguage): ParseResult<AskAnswer> {
  const answer = draft.answer.trim();
  if (!answer) return { ok: false, error: 'The answer is empty.' };
  const examples = draft.offTopic ? [] : draft.examples.map((e) => e.trim()).filter(Boolean).slice(0, 2);
  const followUp = draft.followUp?.trim() || null;
  const written = [answer, ...examples, followUp ?? ''].join(' ');
  if (!isInScriptOf(written, language)) {
    return { ok: false, error: `Write "answer", "examples" and "followUp" in ${LANGUAGE_NAMES[language]}.` };
  }
  // The quote must really be in the bite (spaces aside); otherwise it is dropped, never shown as a quote.
  const quote = draft.quote?.trim() ?? '';
  const inBite = quote.length > 0 && squash(biteText).toLowerCase().includes(squash(quote).toLowerCase());
  const result = askAnswerSchema.safeParse({
    offTopic: draft.offTopic,
    inText: draft.offTopic ? false : draft.inText,
    answer: answer.slice(0, 1200),
    examples: examples.map((e) => e.slice(0, 400)),
    quote: !draft.offTopic && inBite ? quote.slice(0, 600) : null,
    followUp: followUp ? followUp.slice(0, 300) : null,
    language,
  });
  return result.success ? { ok: true, value: result.data } : { ok: false, error: z.prettifyError(result.error) };
}

/**
 * POST { question, lessonTitle, outline, current, bite: { title, text }, focus?, history, textLanguage, helpLanguage }
 *   → 200 { answer }. The full bite is always sent as context. Nothing is cached or stored: a student's
 *   question can be personal (PROJECT.md §7.2). Same usage limits as the other AI functions.
 */
export async function handleAsk(request: Request, deps: AskDeps): Promise<Response> {
  const cors = corsHeaders(request, deps.allowedOrigins);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') {
    return errorResponse(405, { code: 'method_not_allowed', message: 'Use POST.' }, cors);
  }
  const parsed = requestSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return errorResponse(400, { code: 'bad_request', message: `Write a question (up to ${MAX_ASK_CHARS} characters) about this part.` }, cors);
  }
  const input = parsed.data;
  const answerLanguage = answerLanguageOf(input.question, input.helpLanguage);

  return guardedGenerate<AskAnswer>(request, deps, cors, {
    functionName: FUNCTION_NAME,
    cacheKey: null,
    readCache: () => null,
    generate: () =>
      generateWithRetry<AskDraft, AskAnswer>({
        llm: deps.llm,
        system: ASK_SYSTEM_PROMPT,
        schema: askDraftSchema,
        maxTokens: MAX_OUTPUT_TOKENS,
        user: (problem) =>
          askUserMessage(
            {
              question: input.question,
              lessonTitle: input.lessonTitle,
              outline: input.outline,
              current: Math.min(input.current, input.outline.length - 1),
              bite: input.bite,
              focus: input.focus,
              history: input.history,
              answerLanguage,
            },
            problem,
          ),
        build: (draft) => draftToAnswer(draft, input.bite.text, answerLanguage),
        log: deps.log,
      }),
    toBody: (answer) => ({ answer }),
    messages: {
      failed: "We couldn't answer right now. Please try again in a moment.",
      refused: "We couldn't answer this question. Try asking it another way.",
      rateLimited: 'You have asked many questions in a short time. Please wait a while.',
    },
  });
}
