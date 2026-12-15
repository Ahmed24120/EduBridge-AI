import { Component, computed, input } from '@angular/core';

/** Up to this many bites, one segment each; longer lessons get one continuous bar. */
const MAX_SEGMENTS = 12;

/**
 * Progress through the bites of a lesson: "Bite 2 of 6 · about 1 min" (the text carries the meaning)
 * and a bar, in segments. Done = full, current = amber, to do = empty.
 */
@Component({
  selector: 'app-bites-progress',
  template: `
    <p id="bites-label" class="text-label-lg bites__label">{{ text() }}</p>
    <div
      class="bites__bar"
      role="progressbar"
      aria-labelledby="bites-label"
      aria-valuemin="1"
      [attr.aria-valuemax]="total()"
      [attr.aria-valuenow]="current()"
      [attr.aria-valuetext]="text()"
    >
      @if (segmented()) {
        @for (n of segments(); track n) {
          <span class="bites__seg" [class.is-done]="n < current()" [class.is-current]="n === current()"></span>
        }
      } @else {
        <span class="bites__fill" [style.width.%]="(current() / total()) * 100"></span>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }

    .bites__label {
      margin: 0;
    }

    .bites__bar {
      display: flex;
      gap: 4px;
      height: 10px;
    }

    .bites__seg {
      flex: 1;
      border: 1px solid var(--outline);
      border-radius: var(--radius-pill);
      background: transparent;

      &.is-done {
        background: var(--on-surface);
        border-color: var(--on-surface);
      }

      &.is-current {
        background: var(--amber);
        border-color: var(--on-surface);
      }
    }

    .bites__fill {
      display: block;
      height: 100%;
      border: 1px solid var(--on-surface);
      border-radius: var(--radius-pill);
      background: var(--amber);
      transition: width 300ms var(--ease-standard);
    }

    .bites__bar:has(.bites__fill) {
      border: 1px solid var(--outline);
      border-radius: var(--radius-pill);
    }
  `,
})
export class BitesProgress {
  readonly current = input.required<number>();
  readonly total = input.required<number>();
  /** Estimated reading time of the current bite (see estimateMinutes); null hides it. */
  readonly minutes = input<number | null>(null);

  protected readonly segmented = computed(() => this.total() <= MAX_SEGMENTS);
  protected readonly segments = computed(() => Array.from({ length: this.total() }, (_, i) => i + 1));
  protected readonly text = computed(() => {
    const base = `Bite ${this.current()} of ${this.total()}`;
    const minutes = this.minutes();
    return minutes === null ? base : `${base} · about ${minutes} min`;
  });
}
