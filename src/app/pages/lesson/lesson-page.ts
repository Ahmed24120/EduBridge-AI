import { Component, computed, inject } from '@angular/core';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { SectionReader } from './section-reader';

/** /lesson: lesson title, progress, and the screen of the current loop phase. */
@Component({
  selector: 'app-lesson-page',
  imports: [SectionReader],
  templateUrl: './lesson-page.html',
  styleUrl: './lesson-page.scss',
})
export class LessonPage {
  protected readonly flow = inject(LessonFlowService);
  protected readonly progressText = computed(() => {
    const p = this.flow.progress();
    return p ? `Section ${p.current} of ${p.total}` : '';
  });
  protected readonly progressPercent = computed(() => {
    const p = this.flow.progress();
    return p ? (p.current / p.total) * 100 : 0;
  });
}
