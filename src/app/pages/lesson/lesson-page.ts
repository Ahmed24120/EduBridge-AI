import { WordBubbleHost } from '../../shared/words/word-bubble-host';
import { Component, computed, inject } from '@angular/core';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { AdaptationView } from './adaptation-view';
import { LessonMap } from './lesson-map';
import { QuestionCard } from './question-card';
import { SectionResult } from './section-result';
import { SectionReader } from './section-reader';

/** /lesson: lesson title, progress, and the screen of the current loop phase. */
@Component({
  selector: 'app-lesson-page',
  imports: [SectionReader, QuestionCard, AdaptationView, SectionResult, LessonMap, WordBubbleHost],
  templateUrl: './lesson-page.html',
  styleUrl: './lesson-page.scss',
})
export class LessonPage {
  protected readonly flow = inject(LessonFlowService);
  protected readonly progressText = computed(() => {
    const p = this.flow.progress();
    return p ? `Section ${p.current} of ${p.total}` : '';
  });
  /** One question component for check, re-check and the success feedback (keeps the chosen answer). */
  protected readonly showsQuestion = computed(() => {
    const phase = this.flow.phase();
    return phase === 'check' || phase === 'recheck' || phase === 'passed';
  });
  protected readonly progressPercent = computed(() => {
    const p = this.flow.progress();
    return p ? (p.current / p.total) * 100 : 0;
  });
}
