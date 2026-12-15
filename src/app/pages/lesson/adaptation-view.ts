import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, ElementRef, afterNextRender, computed, effect, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { BarrierBadge } from '../../shared/barrier-badge';
import { BARRIERS } from '../../shared/barriers';
import { Icon } from '../../shared/icon/icon';
import { DensityView } from './adaptations/density-view';
import { LanguageView } from './adaptations/language-view';
import { PrerequisiteView } from './adaptations/prerequisite-view';
import { VocabularyView } from './adaptations/vocabulary-view';

/** ADAPT phase: honest header + barrier badge, the section shown another way, then "Try again". */
@Component({
  selector: 'app-adaptation-view',
  imports: [BarrierBadge, Icon, RouterLink, VocabularyView, LanguageView, PrerequisiteView, DensityView],
  template: `
    @if (flow.barrier(); as barrier) {
      <section class="reading-surface adapt" aria-labelledby="adapt-title" [attr.aria-busy]="loading()">
        <header class="adapt__header">
          <h2 #heading id="adapt-title" class="text-headline-md" tabindex="-1">{{ title() }}</h2>
          <app-barrier-badge [type]="barrier" />
          <p class="text-body-lg">{{ intro() }} {{ hypothesis() }}</p>
        </header>

        @if (flow.adaptation(); as adaptation) {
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
        } @else if (flow.adaptationStatus() === 'failed') {
          <div class="error-card">
            <h3 class="text-title-lg">
              <app-icon name="error" />
              We couldn't prepare another explanation
            </h3>
            <p class="text-body-md">{{ flow.adaptationError() }}</p>
            <div class="error-card__actions">
              <button type="button" class="btn skeuo-amber" (click)="flow.retryAdaptation()">Try again</button>
              <a class="btn skeuo-surface" routerLink="/start" fragment="demo-lessons">Use a demo lesson</a>
            </div>
          </div>
        } @else {
          <div class="adapt__loading">
            <p class="text-body-lg">Preparing another way to explain this part…</p>
            <p class="text-body-md text-muted">This can take up to a minute.</p>
          </div>
        }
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

    .adapt__loading {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      padding: var(--space-4);
      border: 1px dashed var(--outline);
      border-radius: var(--radius-md);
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
  private readonly announcer = inject(LiveAnnouncer);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  protected readonly loading = computed(() => !this.flow.adaptation() && this.flow.adaptationStatus() === 'loading');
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

    // Pasted lessons: the adaptation arrives later, so its progress is announced (the focus stays on the title).
    let previous = this.flow.adaptationStatus();
    effect(() => {
      const status = this.flow.adaptationStatus();
      const ready = this.flow.adaptation() !== null;
      if (status === previous) return;
      if (status === 'loading') {
        void this.announcer.announce('Preparing another way to explain this part. This can take up to a minute.');
      } else if (status === 'failed') {
        void this.announcer.announce(`We couldn't prepare another explanation. ${this.flow.adaptationError()}`);
      } else if (previous === 'loading' && ready) {
        void this.announcer.announce('The new explanation is ready.');
      }
      previous = status;
    });
  }
}
