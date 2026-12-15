import { Component, ElementRef, TemplateRef, ViewContainerRef, afterNextRender, effect, inject, viewChild } from '@angular/core';
import { dirOf } from '../language';
import { Icon } from '../icon/icon';
import { LessonLanguage } from '../models';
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
  private focusMeaning = false;

  constructor() {
    const container = inject(ViewContainerRef);
    afterNextRender(() => this.svc.register(this.template(), container));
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
