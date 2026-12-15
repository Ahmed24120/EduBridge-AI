import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BarrierMapStore } from '../../core/barrier-map.store';
import { LessonAnalyzer } from '../../core/lesson-analyzer';
import { DEMO_LESSONS } from '../../demo/demo-lessons';
import { LessonFlowService } from '../../flow/lesson-flow.service';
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
  protected readonly language = signal<LessonLanguage>('en');
  protected readonly emptyError = signal(false);
  protected readonly serviceError = signal(false);
  protected readonly busy = signal(false);

  protected readonly count = computed(() => this.text().length);
  protected readonly textDir = computed(() => (this.language() === 'ar' ? 'rtl' : 'ltr'));
  protected readonly describedBy = computed(
    () => 'lesson-hint lesson-count' + (this.emptyError() ? ' lesson-error' : ''),
  );

  /** Last threshold announced (0, 90 or 100 %), so the counter is not read at every key press. */
  private announcedLevel = 0;

  protected onInput(event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.text.set(value);
    if (value.trim()) {
      this.emptyError.set(false);
    }
    this.announceLimit(value.length);
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) {
      return;
    }
    if (!this.text().trim()) {
      this.emptyError.set(true);
      this.textarea().nativeElement.focus();
      return;
    }

    this.serviceError.set(false);
    this.busy.set(true);
    try {
      const lesson = await this.analyzer.analyze(this.text(), this.language());
      this.flow.start(lesson);
      await this.router.navigate(['/lesson']);
    } catch {
      this.serviceError.set(true);
      this.announcer.announce("We couldn't prepare this lesson right now. You can use a demo lesson instead.");
    } finally {
      this.busy.set(false);
    }
  }

  protected startDemo(id: string): void {
    if (this.flow.startDemo(id)) {
      void this.router.navigate(['/lesson']);
    }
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
