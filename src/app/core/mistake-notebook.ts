import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';
import * as z from 'zod';
import { lessonLanguageSchema, questionSchema } from '../shared/models';
import { DAY_MS, REVIEW_DAYS } from './word-notebook';

export const MISTAKE_STORAGE_KEY = 'edubridge.mistakes';
/** The newest mistakes only (localStorage is small; this is a study aid, not an archive). */
export const MAX_SAVED_MISTAKES = 100;

/** A question the student answered wrongly, kept to practise again. On this device only. */
export const savedMistakeSchema = z.object({
  /** lessonId|questionId: the same question again is one entry. */
  id: z.string().min(1).max(200),
  lessonId: z.string().min(1).max(64),
  lessonTitle: z.string().max(300),
  sectionTitle: z.string().max(300),
  language: lessonLanguageSchema,
  /** The bite's text: context to understand the question again (and for "Ask about this question"). */
  paragraphs: z.array(z.string()).max(40),
  question: questionSchema,
  chosenOptionId: z.string().max(64),
  addedAt: z.number(),
  dueAt: z.number(),
  /** Right answers in a row when practising. */
  streak: z.number().int().min(0).max(1000),
});
export type SavedMistake = z.infer<typeof savedMistakeSchema>;
export type NewMistake = Omit<SavedMistake, 'id' | 'addedAt' | 'dueAt' | 'streak'>;

/** Same simple schedule as the words: right → 1, 3, then 7 days; not yet → tomorrow. */
export function practised(mistake: SavedMistake, right: boolean, now: number): SavedMistake {
  const streak = right ? mistake.streak + 1 : 0;
  const days = right ? REVIEW_DAYS[Math.min(streak, REVIEW_DAYS.length) - 1] : REVIEW_DAYS[0];
  return { ...mistake, streak, dueAt: now + days * DAY_MS };
}

const MAX_CONTEXT_CHARS = 8_000;

/**
 * "Questions to fix" (v2.2): every wrong answer, kept in localStorage to practise later.
 * Read back through the schema: invalid entries are dropped, never shown.
 */
@Injectable({ providedIn: 'root' })
export class MistakeNotebook {
  private readonly storage = inject(DOCUMENT).defaultView?.localStorage ?? null;
  private readonly list = signal<SavedMistake[]>(this.load());

  /** Newest first. */
  readonly mistakes = computed(() => [...this.list()].sort((a, b) => b.addedAt - a.addedAt));
  readonly count = computed(() => this.list().length);

  add(mistake: NewMistake, now = Date.now()): void {
    const id = `${mistake.lessonId}|${mistake.question.id}`;
    // Keep the context short enough for storage (the beginning of the bite is enough to recognise it).
    const paragraphs: string[] = [];
    let size = 0;
    for (const p of mistake.paragraphs) {
      if (size + p.length > MAX_CONTEXT_CHARS) break;
      paragraphs.push(p);
      size += p.length;
    }
    const entry: SavedMistake = { ...mistake, paragraphs, id, addedAt: now, dueAt: now, streak: 0 };
    const others = this.list().filter((m) => m.id !== id);
    this.set([entry, ...others].sort((a, b) => b.addedAt - a.addedAt).slice(0, MAX_SAVED_MISTAKES));
  }

  remove(id: string): void {
    this.set(this.list().filter((m) => m.id !== id));
  }

  /** Mistakes due for practice, the longest waiting first. */
  due(now = Date.now()): SavedMistake[] {
    return this.list()
      .filter((m) => m.dueAt <= now)
      .sort((a, b) => a.dueAt - b.dueAt);
  }

  dueCount(now = Date.now()): number {
    return this.due(now).length;
  }

  answer(id: string, right: boolean, now = Date.now()): void {
    this.set(this.list().map((m) => (m.id === id ? practised(m, right, now) : m)));
  }

  private set(list: SavedMistake[]): void {
    this.list.set(list);
    try {
      this.storage?.setItem(MISTAKE_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Storage full or blocked: practice still works for this visit.
    }
  }

  private load(): SavedMistake[] {
    try {
      const raw = this.storage?.getItem(MISTAKE_STORAGE_KEY);
      const data: unknown = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(data)) return [];
      return data
        .map((item) => savedMistakeSchema.safeParse(item))
        .filter((r) => r.success)
        .map((r) => r.data)
        .slice(0, MAX_SAVED_MISTAKES);
    } catch {
      return [];
    }
  }
}
