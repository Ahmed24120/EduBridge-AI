import { Component, input } from '@angular/core';
import { Icon } from '../../../shared/icon/icon';
import { WordText } from '../../../shared/words/word-text';
import { LessonLanguage, PrerequisiteAdaptation } from '../../../shared/models';

/** MISSING_PREREQUISITE: a short step back (concept + explanation + example), then the section again. */
@Component({
  selector: 'app-prerequisite-view',
  imports: [Icon, WordText],
  template: `
    <div class="step-back" [attr.lang]="lang()" [attr.dir]="lang() === 'ar' ? 'rtl' : 'ltr'">
      <p class="text-label-lg step-back__eyebrow" lang="en" dir="ltr">
        <app-icon name="extension" />
        First, a quick step back
      </p>
      <h3 class="text-title-lg">{{ adaptation().concept }}</h3>
      <p class="text-reading"><app-word-text [text]="adaptation().explanation" [lang]="lang()" /></p>
      <p class="text-label-lg" lang="en" dir="ltr">For example</p>
      <p class="text-reading step-back__example"><app-word-text [text]="adaptation().example" [lang]="lang()" /></p>
    </div>

    <h3 class="text-title-md">Now, the section again</h3>
    <div class="text-reading section-text" [attr.lang]="lang()" [attr.dir]="lang() === 'ar' ? 'rtl' : 'ltr'">
      @for (p of paragraphs(); track $index) {
        <p><app-word-text [text]="p" [lang]="lang()" /></p>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .step-back {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      padding: var(--space-4);
      border-radius: var(--radius-md);
      background: var(--barrier-prerequisite-bg);
      color: var(--barrier-prerequisite-fg);
      border: 2px solid var(--barrier-prerequisite-border);
    }

    .step-back__eyebrow {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }

    .step-back__example {
      padding-inline-start: var(--space-3);
      border-inline-start: 4px solid currentColor;
    }

    .section-text {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      max-width: 68ch;
    }
  `,
})
export class PrerequisiteView {
  readonly adaptation = input.required<PrerequisiteAdaptation>();
  readonly paragraphs = input.required<readonly string[]>();
  readonly lang = input.required<LessonLanguage>();
}
