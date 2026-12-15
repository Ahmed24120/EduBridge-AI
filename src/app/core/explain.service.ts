import { Injectable, inject } from '@angular/core';
import { DEMO_GLOSSARY } from '../demo/demo-glossary';
import { explanationProblem, realLanguage } from '../shared/language';
import { ExplainKind, Explanation, LessonLanguage, explanationSchema } from '../shared/models';
import { AiApi, AiError } from './ai-api';

/** Short answers: a bubble should open fast. */
const EXPLAIN_TIMEOUT_MS = 60_000;
const OFFLINE_MESSAGE = 'Explanations need the AI service right now.';

export interface ExplainRequest {
  kind: ExplainKind;
  /** The word, sentence or selection. */
  text: string;
  /** The paragraph around it (the meaning depends on it). */
  context: string;
  /** Language of the text around the word (not always the lesson's: bubbles are in the help language). */
  textLanguage: LessonLanguage;
  helpLanguage: LessonLanguage;
}

/**
 * Word bubble and "Explain this": the demo glossary first (works offline), then the
 * explain Edge Function. Answers are checked (schema + language) and kept for this visit.
 */
@Injectable({ providedIn: 'root' })
export class ExplainService {
  private readonly api = inject(AiApi);
  private readonly cache = new Map<string, Promise<Explanation>>();

  explain(request: ExplainRequest): Promise<Explanation> {
    const text = request.text.trim();
    const textLanguage = realLanguage(request.context, request.textLanguage);
    const { kind, context, helpLanguage } = request;
    const key = [kind, textLanguage, helpLanguage, text.toLowerCase(), context].join('|');

    const fromGlossary = kind === 'word' ? this.glossary(text, textLanguage, helpLanguage) : null;
    if (fromGlossary) return Promise.resolve(fromGlossary);

    const known = this.cache.get(key);
    if (known) return known;
    const answer = this.api
      .post(
        'explain',
        { kind, text, context, textLanguage, helpLanguage },
        (data) => {
          const result = explanationSchema.safeParse((data as { explanation?: unknown } | null)?.explanation);
          if (!result.success || result.data.language !== helpLanguage) return null;
          return explanationProblem(result.data, textLanguage, helpLanguage) === null ? result.data : null;
        },
        EXPLAIN_TIMEOUT_MS,
      )
      .catch((error: unknown) => {
        this.cache.delete(key); // a later try may work
        // No network or service down: the short, honest message of DESIGN.md §5 (screen 3).
        if (!(error instanceof AiError) || error.kind === 'unavailable') throw new AiError('unavailable', OFFLINE_MESSAGE);
        throw error;
      });
    this.cache.set(key, answer);
    return answer;
  }

  /** Pre-written explanations of the demo lessons' words (no network needed). */
  private glossary(text: string, textLanguage: LessonLanguage, helpLanguage: LessonLanguage): Explanation | null {
    if (textLanguage !== 'en') return null;
    const entry = DEMO_GLOSSARY.get(text.toLowerCase())?.[helpLanguage];
    if (!entry) return null;
    return { kind: 'word', text, language: helpLanguage, translation: helpLanguage === 'en' ? null : (entry.translation ?? null), meaning: entry.meaning };
  }
}
