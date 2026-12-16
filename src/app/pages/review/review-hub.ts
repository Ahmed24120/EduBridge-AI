import { SectionAudio } from '../lesson/section-audio';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TutorPanel } from '../chat/tutor-panel';
import { ContextBuilderService, TutorFocus } from '../../core/context-builder.service';
import { Conversations } from '../../core/conversations';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { historyOf, MistakeNotebook, revisionStatus, SavedMistake } from '../../core/mistake-notebook';
import { WordNotebook } from '../../core/word-notebook';
import { Icon } from '../../shared/icon/icon';
import { dirOf } from '../../shared/language';
import { textLangDir } from '../../shared/language-ui';

/** /review (v2.2): what to practise again — the questions answered wrongly, and the words looked up. */
@Component({
  selector: 'app-review-hub',
  imports: [RouterLink, Icon, TutorPanel, SectionAudio],
  templateUrl: './review-hub.html',
  styleUrl: './review-hub.scss',
})
export class ReviewHub {
  private readonly mistakesStore = inject(MistakeNotebook);
  private readonly words = inject(WordNotebook);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly now = Date.now();

  protected readonly dirOf = dirOf;
  protected readonly langDir = textLangDir;
  protected readonly mistakes = this.mistakesStore.mistakes;
  protected readonly dueQuestions = computed(() => this.mistakesStore.dueCount(this.now));
  private readonly context = inject(ContextBuilderService);
  private readonly conversations = inject(Conversations);
  protected readonly focus = signal<TutorFocus | null>(null);
  protected readonly previous = computed(() => this.conversations.all().find(t=>t.itemId===this.focus()?.item?.id));

  protected openTutor(m: SavedMistake): void {
    this.focus.set(this.focus()?.item?.id === m.id ? null : this.context.revision(m));
  }

  protected readonly storageFailed = this.mistakesStore.storageFailed;
  protected readonly revisionStatus = revisionStatus;
  protected readonly groups = computed(() => [
    {title: 'Questions to revisit', items: this.mistakes().filter(m => !m.streak)},
    {title: 'Successfully corrected', items: this.mistakes().filter(m => m.streak > 0)},
  ]);
  protected readonly difficult = computed(() => [...new Set(this.groups()[0].items.map(m => m.sectionTitle))]);

  protected attempts(m: SavedMistake) {
    return historyOf(m).map(attempt => {
      const question = attempt.variant ?? m.question;
      const choice = question.options.find(o => o.id === attempt.optionId);
      return { ...attempt, choice, question, date: new Date(attempt.at).toLocaleString() };
    });
  }

  protected readonly wordCount = this.words.count;
  protected readonly dueWords = computed(() => this.words.dueCount(this.now));
  /** One primary action: questions first, then words. */
  protected readonly primary = computed<'questions' | 'words' | null>(() =>
    this.mistakes().length ? 'questions' : this.wordCount() ? 'words' : null,
  );

  protected status(m: SavedMistake): string {
    if (m.dueAt <= this.now) return 'Ready to practise';
    const days = Math.ceil((m.dueAt - this.now) / 86_400_000);
    return `Next practice in ${days} ${days === 1 ? 'day' : 'days'}`;
  }

  protected remove(m: SavedMistake): void {
    this.mistakesStore.remove(m.id);
    void this.announcer.announce('Question removed from your review.');
  }
}
