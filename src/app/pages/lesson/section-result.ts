import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, ElementRef, afterNextRender, computed, inject, viewChild } from '@angular/core';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { BarrierBadge } from '../../shared/barrier-badge';
import { BARRIERS } from '../../shared/barriers';
import { Icon } from '../../shared/icon/icon';

/** End of a section after an adaptation: "Barrier cleared", or an honest "still hard". */
@Component({
  selector: 'app-section-result',
  imports: [Icon, BarrierBadge],
  template: `
    <section class="reading-surface result" [class.result--cleared]="cleared()" aria-labelledby="result-title">
      @if (cleared()) {
        <span class="result__icon" aria-hidden="true"><app-icon name="check-circle" size="56px" /></span>
        <h2 #heading id="result-title" class="text-headline-md" tabindex="-1">Barrier cleared</h2>
        <p class="text-body-lg">{{ clearedText() }}</p>
      } @else {
        <span class="result__icon result__icon--muted" aria-hidden="true"><app-icon name="map" size="56px" /></span>
        <h2 #heading id="result-title" class="text-headline-md" tabindex="-1">Still hard, and that's okay</h2>
        @if (tried().length) {
          <p class="text-body-lg">We tried these ways to show this part:</p>
          <ul class="result__tried">
            @for (barrier of tried(); track barrier) {
              <li><app-barrier-badge [type]="barrier" /></li>
            }
          </ul>
        } @else {
          <p class="text-body-lg">We could not find another way to show this part yet.</p>
        }
        <p class="text-body-lg">It is marked on your barrier map, so you can come back to it later.</p>
      }
      <button type="button" class="btn skeuo-amber" (click)="flow.next()">
        {{ isLastSection() ? 'See your barrier map' : 'Next section' }}
        <app-icon name="arrow-forward" />
      </button>
    </section>
  `,
  styles: `
    .result {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-3);
      padding: var(--space-4);

      @media (min-width: 768px) {
        padding: var(--space-5);
      }

      h2:focus {
        outline: none;
      }

      &--cleared {
        border: 2px solid var(--success);
        background: var(--success-container);
      }
    }

    .result__icon {
      display: inline-flex;
      color: var(--success);
      animation: icon-rise var(--dur-surface) var(--ease-standard) both;

      &--muted {
        color: var(--on-surface);
        animation: none;
      }
    }

    .result__tried {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    @keyframes icon-rise {
      from {
        opacity: 0;
        transform: translateY(12px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
  `,
})
export class SectionResult {
  protected readonly flow = inject(LessonFlowService);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  protected readonly cleared = computed(() => this.flow.phase() === 'cleared');
  protected readonly tried = computed(() => this.flow.state()?.tried ?? []);
  protected readonly isLastSection = computed(() => {
    const p = this.flow.progress();
    return p !== null && p.current === p.total;
  });
  protected readonly clearedText = computed(() => {
    const last = this.flow.barrier();
    const view = last ? `“${BARRIERS[last].label}”` : 'new';
    return `You got the new question right. The ${view} view helped you past this part.`;
  });

  constructor() {
    afterNextRender(() => {
      this.heading()?.nativeElement.focus({ preventScroll: true });
      this.announcer.announce(
        this.cleared()
          ? `Barrier cleared. ${this.clearedText()}`
          : 'This part is still hard, and that is okay. It is marked on your barrier map.',
      );
    });
  }
}
