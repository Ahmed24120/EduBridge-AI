import { Component, DOCUMENT, TemplateRef, computed, effect, inject, input, linkedSignal, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { map } from 'rxjs';
import { TutorFocus } from '../../core/context-builder.service';
import { Conversations } from '../../core/conversations';
import { Icon } from '../../shared/icon/icon';
import { TutorPanel } from './tutor-panel';

const HIDDEN_KEY = 'edubridge.ask-hidden';
/** From this width the assistant is a column beside the text; below, a sheet opened by a button. */
export const ASK_COLUMN_QUERY = '(min-width: 1280px)';

/**
 * v3 (PLAN-V3 §4.4): the lesson assistant beside what the student studies. It reuses TutorPanel as
 * it is (same requests, same saved conversations as /chat). Wide screens: an `aside` column that can
 * be hidden (remembered). Smaller screens: nothing in the page; `openSheet()` shows it full screen
 * in a CDK dialog (focus trap, Escape, focus returned to the button).
 */
@Component({
  selector: 'app-ask-dock',
  imports: [TutorPanel, Icon, NgTemplateOutlet],
  styleUrl: './ask-dock.scss',
  template: `
    @if (column()) {
      @if (hidden()) {
        <button type="button" class="btn btn--secondary ask-dock__show" (click)="setHidden(false)">
          <app-icon name="help" />Show assistant
        </button>
      } @else {
        <aside class="ask-dock" aria-labelledby="ask-dock-title">
          <div class="ask-dock__head">
            <h2 id="ask-dock-title" class="text-title-lg">Ask about this lesson</h2>
            <button type="button" class="btn btn--text" (click)="setHidden(true)">Hide assistant</button>
          </div>
          <ng-container [ngTemplateOutlet]="body" />
        </aside>
      }
    }

    <ng-template #sheet>
      <div class="ask-sheet" role="document">
        <div class="ask-dock__head">
          <h2 id="ask-sheet-title" class="text-title-lg">Ask about this lesson</h2>
          <button type="button" class="btn btn--secondary" (click)="closeSheet()">
            <app-icon name="close" />Close
          </button>
        </div>
        <ng-container [ngTemplateOutlet]="body" />
      </div>
    </ng-template>

    <ng-template #body>
      @if (paused()) {
        <p class="text-body-md">Ask comes back after you answer this question. It does not give the answers.</p>
      } @else if (target(); as f) {
        @if (about(); as title) {
          <p class="ask-dock__about">
            <span class="text-label-sm">About: <bdi [attr.lang]="f.lesson.language">{{ title }}</bdi></span>
            @if (focus()?.item) {
              <button type="button" class="btn btn--text" (click)="general.set(true)">
                Remove<span class="sr-only"> this topic and ask a general question about the section</span>
              </button>
            }
          </p>
        }
        @for (k of [key()]; track k) {
          <app-tutor-panel [focus]="f" [previous]="previous()" />
        }
      } @else {
        <p class="text-body-md">Open a lesson or a question to ask about it.</p>
      }
    </ng-template>
  `,
})
export class AskDock {
  readonly focus = input<TutorFocus | null>(null);
  /** During a quiz question the assistant waits: it must not give the answer. */
  readonly paused = input(false);

  private readonly storage = inject(DOCUMENT).defaultView?.localStorage ?? null;
  private readonly dialog = inject(Dialog);
  private readonly conversations = inject(Conversations);
  private readonly sheetTemplate = viewChild.required<TemplateRef<unknown>>('sheet');
  private sheetRef: DialogRef | null = null;

  protected readonly column = toSignal(
    inject(BreakpointObserver).observe(ASK_COLUMN_QUERY).pipe(map((s) => s.matches)),
    { initialValue: false },
  );
  protected readonly hidden = signal(this.read() === '1');
  /** « Remove » on the « About: … » chip: a general question on the same section. Reset by a new card. */
  protected readonly general = linkedSignal({ source: () => this.focus(), computation: () => false });
  protected readonly target = computed<TutorFocus | null>(() => {
    const f = this.focus();
    if (!f) return null;
    return this.general() && f.item ? { lesson: f.lesson, sectionId: f.sectionId } : f;
  });
  protected readonly key = computed(() => {
    const f = this.target();
    return f ? [f.lesson.id, f.sectionId, f.item?.id ?? ''].join('|') : '';
  });
  protected readonly about = computed(() => {
    const f = this.target();
    if (!f) return '';
    const text = f.item?.question.prompt ?? f.lesson.sections.find((s) => s.id === f.sectionId)?.title ?? '';
    return text.length > 60 ? text.slice(0, 57) + '…' : text;
  });
  /** The saved conversation of this lesson part (or question), as on /chat. */
  protected readonly previous = computed(() => {
    const f = this.target();
    return f
      ? this.conversations
          .all()
          .find((t) => t.lessonId === f.lesson.id && t.sectionId === f.sectionId && t.itemId === f.item?.id)
      : undefined;
  });

  constructor() {
    // The screen got wide while the sheet was open: the column takes over.
    effect(() => {
      if (this.column()) this.closeSheet();
    });
  }

  /** True when the assistant is shown beside the page (wide screen, not hidden). */
  readonly besidePage = computed(() => this.column() && !this.hidden());

  openSheet(): void {
    if (this.sheetRef) return;
    this.sheetRef = this.dialog.open(this.sheetTemplate(), {
      ariaLabelledBy: 'ask-sheet-title',
      panelClass: 'ask-sheet-panel',
      width: '100vw',
      maxWidth: '100vw',
      height: '100dvh',
      autoFocus: 'first-tabbable',
      restoreFocus: true,
    });
    this.sheetRef.closed.subscribe(() => (this.sheetRef = null));
  }

  protected closeSheet(): void {
    this.sheetRef?.close();
  }

  protected setHidden(hidden: boolean): void {
    this.hidden.set(hidden);
    try {
      if (hidden) this.storage?.setItem(HIDDEN_KEY, '1');
      else this.storage?.removeItem(HIDDEN_KEY);
    } catch {
      /* remembered for this visit only */
    }
  }

  private read(): string | null {
    try {
      return this.storage?.getItem(HIDDEN_KEY) ?? null;
    } catch {
      return null;
    }
  }
}
