import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { AiError } from '../../core/ai-api';
import { LessonParts } from '../../core/lesson-parts';
import { WordNotebook } from '../../core/word-notebook';
import { BARRIERS } from '../../shared/barriers';
import { dirOf } from '../../shared/language';
import { textLang } from '../../shared/language-ui';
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
      <section class="card lesson-map" aria-labelledby="map-title">
        <h2 #heading id="map-title" class="text-headline-md" tabindex="-1">Your barrier map</h2>

        <div class="summary" aria-labelledby="summary-title" role="group">
          <h3 id="summary-title" class="text-title-md">This lesson in 3 lines</h3>
          <ol class="summary__lines text-body-lg">
            <li>
              You went through {{ bites() }} {{ bites() === 1 ? 'bite' : 'bites' }}:
              @for (title of shownTitles(); track $index; let last = $last) {
                <span [attr.lang]="langOf(title)" [attr.dir]="dirOf(langOf(title))">{{ title }}</span>{{ last ? (moreTitles() ? ' and ' + moreTitles() + ' more.' : '.') : ', ' }}
              }
            </li>
            <li>{{ barrierLine() }}</li>
            <li>{{ wordsLine() }}</li>
          </ol>
          @if (wordCount() > 0) {
            <a routerLink="/words/review" class="btn btn--secondary summary__review">Review my words</a>
          }
        </div>

        <app-barrier-map-view [map]="m" />
        @if (parts.current(); as part) {
          <p class="text-body-md">
            You finished part {{ part.index + 1 }} of {{ part.count }} of this text.
          </p>
        }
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

      <div class="action-bar">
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
          <a routerLink="/" class="btn btn--secondary">Back to Learn</a>
        } @else {
          <a routerLink="/" class="btn skeuo-amber">Back to Learn</a>
        }
        <button type="button" class="btn btn--secondary" (click)="restart()">Read this lesson again</button>
      </div>
    }
  `,
  styles: `
    :host {
      display: contents;
    }

    .lesson-map {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);

      h2 {
        margin: 0;
      }

      h2:focus {
        outline: none;
      }
    }

    .summary {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-2);
      padding-bottom: var(--space-4);
      border-bottom: 1px solid var(--outline-variant);

      h3 {
        margin: 0;
      }
    }

    .summary__lines {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding-inline-start: var(--space-4);
    }

    .lesson-map__error {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
      color: var(--error);
    }
  `,
})
export class LessonMap {
  private readonly flow = inject(LessonFlowService);
  private readonly announcer = inject(LiveAnnouncer);
  protected readonly parts = inject(LessonParts);
  protected readonly loading = signal(false);
  protected readonly nextError = signal<string | null>(null);
  private readonly notebook = inject(WordNotebook);
  protected readonly dirOf = dirOf;
  protected langOf(text: string) {
    return textLang(text);
  }

  // "This lesson in 3 lines": what the lesson covered, which barriers were passed, which words were kept.
  // It says what happened, never how much was learned (we cannot know that).
  protected readonly bites = computed(() => this.flow.lesson()?.sections.length ?? 0);
  protected readonly shownTitles = computed(() => (this.flow.lesson()?.sections ?? []).slice(0, 3).map((s) => s.title));
  protected readonly moreTitles = computed(() => Math.max(0, this.bites() - 3));
  protected readonly barrierLine = computed(() => {
    const entries = this.flow.entries();
    const cleared = [...new Set(entries.filter((e) => e.status === 'cleared').flatMap((e) => e.barriers))];
    const stillHard = entries.filter((e) => e.status === 'still-hard').length;
    const parts: string[] = [];
    if (cleared.length) parts.push(`You got past: ${cleared.map((b) => BARRIERS[b].label).join(', ')}.`);
    if (stillHard) parts.push(`${stillHard} ${stillHard === 1 ? 'bite is' : 'bites are'} still hard: it is marked on your map.`);
    return parts.length ? parts.join(' ') : 'No barrier this time: you understood every bite first time.';
  });
  protected readonly wordCount = computed(() => {
    const title = this.flow.lesson()?.title;
    return this.notebook.words().filter((w) => w.lessonTitle === title).length;
  });
  protected readonly wordsLine = computed(() => {
    const n = this.wordCount();
    return n === 0
      ? 'You did not look up any word. Choose a word while you read to keep it in Words.'
      : `${n} ${n === 1 ? 'word' : 'words'} from this lesson ${n === 1 ? 'is' : 'are'} in Words.`;
  });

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
