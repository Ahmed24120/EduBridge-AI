import { Component, computed, input } from '@angular/core';
import { LessonLanguage, VocabularyAdaptation } from '../../../shared/models';
import { WordSegment } from '../../../shared/words/tokenize';
import { WordText } from '../../../shared/words/word-text';
import { segmentParagraphs } from '../segment';

/** VOCABULARY: reworded text; hard words are <dfn> with their definition written right after them. */
@Component({
  selector: 'app-vocabulary-view',
  imports: [WordText],
  template: `
    <div class="text-reading vocab" [attr.lang]="lang()" [attr.dir]="lang() === 'ar' ? 'rtl' : 'ltr'">
      @for (paragraph of paragraphs(); track $index) {
        <p>
          <app-word-text [segments]="paragraph" [lang]="lang()" />
        </p>
      }
    </div>
    @if (otherWords().length) {
      <h3 class="text-title-md">More words to know</h3>
      <dl class="vocab__list" [attr.lang]="lang()" [attr.dir]="lang() === 'ar' ? 'rtl' : 'ltr'">
        @for (entry of otherWords(); track entry.term) {
          <div>
            <dt class="text-label-lg">{{ entry.term }}</dt>
            <dd class="text-body-md"><app-word-text [text]="entry.definition" [lang]="lang()" /></dd>
          </div>
        }
      </dl>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }

    .vocab {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      max-width: 68ch;
    }



    .vocab__list {
      display: grid;
      gap: var(--space-2);
      margin: 0;

      dd {
        margin: 0;
      }
    }
  `,
})
export class VocabularyView {
  readonly adaptation = input.required<VocabularyAdaptation>();
  readonly lang = input.required<LessonLanguage>();

  protected readonly definitions = computed(
    () => new Map(this.adaptation().glossary.map((g) => [g.term, g.definition] as const)),
  );
  private readonly segments = computed(() =>
    segmentParagraphs(
      this.adaptation().paragraphs,
      this.adaptation().glossary.map((g) => g.term),
    ),
  );
  /** Each hard word is a <dfn> followed by its definition; every word can still be chosen. */
  protected readonly paragraphs = computed((): WordSegment[][] =>
    this.segments().map((paragraph) =>
      paragraph.flatMap((s): WordSegment[] =>
        s.term
          ? [
              { text: s.text, term: s.term, style: 'dfn' },
              { text: ` (${this.definitions().get(s.term)})`, style: 'note' },
            ]
          : [{ text: s.text }],
      ),
    ),
  );
  /** Glossary words that do not appear in the reworded text are listed below it. */
  protected readonly otherWords = computed(() => {
    const shown = new Set(this.segments().flatMap((p) => p.flatMap((s) => (s.term ? [s.term] : []))));
    return this.adaptation().glossary.filter((g) => !shown.has(g.term));
  });
}
