import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, computed, inject, input, signal } from '@angular/core';
import { SpeechService } from '../../../core/speech.service';
import { Icon } from '../../../shared/icon/icon';
import { WordText } from '../../../shared/words/word-text';
import { DensityAdaptation, LessonLanguage } from '../../../shared/models';
import { ReadAloud } from '../read-aloud';

/** DENSITY: small numbered steps, revealed one at a time, each one can be read aloud. */
@Component({
  selector: 'app-density-view',
  imports: [Icon, ReadAloud, WordText],
  template: `
    <p class="text-label-lg" id="step-count">Step {{ shown() }} of {{ steps().length }}</p>
    <ol class="steps text-reading" aria-describedby="step-count" [attr.lang]="lang()" [attr.dir]="lang() === 'ar' ? 'rtl' : 'ltr'">
      @for (step of visibleSteps(); track $index; let i = $index) {
        <li class="steps__item" [class.is-current]="i === shown() - 1" [class.is-reading]="i === shown() - 1 && speech.isReading('density')">
          <app-word-text [text]="step" [lang]="lang()" />
        </li>
      }
    </ol>
    <div class="steps__actions">
      @if (shown() < steps().length) {
        <button type="button" class="btn skeuo-surface" (click)="nextStep()">
          Next step
          <app-icon name="arrow-forward" />
        </button>
      } @else {
        <p class="text-label-lg">That's every step.</p>
      }
      <app-read-aloud key="density" [texts]="currentStep()" [lang]="lang()" label="Read this step aloud" />
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }

    .steps {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      margin: 0;
      padding-inline-start: 1.5em;
      max-width: 68ch;
    }

    .steps__item {
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius);
      color: var(--on-surface-muted);

      &.is-current {
        color: var(--on-surface);
        background: var(--barrier-density-bg);
        box-shadow: inset 0 0 0 2px var(--barrier-density-border);
        font-weight: 700;
      }

      &.is-reading {
        box-shadow: inset 0 0 0 2px var(--on-surface);
      }
    }

    .steps__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
    }
  `,
})
export class DensityView {
  protected readonly speech = inject(SpeechService);
  private readonly announcer = inject(LiveAnnouncer);

  readonly adaptation = input.required<DensityAdaptation>();
  readonly lang = input.required<LessonLanguage>();

  protected readonly steps = computed(() => this.adaptation().steps);
  protected readonly shown = signal(1);
  protected readonly visibleSteps = computed(() => this.steps().slice(0, this.shown()));
  /** Only the current step is read aloud. */
  protected readonly currentStep = computed(() => [this.steps()[this.shown() - 1]]);

  protected nextStep(): void {
    this.speech.stop();
    this.shown.update((n) => Math.min(n + 1, this.steps().length));
    this.announcer.announce(`Step ${this.shown()}: ${this.steps()[this.shown() - 1]}`);
  }
}
