import { Injectable, inject } from '@angular/core';
import { realLanguage } from '../shared/language';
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

  /** `language` is only a hint (the student's choice): the lesson keeps the real language of its text. */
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
        if (!result.ok) return null;
        const lesson = result.value;
        // Same rule as the server: the letters of the text decide its language (and so lang/dir).
        const real = realLanguage(lesson.sections.flatMap((s) => s.paragraphs).join(' '), lesson.language);
        return real === lesson.language ? lesson : null;
      },
      ANALYZE_TIMEOUT_MS,
    );
  }
}
