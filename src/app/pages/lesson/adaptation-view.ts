import { Component, ElementRef, afterNextRender, computed, inject, viewChild } from '@angular/core';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { BarrierBadge } from '../../shared/barrier-badge';
import { BARRIERS } from '../../shared/barriers';
import { DensityView } from './adaptations/density-view';
import { LanguageView } from './adaptations/language-view';
import { PrerequisiteView } from './adaptations/prerequisite-view';
import { VocabularyView } from './adaptations/vocabulary-view';

/** ADAPT phase: honest header + barrier badge, the section shown another way, then "Try again". */
@Component({
  selector: 'app-adaptation-view',
  imports: [BarrierBadge, VocabularyView, LanguageView, PrerequisiteView, DensityView],
  template: `
    @if (flow.adaptation(); as adaptation) {
      <section class="reading-surface adapt" aria-labelledby="adapt-title">
        <header class="adapt__header">
          <h2 #heading id="adapt-title" class="text-headline-md" tabindex="-1">{{ title() }}</h2>
          <app-barrier-badge [type]="adaptation.type" />
          <p class="text-body-lg">{{ intro() }} {{ hypothesis() }}</p>
        </header>

        @switch (adaptation.type) {
          @case ('VOCABULARY') {
            <app-vocabulary-view [adaptation]="adaptation" [lang]="lang()" />
          }
          @case ('LANGUAGE') {
            <app-language-view [adaptation]="adaptation" [paragraphs]="paragraphs()" [original]="lang()" />
          }
          @case ('MISSING_PREREQUISITE') {
            <app-prerequisite-view [adaptation]="adaptation" [paragraphs]="paragraphs()" [lang]="lang()" />
          }
          @case ('DENSITY') {
            <app-density-view [adaptation]="adaptation" [lang]="lang()" />
          }
        }

        <div class="adapt__actions">
          <p class="text-body-md text-muted">When you are ready, answer a new question about this part.</p>
          <button type="button" class="btn skeuo-amber" (click)="flow.tryAgain()">Try again</button>
        </div>
      </section>
    }
  `,
  styles: `
    .adapt {
      display: flex;
      flex-direction: column;
      gap: var(--space-5);
      padding: var(--space-4);

      @media (min-width: 768px) {
        padding: var(--space-5);
      }
    }

    .adapt__header {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-3);

      h2:focus {
        outline: none;
      }
    }

    .adapt__actions {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-3);
      padding-top: var(--space-4);
      border-top: 1px solid var(--outline-variant);
    }
  `,
})
export class AdaptationView {
  protected readonly flow = inject(LessonFlowService);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  protected readonly lang = computed(() => this.flow.lesson()?.language ?? 'en');
  protected readonly paragraphs = computed(() => this.flow.section()?.paragraphs ?? []);
  protected readonly hypothesis = computed(() => {
    const barrier = this.flow.barrier();
    return barrier ? BARRIERS[barrier].hypothesis : '';
  });

  /** How we got here: a first wrong answer, a new failure, or the student's own "I didn't get this". */
  private readonly origin = computed(() => {
    const state = this.flow.state();
    if (!state || state.lastOptionId === null) return 'reported';
    return state.tried.length > 1 ? 'failed-again' : 'wrong';
  });
  protected readonly title = computed(() =>
    this.origin() === 'failed-again' ? 'Another way to see it' : "Let's try another way",
  );
  protected readonly intro = computed(() => {
    switch (this.origin()) {
      case 'reported':
        return 'Thanks for telling us.';
      case 'failed-again':
        return 'Still not quite, and that is fine.';
      default:
        return "Not quite, and that's useful to know.";
    }
  });

  constructor() {
    afterNextRender(() => this.heading()?.nativeElement.focus({ preventScroll: true }));
  }
}
