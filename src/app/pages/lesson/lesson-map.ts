import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { AiError, PART_NEEDS_INTERNET } from '../../core/ai-api';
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
              @if (understood().length) {
                You understood:
                @for (title of shownUnderstood(); track $index; let last = $last) {
                  <span [attr.lang]="langOf(title)" [attr.dir]="dirOf(langOf(title))">{{ title }}</span>{{ last ? (moreUnderstood() ? ' and ' + moreUnderstood() + ' more.' : '.') : ', ' }}
                }
              } @else {
                This time no bite was clear yet, and that is okay: each one is marked so you can come back.
              }
            </li>
            <li>
              @if (helped(); as text) {
                {{ text }}
              }
              @if (hard().length) {
                Still hard:
                @for (title of hard(); track $index; let last = $last) {
                  <span [attr.lang]="langOf(title)" [attr.dir]="dirOf(langOf(title))">{{ title }}</span>{{ last ? '.' : ', ' }}
                }
                It is in Insights, so you can come back to it.
              }
              @if (!helped() && !hard().length) {
                No barrier this time: you understood every bite first time.
              }
            </li>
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
          <p id="next-error" class="inline-error lesson-map__error text-label-lg">
            <app-icon name="error" size="24px" />
            {{ message }}
            @if (message === partNeedsInternet) {
              <a routerLink="/review">Go to Review</a>
            }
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

  `,
})
export class LessonMap {
  private readonly flow = inject(LessonFlowService);
  private readonly announcer = inject(LiveAnnouncer);
  protected readonly parts = inject(LessonParts);
  protected readonly loading = signal(false);
  protected readonly nextError = signal<string | null>(null);
  protected readonly partNeedsInternet = PART_NEEDS_INTERNET;
  private readonly notebook = inject(WordNotebook);
  protected readonly dirOf = dirOf;
  protected langOf(text: string) {
    return textLang(text);
  }

  // "This lesson in 3 lines": what the lesson covered, which barriers were passed, which words were kept.
  // It says what happened, never how much was learned (we cannot know that).
  /** Bites understood (first time or after another explanation), in order. */
  protected readonly understood = computed(() =>
    this.flow.entries().filter((e) => e.status !== 'still-hard').map((e) => e.sectionTitle),
  );
  protected readonly shownUnderstood = computed(() => this.understood().slice(0, 3));
  protected readonly moreUnderstood = computed(() => Math.max(0, this.understood().length - 3));
  /** Which ways of explaining helped (last barrier of each cleared bite). */
  protected readonly helped = computed(() => {
    const cleared = [
      ...new Set(this.flow.entries().filter((e) => e.status === 'cleared').flatMap((e) => e.barriers.slice(-1))),
    ];
    return cleared.length ? `Another explanation helped: ${cleared.map((b) => BARRIERS[b].label).join(', ')}.` : '';
  });
  protected readonly hard = computed(() =>
    this.flow.entries().filter((e) => e.status === 'still-hard').map((e) => e.sectionTitle),
  );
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
    return part && part.index + 1 < part.count ? `Continue with part ${part.index + 2} of ${part.count}` : 'Continue with the next lesson';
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
        error instanceof AiError && error.kind === 'offline'
          ? PART_NEEDS_INTERNET
          : error instanceof AiError
            ? error.message
            : 'The AI service is not available right now. Please try again later.';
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
