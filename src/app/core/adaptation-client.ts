import { Injectable, inject } from '@angular/core';
import { translationProblem } from '../shared/language';
import { Adaptation, BarrierType, LessonLanguage, Section, adaptationSchema } from '../shared/models';
import { AiApi } from './ai-api';

const ADAPT_TIMEOUT_MS = 150_000;

/**
 * Asks the adapt-section Edge Function for one adaptation of a pasted section
 * (demo lessons already contain theirs). Fails with an AiError.
 */
@Injectable({ providedIn: 'root' })
export class AdaptationClient {
  private readonly api = inject(AiApi);

  fetch(
    section: Section,
    barrier: BarrierType,
    language: LessonLanguage,
    markedWords: readonly string[],
  ): Promise<Adaptation> {
    return this.api.post(
      'adapt-section',
      {
        language,
        barrier,
        section: { title: section.title, paragraphs: section.paragraphs, keyTerms: section.keyTerms },
        markedWords,
      },
      (data) => {
        const result = adaptationSchema.safeParse((data as { adaptation?: unknown } | null)?.adaptation);
        if (!result.success || result.data.type !== barrier) return null;
        // LANGUAGE is shown side by side: one translated paragraph per original paragraph.
        // A copy of the original, or text in the wrong letters, is not a translation.
        if (
          result.data.type === 'LANGUAGE' &&
          result.data.translations.some((t) => translationProblem(section.paragraphs, language, t) !== null)
        ) {
          return null;
        }
        return result.data;
      },
      ADAPT_TIMEOUT_MS,
    );
  }
}
