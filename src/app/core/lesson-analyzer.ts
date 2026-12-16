import { Injectable, inject } from '@angular/core';
import { realLanguage } from '../shared/language';
import { Lesson, LessonLanguage, MIN_LESSON_CHARS, parseLesson } from '../shared/models';
import { AiApi, AiError } from './ai-api';

/** The free AI tier can be slow (one model busy → the next one is tried). */
const ANALYZE_TIMEOUT_MS = 150_000;

/** Which part of a long text a lesson is (a short text is part 0 of 1). */
export interface LessonPart {
  index: number;
  count: number;
}

export interface AnalyzedLesson {
  lesson: Lesson;
  part: LessonPart;
}

function readPart(value: unknown): LessonPart {
  const part = value as Partial<LessonPart> | null | undefined;
  const ok =
    Number.isInteger(part?.index) && Number.isInteger(part?.count) && part!.index! >= 0 && part!.index! < part!.count!;
  return ok ? { index: part!.index!, count: part!.count! } : { index: 0, count: 1 };
}

/**
 * Turns pasted text into a validated Lesson with the analyze-lesson Edge Function.
 * Every failure is an AiError with a message for the student (the start screen then offers the demos).
 */
@Injectable({ providedIn: 'root' })
export class LessonAnalyzer {
  private readonly api = inject(AiApi);

  /**
   * `language` is only a hint (the student's choice): the lesson keeps the real language of its text.
   * A long text is split into parts by the function; `part` says which one to prepare.
   */
  analyze(text: string, language: LessonLanguage, part = 0): Promise<AnalyzedLesson> {
    const trimmed = text.trim();
    if (trimmed.length < MIN_LESSON_CHARS) {
      return Promise.reject(
        new AiError('too-short', 'This text is too short to make a lesson. Paste at least a few sentences.'),
      );
    }
    return this.api.post(
      'analyze-lesson',
      { text: trimmed, language, part, bankVersion: 5 },
      (data) => {
        const body = data as { lesson?: unknown; part?: unknown } | null;
        // The answer is checked again here, with the same schema as the demo lessons.
        const result = parseLesson(body?.lesson);
        if (!result.ok) return null;
        const lesson = result.value;
        // Same rule as the server: the letters of the text decide its language (and so lang/dir).
        const real = realLanguage(lesson.sections.flatMap((s) => s.paragraphs).join(' '), lesson.language);
        return real === lesson.language ? { lesson, part: readPart(body?.part) } : null;
      },
      ANALYZE_TIMEOUT_MS,
    );
  }
}
