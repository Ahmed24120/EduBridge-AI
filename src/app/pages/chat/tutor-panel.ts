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
import { AiError, NETWORK_MESSAGE } from '../../core/ai-api';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { CourseStore, fileHash } from '../../core/course-store';
import { TextExtractor, fileProblem } from '../../core/text-extractor';
import { Icon } from '../../shared/icon/icon';
import { ConnectivityService } from '../../core/connectivity.service';
import { HelpLanguageService } from '../../core/help-language.service';
import { MistakeNotebook } from '../../core/mistake-notebook';
import { ContextualTutorRequest, Extraction, MAX_ATTACHMENT_CHARS, Question } from '../../shared/models';
import { clearWordLanguage, dirOf } from '../../shared/language';
import { textLangDir } from '../../shared/language-ui';
import { stableShuffle } from '../../shared/shuffle';

type Mode = ContextualTutorRequest['responseMode'];

@Component({
  selector: 'app-tutor-panel',
  imports: [SectionAudio, Icon],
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
  /** Offline mode: the prepared guide of a demo still answers; every other question needs the AI. */
  protected readonly net = inject(ConnectivityService).offline;
  protected readonly aiBlocked = computed(() => this.net() && this.focus().lesson.source !== 'demo');
  /** The online AI is really used for a demo only when the student chose it AND there is a connection. */
  protected readonly aiOn = computed(() => this.online() && !this.net());
  protected readonly askOffline = 'Ask needs internet. You can read your earlier conversations.';
  protected readonly message = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly langDir = textLangDir;
  protected readonly dirOf = dirOf;
  /** The language of one reply field: the asked language, unless the words clearly say the other Latin one. */
  protected langOf(text: string | null | undefined, asked: string): string {
    return (asked === 'en' || asked === 'fr') && text ? (clearWordLanguage(text) ?? asked) : asked;
  }
  /** v3 (PLAN-V3 §4.4.6): the last 60 exchanges are shown; « Show earlier » adds 60 more. */
  protected readonly shown = linkedSignal({ source: () => this.thread().id, computation: () => 60 });
  protected readonly visibleTurns = computed(() => this.thread().turns.slice(-this.shown()));
  protected readonly earlier = computed(() => Math.max(0, this.thread().turns.length - this.shown()));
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

  // ---------- v3: a photo or PDF attached to ONE question (PLAN-V3 §4.4.5) ----------
  private readonly extractor = inject(TextExtractor);
  private readonly courses = inject(CourseStore);
  private readonly announcer = inject(LiveAnnouncer);
  /** The read file, used by the next question only, then removed. */
  protected readonly attached = signal<{ file: File; extraction: Extraction; added: boolean } | null>(null);
  protected readonly attaching = signal(false);
  protected readonly attachError = signal('');

  protected pickFile(input: HTMLInputElement): void {
    if (!this.attaching() && !this.busy() && !this.net()) input.click();
  }

  protected async attach(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.attachError.set('');
    const problem = fileProblem(file);
    if (problem) {
      this.attachError.set(problem);
      void this.announcer.announce(problem);
      return;
    }
    this.attaching.set(true);
    void this.announcer.announce('Reading your file.');
    try {
      const extraction = await this.extractor.extract(file);
      this.attached.set({ file, extraction, added: false });
      void this.announcer.announce(
        `${file.name} attached. It is used for your next question only.` +
          (extraction.text.length > MAX_ATTACHMENT_CHARS ? ' Only its beginning is sent.' : ''),
      );
    } catch (error) {
      const message = error instanceof AiError ? error.message : NETWORK_MESSAGE;
      this.attachError.set(message);
      void this.announcer.announce(message);
    } finally {
      this.attaching.set(false);
    }
  }

  protected detach(): void {
    const name = this.attached()?.file.name;
    this.attached.set(null);
    if (name) void this.announcer.announce(`${name} removed.`);
  }

  /** The attached file joins the course, with the text already read (no new AI use). */
  protected async addToCourse(): Promise<void> {
    const item = this.attached();
    if (!item || item.added) return;
    try {
      const { status } = await this.courses.add({
        name: item.file.name.slice(0, 200) || 'Document',
        type: 'notes',
        hash: await fileHash(item.file),
        language: item.extraction.language ?? this.focus().lesson.language,
        text: item.extraction.text,
        truncated: item.extraction.truncated,
      });
      this.attached.set({ ...item, added: true });
      void this.announcer.announce(status === 'duplicate' ? 'This file is already in your course.' : 'Added to your course.');
    } catch {
      this.attachError.set('This file could not be added to your course.');
    }
  }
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
    if (this.busy() || !message.trim() || this.aiBlocked()) return;
    this.failed.set(null);
    const thread = this.thread();
    const original = this.focus();
    const item = this.notebook.records().find((m) => m.id === original.item?.id);
    const focus = { ...original, item: item ?? original.item };
    const online = this.aiOn();
    const language = this.help.language();
    const attachment = this.attached();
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
        attachment ? { name: attachment.file.name, text: attachment.extraction.text } : undefined,
      );
      const saved = this.store.append(thread, {
        message: message.trim(),
        reply,
        language,
        offline: focus.lesson.source === 'demo' && !online && !attachment,
        at: Date.now(),
        attachment: attachment?.file.name.slice(0, 200),
      });
      // For this question only.
      if (this.attached() === attachment) this.attached.set(null);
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
