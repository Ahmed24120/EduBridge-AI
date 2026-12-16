import { Component, ElementRef, afterNextRender, computed, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { ConnectivityService } from '../../core/connectivity.service';
import { ContextBuilderService } from '../../core/context-builder.service';
import { SpeechService } from '../../core/speech.service';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { BARRIERS } from '../../shared/barriers';
import { Icon } from '../../shared/icon/icon';
import { BARRIER_TYPES, BarrierType } from '../../shared/models';
import { WordText } from '../../shared/words/word-text';
import { ReadingView, SectionAudio } from './section-audio';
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

  private readonly tutor = inject(ContextBuilderService);
  protected readonly connection = inject(ConnectivityService);
  /** Offline: only a simpler version that is already prepared can be shown. */
  protected readonly simplifyBlocked = computed(() => this.connection.offline() && !this.simple());
  /** "View" above the text: Original, Simple explanation or Key ideas (reading, then what Listen reads). */
  protected readonly view = linkedSignal<ReadingView>(() => {
    this.flow.section();
    return 'original';
  });
  protected readonly simplified = linkedSignal(() => {
    this.flow.section();
    return '';
  });
  protected readonly preparing = signal(false);
  protected readonly issue = signal('');
  protected readonly simple = computed(
    () => this.flow.section()?.adaptations.VOCABULARY?.paragraphs.join('\n\n') || this.simplified(),
  );
  protected readonly ideas = computed(() => this.flow.section()?.keyTerms ?? []);

  constructor() {
    // A new section: move focus to its title so screen readers start there.
    afterNextRender(() => this.heading().nativeElement.focus({ preventScroll: true }));
  }

  protected async chooseView(view: ReadingView): Promise<void> {
    const section = this.flow.section();
    const lesson = this.flow.lesson();
    this.issue.set('');
    if (view === 'simple' && this.simplifyBlocked()) return;
    if (view === 'simple' && !this.simple() && section && lesson) {
      this.preparing.set(true);
      try {
        const reply = await this.tutor.send(
          { lesson, sectionId: section.id },
          crypto.randomUUID(),
          'Explain the main ideas in this section in simpler words.',
          lesson.language,
          'explain',
          [],
          false,
        );
        if (section !== this.flow.section()) return;
        this.simplified.set(reply.answer);
      } catch {
        this.issue.set('We could not prepare a simpler explanation. The original is still here.');
        return;
      } finally {
        this.preparing.set(false);
      }
    }
    this.view.set(view);
  }

  protected chooseReason(reason: BarrierType): void {
    this.flow.notUnderstood(reason);
  }
}
