import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { LESSON_LANGUAGES, LessonLanguage } from '../shared/models';

export const HELP_LANGUAGE_STORAGE_KEY = 'edubridge.help-language';
/** Arabic by default: most of our students read Arabic best (DESIGN.md §5, screen 2). */
export const DEFAULT_HELP_LANGUAGE: LessonLanguage = 'ar';

/**
 * "My language": the language the student reads best. It is used for translations and
 * explanations, never for the lesson text or its questions (they stay in the text's language).
 */
@Injectable({ providedIn: 'root' })
export class HelpLanguageService {
  private readonly storage = inject(DOCUMENT).defaultView?.localStorage ?? null;
  private readonly current = signal<LessonLanguage>(this.load());

  readonly language = this.current.asReadonly();

  set(language: LessonLanguage): void {
    this.current.set(language);
    try {
      this.storage?.setItem(HELP_LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Private mode or full storage: the choice still works for this visit.
    }
  }

  private load(): LessonLanguage {
    try {
      const saved = this.storage?.getItem(HELP_LANGUAGE_STORAGE_KEY);
      return (LESSON_LANGUAGES as readonly string[]).includes(saved ?? '') ? (saved as LessonLanguage) : DEFAULT_HELP_LANGUAGE;
    } catch {
      return DEFAULT_HELP_LANGUAGE;
    }
  }
}
