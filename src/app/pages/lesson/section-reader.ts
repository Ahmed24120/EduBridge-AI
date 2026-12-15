import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { BARRIERS } from '../../shared/barriers';
import { Icon } from '../../shared/icon/icon';
import { BARRIER_TYPES, BarrierType } from '../../shared/models';
import { segmentParagraphs } from './segment';

/** READ phase: section text with clickable hard words, "I didn't get this" + reasons, and the check button. */
@Component({
  selector: 'app-section-reader',
  imports: [Icon],
  templateUrl: './section-reader.html',
  styleUrl: './section-reader.scss',
})
export class SectionReader {
  protected readonly flow = inject(LessonFlowService);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  protected readonly reasons = BARRIER_TYPES.map((type) => BARRIERS[type]);
  protected readonly reasonsOpen = signal(false);

  protected readonly language = computed(() => this.flow.lesson()?.language ?? 'en');
  protected readonly dir = computed(() => (this.language() === 'ar' ? 'rtl' : 'ltr'));
  protected readonly paragraphs = computed(() => {
    const section = this.flow.section();
    return section ? segmentParagraphs(section.paragraphs, section.keyTerms) : [];
  });
  protected readonly marked = computed(() => new Set(this.flow.state()?.markedWords ?? []));

  constructor() {
    // A new section: move focus to its title so screen readers start there.
    afterNextRender(() => this.heading().nativeElement.focus({ preventScroll: true }));
  }

  protected toggleWord(term: string): void {
    this.flow.toggleWord(term);
  }

  protected chooseReason(reason: BarrierType): void {
    this.flow.notUnderstood(reason);
  }
}
