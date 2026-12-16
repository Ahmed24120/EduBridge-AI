import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AiError } from '../../core/ai-api';
import { CourseDoc, CourseStore, DOC_TYPES, DOC_TYPE_LABELS, DocType, fileHash } from '../../core/course-store';
import { ImportQueue, QueueItem, TOO_MANY } from '../../core/import-queue';
import { ConnectivityService } from '../../core/connectivity.service';
import { ResumePoint, ResumeStore } from '../../core/resume-store';
import { DEMO_LESSONS } from '../../demo/demo-lessons';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { documentLessons } from '../../core/study-document';
import { LessonParts } from '../../core/lesson-parts';
import { TextExtractor, fileProblem } from '../../core/text-extractor';
import { Icon } from '../../shared/icon/icon';
import { HelpLanguageService } from '../../core/help-language.service';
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
  private readonly parts = inject(LessonParts);
  private readonly router = inject(Router);
  private readonly extractor = inject(TextExtractor);
  /** v3: up to 9 files read two at a time, and the course that keeps them on this device. */
  protected readonly queue = inject(ImportQueue);
  /** Offline mode: the draft stays, but starting or importing needs internet (saved and demo lessons open instead). */
  protected readonly offline = inject(ConnectivityService).offline;
  protected readonly demoLessons = DEMO_LESSONS;
  private readonly flow = inject(LessonFlowService);
  protected readonly resume: ResumePoint | null = inject(ResumeStore).load();
  protected readonly needsInternet = 'Needs internet. You can open a saved lesson or a demo lesson instead.';
  protected readonly courses = inject(CourseStore);
  protected readonly docTypes = DOC_TYPES;
  protected readonly typeLabels = DOC_TYPE_LABELS;
  protected readonly tooMany = TOO_MANY;
  /** The documents of the current course, grouped by type (Lesson, Exam, Exercises, Notes). */
  protected readonly courseGroups = computed(() => {
    const docs = this.courses.current()?.documents ?? [];
    return DOC_TYPES.map((type) => ({ type, docs: docs.filter((d) => d.type === type) })).filter((g) => g.docs.length);
  });
  /** The course document whose text is in the box: the lesson is linked to it (the helper searches the course). */
  private readonly linkedDoc = signal<string | null>(null);

  private readonly textarea = viewChild.required<ElementRef<HTMLTextAreaElement>>('lessonText');

  protected readonly maxChars = MAX_SOURCE_CHARS;
  protected readonly maxCharsLabel = MAX_SOURCE_CHARS.toLocaleString('en');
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

  protected readonly choices = computed(() => documentLessons(this.text()));
  protected readonly lessonIndex = signal(0);
  protected readonly count = computed(() => this.text().length);
  /** Longer than one lesson: it will be studied in parts of at most MAX_LESSON_CHARS characters. */
  protected readonly isLong = computed(() => this.text().trim().length > MAX_LESSON_CHARS);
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
    this.lessonIndex.set(0);
    if (!value.trim()) {
      this.chosenTextLanguage.set(null);
      this.imported.set(null);
      this.linkedDoc.set(null);
    }
    if (this.fieldError() && value.trim()) {
      this.fieldError.set(null);
    }
    this.announceLimit(value.length);
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    await this.begin();
  }

  /** V3-9: an exam or exercises document → the usual loop on it (questions, kind corrections, no grade). */
  protected async practice(doc: CourseDoc): Promise<void> {
    if (this.busy() || this.importing()) return;
    this.openDoc(doc);
    await this.begin();
  }

  protected practiceLabel(doc: CourseDoc): string {
    return doc.type === 'exam' ? 'Practice this exam' : 'Practice these exercises';
  }

  /** A saved lesson or a demo lesson: no internet needed. */
  protected continueSaved(point: ResumePoint): void {
    if (this.flow.lesson()?.id !== point.lesson.id) this.flow.resume(point);
    void this.router.navigate(['/lesson']);
  }

  protected openDemo(id: string): void {
    if (this.flow.startDemo(id)) void this.router.navigate(['/lesson']);
  }

  private async begin(): Promise<void> {
    if (this.offline()) {
      void this.announcer.announce(this.needsInternet);
      return;
    }
    if (this.busy() || this.importing()) {
      return;
    }
    if (!this.text().trim()) {
      this.showFieldError('Paste some lesson text first.');
      return;
    }

    this.fieldError.set(null);
    this.serviceError.set(null);
    this.busy.set(true);
    void this.announcer.announce(
      this.isLong()
        ? 'Your text is long, so it will be studied in parts. Preparing the first part. This can take up to a minute.'
        : 'Preparing your lesson. This can take up to a minute.',
    );
    try {
      await this.parts.start(this.text(), this.textLanguage(), 0, this.lessonIndex(), this.linkedDoc() ?? undefined);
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
    if (!this.busy() && !this.importing() && !this.offline()) {
      input.click();
    }
  }

  protected onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = ''; // the same file can be chosen again
    this.receive(files);
  }

  /** One file: read now, its text goes in the box (as before). Several: the visible queue. */
  private receive(files: File[]): void {
    if (!files.length || this.busy() || this.importing() || this.offline()) return;
    if (files.length === 1 && !this.queue.items().length) {
      void this.importFile(files[0]);
      return;
    }
    this.importError.set(null);
    this.queue.add(files);
    const added = this.queue.items().length;
    void this.announcer.announce(
      this.queue.notice() ||
        `${added} ${added === 1 ? 'file' : 'files'} in the list.` + (this.queue.leftOut().length ? ' ' + TOO_MANY : ''),
    );
  }

  /** Reads the waiting files, two at a time; the result is announced once. */
  protected async readFiles(): Promise<void> {
    if (this.queue.running()) return;
    if (this.offline()) {
      void this.announcer.announce(this.needsInternet);
      return;
    }
    void this.announcer.announce('Reading your files. This can take a few minutes.');
    await this.queue.start();
    const paused = this.queue.paused();
    void this.announcer.announce(paused || this.progressText());
  }

  protected progressText(): string {
    return `${this.queue.readyCount()} of ${this.queue.items().length} ready`;
  }

  protected stateLabel(item: QueueItem): string {
    return { waiting: 'Waiting', reading: 'Reading…', ready: 'Ready', error: 'Not read' }[item.state];
  }

  protected size(bytes: number): string {
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  protected typeOf(event: Event): DocType {
    return (event.target as HTMLSelectElement).value as DocType;
  }

  /** A document of the course → its text in the box; « Start this lesson » then works as usual. */
  protected openDoc(doc: CourseDoc | undefined): void {
    if (!doc || this.busy() || this.importing()) return;
    this.showText(doc.text, doc.language, doc.truncated);
    this.linkedDoc.set(doc.id);
    void this.announcer.announce(`${doc.name} is in the text box. Check it, then start the lesson.`);
  }

  protected docById(id: string | undefined): CourseDoc | undefined {
    return this.courses.current()?.documents.find((d) => d.id === id);
  }

  protected async removeDoc(doc: CourseDoc): Promise<void> {
    await this.courses.removeDocument(doc.id);
    if (this.linkedDoc() === doc.id) this.linkedDoc.set(null);
    void this.announcer.announce(`${doc.name} removed from this course.`);
  }

  protected newCourse(): void {
    this.courses.newCourse();
    this.queue.clearDone();
    void this.announcer.announce('The next files will start a new course. Your other course is kept.');
  }

  protected chooseCourse(event: Event): void {
    this.courses.select((event.target as HTMLSelectElement).value);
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
    this.receive(Array.from(event.dataTransfer?.files ?? []));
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
      this.showText(extraction.text, extraction.language, extraction.truncated);
      this.linkedDoc.set(await this.keep(file, extraction));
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

  /** Puts a read text in the box, at the top, with focus, for the student to check. */
  private showText(text: string, language: LessonLanguage | null, truncated: boolean): void {
    this.text.set(text);
    this.lessonIndex.set(0);
    this.chosenTextLanguage.set(language);
    this.imported.set({ truncated });
    this.announcedLevel = this.levelOf(text.length);
    const textarea = this.textarea().nativeElement;
    textarea.value = text;
    textarea.setSelectionRange(0, 0);
    textarea.scrollTop = 0;
    textarea.focus();
  }

  /** A single imported file also joins the current course (so « Add more files » adds to it). */
  private async keep(
    file: File,
    extraction: { text: string; language: LessonLanguage | null; truncated: boolean },
  ): Promise<string | null> {
    try {
      const { doc } = await this.courses.add({
        name: file.name.slice(0, 200) || 'Document',
        type: 'lesson',
        hash: await fileHash(file),
        language: extraction.language ?? this.textLanguage(),
        text: extraction.text,
        truncated: extraction.truncated,
      });
      return doc.id;
    } catch {
      return null; // the lesson still works without the course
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

  protected chooseTextLanguage(language: LessonLanguage): void {
    this.chosenTextLanguage.set(language);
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
