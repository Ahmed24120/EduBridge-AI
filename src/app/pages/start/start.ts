import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BarrierMapStore } from '../../core/barrier-map.store';
import { AiError } from '../../core/ai-api';
import { LessonAnalyzer } from '../../core/lesson-analyzer';
import { TextExtractor, fileProblem } from '../../core/text-extractor';
import { Icon } from '../../shared/icon/icon';
import { HelpLanguageService } from '../../core/help-language.service';
import { DEMO_LESSONS } from '../../demo/demo-lessons';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { detectLanguage } from '../../shared/language';
import { LessonLanguage, MAX_LESSON_CHARS, MAX_SOURCE_CHARS } from '../../shared/models';

interface LanguageChoice {
  value: LessonLanguage;
  label: string;
  dir: 'ltr' | 'rtl';
}

@Component({
  selector: 'app-start',
  imports: [RouterLink, Icon],
  templateUrl: './start.html',
  styleUrl: './start.scss',
})
export class Start {
  private readonly announcer = inject(LiveAnnouncer);
  private readonly analyzer = inject(LessonAnalyzer);
  private readonly flow = inject(LessonFlowService);
  private readonly router = inject(Router);
  private readonly extractor = inject(TextExtractor);

  private readonly textarea = viewChild.required<ElementRef<HTMLTextAreaElement>>('lessonText');
  private readonly demoList = viewChild.required<ElementRef<HTMLElement>>('demoList');

  protected readonly maxChars = MAX_SOURCE_CHARS;
  protected readonly maxCharsLabel = MAX_SOURCE_CHARS.toLocaleString('en');
  protected readonly demoLessons = DEMO_LESSONS;
  protected readonly savedMap = inject(BarrierMapStore).load();
  protected readonly languages: LanguageChoice[] = [
    { value: 'en', label: 'English', dir: 'ltr' },
    { value: 'fr', label: 'Français', dir: 'ltr' },
    { value: 'ar', label: 'العربية', dir: 'rtl' },
  ];

  protected readonly text = signal('');
  /** Set only when the student corrects the detected language. */
  private readonly chosenTextLanguage = signal<LessonLanguage | null>(null);
  /** Language of the text: found from its letters and words, unless the student corrected it. */
  protected readonly textLanguage = computed(
    () => this.chosenTextLanguage() ?? detectLanguage(this.text()) ?? 'en',
  );
  /** "My language": for translations and explanations (stored for the next visits). */
  protected readonly help = inject(HelpLanguageService);
  /** Problem with the text itself (empty, too short): shown under the field. */
  protected readonly fieldError = signal<string | null>(null);
  /** The AI service could not prepare the lesson: shown in a card with the demo lessons as a way out. */
  protected readonly serviceError = signal<string | null>(null);
  protected readonly busy = signal(false);
  /** A PDF or photo is being read. */
  protected readonly importing = signal(false);
  /** Problem with the chosen file (type, size, no text, service down): shown under the import buttons. */
  protected readonly importError = signal<string | null>(null);
  /** Set after a file was read: the student must check the text (blurry photos, handwriting). */
  protected readonly imported = signal<{ truncated: boolean } | null>(null);
  /** A file is dragged over the text box. */
  protected readonly dragging = signal(false);

  protected readonly count = computed(() => this.text().length);
  protected readonly textDir = computed(() => (this.textLanguage() === 'ar' ? 'rtl' : 'ltr'));
  protected readonly describedBy = computed(
    () =>
      'lesson-hint lesson-count' + (this.imported() ? ' import-note' : '') + (this.fieldError() ? ' lesson-error' : ''),
  );

  /** Last threshold announced (0, 90 or 100 %), so the counter is not read at every key press. */
  private announcedLevel = 0;

  protected onInput(event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.text.set(value);
    if (!value.trim()) {
      this.chosenTextLanguage.set(null);
      this.imported.set(null);
    }
    if (this.fieldError() && value.trim()) {
      this.fieldError.set(null);
    }
    this.announceLimit(value.length);
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy() || this.importing()) {
      return;
    }
    if (!this.text().trim()) {
      this.showFieldError('Paste some lesson text first.');
      return;
    }
    // Until long texts are split into parts (step 23), one analysis takes one chapter.
    if (this.text().trim().length > MAX_LESSON_CHARS) {
      this.showFieldError(
        `This text is too long for one lesson. Keep one part of it (up to ${MAX_LESSON_CHARS.toLocaleString('en')} characters), then start.`,
      );
      return;
    }

    this.fieldError.set(null);
    this.serviceError.set(null);
    this.busy.set(true);
    void this.announcer.announce('Preparing your lesson. This can take up to a minute.');
    try {
      const lesson = await this.analyzer.analyze(this.text(), this.textLanguage());
      this.flow.start(lesson);
      await this.router.navigate(['/lesson']);
    } catch (error) {
      if (error instanceof AiError && error.kind === 'too-short') {
        this.showFieldError(error.message);
      } else {
        const message =
          error instanceof AiError ? error.message : 'The AI service is not available right now. You can still use a demo lesson.';
        this.serviceError.set(message);
        void this.announcer.announce(`We couldn't prepare this lesson. ${message}`);
      }
    } finally {
      this.busy.set(false);
    }
  }

  /** Opens the file (or camera) picker, unless something is already running. */
  protected pick(input: HTMLInputElement): void {
    if (!this.busy() && !this.importing()) {
      input.click();
    }
  }

  protected onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // the same file can be chosen again
    if (file) {
      void this.importFile(file);
    }
  }

  protected onDragOver(event: DragEvent): void {
    if (!hasFiles(event)) return; // dragged text keeps the normal behaviour of the text box
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    const area = event.currentTarget as HTMLElement;
    if (!area.contains(event.relatedTarget as Node | null)) {
      this.dragging.set(false);
    }
  }

  protected onDrop(event: DragEvent): void {
    if (!hasFiles(event)) return;
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files[0];
    if (file) {
      void this.importFile(file);
    }
  }

  /** PDF or photo → its text in the text box, where the student checks and edits it. */
  protected async importFile(file: File): Promise<void> {
    if (this.busy() || this.importing()) {
      return;
    }
    this.importError.set(null);
    this.serviceError.set(null);
    this.fieldError.set(null);
    const problem = fileProblem(file);
    if (problem) {
      this.showImportError(problem);
      return;
    }

    this.importing.set(true);
    void this.announcer.announce('Reading your file. This can take up to a minute.');
    try {
      const extraction = await this.extractor.extract(file);
      this.text.set(extraction.text);
      this.chosenTextLanguage.set(extraction.language);
      this.imported.set({ truncated: extraction.truncated });
      this.announcedLevel = this.levelOf(extraction.text.length);
      const textarea = this.textarea().nativeElement;
      textarea.value = extraction.text;
      textarea.setSelectionRange(0, 0);
      textarea.scrollTop = 0;
      textarea.focus();
      void this.announcer.announce(
        'The text of your file is in the box. Check the text before you continue: blurry photos or handwriting can be misread.' +
          (extraction.truncated ? ` Only the first ${this.maxCharsLabel} characters were kept.` : ''),
      );
    } catch (error) {
      this.showImportError(
        error instanceof AiError ? error.message : 'The AI service is not available right now. You can paste the text instead.',
      );
    } finally {
      this.importing.set(false);
    }
  }

  private showImportError(message: string): void {
    this.importError.set(message);
    void this.announcer.announce(message);
  }

  private showFieldError(message: string): void {
    this.fieldError.set(message);
    this.textarea().nativeElement.focus();
  }

  protected startDemo(id: string): void {
    if (this.flow.startDemo(id)) {
      void this.router.navigate(['/lesson']);
    }
  }

  protected chooseTextLanguage(language: LessonLanguage): void {
    this.chosenTextLanguage.set(language);
  }

  protected languageName(code: LessonLanguage): string {
    return this.languages.find((l) => l.value === code)?.label ?? code;
  }

  protected focusDemos(): void {
    this.demoList().nativeElement.querySelector('button')?.focus();
  }

  private levelOf(length: number): number {
    return length >= this.maxChars ? 100 : length >= this.maxChars * 0.9 ? 90 : 0;
  }

  private announceLimit(length: number): void {
    const level = this.levelOf(length);
    if (level > this.announcedLevel) {
      this.announcer.announce(
        level === 100
          ? `Character limit reached: ${this.maxCharsLabel} characters.`
          : `90 percent of the character limit used.`,
      );
    }
    this.announcedLevel = level;
  }
}

/** True when the drag carries files (not selected text). */
function hasFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files');
}
