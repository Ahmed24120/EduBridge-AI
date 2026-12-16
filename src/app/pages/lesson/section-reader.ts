import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { SpeechService } from '../../core/speech.service';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { BARRIERS } from '../../shared/barriers';
import { Icon } from '../../shared/icon/icon';
import { BARRIER_TYPES, BarrierType } from '../../shared/models';
import { WordText } from '../../shared/words/word-text';
import { SectionAudio } from './section-audio';
import { segmentParagraphs } from './segment';

/** READ phase: section text with clickable hard words, "I didn't get this" + reasons, and the check button. */
@Component({
  selector: 'app-section-reader',
  imports: [Icon, WordText, SectionAudio],
  templateUrl: './section-reader.html',
  styleUrl: './section-reader.scss',
})
export class SectionReader {
  protected readonly flow = inject(LessonFlowService);
  protected readonly speech = inject(SpeechService);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  protected readonly reasons = BARRIER_TYPES.map((type) => BARRIERS[type]);
  protected readonly reasonsOpen = signal(false);

  protected readonly language = computed(() => this.flow.lesson()?.language ?? 'en');
  protected readonly dir = computed(() => (this.language() === 'ar' ? 'rtl' : 'ltr'));
  /** Key of this bite's voice (read aloud), to highlight the paragraph being read. */
  protected readonly speechKey = computed(() => `bite-${this.flow.lesson()?.id}-${this.flow.section()?.id ?? ''}`);
  /** The bite's key terms (from the lesson data): a short list to look out for while reading. */
  protected readonly keyTerms = computed(() => (this.flow.section()?.keyTerms ?? []).slice(0, 6));
  protected readonly plainParagraphs = computed(() => this.flow.section()?.paragraphs ?? []);
  protected readonly paragraphs = computed(() => {
    const section = this.flow.section();
    return section ? segmentParagraphs(section.paragraphs, section.keyTerms) : [];
  });

  constructor() {
    // A new section: move focus to its title so screen readers start there.
    afterNextRender(() => this.heading().nativeElement.focus({ preventScroll: true }));
  }

  protected chooseReason(reason: BarrierType): void {
    this.flow.notUnderstood(reason);
  }
}
