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
      <section class="card adapt" aria-labelledby="adapt-title" [attr.aria-busy]="loading()">
        <header class="adapt__header">
          <h2 #heading id="adapt-title" class="text-headline-md" tabindex="-1">{{ title() }}</h2>
          <app-barrier-badge [type]="barrier" />
          <p class="text-body-lg">{{ intro() }} {{ hypothesis() }}</p>
        </header>

        @if (flow.lastWrongAnswer(); as wrong) {
          @if (wrong.option.why) {
            <div class="why-not">
              <h3 class="text-title-md">Why not this answer</h3>
              <p class="text-body-lg why-not__answer" [attr.lang]="lang()" [attr.dir]="lang() === 'ar' ? 'rtl' : 'ltr'">{{ wrong.option.text }}</p>
              <p class="text-body-md" [attr.lang]="lang()" [attr.dir]="lang() === 'ar' ? 'rtl' : 'ltr'">{{ wrong.option.why }}</p>
            </div>
          }
        }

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

          <p class="adapt__ready text-body-md text-muted">When you are ready, answer a new question about this part.</p>
        } @else if (flow.adaptationStatus() === 'failed') {
          <div class="error-card">
            <h3 class="text-title-lg">
              <app-icon name="error" />
              We couldn't prepare another explanation
            </h3>
            <p class="text-body-md">{{ flow.adaptationError() }}</p>
            <div class="error-card__actions">
              <button type="button" class="btn skeuo-amber" (click)="flow.retryAdaptation()">Try again</button>
              @if (flow.adaptationOffline()) {
                <a class="btn btn--secondary" routerLink="/review">Go to Review</a>
              }
              <a class="btn btn--secondary" routerLink="/" fragment="demo-lessons">Use a demo lesson</a>
            </div>
          </div>
        } @else {
          <div class="adapt__loading">
            <p class="text-body-lg">Preparing another way to explain this part…</p>
            <p class="text-body-md text-muted">This can take up to a minute.</p>
          </div>
        }
      </section>

      @if (flow.adaptation()) {
        <div class="action-bar">
          <button type="button" class="btn skeuo-amber" (click)="flow.tryAgain()">Try again</button>
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: contents;
    }

    .adapt {
      display: flex;
      flex-direction: column;
      gap: var(--space-5);
    }

    // "Why not this answer": what was chosen, and why it is not right. Not a judgement of the student.
    .why-not {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      padding: var(--space-3);
      border-inline-start: 4px solid var(--on-surface);
      border-radius: var(--radius-sm);
      background: var(--surface-container);

      h3,
      p {
        margin: 0;
      }
    }

    .why-not__answer {
      font-weight: 700;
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

    .adapt__ready {
      margin: 0;
      padding-top: var(--space-3);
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
  private readonly origin = computed(() => this.flow.adaptOrigin() ?? 'reported');
  protected readonly title = computed(() =>
    this.origin() === 'failed-again' ? 'Another way to see it' : "Let's try another way",
  );
  protected readonly intro = computed(() => {
    switch (this.origin()) {
      case 'reported':
        return 'Thanks for telling us.';
      case 'failed-again':
        return 'Still not quite, and that is fine.';
      case 'quiz':
        return "Some answers were not quite right, and that's useful to know.";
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
