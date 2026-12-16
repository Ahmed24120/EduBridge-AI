import { Component, OnDestroy, computed, inject, input } from '@angular/core';
import { SpeechService } from '../../core/speech.service';
import { Icon } from '../../shared/icon/icon';
import { LessonLanguage } from '../../shared/models';

/** "Read aloud" / "Stop" button for a block of text, with a visible status and a fallback message. */
@Component({
  selector: 'app-read-aloud',
  imports: [Icon],
  template: `
    <div class="read-aloud">
      @if (problem(); as message) {
        <p class="inline-error text-label-lg read-aloud__problem">
          <app-icon name="error" />
          {{ message }}
        </p>
      } @else {
        @if (reading()) {
          @if (speech.paused()) {
            <button type="button" class="btn btn--secondary" (click)="speech.resume()">Resume voice</button>
          } @else {
            <button type="button" class="btn btn--secondary" (click)="speech.pause()">Pause voice</button>
          }
          <button type="button" class="btn btn--secondary" (click)="read()">Restart voice</button>
          <button type="button" class="btn skeuo-surface" (click)="speech.stop()">
            <app-icon name="stop" />
            Stop reading
          </button>
          <p class="text-label-lg read-aloud__status" role="status">
            @if (speech.paused()) { Paused } @else {
              <span class="wave" aria-hidden="true"><span></span><span></span><span></span></span>
              Reading aloud
            }
          </p>
        } @else {
          <button type="button" class="btn skeuo-surface" (click)="read()">
            <app-icon name="volume-up" />
            {{ label() }}
          </button>
          @if (failure(); as message) {
            <p class="inline-error text-label-lg read-aloud__problem" role="status">
              <app-icon name="error" />
              {{ message }}
            </p>
          }
        }
      }
    </div>
  `,
  styles: `
    .read-aloud {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
    }

    .read-aloud__problem,
    .read-aloud__status {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }

    .wave {
      display: inline-flex;
      align-items: flex-end;
      gap: 3px;
      height: 18px;

      span {
        width: 4px;
        height: 100%;
        border-radius: var(--radius-pill);
        background: currentColor;
        transform-origin: bottom;
        animation: wave-bar 900ms ease-in-out infinite;
      }

      span:nth-child(2) {
        animation-delay: 150ms;
      }

      span:nth-child(3) {
        animation-delay: 300ms;
      }
    }

    @keyframes wave-bar {
      0%,
      100% {
        transform: scaleY(0.45);
      }
      50% {
        transform: scaleY(1);
      }
    }
  `,
})
export class ReadAloud implements OnDestroy {
  protected readonly speech = inject(SpeechService);

  /** Identifies this block, so the parent can highlight what is being read. */
  readonly key = input.required<string>();
  readonly texts = input.required<readonly string[]>();
  readonly lang = input.required<LessonLanguage>();
  readonly label = input('Read aloud');

  protected readonly failure = this.speech.failure;
  protected readonly problem = computed(() => this.speech.problem(this.lang()));
  protected readonly reading = computed(() => {
    const p = this.speech.position();
    return p !== null && p.key === this.key();
  });

  protected read(): void {
    this.speech.speak(this.key(), this.texts(), this.lang());
  }

  ngOnDestroy(): void {
    // Leaving the screen (new section, re-check…) always stops the voice.
    if (this.reading()) {
      this.speech.stop();
    }
  }
}
