import { Injectable, inject } from '@angular/core';
import { DEMO_GLOSSARY } from '../demo/demo-glossary';
import { explanationProblem, realLanguage } from '../shared/language';
import { ExplainKind, Explanation, LessonLanguage, explanationSchema } from '../shared/models';
import { AiApi, AiError } from './ai-api';
import { WordNotebook, wordId } from './word-notebook';

/** Short answers: a bubble should open fast. */
const EXPLAIN_TIMEOUT_MS = 60_000;
const OFFLINE_MESSAGE = 'Explanations need the AI service right now.';
/** No connection: only what the device already holds can be shown. */
const WORD_NEEDS_INTERNET = 'This word explanation needs internet.';
const SENTENCE_NEEDS_INTERNET = 'This explanation needs internet.';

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
  private readonly notebook = inject(WordNotebook);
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
        // Offline mode: a word already kept in « Words » is shown from the device.
        if (error instanceof AiError && (error.kind === 'offline' || error.kind === 'unavailable')) {
          const kept = kind === 'word' ? this.fromNotebook(text, textLanguage, helpLanguage) : null;
          if (kept) return kept;
          if (error.kind === 'offline') throw new AiError('offline', kind === 'word' ? WORD_NEEDS_INTERNET : SENTENCE_NEEDS_INTERNET);
        }
        // No network or service down: the short, honest message of DESIGN.md §5 (screen 3).
        if (!(error instanceof AiError) || error.kind === 'unavailable') throw new AiError('unavailable', OFFLINE_MESSAGE);
        throw error;
      });
    this.cache.set(key, answer);
    return answer;
  }

  /** A word the student already looked up: its translation and meaning were kept on this device. */
  private fromNotebook(text: string, textLanguage: LessonLanguage, helpLanguage: LessonLanguage): Explanation | null {
    const id = wordId(text, textLanguage, helpLanguage);
    const saved = this.notebook.words().find((w) => w.id === id);
    if (!saved?.meaning) return null; // the bubble needs a meaning; a translation alone is not enough
    return { kind: 'word', text, language: helpLanguage, translation: saved.translation, meaning: saved.meaning };
  }

  /** Pre-written explanations of the demo lessons' words (no network needed). */
  private glossary(text: string, textLanguage: LessonLanguage, helpLanguage: LessonLanguage): Explanation | null {
    // Demo words are English (water cycle, fractions) or Arabic (photosynthesis): no translation into the
    // word's own language.
    const entry = DEMO_GLOSSARY.get(text.toLowerCase())?.[helpLanguage];
    if (!entry) return null;
    const translation = helpLanguage === textLanguage ? null : (entry.translation ?? null);
    return { kind: 'word', text, language: helpLanguage, translation, meaning: entry.meaning };
  }
}
