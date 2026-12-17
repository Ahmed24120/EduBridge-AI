import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import * as z from 'zod';
import { lessonLanguageSchema, tutorResponseSchema } from '../shared/models';
import type { TutorFocus } from './context-builder.service';

const turnSchema = z.object({
  message: z.string().max(500),
  reply: tutorResponseSchema,
  language: lessonLanguageSchema,
  offline: z.boolean(),
  at: z.number(),
  /** v3: name of the photo or PDF attached to this question (its text is not kept). */
  attachment: z.string().max(200).optional(),
});
const threadSchema = z.object({
  id: z.string().max(64),
  lessonId: z.string().max(64),
  title: z.string(),
  sectionId: z.string().max(64),
  itemId: z.string().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
  turns: z.array(turnSchema),
});
export type Conversation = z.infer<typeof threadSchema>;
export type Turn = z.infer<typeof turnSchema>;
const key = 'edubridge.conversations';
/** v3 (PLAN-V3 §4.4.6): the most recent conversations kept on the device. */
export const MAX_CONVERSATIONS = 30;
/** Writes wait this long, so a burst of changes is one write (never one per key press). */
const WRITE_DELAY_MS = 400;

function read(): Conversation[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(data))
      return data.flatMap((value) => {
        const parsed = threadSchema.safeParse(value);
        return parsed.success ? [parsed.data] : [];
      });
  } catch {
    /* Keep this visit usable even with blocked storage. */
  }
  return [];
}

@Injectable({ providedIn: 'root' })
export class Conversations {
  private readonly list = signal(read());
  private readonly deleted = new Set<string>();
  readonly all = this.list.asReadonly();
  readonly failed = signal(false);

  start(focus: TutorFocus): Conversation {
    const now = Date.now();
    return {
      id: crypto.randomUUID(),
      lessonId: focus.lesson.id,
      title: focus.lesson.title,
      sectionId: focus.sectionId,
      itemId: focus.item?.id,
      createdAt: now,
      updatedAt: now,
      turns: [],
    };
  }

  append(thread: Conversation, turn: Turn): Conversation {
    if (this.deleted.has(thread.id)) return thread;
    const previous = this.list().find((t) => t.id === thread.id) ?? thread;
    const updated = { ...previous, turns: [...previous.turns, turn], updatedAt: turn.at };
    this.save([updated, ...this.list().filter((t) => t.id !== thread.id)]);
    return updated;
  }

  remove(id: string): void {
    this.deleted.add(id);
    this.save(this.list().filter((t) => t.id !== id));
  }

  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // Leaving the page writes at once what is waiting.
    const onPageHide = () => this.flush();
    globalThis.addEventListener?.('pagehide', onPageHide);
    // When the service ends (the app, or a test), write what is waiting now and leave no timer
    // or listener behind: a late write must never bring a key back after it was removed.
    inject(DestroyRef).onDestroy(() => {
      this.flush();
      globalThis.removeEventListener?.('pagehide', onPageHide);
    });
  }

  /** Writes now what is waiting (also used by tests). */
  flush(): void {
    if (this.timer === null) return;
    clearTimeout(this.timer);
    this.timer = null;
    try {
      localStorage.setItem(key, JSON.stringify(this.list()));
    } catch {
      this.failed.set(true);
    }
  }

  /** « Delete my data »: nothing waiting may be written back afterwards. */
  discardPending(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private save(list: Conversation[]): void {
    this.list.set(list.slice(0, MAX_CONVERSATIONS));
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), WRITE_DELAY_MS);
  }
}
