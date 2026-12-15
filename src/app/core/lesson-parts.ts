import { Injectable, computed, inject, signal } from '@angular/core';
import { LessonFlowService } from '../flow/lesson-flow.service';
import { LessonLanguage } from '../shared/models';
import { LessonAnalyzer } from './lesson-analyzer';

/** The long text the current lesson comes from (kept in memory only, never stored). */
interface PartSource {
  text: string;
  language: LessonLanguage;
  index: number;
  count: number;
  lessonId: string;
}

/**
 * Long texts (PROJECT.md §4 point 11): the analyze-lesson function splits them into parts of at most
 * 8 000 characters. The student studies one part as one lesson, then continues with the next one:
 * each part costs one AI call, only when the student gets there.
 */
@Injectable({ providedIn: 'root' })
export class LessonParts {
  private readonly analyzer = inject(LessonAnalyzer);
  private readonly flow = inject(LessonFlowService);
  private readonly source = signal<PartSource | null>(null);

  /** Part of the lesson being studied; null for a demo lesson or a short text. */
  readonly current = computed(() => {
    const source = this.source();
    const lesson = this.flow.lesson();
    return source && lesson && source.lessonId === lesson.id && source.count > 1
      ? { index: source.index, count: source.count }
      : null;
  });
  readonly hasNext = computed(() => {
    const part = this.current();
    return part !== null && part.index + 1 < part.count;
  });

  /** Prepares part `index` of the text and starts it. Errors are AiError (message for the student). */
  async start(text: string, language: LessonLanguage, index = 0): Promise<void> {
    const { lesson, part } = await this.analyzer.analyze(text, language, index);
    this.source.set({ text, language, index: part.index, count: part.count, lessonId: lesson.id });
    this.flow.start(lesson);
  }

  /** Continues with the next part of the same text. */
  async next(): Promise<void> {
    const source = this.source();
    if (!source || !this.hasNext()) return;
    await this.start(source.text, source.language, source.index + 1);
  }
}
