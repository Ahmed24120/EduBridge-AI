import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { WordNotebook, reviewStatus } from '../../core/word-notebook';
import { Icon } from '../../shared/icon/icon';
import { dirOf } from '../../shared/language';
import { textLang } from '../../shared/language-ui';

/** /words: the words the student looked up while reading, with a way to review them. */
@Component({
  selector: 'app-words-page',
  imports: [RouterLink, Icon],
  templateUrl: './words-page.html',
  styleUrl: './words-page.scss',
})
export class WordsPage {
  protected readonly notebook = inject(WordNotebook);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly now = Date.now();

  protected readonly dirOf = dirOf;
  /** A lesson title keeps its own language and direction (it can be Arabic next to English words). */
  protected titleLang(title: string) {
    return textLang(title);
  }
  protected readonly words = this.notebook.words;
  protected readonly due = computed(() => this.notebook.dueCount(this.now));
  protected readonly summary = computed(() => {
    const total = this.notebook.count();
    const due = this.due();
    const words = `${total} ${total === 1 ? 'word' : 'words'}`;
    if (due === 0) return `${words}. Nothing is due, you can still practise.`;
    return `${words}. ${due} ${due === 1 ? 'is' : 'are'} ready to review.`;
  });

  protected status(word: Parameters<typeof reviewStatus>[0]): string {
    return reviewStatus(word, this.now);
  }

  protected remove(id: string, text: string): void {
    this.notebook.remove(id);
    void this.announcer.announce(`${text} removed from your words.`);
  }
}
