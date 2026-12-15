import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { TemplatePortal } from '@angular/cdk/portal';
import { Injectable, TemplateRef, ViewContainerRef, computed, inject, signal } from '@angular/core';
import { AiError } from '../../core/ai-api';
import { ExplainService } from '../../core/explain.service';
import { HelpLanguageService } from '../../core/help-language.service';
import { WordNotebook } from '../../core/word-notebook';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { ExplainKind, Explanation, LessonLanguage } from '../models';

export interface BubbleRequest {
  kind: ExplainKind;
  text: string;
  context: string;
  textLanguage: LessonLanguage;
  /** For a word: its sentence, for "Explain this sentence". */
  sentence?: string;
}

/** One page of the bubble. Choosing a word inside the bubble adds a page ("Back" removes it). */
export interface BubblePage {
  request: BubbleRequest;
  helpLanguage: LessonLanguage;
  status: 'loading' | 'ready' | 'error';
  explanation: Explanation | null;
  error: string;
  /** For a word with a translation, the meaning is shown on demand (it is a separate DETECT signal). */
  meaningShown: boolean;
}

/**
 * The single word bubble (DESIGN.md §5, screen 3): a non-modal CDK overlay next to the chosen word.
 * Escape or "Close" closes it and puts the focus back on the word. Only one bubble is open at a time.
 * The bubble's template lives in <app-word-bubble-host>, so this service imports no component.
 */
@Injectable({ providedIn: 'root' })
export class WordBubbleService {
  private readonly overlay = inject(Overlay);
  private readonly explainer = inject(ExplainService);
  private readonly help = inject(HelpLanguageService);
  private readonly flow = inject(LessonFlowService);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly notebook = inject(WordNotebook);

  private template: { ref: TemplateRef<unknown>; container: ViewContainerRef } | null = null;
  private ref: OverlayRef | null = null;
  private origin: HTMLElement | null = null;
  private readonly pages = signal<BubblePage[]>([]);
  private hintGiven = false;

  readonly page = computed(() => this.pages().at(-1) ?? null);
  readonly canGoBack = computed(() => this.pages().length > 1);

  /** Called once by <app-word-bubble-host>. */
  register(ref: TemplateRef<unknown>, container: ViewContainerRef): void {
    this.template = { ref, container };
  }

  isOpen(): boolean {
    return this.ref !== null;
  }

  /** The element the bubble belongs to (to close it when that text disappears). */
  isFrom(element: Element): boolean {
    return this.origin !== null && element.contains(this.origin);
  }

  /** Said once, the first time a student moves onto a word with the keyboard. */
  keyboardHint(): void {
    if (this.hintGiven) return;
    this.hintGiven = true;
    void this.announcer.announce('Use the left and right arrow keys to move between words. Press Enter to explain a word.');
  }

  open(anchor: HTMLElement, request: BubbleRequest): void {
    if (!this.template) return;
    const inside = this.ref?.overlayElement.contains(anchor) ?? false;
    if (!inside) {
      this.close(false);
      this.origin = anchor;
      this.ref = this.overlay.create({
        positionStrategy: this.overlay
          .position()
          .flexibleConnectedTo(anchor)
          .withPositions([
            { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 8 },
            { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -8 },
            { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 8 },
          ])
          .withFlexibleDimensions(false)
          .withPush(true)
          .withViewportMargin(8),
        scrollStrategy: this.overlay.scrollStrategies.reposition(),
        width: 'min(360px, calc(100vw - 16px))',
        direction: 'ltr',
      });
      this.ref.attach(new TemplatePortal(this.template.ref, this.template.container));
      this.ref.keydownEvents().subscribe((event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          this.close(true);
        }
      });
      this.ref.outsidePointerEvents().subscribe(() => this.close(false));
      this.pages.set([]);
    }
    this.push(request);
  }

  back(): void {
    if (this.pages().length > 1) this.pages.update((pages) => pages.slice(0, -1));
  }

  /** Closes the bubble; with `restoreFocus` the focus goes back to the chosen word. */
  close(restoreFocus: boolean): void {
    const origin = this.origin;
    this.ref?.dispose();
    this.ref = null;
    this.origin = null;
    this.pages.set([]);
    if (restoreFocus && origin?.isConnected) origin.focus();
  }

  showMeaning(): void {
    const page = this.page();
    if (!page?.explanation) return;
    this.update(page, { meaningShown: true });
    this.flow.lookUp(page.request.text, 'meaning');
  }

  explainSentence(): void {
    const page = this.page();
    const sentence = page?.request.sentence;
    if (!page || !sentence) return;
    this.push({ kind: 'passage', text: sentence, context: page.request.context, textLanguage: page.request.textLanguage });
  }

  retry(): void {
    const page = this.page();
    if (page) this.load(page);
  }

  private push(request: BubbleRequest): void {
    const helpLanguage = this.help.language();
    const translated = request.textLanguage !== helpLanguage;
    const page: BubblePage = {
      request,
      helpLanguage,
      status: 'loading',
      explanation: null,
      error: '',
      // Without a translation, or for a passage, the meaning is what the student asked for.
      meaningShown: !translated || request.kind === 'passage',
    };
    this.pages.update((pages) => [...pages, page]);
    // DETECT (b): a translation points to LANGUAGE, a meaning to VOCABULARY, a sentence to LANGUAGE.
    this.flow.lookUp(request.text, request.kind === 'passage' ? 'sentence' : translated ? 'translation' : 'meaning');
    this.load(page);
  }

  private load(page: BubblePage): void {
    this.update(page, { status: 'loading', error: '' });
    const { kind, text, context, textLanguage } = page.request;
    this.explainer.explain({ kind, text, context, textLanguage, helpLanguage: page.helpLanguage }).then(
      (explanation) => {
        // A word the student asked about goes to "Words" (this device only), even if the bubble was closed meanwhile.
        if (kind === 'word') {
          this.notebook.add({
            text,
            textLanguage,
            helpLanguage: page.helpLanguage,
            translation: explanation.translation,
            meaning: explanation.meaning,
            lessonTitle: this.flow.lesson()?.title ?? '',
          });
        }
        if (!this.update(page, { status: 'ready', explanation })) return;
        const first = explanation.translation ?? explanation.meaning;
        void this.announcer.announce(`${text}: ${first}`);
      },
      (error: unknown) => {
        const message = error instanceof AiError ? error.message : 'Explanations need the AI service right now.';
        if (this.update(page, { status: 'error', error: message })) void this.announcer.announce(message);
      },
    );
  }

  /** Replaces a page by an updated copy; false if the page is gone (bubble closed or "Back"). */
  private update(page: BubblePage, changes: Partial<BubblePage>): boolean {
    const pages = this.pages();
    const i = pages.findIndex((p) => p.request === page.request);
    if (i < 0) return false;
    const next = [...pages];
    next[i] = { ...pages[i], ...changes };
    this.pages.set(next);
    return true;
  }
}
