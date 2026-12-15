import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DEMO_LESSONS } from '../../demo/demo-lessons';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { LessonLanguage } from '../../shared/models';
import { Icon } from '../../shared/icon/icon';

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

  protected readonly demoLessons = DEMO_LESSONS;

  protected readonly steps = [
    { title: 'Read', text: 'Paste a lesson or pick a demo. Choose any word you want to understand.' },
    { title: 'Check', text: 'Answer one short question per bite. A wrong answer is a clue, not a grade.' },
    {
      title: 'Adapt',
      text: 'EduBridge guesses what got in the way (the words, the language, a missing step or too much at once) and shows that part again in another way.',
    },
    { title: 'Track', text: 'A new question checks if the barrier is gone. Your barrier map shows what was hard and what you cleared.' },
  ];

  protected languageName(code: LessonLanguage): string {
    return LANGUAGE_NAMES[code];
  }

  protected startDemo(id: string): void {
    if (this.flow.startDemo(id)) {
      void this.router.navigate(['/lesson']);
    }
  }
}
