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
        this.announcer.announce('Correct! You understood this section.');
        // Wait for the success banner to render, then move focus to its button.
        setTimeout(() => this.nextButton()?.nativeElement.focus());
        break;
      case 'adapt':
        this.announcer.announce("Not quite. That's useful: let's look at this part another way.");
        break;
    }
  }

  protected next(): void {
    this.flow.next();
  }
}
