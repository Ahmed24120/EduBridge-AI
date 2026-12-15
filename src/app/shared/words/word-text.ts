import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, OnDestroy, computed, inject, input, signal } from '@angular/core';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { dirOf } from '../language';
import { LessonLanguage } from '../models';
import { WordPiece, WordSegment, sentenceAt, toWordGroups } from './tokenize';
import { WordBubbleService } from './word-bubble.service';

/**
 * Text where every word can be chosen (DESIGN.md §5, screen 3).
 * Keyboard: ONE Tab stop per text (roving tabindex), then the arrow keys move from word to word
 * (reversed in right-to-left text), Home / End jump to the first / last word, Enter or Space opens
 * the bubble. Words are not buttons: screen readers still read the paragraph as normal text.
 */
@Component({
  selector: 'app-word-text',
  imports: [NgTemplateOutlet],
  template: `
    @for (group of groups(); track $index) {
      @switch (group.style) {
        @case ('dfn') {
          <dfn class="seg seg--dfn"><ng-container *ngTemplateOutlet="pieces; context: { $implicit: group.pieces }" /></dfn>
        }
        @default {
          <span class="seg" [class.seg--key]="group.style === 'key'" [class.seg--note]="group.style === 'note'"
            ><ng-container *ngTemplateOutlet="pieces; context: { $implicit: group.pieces }"
          /></span>
        }
      }
    }
    <ng-template #pieces let-pieces>
      @for (piece of asPieces(pieces); track $index) {
        @if (piece.word; as word) {
          <span
            class="w"
            [attr.data-i]="word.index"
            [attr.tabindex]="word.index === active() ? 0 : -1"
            [class.w--looked]="looked().has(word.lookup.toLowerCase())"
            (click)="choose(word.index, $event)"
            (keydown)="onKeydown($event)"
            >{{ piece.text }}</span
          >
        } @else {{{ piece.text }}}
      }
    </ng-template>
  `,
  styleUrl: './word-text.scss',
  host: {
    class: 'word-text',
    '[attr.lang]': 'lang()',
    '[attr.dir]': 'dir()',
    '(focusin)': 'onFocusIn($event)',
  },
})
export class WordText implements OnDestroy {
  protected readonly bubble = inject(WordBubbleService);
  private readonly flow = inject(LessonFlowService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The text, or (for styled pieces such as key terms and definitions) `segments`. */
  readonly text = input('');
  readonly segments = input<readonly WordSegment[] | null>(null);
  /** The real language of this text (not always the lesson's: bubbles are in the help language). */
  readonly lang = input.required<LessonLanguage>();

  protected readonly dir = computed(() => dirOf(this.lang()));
  protected readonly groups = computed(() => toWordGroups(this.segments() ?? [{ text: this.text() }]));
  private readonly words = computed(() => this.groups().flatMap((g) => g.pieces.filter((p) => p.word)));
  /** The full text: the context sent with a word, so its meaning fits this paragraph. */
  private readonly context = computed(() => this.groups().flatMap((g) => g.pieces.map((p) => p.text)).join(''));
  /** Words already looked up in this section are highlighted. */
  protected readonly looked = computed(
    () => new Set((this.flow.state()?.lookups ?? []).map((l) => l.term.toLowerCase())),
  );
  protected readonly active = signal(0);

  protected asPieces(pieces: unknown): WordPiece[] {
    return pieces as WordPiece[];
  }

  ngOnDestroy(): void {
    // The text is gone (next section, new screen): its bubble goes too.
    if (this.bubble.isFrom(this.host.nativeElement)) this.bubble.close(false);
  }

  protected choose(index: number, event: Event): void {
    // A drag that selected text is a selection ("Explain this"), not a click on one word.
    const selection = this.host.nativeElement.ownerDocument.getSelection();
    if (selection && !selection.isCollapsed && selection.toString().trim().length > 0) return;
    event.stopPropagation();
    this.active.set(index);
    this.open(index);
  }

  /** The focused word becomes the active one (the Tab stop of this text). */
  protected onFocusIn(event: FocusEvent): void {
    const index = Number((event.target as HTMLElement).dataset['i']);
    if (Number.isInteger(index)) this.active.set(index);
    this.bubble.keyboardHint();
  }

  protected onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (!target.classList.contains('w')) return;
    const count = this.words().length;
    // The word that received the key (it has the focus), not a remembered index.
    const index = Number(target.dataset['i']);
    const forward = this.dir() === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const backward = this.dir() === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    let next: number;
    switch (event.key) {
      case forward:
        next = Math.min(count - 1, index + 1);
        break;
      case backward:
        next = Math.max(0, index - 1);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = count - 1;
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        this.open(index);
        return;
      default:
        return;
    }
    event.preventDefault();
    this.active.set(next);
    this.host.nativeElement.querySelector<HTMLElement>(`[data-i="${next}"]`)?.focus();
  }

  private open(index: number): void {
    const piece = this.words()[index];
    const element = this.host.nativeElement.querySelector<HTMLElement>(`[data-i="${index}"]`);
    if (!piece?.word || !element) return;
    const context = this.context();
    this.bubble.open(element, {
      kind: 'word',
      text: piece.word.lookup,
      context,
      textLanguage: this.lang(),
      sentence: sentenceAt(context, piece.word.offset),
    });
  }
}
