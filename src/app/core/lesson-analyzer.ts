import { Injectable, inject } from '@angular/core';
import { Lesson, LessonLanguage, MIN_LESSON_CHARS, parseLesson } from '../shared/models';
import { AiApi, AiError } from './ai-api';

/** The free AI tier can be slow (one model busy → the next one is tried). */
const ANALYZE_TIMEOUT_MS = 150_000;

/**
 * Turns pasted text into a validated Lesson with the analyze-lesson Edge Function.
 * Every failure is an AiError with a message for the student (the start screen then offers the demos).
 */
@Injectable({ providedIn: 'root' })
export class LessonAnalyzer {
  private readonly api = inject(AiApi);

  analyze(text: string, language: LessonLanguage): Promise<Lesson> {
    const trimmed = text.trim();
    if (trimmed.length < MIN_LESSON_CHARS) {
      return Promise.reject(
        new AiError('too-short', 'This text is too short to make a lesson. Paste at least a few sentences.'),
      );
    }
    return this.api.post(
      'analyze-lesson',
      { text: trimmed, language },
      (data) => {
        // The answer is checked again here, with the same schema as the demo lessons.
        const result = parseLesson((data as { lesson?: unknown } | null)?.lesson);
        return result.ok && result.value.language === language ? result.value : null;
      },
      ANALYZE_TIMEOUT_MS,
    );
  }
}
