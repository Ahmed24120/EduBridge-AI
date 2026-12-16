import { Injectable, signal } from '@angular/core';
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

  private save(list: Conversation[]): void {
    this.list.set(list);
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch {
      this.failed.set(true);
    }
  }
}
