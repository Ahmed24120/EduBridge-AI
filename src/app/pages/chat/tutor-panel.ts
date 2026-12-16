import { SectionAudio } from '../lesson/section-audio';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  Injector,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ContextBuilderService, TutorFocus } from '../../core/context-builder.service';
import { Conversation, Conversations } from '../../core/conversations';
import { AiError } from '../../core/ai-api';
import { HelpLanguageService } from '../../core/help-language.service';
import { MistakeNotebook } from '../../core/mistake-notebook';
import { ContextualTutorRequest, Question } from '../../shared/models';
import { clearWordLanguage, dirOf } from '../../shared/language';
import { textLangDir } from '../../shared/language-ui';
import { stableShuffle } from '../../shared/shuffle';

type Mode = ContextualTutorRequest['responseMode'];

@Component({
  selector: 'app-tutor-panel',
  imports: [SectionAudio],
  templateUrl: './tutor-panel.html',
})
export class TutorPanel {
  readonly focus = input.required<TutorFocus>();
  readonly previous = input<Conversation>();
  readonly updated = output<Conversation>();
  protected readonly store = inject(Conversations);
  protected readonly help = inject(HelpLanguageService);
  private readonly lifecycle = inject(DestroyRef);
  private readonly context = inject(ContextBuilderService);
  private readonly notebook = inject(MistakeNotebook);
  protected readonly thread = linkedSignal(() => this.previous() ?? this.store.start(this.focus()));
  protected readonly online = signal(false);
  protected readonly message = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly langDir = textLangDir;
  protected readonly dirOf = dirOf;
  /** The language of one reply field: the asked language, unless the words clearly say the other Latin one. */
  protected langOf(text: string | null | undefined, asked: string): string {
    return (asked === 'en' || asked === 'fr') && text ? (clearWordLanguage(text) ?? asked) : asked;
  }
  protected readonly exercise = computed(() => this.thread().turns.at(-1)?.reply.exercise);
  protected readonly options = computed(() => {
    const q = this.exercise();
    return q ? stableShuffle(q.options, q.id) : [];
  });
  protected readonly attempted = computed(() => {
    const q = this.exercise();
    return (
      q &&
      this.notebook
        .records()
        .find((m) => m.id === this.thread().itemId)
        ?.attempts?.find((a) => a.variant?.id === q.id)
    );
  });
  protected readonly choice = signal('');
  private readonly injector = inject(Injector);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly field = viewChild<ElementRef<HTMLTextAreaElement>>('field');

  /** Enter sends; Shift + Enter keeps the normal new line. */
  protected enter(event: Event): void {
    const key = event as KeyboardEvent;
    if (key.shiftKey || key.isComposing) return;
    event.preventDefault();
    void this.ask(this.focus().item ? 'revision' : 'lesson', this.message());
  }
  protected readonly actions = [
    { mode: 'explain', label: 'Explain differently' },
    { mode: 'example', label: 'Give me an example' },
    { mode: 'test', label: 'Test me again' },
  ] as const;

  /** The question that failed, for « Try again » (PLAN-V3 §4.7: an error always leaves an action). */
  protected readonly failed = signal<{ mode: Mode; message: string } | null>(null);

  protected retry(): void {
    const failed = this.failed();
    if (failed) void this.ask(failed.mode, failed.message);
  }

  protected async ask(mode: Mode, message: string): Promise<void> {
    if (this.busy() || !message.trim()) return;
    this.failed.set(null);
    const thread = this.thread();
    const original = this.focus();
    const item = this.notebook.records().find((m) => m.id === original.item?.id);
    const focus = { ...original, item: item ?? original.item };
    const online = this.online();
    const language = this.help.language();
    this.busy.set(true);
    this.error.set('');
    try {
      const recent = thread.turns.map((t) => ({ message: t.message, answer: t.reply.answer }));
      const reply = await this.context.send(
        focus,
        thread.id,
        message.trim(),
        language,
        mode,
        recent,
        online,
      );
      const saved = this.store.append(thread, {
        message: message.trim(),
        reply,
        language,
        offline: focus.lesson.source === 'demo' && !online,
        at: Date.now(),
      });
      if (this.lifecycle.destroyed || thread.id !== this.thread().id) return;
      this.thread.set(saved);
      this.updated.emit(saved);
      this.message.set('');
      this.choice.set('');
      // Show the new answer and keep the cursor in the field for the next question.
      afterNextRender(
        () => {
          const last = (this.host.nativeElement as HTMLElement).querySelector('[data-last]');
          last?.scrollIntoView?.({ block: 'nearest' });
          if (this.field() && document.activeElement === this.field()?.nativeElement) return;
          this.field()?.nativeElement.focus({ preventScroll: true });
        },
        { injector: this.injector },
      );
    } catch (error) {
      this.error.set(
        error instanceof AiError ? error.message : 'The tutor could not answer. Please try again.',
      );
      this.failed.set({ mode, message });
    } finally {
      this.busy.set(false);
    }
  }

  protected check(q: Question): void {
    const item = this.focus().item;
    if (!item || !this.choice() || this.attempted()) return;
    this.notebook.answer(
      item.id,
      this.choice() === q.correctOptionId,
      Date.now(),
      this.choice(),
      q,
    );
  }
}
