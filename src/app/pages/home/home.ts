import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ResumePoint, ResumeStore } from '../../core/resume-store';
import { MistakeNotebook } from '../../core/mistake-notebook';
import { WordNotebook } from '../../core/word-notebook';
import { estimateMinutes } from '../../shared/reading-time';
import { textLangDir } from '../../shared/language-ui';
import { DEMO_LESSONS } from '../../demo/demo-lessons';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { dirOf } from '../../shared/language';
import { LessonLanguage } from '../../shared/models';
import { Icon } from '../../shared/icon/icon';
import { IconName } from '../../shared/icon/icons';

const LANGUAGE_NAMES: Record<LessonLanguage, string> = { en: 'English', fr: 'Français', ar: 'العربية' };

/** Learn (/): bring your own lesson, or pick a demo lesson. One primary action. */
@Component({
  selector: 'app-home',
  imports: [RouterLink, Icon],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  private readonly flow = inject(LessonFlowService);
  private readonly router = inject(Router);
  private readonly resumeStore = inject(ResumeStore);

  /** The lesson the student can continue (saved on this device), if any. */
  protected readonly resume: ResumePoint | null = this.resumeStore.load();
  protected readonly dirOf = dirOf;
  protected readonly langDir = textLangDir;
  /** Words due for review now (Words, this device). */
  protected readonly dueWords = inject(WordNotebook).dueCount();
  /** Questions answered wrongly that are due for practice (v2.2). */
  protected readonly dueQuestions = inject(MistakeNotebook).dueCount();
  /**
   * ONE next action (DESIGN.md §5, screen 1): continue the lesson in progress, else review the words
   * that are due, else start a lesson. Only that action is the primary button.
   */
  protected readonly next: 'continue' | 'review' | 'start' = this.resume
    ? 'continue'
    : this.dueWords + this.dueQuestions > 0
      ? 'review'
      : 'start';
  /** The last bite the student finished in the lesson in progress (null at the first bite). */
  protected readonly lastFinished = this.resume?.entries.at(-1)?.sectionTitle ?? null;
  /** Reading time of all the words left (not 1 minute per bite, which would add up too much). */
  protected readonly minutesLeft = this.resume
    ? estimateMinutes(this.resume.lesson.sections.slice(this.resume.sectionIndex).flatMap((s) => s.paragraphs))
    : 0;

  protected readonly demoLessons = DEMO_LESSONS;

  /** v4 (DESIGN.md « Verre réduit »): the loop in 3 cards. The tone is the colour of the icon's pill. */
  protected readonly steps: readonly { title: string; text: string; icon: IconName; tone: 'amber' | 'mint' | 'coral' }[] = [
    {
      title: 'Paste or import',
      text: 'Paste a text, or import a PDF or a photo, in English, French or Arabic. Or pick a demo lesson.',
      icon: 'upload-file',
      tone: 'amber',
    },
    {
      title: 'Check & re-explain',
      text: 'Short questions find the part that is hard. A wrong answer is a clue, not a grade: that part comes back another way.',
      icon: 'lightbulb',
      tone: 'mint',
    },
    {
      title: 'Review, even offline',
      text: 'Your mistakes and words come back after 1, 3 and 7 days. What is saved on this device opens without internet.',
      icon: 'replay',
      tone: 'coral',
    },
  ];

  protected languageName(code: LessonLanguage): string {
    return LANGUAGE_NAMES[code];
  }

  /** Goes back into the lesson: in the same visit exactly where it was, after a reload at the start of the bite. */
  protected continueLesson(point: ResumePoint): void {
    if (this.flow.lesson()?.id !== point.lesson.id) {
      this.flow.resume(point);
    }
    void this.router.navigate(['/lesson']);
  }

  protected startDemo(id: string): void {
    if (this.flow.startDemo(id)) {
      void this.router.navigate(['/lesson']);
    }
  }
}
