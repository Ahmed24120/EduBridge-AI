import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';
import * as z from 'zod';
import { lessonLanguageSchema, questionSchema, Question } from '../shared/models';
import { DAY_MS, REVIEW_DAYS } from './word-notebook';

export const MISTAKE_STORAGE_KEY = 'edubridge.mistakes';
const attemptSchema = z.object({
  at: z.number(),
  optionId: z.string().nullable(),
  right: z.boolean(),
  activity: z.enum(['lesson', 'practice', 'variant']),
  variant: questionSchema.optional(),
});
export type Attempt = z.infer<typeof attemptSchema>;

/** A question the student answered wrongly, kept to practise again. On this device only. */
export const savedMistakeSchema = z.object({
  /** lessonId|questionId: the same question again is one entry. */
  id: z.string().min(1).max(200),
  documentId: z.string().max(128).optional(),
  lessonId: z.string().min(1).max(64),
  lessonTitle: z.string().max(300),
  sectionId: z.string().max(64).optional(),
  attempts: z.array(attemptSchema).optional(),
  sectionTitle: z.string().max(300),
  language: lessonLanguageSchema,
  /** The bite's text: context to understand the question again (and for "Ask about this question"). */
  paragraphs: z.array(z.string()),
  question: questionSchema,
  chosenOptionId: z.string().max(64),
  addedAt: z.number(),
  dueAt: z.number(),
  /** Right answers in a row when practising. */
  streak: z.number().int().min(0),
});
export type SavedMistake = z.infer<typeof savedMistakeSchema>;
export type NewMistake = Omit<SavedMistake, 'id' | 'addedAt' | 'dueAt' | 'streak'>;

/** Same simple schedule as the words: right → 1, 3, then 7 days; not yet → tomorrow. */
export function practised(mistake: SavedMistake, right: boolean, now: number): SavedMistake {
  const streak = right ? mistake.streak + 1 : 0;
  const days = right ? REVIEW_DAYS[Math.min(streak, REVIEW_DAYS.length) - 1] : REVIEW_DAYS[0];
  return { ...mistake, streak, dueAt: now + days * DAY_MS };
}

export function historyOf(item: SavedMistake): Attempt[] {
  return (
    item.attempts ?? [
      { at: item.addedAt, optionId: item.chosenOptionId, right: false, activity: 'lesson' },
    ]
  );
}

export function revisionStatus(item: SavedMistake) {
  if (item.streak >= 3) return 'mastered';
  return item.streak ? 'learning' : 'needs_revision';
}

/**
 * "Questions to fix" (v2.2): every wrong answer, kept in localStorage to practise later.
 * Read back through the schema: invalid entries are dropped, never shown.
 */
@Injectable({ providedIn: 'root' })
export class MistakeNotebook {
  private readonly storage = inject(DOCUMENT).defaultView?.localStorage ?? null;
  private readonly list = signal<SavedMistake[]>(this.load());

  readonly storageFailed = signal(false);
  readonly records = this.list.asReadonly();
  readonly mistakes = computed(() =>
    this.list()
      .filter((item) => historyOf(item).some((a) => !a.right))
      .sort((a, b) => b.addedAt - a.addedAt),
  );
  readonly count = computed(() => this.mistakes().length);

  add(mistake: NewMistake, now = Date.now()): void {
    const { question, chosenOptionId } = mistake;
    if (!question.options.some((o) => o.id === chosenOptionId)) return;
    const base = `${mistake.lessonId}|${question.id}`;
    const previous = this.list().find(
      (m) =>
        m.lessonId === mistake.lessonId &&
        m.question.id === question.id &&
        (!mistake.sectionId || !m.sectionId || m.sectionId === mistake.sectionId) &&
        m.question.prompt === question.prompt &&
        m.question.correctOptionId === question.correctOptionId &&
        m.question.options.every((option) =>
          question.options.some((o) => o.id === option.id && o.text === option.text),
        ),
    );
    const id =
      previous?.id ?? (this.list().some((m) => m.id === base) ? crypto.randomUUID() : base);
    const right = chosenOptionId === question.correctOptionId;
    const attempts = previous ? historyOf(previous) : [];
    const entry: SavedMistake = {
      ...mistake,
      id,
      addedAt: previous?.addedAt ?? now,
      dueAt: now,
      streak: 0,
      chosenOptionId: right && previous ? previous.chosenOptionId : chosenOptionId,
      attempts: [...attempts, { at: now, optionId: chosenOptionId, right, activity: 'lesson' }],
    };
    const next = right ? practised({ ...entry, streak: previous?.streak ?? 0 }, true, now) : entry;
    this.set([next, ...this.list().filter((m) => m.id !== id)]);
  }

  remove(id: string): void {
    this.set(this.list().filter((m) => m.id !== id));
  }

  /** Mistakes due for practice, the longest waiting first. */
  due(now = Date.now()): SavedMistake[] {
    return this.mistakes()
      .filter((m) => m.dueAt <= now)
      .sort((a, b) => a.dueAt - b.dueAt);
  }

  dueCount(now = Date.now()): number {
    return this.due(now).length;
  }

  answer(
    id: string,
    right: boolean,
    now = Date.now(),
    selected?: string,
    variant?: Question,
  ): void {
    this.set(
      this.list().map((m) => {
        if (m.id !== id) return m;
        const question = variant ?? m.question;
        const optionId = selected ?? (right ? question.correctOptionId : null);
        if (optionId !== null && !question.options.some((o) => o.id === optionId)) return m;
        const attempt: Attempt = {
          at: now,
          optionId,
          right: optionId === question.correctOptionId,
          activity: variant ? 'variant' : 'practice',
          variant,
        };
        return {
          ...practised(m, attempt.right, now),
          attempts: [...historyOf(m), attempt],
        };
      }),
    );
  }

  private set(list: SavedMistake[]): void {
    this.list.set(list);
    try {
      this.storage?.setItem(MISTAKE_STORAGE_KEY, JSON.stringify(list));
    } catch {
      this.storageFailed.set(true);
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
        .map((r) => r.data);
    } catch {
      return [];
    }
  }
}
