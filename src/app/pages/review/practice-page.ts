import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MistakeNotebook, SavedMistake } from '../../core/mistake-notebook';
import { Icon } from '../../shared/icon/icon';
import { dirOf } from '../../shared/language';
import { textLangDir } from '../../shared/language-ui';
import { stableShuffle } from '../../shared/shuffle';

/**
 * /review/questions (v2.2): practise the questions answered wrongly, one card at a time.
 * The answers are mixed again (a new order each practice), the feedback is immediate, and a right
 * answer is a sober "Fixed!". Due questions first; if none is due, all of them can be practised.
 */
@Component({
  selector: 'app-practice-page',
  imports: [RouterLink, Icon],
  templateUrl: './practice-page.html',
  styleUrl: './practice-page.scss',
})
export class PracticePage {
  private readonly notebook = inject(MistakeNotebook);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly router = inject(Router);
  private readonly title = viewChild<ElementRef<HTMLElement>>('title');
  private readonly nextButton = viewChild<ElementRef<HTMLElement>>('nextButton');
  /** Each practice mixes the answers in a new order. */
  private readonly round = String(Date.now());

  protected readonly dirOf = dirOf;
  protected readonly langDir = textLangDir;
  protected readonly queue = signal<SavedMistake[]>([]);
  protected readonly index = signal(0);
  protected readonly chosen = signal<string | null>(null);
  protected readonly checked = signal(false);
  protected readonly missing = signal(false);
  protected readonly fixed = signal(0);

  protected readonly current = computed(() => this.queue()[this.index()] ?? null);
  protected readonly finished = computed(() => this.queue().length > 0 && this.index() >= this.queue().length);
  protected readonly options = computed(() => {
    const m = this.current();
    return m ? stableShuffle(m.question.options, `${m.id}|${this.round}`) : [];
  });
  protected readonly right = computed(() => {
    const m = this.current();
    return m !== null && this.chosen() === m.question.correctOptionId;
  });
  protected readonly chosenOption = computed(() => this.current()?.question.options.find((o) => o.id === this.chosen()) ?? null);

  constructor() {
    const due = this.notebook.due();
    const requested = inject(ActivatedRoute).snapshot.queryParamMap.get('item');
    const list = requested ? this.notebook.mistakes().filter(m => m.id === requested)
      : due.length ? due : this.notebook.mistakes();
    if (list.length === 0) {
      void this.router.navigate(['/review']);
      return;
    }
    this.queue.set(list);
  }

  protected choose(id: string): void {
    if (this.checked()) return;
    this.chosen.set(id);
    this.missing.set(false);
  }

  protected check(event: Event): void {
    event.preventDefault();
    const m = this.current();
    if (!m || this.checked()) return;
    if (!this.chosen()) {
      this.missing.set(true);
      return;
    }
    this.checked.set(true);
    this.notebook.answer(m.id, this.right(), Date.now(), this.chosen()!);
    if (this.right()) {
      this.fixed.update((n) => n + 1);
      void this.announcer.announce('Fixed! That is the right answer.');
    } else {
      const why = this.chosenOption()?.why ?? '';
      void this.announcer.announce(`Not yet. ${why} The right answer is marked. It will come back tomorrow.`.replace(/\s+/g, ' '));
    }
    setTimeout(() => this.nextButton()?.nativeElement.focus());
  }

  protected next(): void {
    this.index.update((i) => i + 1);
    this.chosen.set(null);
    this.checked.set(false);
    this.missing.set(false);
    void this.announcer.announce(this.finished() ? 'Practice finished.' : `Question ${this.index() + 1} of ${this.queue().length}.`);
    setTimeout(() => this.title()?.nativeElement.focus());
  }
}
