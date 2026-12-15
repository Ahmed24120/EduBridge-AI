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
    <section class="card result" [class.card--success]="cleared()" aria-labelledby="result-title">
      @if (cleared()) {
        <svg class="result__art" viewBox="0 0 200 90" aria-hidden="true" focusable="false">
          <path d="M10 74 H190" fill="none" stroke="#6FD3AD" stroke-width="3" stroke-dasharray="6 6" stroke-linecap="round" />
          <circle cx="100" cy="66" r="9" fill="#E8735A" stroke="#1B2420" stroke-width="2" />
          <path class="result__arch" d="M24 72 C 60 6, 140 6, 176 72" fill="none" stroke="#F2B544" stroke-width="8" stroke-linecap="round" />
          <circle cx="178" cy="72" r="10" fill="#6FD3AD" stroke="#1B2420" stroke-width="2" />
          <path d="M173 72 l4 4 l7 -8" fill="none" stroke="#1B2420" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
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
    </section>

    <div class="action-bar">
      <button type="button" class="btn skeuo-amber" (click)="flow.next()">
        {{ isLastSection() ? 'See your barrier map' : 'Next bite' }}
        <app-icon name="arrow-forward" />
      </button>
    </div>
  `,
  styles: `
    :host {
      display: contents;
    }

    .result {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-3);

      h2 {
        margin: 0;
      }

      h2:focus {
        outline: none;
      }
    }

    .result__art {
      width: 160px;
      max-width: 100%;
    }

    // The arch is drawn once, softly. With reduced motion there is no animation: it is simply drawn.
    .result__arch {
      stroke-dasharray: 260;
      stroke-dashoffset: 0;
      animation: arch-draw 600ms var(--ease-standard) both;
    }

    .result__tried {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    @keyframes arch-draw {
      from {
        stroke-dashoffset: 260;
      }
      to {
        stroke-dashoffset: 0;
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
    return `You got past it. The ${view} view helped with this part.`;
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
