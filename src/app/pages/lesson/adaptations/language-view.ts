import { Component, computed, inject, input, signal } from '@angular/core';
import { HelpLanguageService } from '../../../core/help-language.service';
import { SpeechService } from '../../../core/speech.service';
import { LanguageAdaptation, LessonLanguage } from '../../../shared/models';
import { WordText } from '../../../shared/words/word-text';
import { ReadAloud } from '../read-aloud';

const NAMES: Record<LessonLanguage, string> = { en: 'English', fr: 'Français', ar: 'العربية' };
const dirOf = (lang: LessonLanguage) => (lang === 'ar' ? 'rtl' : 'ltr');

/** LANGUAGE: original and translation side by side, paragraph by paragraph (stacked on mobile). */
@Component({
  selector: 'app-language-view',
  imports: [ReadAloud, WordText],
  template: `
    @if (adaptation().translations.length > 1) {
      <div role="group" aria-label="Translation language" class="segmented">
        @for (t of adaptation().translations; track t.lang) {
          <button
            type="button"
            class="segmented__btn"
            [attr.lang]="t.lang"
            [attr.dir]="dirOf(t.lang)"
            [attr.aria-pressed]="t.lang === translation().lang"
            (click)="chosen.set(t.lang)"
          >
            {{ names[t.lang] }}
          </button>
        }
      </div>
    }

    <div class="pairs">
      <h3 class="text-title-md pairs__head" [attr.lang]="original()" [attr.dir]="dirOf(original())">
        {{ names[original()] }}
      </h3>
      <h3 class="text-title-md pairs__head pairs__head--translation" [attr.lang]="translation().lang" [attr.dir]="dirOf(translation().lang)">
        {{ names[translation().lang] }}
      </h3>
      @for (text of paragraphs(); track $index; let i = $index) {
        <p class="text-reading pairs__cell" [attr.lang]="original()" [attr.dir]="dirOf(original())">
          <app-word-text [text]="text" [lang]="original()" />
        </p>
        <p
          class="text-reading pairs__cell pairs__cell--translation"
          [class.is-reading]="speech.isReading(speechKey(), i)"
          [attr.lang]="translation().lang"
          [attr.dir]="dirOf(translation().lang)"
        >
          <app-word-text [text]="translation().paragraphs[i]" [lang]="translation().lang" />
        </p>
      }
    </div>

    <app-read-aloud
      [key]="speechKey()"
      [texts]="translation().paragraphs"
      [lang]="translation().lang"
      label="Read the translation aloud"
    />
  `,
  styleUrl: './language-view.scss',
})
export class LanguageView {
  readonly adaptation = input.required<LanguageAdaptation>();
  readonly paragraphs = input.required<readonly string[]>();
  readonly original = input.required<LessonLanguage>();
  protected readonly speech = inject(SpeechService);

  protected readonly names = NAMES;
  protected readonly dirOf = dirOf;
  private readonly help = inject(HelpLanguageService);
  protected readonly chosen = signal<LessonLanguage | null>(null);
  /** Shown first: the student's choice here, else "My language", else the first translation. */
  protected readonly translation = computed(() => {
    const translations = this.adaptation().translations;
    return (
      translations.find((t) => t.lang === this.chosen()) ??
      translations.find((t) => t.lang === this.help.language()) ??
      translations[0]
    );
  });
  protected readonly speechKey = computed(() => `translation-${this.translation().lang}`);
}
