import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BarrierMapStore } from '../../core/barrier-map.store';
import { AiError } from '../../core/ai-api';
import { LessonAnalyzer } from '../../core/lesson-analyzer';
import { HelpLanguageService } from '../../core/help-language.service';
import { DEMO_LESSONS } from '../../demo/demo-lessons';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { detectLanguage } from '../../shared/language';
import { LessonLanguage, MAX_LESSON_CHARS } from '../../shared/models';

interface LanguageChoice {
  value: LessonLanguage;
  label: string;
  dir: 'ltr' | 'rtl';
}

@Component({
  selector: 'app-start',
  imports: [RouterLink],
  templateUrl: './start.html',
  styleUrl: './start.scss',
})
export class Start {
  private readonly announcer = inject(LiveAnnouncer);
  private readonly analyzer = inject(LessonAnalyzer);
  private readonly flow = inject(LessonFlowService);
  private readonly router = inject(Router);

  private readonly textarea = viewChild.required<ElementRef<HTMLTextAreaElement>>('lessonText');
  private readonly demoList = viewChild.required<ElementRef<HTMLElement>>('demoList');

  protected readonly maxChars = MAX_LESSON_CHARS;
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

  protected readonly count = computed(() => this.text().length);
  protected readonly textDir = computed(() => (this.textLanguage() === 'ar' ? 'rtl' : 'ltr'));
  protected readonly describedBy = computed(
    () => 'lesson-hint lesson-count' + (this.fieldError() ? ' lesson-error' : ''),
  );

  /** Last threshold announced (0, 90 or 100 %), so the counter is not read at every key press. */
  private announcedLevel = 0;

  protected onInput(event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.text.set(value);
    if (!value.trim()) {
      this.chosenTextLanguage.set(null);
    }
    if (this.fieldError() && value.trim()) {
      this.fieldError.set(null);
    }
    this.announceLimit(value.length);
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) {
      return;
    }
    if (!this.text().trim()) {
      this.showFieldError('Paste some lesson text first.');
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

  private announceLimit(length: number): void {
    const level = length >= this.maxChars ? 100 : length >= this.maxChars * 0.9 ? 90 : 0;
    if (level > this.announcedLevel) {
      this.announcer.announce(
        level === 100
          ? `Character limit reached: ${this.maxChars} characters.`
          : `90 percent of the character limit used.`,
      );
    }
    this.announcedLevel = level;
  }
}
