import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, ElementRef, afterNextRender, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { stableShuffle } from '../../shared/shuffle';
import { WordText } from '../../shared/words/word-text';
import { Icon } from '../../shared/icon/icon';

/** CHECK / RE-CHECK phase: one question as large radio cards, then the success feedback. */
@Component({
  selector: 'app-question-card',
  imports: [Icon, WordText],
  templateUrl: './question-card.html',
  styleUrl: './question-card.scss',
})
export class QuestionCard {
  protected readonly flow = inject(LessonFlowService);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly nextButton = viewChild<ElementRef<HTMLButtonElement>>('nextButton');

  protected readonly selected = signal<string | null>(null);
  protected readonly missingAnswer = signal(false);

  protected readonly question = this.flow.question;
  /** The answers in a stable mixed order (the right one is not always first). */
  protected readonly displayOptions = computed(() => {
    const q = this.question();
    return q ? stableShuffle(q.options, q.id) : [];
  });
  protected readonly isRecheck = computed(() => this.flow.phase() === 'recheck');
  protected readonly passed = computed(() => this.flow.phase() === 'passed');
  /** v2.2 quiz: the feedback of one answered question is shown. */
  protected readonly answered = computed(() => this.flow.phase() === 'answered');
  /** v2.2 quiz mode (several questions in the bite), not for re-checks. */
  protected readonly quizMode = computed(() => !this.isRecheck() && (this.flow.quiz()?.active ?? false));
  protected readonly quizPosition = computed(() => {
    const quiz = this.flow.quiz();
    return quiz ? { current: Math.min(quiz.index + 1, quiz.questions.length), total: quiz.questions.length } : null;
  });
  /** The last answer of the quiz (for the feedback of the "answered" phase). */
  protected readonly lastAnswer = computed(() => this.flow.quiz()?.answers.at(-1) ?? null);
  protected readonly chosenOption = computed(() => {
    const q = this.question();
    const answer = this.lastAnswer();
    return q && answer ? (q.options.find((o) => o.id === answer.optionId) ?? null) : null;
  });
  protected readonly rightCount = computed(() => this.flow.quiz()?.answers.filter((a) => a.correct).length ?? 0);
  protected readonly isLastQuizQuestion = computed(() => {
    const p = this.quizPosition();
    return p !== null && p.current === p.total;
  });
  /** The answers can no longer change (feedback shown or bite passed). */
  protected readonly locked = computed(() => this.passed() || this.answered());
  protected readonly isLastSection = computed(() => {
    const p = this.flow.progress();
    return p !== null && p.current === p.total;
  });
  protected readonly language = computed(() => this.flow.lesson()?.language ?? 'en');

  // ---------- Progressive hints (DESIGN.md §3 `hint`) ----------
  // 1) the question's written hint, if it has one; 2) one wrong answer is removed (only while 2 answers stay).
  // A hint is not a mistake and is not a barrier signal.
  protected readonly hintShown = signal(false);
  protected readonly removedOptionId = signal<string | null>(null);
  protected readonly nextHint = computed<'text' | 'remove' | null>(() => {
    const q = this.question();
    if (!q || this.locked()) return null;
    if (q.hint && !this.hintShown()) return 'text';
    const wrong = q.options.filter((o) => o.id !== q.correctOptionId);
    if (this.removedOptionId() === null && wrong.length >= 2) return 'remove';
    return null;
  });
  protected readonly dir = computed(() => (this.language() === 'ar' ? 'rtl' : 'ltr'));

  constructor() {
    afterNextRender(() => this.heading().nativeElement.focus({ preventScroll: true }));
    // A new quiz question in the same screen: clear the answer and the hints, and start from its title.
    let lastId: string | undefined;
    effect(() => {
      const id = this.question()?.id;
      if (lastId !== undefined && id !== lastId) {
        untracked(() => {
          this.selected.set(null);
          this.missingAnswer.set(false);
          this.hintShown.set(false);
          this.removedOptionId.set(null);
        });
        setTimeout(() => this.heading().nativeElement.focus({ preventScroll: true }));
      }
      lastId = id;
    });
  }

  protected choose(optionId: string): void {
    this.selected.set(optionId);
    this.missingAnswer.set(false);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const question = this.question();
    const choice = this.selected();
    if (!question || this.locked()) {
      return;
    }
    if (!choice) {
      this.missingAnswer.set(true);
      return;
    }

    this.flow.answer(choice);
    // The next screen depends on where the loop went (cleared / still hard announce themselves).
    switch (this.flow.phase()) {
      case 'answered': {
        const right = this.lastAnswer()?.correct ?? false;
        const why = this.chosenOption()?.why;
        this.announcer.announce(right ? 'Right!' : `Not this one. ${why ?? ''} The right answer is marked.`.trim());
        setTimeout(() => this.nextButton()?.nativeElement.focus());
        break;
      }
      case 'passed':
        this.announcer.announce('Correct! You understood this bite.');
        // Wait for the success banner to render, then move focus to its button.
        setTimeout(() => this.nextButton()?.nativeElement.focus());
        break;
      case 'adapt':
        this.announcer.announce("Not quite. That's useful: let's look at this part another way.");
        break;
    }
  }

  protected showHint(): void {
    const q = this.question();
    const kind = this.nextHint();
    if (!q || !kind) return;
    if (kind === 'text') {
      this.hintShown.set(true);
      void this.announcer.announce(`Hint: ${q.hint}`);
      return;
    }
    // Remove a wrong answer the student has not chosen, if there is one.
    const wrong = q.options.filter((o) => o.id !== q.correctOptionId);
    const removed = wrong.find((o) => o.id !== this.selected()) ?? wrong[0];
    this.removedOptionId.set(removed.id);
    if (this.selected() === removed.id) this.selected.set(null);
    void this.announcer.announce(`One wrong answer removed: ${removed.text}`);
  }

  protected next(): void {
    this.flow.next();
  }

  /** v2.2 quiz: after the feedback, the next question, or the end of the quiz. */
  protected nextQuestion(): void {
    this.flow.nextQuestion();
    if (this.flow.phase() === 'passed') {
      const total = this.quizPosition()?.total ?? 0;
      this.announcer.announce(`All ${total} right! You understood this bite.`);
      setTimeout(() => this.nextButton()?.nativeElement.focus());
    }
  }
}
