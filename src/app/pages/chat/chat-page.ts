import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ContextBuilderService, TutorFocus } from '../../core/context-builder.service';
import { Conversation, Conversations } from '../../core/conversations';
import { MistakeNotebook } from '../../core/mistake-notebook';
import { LessonFlowService } from '../../flow/lesson-flow.service';
import { ResumeStore } from '../../core/resume-store';
import { textLangDir } from '../../shared/language-ui';
import { TutorPanel } from './tutor-panel';

@Component({
  selector: 'app-chat-page',
  imports: [RouterLink, TutorPanel],
  templateUrl: './chat-page.html',
})
export class ChatPage {
  private readonly builder = inject(ContextBuilderService);
  private readonly notebook = inject(MistakeNotebook);
  private readonly flow = inject(LessonFlowService);
  private readonly resume = inject(ResumeStore);
  protected readonly chats = inject(Conversations);
  protected readonly langDir = textLangDir;
  protected readonly active = this.builder.active();
  protected readonly target = signal<TutorFocus | null>(this.active);
  protected readonly selected = signal(
    this.chats
      .all()
      .find(
        (t) =>
          t.lessonId === this.active?.lesson.id &&
          t.sectionId === this.active.sectionId &&
          t.itemId === this.active.item?.id,
      ),
  );
  protected readonly version = signal(0);

  protected open(thread?: Conversation): void {
    if (thread && thread.id === this.selected()?.id) return;
    this.selected.set(thread);
    this.version.update((n) => n + 1);
    if (!thread) {
      this.target.set(this.active);
      return;
    }
    const item = this.notebook
      .records()
      .find((m) => m.id === thread.itemId && m.lessonId === thread.lessonId);
    const lesson = this.builder.savedLesson(thread.lessonId);
    if (item) this.target.set(this.builder.revision(item));
    else
      this.target.set(
        lesson?.sections.some((s) => s.id === thread.sectionId)
          ? { lesson, sectionId: thread.sectionId }
          : null,
      );
  }

  protected restore(): void {
    const point = this.resume.load();
    if (!this.flow.lesson() && point) this.flow.resume(point);
  }

  protected remove(thread: Conversation): void {
    this.chats.remove(thread.id);
    if (thread.id === this.selected()?.id) this.open();
  }
}
