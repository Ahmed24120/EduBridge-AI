import { Component, ElementRef, afterNextRender, computed, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { BarrierMapView } from '../../shared/barrier-map-view';
import { BarrierMap } from '../../shared/models';

/** MAP phase: the barrier map at the end of the lesson. */
@Component({
  selector: 'app-lesson-map',
  imports: [BarrierMapView, RouterLink],
  template: `
    @if (map(); as m) {
      <section class="reading-surface lesson-map" aria-labelledby="map-title">
        <h2 #heading id="map-title" class="text-headline-md" tabindex="-1">Your barrier map</h2>
        <app-barrier-map-view [map]="m" />
        <div class="lesson-map__actions">
          <a routerLink="/start" class="btn skeuo-amber">Start another lesson</a>
          <button type="button" class="btn skeuo-surface" (click)="restart()">Read this lesson again</button>
        </div>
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

    .lesson-map__actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
    }
  `,
})
export class LessonMap {
  private readonly flow = inject(LessonFlowService);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  protected readonly map = computed<BarrierMap | null>(() => {
    const state = this.flow.state();
    return state ? { lessonId: state.lesson.id, lessonTitle: state.lesson.title, entries: [...state.entries] } : null;
  });

  constructor() {
    afterNextRender(() => this.heading()?.nativeElement.focus({ preventScroll: true }));
  }

  protected restart(): void {
    const lesson = this.flow.lesson();
    if (lesson) this.flow.start(lesson);
  }
}
