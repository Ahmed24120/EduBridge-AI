import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { TemplatePortal } from '@angular/cdk/portal';
import { DOCUMENT } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  ViewContainerRef,
  afterNextRender,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { dirOf } from '../language';
import { Icon } from '../icon/icon';
import { LESSON_LANGUAGES, LessonLanguage, MAX_EXPLAIN_CHARS } from '../models';
import { BubbleRequest } from './word-bubble.service';
import { WordBubbleService } from './word-bubble.service';
import { WordText } from './word-text';

const NAMES: Record<LessonLanguage, string> = { en: 'English', fr: 'Français', ar: 'العربية' };

/**
 * Holds the template of the word bubble; WordBubbleService shows it in a CDK overlay next to the word.
 * Put once on a screen that has words (the lesson page).
 */
@Component({
  selector: 'app-word-bubble-host',
  imports: [Icon, WordText],
  template: `
    <ng-template #bubble>
      @if (svc.page(); as page) {
        <div
          #box
          class="bubble reading-surface"
          role="dialog"
          aria-modal="false"
          aria-labelledby="bubble-word"
          tabindex="-1"
          (keydown)="onKeydown($event)"
        >
          <div class="bubble__bar">
            @if (svc.canGoBack()) {
              <button type="button" class="bubble__btn" (click)="back()">
                <app-icon name="arrow-back" class="icon-directional" />
                Back
              </button>
            }
            <button type="button" class="bubble__btn bubble__close" (click)="svc.close(true)">
              <app-icon name="close" />
              Close
            </button>
          </div>

          <p
            id="bubble-word"
            class="bubble__word"
            [class.bubble__word--passage]="page.request.kind === 'passage'"
            [attr.lang]="page.request.textLanguage"
            [attr.dir]="dirOf(page.request.textLanguage)"
          >
            {{ page.request.text }}
          </p>

          @switch (page.status) {
            @case ('loading') {
              <p class="bubble__muted">Looking it up…</p>
            }
            @case ('error') {
              <p class="bubble__error"><app-icon name="error" /> {{ page.error }}</p>
              <button type="button" class="bubble__btn" (click)="svc.retry()">Try again</button>
            }
            @case ('ready') {
              @if (page.explanation; as e) {
                @if (e.translation) {
                  <p class="bubble__label">
                    <app-icon name="translate" />
                    In <span [attr.lang]="e.language">{{ names[e.language] }}</span>
                  </p>
                  <p class="bubble__text" [attr.lang]="e.language" [attr.dir]="dirOf(e.language)">
                    <app-word-text [text]="e.translation" [lang]="e.language" />
                  </p>
                }
                @if (page.meaningShown) {
                  <p class="bubble__label">{{ page.request.kind === 'word' ? 'Meaning here' : 'In simple words' }}</p>
                  <p #meaning class="bubble__text" tabindex="-1" [attr.lang]="e.language" [attr.dir]="dirOf(e.language)">
                    <app-word-text [text]="e.meaning" [lang]="e.language" />
                  </p>
                } @else {
                  <button type="button" class="bubble__btn" aria-expanded="false" (click)="showMeaning()">
                    What it means here
                  </button>
                }
              }
            }
          }

          @if (page.request.kind === 'word' && page.request.sentence && page.request.sentence !== page.request.text) {
            <button type="button" class="bubble__btn" (click)="svc.explainSentence()">Explain this sentence</button>
          }
        </div>
      }
    </ng-template>

    <ng-template #selectionButton>
      <button type="button" class="btn skeuo-surface" (mousedown)="$event.preventDefault()" (click)="explainSelection()">
        Explain this
      </button>
    </ng-template>
  `,
  styleUrl: './word-bubble-host.scss',
})
export class WordBubbleHost {
  protected readonly svc = inject(WordBubbleService);
  protected readonly names = NAMES;
  protected readonly dirOf = dirOf;
  private readonly template = viewChild.required<TemplateRef<unknown>>('bubble');
  private readonly box = viewChild<ElementRef<HTMLElement>>('box');
  private readonly meaning = viewChild<ElementRef<HTMLElement>>('meaning');
  private readonly selectionTemplate = viewChild.required<TemplateRef<unknown>>('selectionButton');
  private readonly overlay = inject(Overlay);
  private readonly document = inject(DOCUMENT);
  private readonly container = inject(ViewContainerRef);
  private focusMeaning = false;
  private selectionRef: OverlayRef | null = null;
  private pendingSelection: { anchor: HTMLElement; request: BubbleRequest } | null = null;
  private selectionTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(() => this.svc.register(this.template(), this.container));

    // Several words selected with the mouse or a finger → an "Explain this" button next to them.
    const onSelection = () => {
      clearTimeout(this.selectionTimer);
      this.selectionTimer = setTimeout(() => this.checkSelection(), 250);
    };
    this.document.addEventListener('selectionchange', onSelection);
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('selectionchange', onSelection);
      clearTimeout(this.selectionTimer);
      this.hideSelectionButton();
    });
    // A new page in the bubble (new word, "Back", sentence): focus the bubble so screen readers read it.
    let lastPage: unknown = null;
    effect(() => {
      const page = this.svc.page();
      const box = this.box();
      if (page && box && page.request !== lastPage) {
        lastPage = page.request;
        queueMicrotask(() => box.nativeElement.focus());
      }
      if (!page) lastPage = null;
    });
    effect(() => {
      const meaning = this.meaning();
      if (meaning && this.focusMeaning) {
        this.focusMeaning = false;
        queueMicrotask(() => meaning.nativeElement.focus());
      }
    });
  }

  protected explainSelection(): void {
    const pending = this.pendingSelection;
    this.hideSelectionButton();
    if (pending) this.svc.open(pending.anchor, pending.request);
  }

  /** Shows "Explain this" when 2 to 400 characters of one text with words are selected. */
  private checkSelection(): void {
    const selection = this.document.getSelection();
    const text = selection?.toString().replace(/\s+/g, ' ').trim() ?? '';
    if (!selection || selection.isCollapsed || selection.rangeCount === 0 || text.length < 2 || text.length > MAX_EXPLAIN_CHARS) {
      this.hideSelectionButton();
      return;
    }
    const range = selection.getRangeAt(0);
    const start = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
    const host = start?.closest<HTMLElement>('app-word-text');
    const lang = host?.getAttribute('lang') as LessonLanguage | null;
    if (!host || !lang || !(LESSON_LANGUAGES as readonly string[]).includes(lang)) {
      this.hideSelectionButton();
      return;
    }
    // The text of <app-word-text> is exactly the paragraph: it is the context of the selection.
    const context = (host.textContent ?? '').replace(/\s+/g, ' ').trim();
    const anchor = start?.closest<HTMLElement>('.w') ?? host.querySelector<HTMLElement>('.w') ?? host;
    this.pendingSelection = { anchor, request: { kind: 'passage', text, context, textLanguage: lang } };

    const rect = range.getBoundingClientRect();
    this.hideSelectionButton();
    this.selectionRef = this.overlay.create({
      positionStrategy: this.overlay
        .position()
        .flexibleConnectedTo({ x: rect.left, y: rect.top, width: rect.width, height: rect.height })
        .withPositions([
          { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 8 },
          { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -8 },
        ])
        .withPush(true)
        .withViewportMargin(8),
      scrollStrategy: this.overlay.scrollStrategies.close(),
    });
    this.selectionRef.attach(new TemplatePortal(this.selectionTemplate(), this.container));
  }

  private hideSelectionButton(): void {
    this.selectionRef?.dispose();
    this.selectionRef = null;
  }

  protected back(): void {
    this.svc.back();
  }

  protected showMeaning(): void {
    this.focusMeaning = true;
    this.svc.showMeaning();
  }

  /** Tab out of the bubble goes back to the word, so the page order continues from there. */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const box = this.box()?.nativeElement;
    if (!box) return;
    const focusable = [...box.querySelectorAll<HTMLElement>('button, [tabindex="0"]')];
    const first = focusable[0];
    const last = focusable.at(-1);
    const current = box.ownerDocument.activeElement;
    if ((!event.shiftKey && current === last) || (event.shiftKey && (current === first || current === box))) {
      event.preventDefault();
      this.svc.close(true);
    }
  }
}
