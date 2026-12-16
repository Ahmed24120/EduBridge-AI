import { WordBubbleHost } from '../../shared/words/word-bubble-host';
import { Component, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BreakpointObserver } from '@angular/cdk/layout';
import { map } from 'rxjs';
import { RouterLink } from '@angular/router';
import { LessonParts } from '../../core/lesson-parts';
import { BitesProgress } from '../../shared/bites-progress';
import { Icon } from '../../shared/icon/icon';
import { estimateMinutes } from '../../shared/reading-time';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { AdaptationView } from './adaptation-view';
import { LessonMap } from './lesson-map';
import { QuestionCard } from './question-card';
import { SectionResult } from './section-result';
import { SectionReader } from './section-reader';
import { ASK_COLUMN_QUERY, AskDock } from '../chat/ask-dock';
import { ContextBuilderService } from '../../core/context-builder.service';

/** /lesson: lesson title, progress, and the screen of the current loop phase. */
@Component({
  selector: 'app-lesson-page',
  imports: [
    SectionReader,
    QuestionCard,
    AdaptationView,
    SectionResult,
    LessonMap,
    WordBubbleHost,
    RouterLink,
    BitesProgress,
    Icon,
    AskDock,
  ],
  templateUrl: './lesson-page.html',
  styleUrl: './lesson-page.scss',
})
export class LessonPage {
  protected readonly flow = inject(LessonFlowService);
  /** "Part 2 of 5" when the lesson is one part of a long text. */
  protected readonly parts = inject(LessonParts);
  protected readonly part = this.parts.current;
  private readonly title = viewChild<ElementRef<HTMLElement>>('lessonTitle');
  /** Honest reading time of the current bite, from its text length. */
  protected readonly minutes = computed(() => {
    const section = this.flow.section();
    return section ? estimateMinutes(section.paragraphs) : null;
  });
  /** From 1024px the lesson plan is a column, always open; below, a closed « Lesson plan » panel. */
  protected readonly wide = toSignal(
    inject(BreakpointObserver).observe('(min-width: 1024px)').pipe(map((s) => s.matches)),
    { initialValue: false },
  );
  private readonly context = inject(ContextBuilderService);
  protected readonly dock = viewChild.required(AskDock);
  /** From 1280px the assistant is a column beside the text (PLAN-V3 §4.3). */
  protected readonly askColumn = toSignal(
    inject(BreakpointObserver).observe(ASK_COLUMN_QUERY).pipe(map((s) => s.matches)),
    { initialValue: false },
  );
  /** While a question waits for an answer, the assistant waits too (it must not give the answer). */
  protected readonly askPaused = computed(() => this.flow.phase() === 'check' || this.flow.phase() === 'recheck');
  /** What the assistant is about: the current bite, and the last wrong answer if there is one. */
  protected readonly askFocus = computed(() => (this.flow.lesson() ? this.context.active() : null));
  /** State of a bite in the plan: finished, the one being studied, or still to do. */
  protected biteState(index: number): 'done' | 'current' | 'todo' {
    const progress = this.flow.progress();
    if (!progress || this.flow.phase() === 'map') return 'done';
    const current = progress.current - 1;
    return index < current ? 'done' : index === current ? 'current' : 'todo';
  }
  /** One question component for check, re-check and the success feedback (keeps the chosen answer). */
  protected readonly showsQuestion = computed(() => {
    const phase = this.flow.phase();
    return phase === 'check' || phase === 'answered' || phase === 'recheck' || phase === 'passed';
  });

  constructor() {
    // A new part starts on the same page: move focus to its title so screen readers announce it.
    let lastId: string | null = null;
    effect(() => {
      const id = this.flow.lesson()?.id ?? null;
      if (lastId !== null && id !== null && id !== lastId) {
        queueMicrotask(() => this.title()?.nativeElement.focus());
      }
      lastId = id;
    });
  }
}
