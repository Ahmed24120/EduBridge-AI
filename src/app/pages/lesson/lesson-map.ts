import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { AiError } from '../../core/ai-api';
import { LessonParts } from '../../core/lesson-parts';
import { Icon } from '../../shared/icon/icon';
import { RouterLink } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { BarrierMapView } from '../../shared/barrier-map-view';
import { BarrierMap } from '../../shared/models';

/** MAP phase: the barrier map at the end of the lesson. */
@Component({
  selector: 'app-lesson-map',
  imports: [BarrierMapView, RouterLink, Icon],
  template: `
    @if (map(); as m) {
      <section class="reading-surface lesson-map" aria-labelledby="map-title">
        <h2 #heading id="map-title" class="text-headline-md" tabindex="-1">Your barrier map</h2>
        <app-barrier-map-view [map]="m" />
        @if (parts.current(); as part) {
          <p class="text-body-md">
            You finished part {{ part.index + 1 }} of {{ part.count }} of this text.
          </p>
        }
        <div class="lesson-map__actions">
          @if (parts.hasNext()) {
            <button
              type="button"
              class="btn skeuo-amber"
              [attr.aria-disabled]="loading()"
              [attr.aria-describedby]="nextError() ? 'next-error' : null"
              (click)="next()"
            >
              {{ loading() ? 'Preparing the next part…' : nextLabel() }}
            </button>
            <a routerLink="/start" class="btn skeuo-surface">Start another lesson</a>
          } @else {
            <a routerLink="/start" class="btn skeuo-amber">Start another lesson</a>
          }
          <button type="button" class="btn skeuo-surface" (click)="restart()">Read this lesson again</button>
        </div>
        @if (loading()) {
          <p class="text-body-md text-muted">This can take up to a minute.</p>
        }
        @if (nextError(); as message) {
          <p id="next-error" class="lesson-map__error text-label-lg">
            <app-icon name="error" size="24px" />
            {{ message }}
          </p>
        }
      </section>
    }
  `,
  styles: `
    .lesson-map {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      padding: var(--space-4);

      @media (min-width: 768px) {
        padding: var(--space-5);
      }

      h2:focus {
        outline: none;
      }
    }

    .lesson-map__error {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
      color: var(--error);
    }

    .lesson-map__actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
    }
  `,
})
export class LessonMap {
  private readonly flow = inject(LessonFlowService);
  private readonly announcer = inject(LiveAnnouncer);
  protected readonly parts = inject(LessonParts);
  protected readonly loading = signal(false);
  protected readonly nextError = signal<string | null>(null);
  protected readonly nextLabel = computed(() => {
    const part = this.parts.current();
    return part ? `Continue with part ${part.index + 2} of ${part.count}` : '';
  });
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  protected readonly map = computed<BarrierMap | null>(() => {
    const state = this.flow.state();
    return state ? { lessonId: state.lesson.id, lessonTitle: state.lesson.title, entries: [...state.entries] } : null;
  });

  constructor() {
    afterNextRender(() => this.heading()?.nativeElement.focus({ preventScroll: true }));
  }

  /** Prepares the next part of the long text (one AI call) and starts it. */
  protected async next(): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    this.nextError.set(null);
    void this.announcer.announce('Preparing the next part. This can take up to a minute.');
    try {
      await this.parts.next();
    } catch (error) {
      const message =
        error instanceof AiError ? error.message : 'The AI service is not available right now. Please try again later.';
      this.nextError.set(message);
      void this.announcer.announce(message);
    } finally {
      this.loading.set(false);
    }
  }

  protected restart(): void {
    const lesson = this.flow.lesson();
    if (lesson) this.flow.start(lesson);
  }
}
