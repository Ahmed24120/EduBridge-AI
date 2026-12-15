import { Injectable } from '@angular/core';
import { Lesson, LessonLanguage } from '../shared/models';

/**
 * Turns pasted text into a validated Lesson.
 * Steps 14–16 connect it to the Supabase Edge Function; until then it always fails,
 * and the start screen offers the demo lessons instead.
 */
@Injectable({ providedIn: 'root' })
export class LessonAnalyzer {
  analyze(text: string, language: LessonLanguage): Promise<Lesson> {
    void text;
    void language;
    return Promise.reject(new Error('The AI service is not connected yet.'));
  }
}
