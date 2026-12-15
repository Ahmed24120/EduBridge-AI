import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { LessonFlowService } from '../../flow/lesson-flow.service';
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
  protected readonly isRecheck = computed(() => this.flow.phase() === 'recheck');
  protected readonly passed = computed(() => this.flow.phase() === 'passed');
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
    if (!q || this.passed()) return null;
    if (q.hint && !this.hintShown()) return 'text';
    const wrong = q.options.filter((o) => o.id !== q.correctOptionId);
    if (this.removedOptionId() === null && wrong.length >= 2) return 'remove';
    return null;
  });
  protected readonly dir = computed(() => (this.language() === 'ar' ? 'rtl' : 'ltr'));

  constructor() {
    afterNextRender(() => this.heading().nativeElement.focus({ preventScroll: true }));
  }

  protected choose(optionId: string): void {
    this.selected.set(optionId);
    this.missingAnswer.set(false);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const question = this.question();
    const choice = this.selected();
    if (!question || this.passed()) {
      return;
    }
    if (!choice) {
      this.missingAnswer.set(true);
      return;
    }

    this.flow.answer(choice);
    // The next screen depends on where the loop went (cleared / still hard announce themselves).
    switch (this.flow.phase()) {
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
}
