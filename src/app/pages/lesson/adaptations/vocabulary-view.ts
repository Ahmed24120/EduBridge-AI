import { Component, computed, input } from '@angular/core';
import { LessonLanguage, VocabularyAdaptation } from '../../../shared/models';
import { segmentParagraphs } from '../segment';

/** VOCABULARY: reworded text; hard words are <dfn> with their definition written right after them. */
@Component({
  selector: 'app-vocabulary-view',
  template: `
    <div class="text-reading vocab" [attr.lang]="lang()" [attr.dir]="lang() === 'ar' ? 'rtl' : 'ltr'">
      @for (paragraph of paragraphs(); track $index) {
        <p>
          @for (segment of paragraph; track $index) {
            @if (segment.term; as term) {
              <dfn class="vocab__term">{{ segment.text }}</dfn><span class="vocab__definition"> ({{ definitions().get(term) }})</span>
            } @else {{{ segment.text }}}
          }
        </p>
      }
    </div>
    @if (otherWords().length) {
      <h3 class="text-title-md">More words to know</h3>
      <dl class="vocab__list" [attr.lang]="lang()" [attr.dir]="lang() === 'ar' ? 'rtl' : 'ltr'">
        @for (entry of otherWords(); track entry.term) {
          <div>
            <dt class="text-label-lg">{{ entry.term }}</dt>
            <dd class="text-body-md">{{ entry.definition }}</dd>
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

    .vocab__term {
      font-style: normal;
      font-weight: 700;
      padding: 0 4px;
      border-radius: var(--radius-sm);
      background: var(--barrier-vocabulary-bg);
      color: var(--barrier-vocabulary-fg);
      box-shadow: inset 0 0 0 2px var(--barrier-vocabulary-border);
    }

    .vocab__definition {
      font-style: italic;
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
  protected readonly paragraphs = computed(() =>
    segmentParagraphs(
      this.adaptation().paragraphs,
      this.adaptation().glossary.map((g) => g.term),
    ),
  );
  /** Glossary words that do not appear in the reworded text are listed below it. */
  protected readonly otherWords = computed(() => {
    const shown = new Set(this.paragraphs().flatMap((p) => p.flatMap((s) => (s.term ? [s.term] : []))));
    return this.adaptation().glossary.filter((g) => !shown.has(g.term));
  });
}
