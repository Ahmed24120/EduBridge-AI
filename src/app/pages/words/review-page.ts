import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SavedWord, WordNotebook } from '../../core/word-notebook';
import { Icon } from '../../shared/icon/icon';
import { dirOf } from '../../shared/language';
import { textLang } from '../../shared/language-ui';

/**
 * /words/review: cards "Do you remember?". The student sees the word, tries to remember, shows the
 * answer, then says "Yes, I remember" or "Not yet". Retrieving a word works better than reading it again.
 * Words that are due come first; if none is due, all the words can be practised.
 */
@Component({
  selector: 'app-review-page',
  imports: [RouterLink, Icon],
  templateUrl: './review-page.html',
  styleUrl: './review-page.scss',
})
export class ReviewPage {
  private readonly notebook = inject(WordNotebook);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly router = inject(Router);
  private readonly title = viewChild<ElementRef<HTMLElement>>('title');
  private readonly answerBox = viewChild<ElementRef<HTMLElement>>('answerBox');
  /** Words answered "Not yet" come back once more at the end of the same review. */
  private readonly retried = new Set<string>();

  protected readonly dirOf = dirOf;
  protected titleLang(title: string) {
    return textLang(title);
  }
  protected readonly practice: boolean;
  protected readonly queue = signal<SavedWord[]>([]);
  protected readonly index = signal(0);
  protected readonly revealed = signal(false);
  protected readonly remembered = signal(0);
  protected readonly again = signal(0);

  protected readonly current = computed(() => this.queue()[this.index()] ?? null);
  protected readonly finished = computed(() => this.index() >= this.queue().length);
  protected readonly position = computed(() => `Card ${Math.min(this.index() + 1, this.queue().length)} of ${this.queue().length}`);
  protected readonly total = computed(() => new Set(this.queue().map((w) => w.id)).size);

  constructor() {
    const due = this.notebook.due();
    this.practice = due.length === 0;
    const words = due.length ? due : this.notebook.words();
    if (words.length === 0) {
      void this.router.navigate(['/words']);
      return;
    }
    this.queue.set(words);
  }

  protected reveal(): void {
    const word = this.current();
    if (!word) return;
    this.revealed.set(true);
    const answer = [word.translation, word.meaning].filter(Boolean).join('. ');
    void this.announcer.announce(`Answer: ${answer}`);
    setTimeout(() => this.answerBox()?.nativeElement.focus());
  }

  protected answer(remembered: boolean): void {
    const word = this.current();
    if (!word) return;
    this.notebook.answer(word.id, remembered);
    const firstTime = !this.retried.has(word.id);
    if (remembered) {
      if (firstTime) this.remembered.update((n) => n + 1);
    } else if (firstTime) {
      this.again.update((n) => n + 1);
      this.retried.add(word.id);
      this.queue.update((queue) => [...queue, word]);
    }
    this.revealed.set(false);
    this.index.update((i) => i + 1);
    const next = this.current();
    void this.announcer.announce(
      next ? `${this.position()}. ${next.text}` : 'Review finished.',
    );
    setTimeout(() => this.title()?.nativeElement.focus());
  }
}
